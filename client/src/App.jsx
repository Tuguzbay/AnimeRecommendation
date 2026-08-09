import { useEffect, useMemo, useState } from "react";
import axios from "axios";

const API_BASE = "http://localhost:3000";

function getBarColor(percent) {
  if (percent >= 75) return "bg-green-500";
  if (percent >= 50) return "bg-yellow-500";
  return "bg-red-500";
}

export default function App() {
  const [allTitles, setAllTitles] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAnime, setSelectedAnime] = useState(null);
  const [description, setDescription] = useState("");
  const [results, setResults] = useState([]);
  const [loadingTitles, setLoadingTitles] = useState(true);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchTitles() {
      try {
        setLoadingTitles(true);
        const res = await axios.get(`${API_BASE}/titles`);
        setAllTitles(res.data);
      } catch (err) {
        console.error(err);
        setError("Failed to load anime list.");
      } finally {
        setLoadingTitles(false);
      }
    }

    fetchTitles();
  }, []);

  const filteredTitles = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return allTitles
      .filter((item) =>
        item.title.toLowerCase().includes(searchQuery.toLowerCase())
      )
      .slice(0, 8);
  }, [searchQuery, allTitles]);

  const handleSelectAnime = (anime) => {
    setSelectedAnime(anime);
    setSearchQuery(anime.title);
    setResults([]);
    setError("");
  };

  const handleRecommend = async () => {
    setError("");

    if (!selectedAnime) {
      setError("Select an anime first.");
      return;
    }

    if (!description.trim()) {
      setError("Describe what you liked about it.");
      return;
    }

    const text = `I liked ${selectedAnime.title} because ${description}`;

    try {
      setLoadingRecs(true);
      setResults([]);

      const res = await axios.post(`${API_BASE}/recommend`, { text });
      setResults(res.data);
    } catch (err) {
      console.error(err);
      setError("Something went wrong while getting recommendations.");
    } finally {
      setLoadingRecs(false);
    }
  };

  const clearSelection = () => {
    setSelectedAnime(null);
    setSearchQuery("");
    setDescription("");
    setResults([]);
    setError("");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-10 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Anime Recommender
          </h1>
          <p className="mt-3 text-slate-400">
            Pick an anime, describe what you liked, and get recommendations based
            on deeper traits rather than just genre.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
            <h2 className="mb-4 text-2xl font-semibold">Find an anime</h2>

            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (
                    selectedAnime &&
                    e.target.value.toLowerCase() !==
                      selectedAnime.title.toLowerCase()
                  ) {
                    setSelectedAnime(null);
                  }
                }}
                placeholder="Search saved anime titles..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-blue-500"
              />

              {!!searchQuery.trim() && !selectedAnime && (
                <div className="absolute z-20 mt-2 max-h-80 w-full overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 shadow-2xl">
                  {loadingTitles ? (
                    <div className="px-4 py-3 text-slate-400">
                      Loading titles...
                    </div>
                  ) : filteredTitles.length > 0 ? (
                    filteredTitles.map((anime) => (
                      <button
                        key={anime.mal_id}
                        type="button"
                        onClick={() => handleSelectAnime(anime)}
                        className="flex w-full items-center gap-3 border-b border-slate-800 px-4 py-3 text-left transition hover:bg-slate-800 last:border-b-0"
                      >
                        {anime.image_url ? (
                          <img
                            src={anime.image_url}
                            alt={anime.title}
                            className="h-14 w-10 rounded object-cover"
                          />
                        ) : (
                          <div className="h-14 w-10 rounded bg-slate-800" />
                        )}
                        <span className="text-sm sm:text-base">
                          {anime.title}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="px-4 py-3 text-slate-400">
                      No matching anime found.
                    </div>
                  )}
                </div>
              )}
            </div>

            {selectedAnime && (
              <div className="mt-5 rounded-2xl border border-blue-500/30 bg-slate-950 p-4">
                <div className="flex items-start gap-4">
                  {selectedAnime.image_url ? (
                    <img
                      src={selectedAnime.image_url}
                      alt={selectedAnime.title}
                      className="h-28 w-20 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="h-28 w-20 rounded-lg bg-slate-800" />
                  )}

                  <div className="flex-1">
                    <p className="text-sm uppercase tracking-wide text-blue-400">
                      Selected anime
                    </p>
                    <h3 className="mt-1 text-xl font-semibold">
                      {selectedAnime.title}
                    </h3>
                    <button
                      onClick={clearSelection}
                      className="mt-3 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 transition hover:bg-slate-800"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-6">
              <label className="mb-2 block text-lg font-semibold">
                What did you like about it?
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows="6"
                placeholder="Examples: the mind games, Light's personality, dark tone, psychological tension, clever writing..."
                className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-white outline-none transition focus:border-blue-500"
              />
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </div>
            )}

            <button
              onClick={handleRecommend}
              disabled={loadingRecs}
              className="mt-6 w-full rounded-2xl bg-blue-600 px-6 py-3 text-lg font-semibold transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loadingRecs ? "Getting recommendations..." : "Get Recommendations"}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl">
            <h2 className="mb-4 text-2xl font-semibold">Recommendations</h2>

            {loadingRecs ? (
              <div className="space-y-4">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="animate-pulse rounded-2xl border border-slate-800 bg-slate-950 p-4"
                  >
                    <div className="mb-3 h-6 w-2/3 rounded bg-slate-800" />
                    <div className="mb-3 h-4 w-24 rounded bg-slate-800" />
                    <div className="mb-3 h-3 w-full rounded-full bg-slate-800" />
                    <div className="space-y-2">
                      <div className="h-4 w-full rounded bg-slate-800" />
                      <div className="h-4 w-5/6 rounded bg-slate-800" />
                      <div className="h-4 w-4/6 rounded bg-slate-800" />
                    </div>
                  </div>
                ))}
              </div>
            ) : results.length > 0 ? (
              <div className="space-y-4">
                {results.map((item) => (
                  <div
                    key={item.mal_id}
                    className="rounded-2xl border border-slate-800 bg-slate-950 p-4 transition hover:border-slate-700"
                  >
                    <div className="flex gap-4">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.title}
                          className="h-32 w-24 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="h-32 w-24 rounded-xl bg-slate-800" />
                      )}

                      <div className="flex-1">
                        <h3 className="text-xl font-semibold">{item.title}</h3>
                        <p className="mt-1 text-sm text-slate-400">
                          Score: {item.score} • Similarity: {item.similarity_percent}%
                        </p>

                        <div className="mt-3">
                          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${getBarColor(
                                item.similarity_percent
                              )}`}
                              style={{ width: `${item.similarity_percent}%` }}
                            />
                          </div>
                        </div>

                        <div className="mt-4">
                          <p className="mb-2 text-sm font-medium text-slate-300">
                            Why it matched:
                          </p>
                          <ul className="space-y-1 text-sm text-slate-200">
                            {item.reasons.map((reason, idx) => (
                              <li key={idx} className="flex gap-2">
                                <span className="text-blue-400">•</span>
                                <span>{reason}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950 px-6 py-12 text-center text-slate-400">
                Select an anime, describe what you liked, and the recommendations
                will appear here.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}