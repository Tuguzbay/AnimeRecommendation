require("dotenv").config();

const axios = require("axios");
const supabase = require("./supabaseClient");
const OpenAI = require("openai");


const MAL_IDS = [
  // Core / Psychological / Strategy
  1535, 121, 1575, 19, 9253, 13601, 30, 232, 22199, 37520, 36649, 21087,

  // Action / Mainstream Shounen
  16498, 40028, 5114, 11061, 40748, 30276, 1735, 20, 21, 11757,
  39535, 32182, 24415, 18679,

  // Dark / Seinen / Mature
  22535, 38480, 37521, 32379, 35849, 2001, 1, 790,

  // Romance / Drama
  14813, 28851, 24765, 32281, 17074, 23273, 20583,
  1575, 28223, 35241,

  // Slice of Life / Character-driven
  7785, 10162, 18897, 37430, 32935, 40787, 31964,
  14719, 12467, 16592,

  // Fantasy / Isekai
  35790, 40852, 28171, 31043, 38671, 37450, 35838,
  37349, 38000, 34572,

  // Sports
  20583, 32182, 24415, 18679, 23354, 22199,

  // Thriller / Mystery
  12189, 34599, 23283, 31240, 32995, 36098,
  37510, 39324, 41457, 45576,

  // Comedy / Light balance
  5114, 30276, 31043, 21881, 37999, 40839,
  35849, 38483, 36023,

  // Sci-fi / Unique concepts
  9253, 2001, 1, 232, 10793, 11887, 512, 18277,
  35073, 32262, 37105,

  // Emotional / high-impact
  23273, 28851, 17074, 37450, 32281, 32935,
  35839, 37991, 40613,

  // Extra modern popular
  40748, 40852, 41457, 45576, 47194, 48926,
  49387, 50709, 51019, 52299,

  // Older classics / variety
  918, 457, 269, 170, 431, 889, 1140,
  2025, 223, 934, 14227, 5680
];


const jikan = axios.create({
  baseURL: "https://api.jikan.moe/v4",
  timeout: 15000,
  headers: {
    "User-Agent": "recommend-app/1.0",
    "Accept": "application/json",
  },
});

const openrouter = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

async function searchAnime(title) {
  try {
    console.log(`Searching for: ${title}`);
    const response = await jikan.get("/anime", {
      params: {
        q: title,
        limit: 1,
      },
    });

    const results = response.data.data;

    if (!results || results.length === 0) {
      throw new Error(`No anime found for "${title}"`);
    }

    return results[0];
  } catch (error) {
    console.error("searchAnime failed");
    console.error("Status:", error.response?.status);
    console.error("Data:", error.response?.data);
    console.error("Message:", error.message);
    throw error;
  }
}

async function getAnimeFullData(malId) {
  try {
    const res = await fetch(`https://api.jikan.moe/v4/anime/${malId}/full`);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();

    return {
      details: data.data,
      recommendations: [],
      reviews: [],
    };
  } catch (error) {
    console.error("Fetch failed:", error.message);
    throw error;
  }
}

function normalizeAnimeData(payload) {
  const details = payload.details;

  return {
    mal_id: details.mal_id,
    title: details.title,
    media_type: "anime",
    synopsis: details.synopsis || null,
    genres: details.genres ? details.genres.map(g => g.name) : [],
    themes: details.themes ? details.themes.map(t => t.name) : [],
    demographics: details.demographics ? details.demographics.map(d => d.name) : [],
    recommendations: [],
    reviews: [],
    image_url:
      details.images?.jpg?.large_image_url ||
      details.images?.jpg?.image_url ||
      null,
    score: details.score || null,
    scored_by: details.scored_by || null,
    members: details.members || null,
    favorites: details.favorites || null,
    raw_data: payload,
  };
}

function buildProfilePrompt(anime) {
  return `
You are helping build an anime recommendation engine.

Analyze this anime and create a structured recommendation profile for matching user taste.

Title: ${anime.title}
Genres: ${anime.genres.join(", ")}
Themes: ${anime.themes.join(", ")}
Demographics: ${anime.demographics.join(", ")}
Synopsis: ${anime.synopsis || "No synopsis available."}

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
- In "character_traits", describe the kinds of characters that make this series appealing.
- In "notable_characters", include 2 to 5 important characters with trait phrases.
- Do not include explanations outside JSON.
- No markdown.
- Keep recommendation usefulness in mind.

Good example for "character_traits":
["genius protagonist", "morally gray lead", "intellectual rivalry"]

Good example for "notable_characters":
[
  {
    "name": "Light Yagami",
    "traits": ["genius", "manipulative", "ambitious", "morally corrupting"]
  }
]
`;
}

async function generateProfileWithAI(anime) {
  const prompt = buildProfilePrompt(anime);

  const completion = await openrouter.chat.completions.create({
    model: "openai/gpt-4o-mini", // cheap + good enough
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
    console.error("AI returned invalid JSON:");
    console.log(text);
    throw new Error("JSON parse failed");
  }
}

async function saveProfileToSupabase(malId, profile) {
  const { data, error } = await supabase
    .from("titles")
    .update({ profile })
    .eq("mal_id", malId)
    .select();

  if (error) throw error;

  return data;
}

async function saveAnimeToSupabase(animeRecord) {
  try {
    const { data, error } = await supabase
      .from("titles")
      .upsert(animeRecord, { onConflict: "mal_id" })
      .select();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("saveAnimeToSupabase failed");
    console.error(error);
    throw error;
  }
}

async function main() {
  for (const MAL_ID of MAL_IDS) {
    try {
      console.log("\n==============================");
      console.log(`Processing ID: ${MAL_ID}`);

      const fullData = await getAnimeFullData(MAL_ID);

      console.log("Normalizing...");
      const normalized = normalizeAnimeData(fullData);

      console.log("Saving base data...");
      await saveAnimeToSupabase(normalized);

      console.log("Generating AI profile...");
      const profile = await generateProfileWithAI(normalized);

      console.log("Saving profile...");
      await saveProfileToSupabase(MAL_ID, profile);

      console.log(`DONE: ${normalized.title}`);

      // IMPORTANT: small delay to avoid rate limits
      await new Promise(resolve => setTimeout(resolve, 2000));

    } catch (error) {
      console.log(`FAILED for ID ${MAL_ID}`);
      console.log(error.message);
    }
  }

  console.log("\nALL DONE");
}

main();