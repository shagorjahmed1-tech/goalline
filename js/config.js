/* GoalLine — configuration.
   ★ THE ONLY PLACE A KEY OR TOKEN GOES ★
   provider: "sample" | "football-data" | "api-football"
   - "sample" (default): bundled sample data, no network calls.
   - "football-data": the football-data.org v4 FREE feed — register free
     at football-data.org and paste the token in fdToken below. Real
     current-season scores for the big competitions, but DELAYED, with
     NO lineups, and NO Saudi Pro League / MLS / Europa League / FA Cup
     (not in their free plan — the site says so honestly on those pages
     instead of dressing sample data up as live).
   - "api-football": API-Football (API-Sports) — paste apiKey below.
     NOTE (see API-RESEARCH.md): its FREE plan can only access PAST
     seasons, so a free key still cannot show tonight's matches — the
     current season unlocks on the Pro plan.
   If provider stays "sample" but a token/key is pasted, the adapter
   selects the matching live provider automatically. Nothing here is
   bought or signed up for by the site. */
window.GL_CONFIG = {
  provider: "sample", // "sample" | "football-data" | "api-football"
  fdToken: "", // ← paste your football-data.org token between the quotes
  fdBase: "https://api.football-data.org/v4",
  apiKey: "", // ← paste your API-Football (API-Sports) key between the quotes
  apiBase: "https://v3.football.api-sports.io",
  keyHeader: "x-apisports-key", // direct API-Sports access; RapidAPI keys use "x-rapidapi-key" + the RapidAPI host instead
  season: 2025, // API-Football season year (2025 = the 2025-26 season for most leagues)
  refreshSeconds: 120,
  // Optional: a CORS-enabled RSS/Atom news feed URL. Empty = News shows its placeholder state.
  newsFeedUrl: ""
};
