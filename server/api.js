require("dotenv").config();

const express = require("express");
const cors = require("cors");

const {
  generateUserProfile,
  loadTitlesFromSupabase,
  getRecommendations
} = require("./recommend");

const app = express();

app.use(cors());
app.use(express.json());

// test route
app.get("/", (req, res) => {
  res.send("API is running");
});

app.get("/titles", async (req, res) => {
  try {
    const titles = await loadTitlesFromSupabase();

    const simplified = titles.map((item) => ({
      mal_id: item.mal_id,
      title: item.title,
      image_url: item.image_url || null,
    }));

    res.json(simplified);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// main recommendation route
app.post("/recommend", async (req, res) => {
  try {
    const { text } = req.body;

    if (!text) {
      return res.status(400).json({ error: "No input text provided" });
    }

    const userProfile = await generateUserProfile(text);
    const titles = await loadTitlesFromSupabase();

    const mentionedTitles = titles.filter(t =>
        text.toLowerCase().includes(t.title.toLowerCase())
    );

    const filteredTitles = titles.filter(
        t => !mentionedTitles.map(m => m.title).includes(t.title)
    );

    const results = getRecommendations(userProfile, filteredTitles);

    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});