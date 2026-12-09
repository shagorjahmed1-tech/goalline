/* GoalLine — configuration.
   ★ THE ONLY PLACE A KEY GOES ★
   Get a key at api-football.com (API-Sports), paste it here, and the site
   switches from sample data to the API-Football backend.
   NOTE (see API-RESEARCH.md): the FREE plan can only access PAST seasons,
   so a free key still cannot show tonight's matches — the current season
   unlocks on the Pro plan. The site is built and verified on sample data
   either way; nothing here is bought or signed up for by the site. */
window.GL_CONFIG = {
  apiKey: "", // ← paste your API-Football (API-Sports) key between the quotes
  apiBase: "https://v3.football.api-sports.io",
  keyHeader: "x-apisports-key", // direct API-Sports access; RapidAPI keys use "x-rapidapi-key" + the RapidAPI host instead
  season: 2025, // API-Football season year (2025 = the 2025-26 season for most leagues)
  refreshSeconds: 120,
  // Optional: a CORS-enabled RSS/Atom news feed URL. Empty = News shows its placeholder state.
  newsFeedUrl: ""
};
