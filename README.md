# Anime Recommendation Engine

A full-stack anime recommendation application that recommends anime based on **what a user liked and, more importantly, why they liked it**.

Instead of relying only on genre similarity, the application uses an LLM to convert both anime metadata and the user's natural-language preferences into structured profiles. It then compares those profiles using a weighted scoring system and returns recommendations with explanations for why each anime was selected.

## Features

- Anime recommendations based on a user's favorite anime and the reason they liked it
- Natural-language preference analysis
- LLM-generated structured profiles for anime and users
- Weighted trait-based recommendation scoring
- Character-name matching
- Partial phrase matching
- Recommendation explanations showing the traits that matched
- Anime metadata retrieved from Jikan / MyAnimeList data
- Supabase database integration
- OpenRouter integration for LLM inference
- Separate frontend and backend

## Database Note

This project is primarily a learning and portfolio project. The Supabase database does **not contain a large catalog of anime titles**, so the deployed application may have a relatively small selection of titles available for recommendation. The recommendation system itself is designed to work with a larger catalog; the current database size is simply a limitation of the demonstration dataset.

## How It Works

The recommendation pipeline can be summarized as:

```text
User
  │
  │ Favorite anime + reason they liked it
  ▼
Frontend
  │
  ▼
Backend
  │
  ├── Retrieve anime data from Jikan
  │
  ├── Generate anime profiles with an LLM
  │
  ├── Generate a structured user preference profile
  │
  └── Compare user profile against anime profiles
              │
              ▼
       Weighted scoring system
              │
              ▼
       Ranked recommendations
              │
              ▼
      Reasons for each match
```

## Recommendation Approach

The core idea is to compare **why someone likes an anime** rather than simply comparing titles or genres.

For example, a user might say:

> "I liked Death Note because I enjoyed the intelligent protagonist, psychological battles, manipulation, and the rivalry between Light and L."

The LLM converts this into a structured profile similar to:

```json
{
  "tone": ["dark", "psychological"],
  "character_traits": [
    "genius protagonist",
    "manipulative characters",
    "morally gray lead"
  ],
  "story": [
    "intellectual rivalry",
    "strategic battles"
  ],
  "setting": [],
  "themes_deep": [
    "morality",
    "power"
  ],
  "appeal": [
    "mind games",
    "psychological tension"
  ],
  "notable_characters": [
    {
      "name": "Light Yagami",
      "traits": [
        "genius",
        "manipulative",
        "ambitious"
      ]
    }
  ]
}
```

The same process is applied to anime in the recommendation database.

### Anime Profile Generation

For each anime, the backend provides the LLM with metadata such as:

- Title
- Genres
- Themes
- Demographics
- Synopsis

The LLM generates a structured recommendation profile containing:

- Tone
- Character traits
- Story characteristics
- Setting
- Deeper themes
- Appeal
- Notable characters and their traits

The structured format makes it possible to compare anime profiles programmatically.

### User Profile Generation

The user's explanation is also converted into the same structured format.

This allows natural-language input such as:

> "I liked it because the main character was extremely intelligent and I liked watching the two characters outsmart each other."

to become structured preferences such as:

```text
genius protagonist
intellectual rivalry
strategic battles
mind games
```

## Scoring System

The recommendation engine uses a weighted scoring algorithm.

Each profile field has an associated weight. Matching phrases contribute points based on the importance of the field.

Exact phrase matches receive:

```text
user weight + anime weight
```

Story-to-story matches receive an additional bonus because story preferences are considered particularly useful for recommendation quality.

Partial phrase matches are also supported when one sufficiently long phrase contains another.

Character names receive a separate weight when the same character appears in both profiles.

Conceptually:

```text
Total Score
=
Trait Match Score
+
Character Name Match Score
```

Recommendations are then:

1. Scored
2. Given a similarity percentage
3. Assigned matching reasons
4. Sorted by score
5. Limited to the top recommendations

Example output:

```text
Recommendation: Code Geass

Similarity: 78%

Reasons:
- genius protagonist (+10)
- intellectual rivalry (+8)
- morally gray lead (+7)
- strategic battles (+6)
```

## Tech Stack

### Frontend

- React
- Vite
- JavaScript
- HTML/CSS

### Backend

- Node.js
- Express
- JavaScript
- Axios

### AI

- OpenRouter API
- OpenAI GPT-4o-mini through OpenRouter

### Data

- Jikan API / MyAnimeList data
- Supabase

## Project Structure

```text
recommend/
│
├── client/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── index.js
│   ├── api.js
│   ├── supabaseClient.js
│   ├── .env
│   └── package.json
│
└── README.md
```

## Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Git

You will also need:

- A Supabase project
- An OpenRouter API key

## Installation

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
cd recommend
```

### Install backend dependencies

```bash
cd server
npm install
```

### Install frontend dependencies

Open another terminal:

```bash
cd client
npm install
```

## Environment Variables

Create a `.env` file inside the `server` directory.

Example:

```env
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_key
OPENROUTER_API_KEY=your_openrouter_api_key
```

Use the exact variable names expected by the backend code.

**Never commit your `.env` file or API keys to GitHub.**

Make sure `.gitignore` contains:

```text
.env
node_modules/
```

## Running the Application

The application has a separate frontend and backend, so both need to be running.

### 1. Start the backend

From the project root:

```bash
cd server
node index.js # this file gets list of animes (specified few) from jikan and adds to the supabase
node api.js # this file runs the ai model and connects it to the frontend
```

The backend should start on the port configured in the server code.

### 2. Start the frontend

Open a second terminal:

```bash
cd client
npm run dev
```

Vite will display a local development URL, usually:

```text
http://localhost:5173
```

Open the URL in your browser.

## API / Data Flow

The backend is responsible for communicating with external services and the database.

```text
React Client
     │
     ▼
Express Backend
     │
     ├──────────────► Supabase
     │
     ├──────────────► Jikan API
     │
     └──────────────► OpenRouter
                          │
                          ▼
                       GPT-4o-mini
```

### Why Jikan?

The application uses Jikan to retrieve MyAnimeList-related anime information.

Jikan was used as the primary anime data source because the alternative anime-list API was not consistently reliable during development.

## AI Profile Generation

The application uses GPT-4o-mini through OpenRouter to transform unstructured information into structured recommendation features.

For an anime:

```text
Anime metadata
     ↓
LLM
     ↓
Structured anime profile
```

For a user:

```text
User explanation
     ↓
LLM
     ↓
Structured preference profile
```

Both profiles use the same general structure, making programmatic comparison possible.

## Recommendation Algorithm

The recommendation engine does not simply ask an LLM:

> "What anime should this person watch?"

Instead, the LLM is used for **feature extraction**, while the final ranking is handled by deterministic application code.

This separation makes the recommendation process more transparent.

The algorithm:

```text
1. Generate user profile
2. Extract weighted user phrases
3. Compare them against each anime profile
4. Award points for exact matches
5. Award smaller points for partial matches
6. Apply story-match bonuses
7. Compare notable character names
8. Calculate total score
9. Calculate normalized similarity percentage
10. Sort recommendations by score
```

This produces both a ranking and an explanation of the matching factors.

## Example

Suppose the user says:

```text
I liked Attack on Titan because of the mystery,
dark atmosphere, morally complicated characters,
and the constant plot twists.
```

The system extracts preferences such as:

```text
dark atmosphere
mystery
morally complicated characters
plot twists
```

Those preferences are compared with the structured profiles of candidate anime.

An anime with matching traits receives a higher score, and the matching traits are returned as recommendation reasons.

## License

This project is for educational and portfolio purposes.
