require("dotenv").config();

const OpenAI = require("openai");
const supabase = require("./supabaseClient");

const openrouter = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

const WEIGHTS = {
  tone: 2,
  character_traits: 4,
  story: 6,
  setting: 1,
  themes_deep: 3,
  appeal: 4,
  notable_character_traits: 3,
  character_name: 5
};

// ---------- LOAD TITLES ----------
async function loadTitlesFromSupabase() {
  const { data, error } = await supabase
    .from("titles")
    .select("mal_id, title, profile, image_url");

  if (error) throw error;

  return data.filter((item) => item.profile);
}

// ---------- USER PROFILE ----------
function buildUserProfilePrompt(userText) {
  return `
You are helping build an anime recommendation engine.

A user described why they liked a series. Convert their taste into a structured anime preference profile.

User input:
"${userText}"

Return valid JSON ONLY in this exact format:
{
  "tone": [],
  "character_traits": [],
  "story": [],
  "setting": [],
  "themes_deep": [],
  "appeal": [],
  "notable_characters": [
    {
      "name": "",
      "traits": []
    }
  ]
}

Rules:
- Use short descriptive phrases only.
- Infer preferences carefully from the user's wording.
- "character_traits" should describe character types, not just names.
- If the user mentions a character by name, include them in "notable_characters".
- Do not include explanations outside JSON.
- No markdown.
`;
}

async function generateUserProfile(userText) {
  const prompt = buildUserProfilePrompt(userText);

  const completion = await openrouter.chat.completions.create({
    model: "openai/gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: "Return ONLY valid JSON."
      },
      {
        role: "user",
        content: prompt
      }
    ],
    response_format: { type: "json_object" }
  });

  const text = completion.choices[0].message.content;

  try {
    return JSON.parse(text);
  } catch (error) {
    console.error("User profile JSON parse failed:");
    console.log(text);
    throw new Error("Invalid user profile JSON");
  }
}

// ---------- HELPERS ----------
function normalize(text) {
  return String(text).toLowerCase().trim();
}

function extractWeightedPhrases(profile) {
  const fields = [
    "tone",
    "character_traits",
    "story",
    "setting",
    "themes_deep",
    "appeal"
  ];

  const phrases = [];

  for (const field of fields) {
    if (Array.isArray(profile[field])) {
      for (const item of profile[field]) {
        phrases.push({
          phrase: normalize(item),
          source: field,
          weight: WEIGHTS[field]
        });
      }
    }
  }

  if (Array.isArray(profile.notable_characters)) {
    for (const char of profile.notable_characters) {
      if (Array.isArray(char.traits)) {
        for (const trait of char.traits) {
          phrases.push({
            phrase: normalize(trait),
            source: "notable_character_traits",
            weight: WEIGHTS.notable_character_traits
          });
        }
      }
    }
  }

  return phrases;
}

function extractCharacterNames(profile) {
  if (!Array.isArray(profile.notable_characters)) {
    return [];
  }

  return profile.notable_characters
    .map((char) => normalize(char.name || ""))
    .filter(Boolean);
}

function findMentionedTitles(userInput, titles) {
  const input = normalize(userInput);

  return titles
    .filter((t) => input.includes(normalize(t.title)))
    .map((t) => t.title);
}

// ---------- SCORING ----------
function scoreTraitMatch(userProfile, animeProfile) {
  const userPhrases = extractWeightedPhrases(userProfile);
  const animePhrases = extractWeightedPhrases(animeProfile);

  let score = 0;
  const matches = [];
  const minLengthForPartial = 6;

  for (const userItem of userPhrases) {
    for (const animeItem of animePhrases) {
      if (userItem.phrase === animeItem.phrase) {
        let points = userItem.weight + animeItem.weight;
        if (userItem.source === "story" && animeItem.source === "story") {
        points += 3;
        }
        score += points;

        matches.push({
          match: userItem.phrase,
          type: "exact",
          source_user: userItem.source,
          source_anime: animeItem.source,
          points
        });

        continue;
      }

      if (
        userItem.phrase.length >= minLengthForPartial &&
        animeItem.phrase.length >= minLengthForPartial &&
        (
          userItem.phrase.includes(animeItem.phrase) ||
          animeItem.phrase.includes(userItem.phrase)
        )
      ) {
        const points = 1;
        score += points;

        matches.push({
          match: `${userItem.phrase} ~ ${animeItem.phrase}`,
          type: "partial",
          source_user: userItem.source,
          source_anime: animeItem.source,
          points
        });
      }
    }
  }

  const uniqueMatches = [];
  const seen = new Set();

  for (const item of matches) {
    const key = `${item.type}::${item.match}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueMatches.push(item);
    }
  }

  return {
    score,
    matches: uniqueMatches
  };
}

function scoreCharacterNameMatch(userProfile, animeProfile) {
  const userNames = extractCharacterNames(userProfile);
  const animeNames = extractCharacterNames(animeProfile);

  let score = 0;
  const matches = [];

  for (const u of userNames) {
    for (const a of animeNames) {
      if (u === a) {
        score += WEIGHTS.character_name;
        matches.push({
          match: `character: ${u}`,
          type: "character_name",
          source_user: "character_name",
          source_anime: "character_name",
          points: WEIGHTS.character_name
        });
      }
    }
  }

  return {
    score,
    matches
  };
}

function formatReasons(matchObjects, maxReasons = 5) {
  return matchObjects
    .sort((a, b) => b.points - a.points)
    .slice(0, maxReasons)
    .map((item) => `${item.match} (+${item.points})`);
}

function calculateMaxPossibleScore(userProfile) {
  const userPhrases = extractWeightedPhrases(userProfile);
  const userCharacterNames = extractCharacterNames(userProfile);

  let maxScore = 0;

  for (const item of userPhrases) {
    // perfect exact match assumes same-weight exact phrase
    maxScore += item.weight * 2;
  }

  for (const _name of userCharacterNames) {
    maxScore += WEIGHTS.character_name;
  }

  return maxScore;
}

function getRecommendations(userProfile, titles, topN = 5) {
  const maxPossibleScore = calculateMaxPossibleScore(userProfile);

  return titles
    .map((title) => {
      const traitResult = scoreTraitMatch(userProfile, title.profile);
      const characterResult = scoreCharacterNameMatch(userProfile, title.profile);

      const totalScore = traitResult.score + characterResult.score;
      const allMatches = [...traitResult.matches, ...characterResult.matches];

      const similarityPercent =
        maxPossibleScore > 0
          ? Math.min(100, Math.round((totalScore / maxPossibleScore) * 100))
          : 0;

      return {
        mal_id: title.mal_id,
        title: title.title,
        image_url: title.image_url,
        score: totalScore,
        similarity_percent: similarityPercent,
        reasons: formatReasons(allMatches, 6),
        rawMatches: allMatches
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

// ---------- MAIN ----------
async function main() {
  try {
    const userInput =
      "I liked Death Note because of Light, mind games, and dark psychological tone";

    console.log("Generating user profile...");
    const userProfile = await generateUserProfile(userInput);

    console.log("\nUser profile:");
    console.log(JSON.stringify(userProfile, null, 2));

    console.log("\nLoading anime...");
    const titles = await loadTitlesFromSupabase();
    console.log(`Loaded ${titles.length} titles`);

    const mentionedTitles = findMentionedTitles(userInput, titles);

    console.log("\nSkipping titles already mentioned by user:");
    console.log(mentionedTitles.length ? mentionedTitles.join(", ") : "None");

    const filteredTitles = titles.filter(
      (t) => !mentionedTitles.includes(t.title)
    );

    console.log("\nGenerating recommendations...");
    const results = getRecommendations(userProfile, filteredTitles, 5);

    console.log("\nRESULTS:");
    if (results.length === 0) {
      console.log("No recommendations found.");
      return;
    }

    results.forEach((r) => {
      console.log(`\n${r.title} (score: ${r.score})`);
      console.log("Reasons:");
      r.reasons.forEach((reason) => {
        console.log(`- ${reason}`);
      });
    });
  } catch (error) {
    console.error("FAILED");
    console.error(error.message);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  generateUserProfile,
  loadTitlesFromSupabase,
  getRecommendations,
};