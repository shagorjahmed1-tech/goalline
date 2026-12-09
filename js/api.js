/* GoalLine — single data-adapter layer.
   Every view calls these functions and gets the internal model back,
   regardless of backend:
     - SAMPLE backend (default): bundled js/sample-data.js holding
       real-shaped API-Football response bodies. The sample router below
       answers the same endpoint paths from those bodies, so the mapping
       code is identical in both modes.
     - API-FOOTBALL backend: v3.football.api-sports.io when the
       provider is "api-football" (key sent as a header — see config.js).
       The mapping is written against the documented v3 response shapes
       (API-RESEARCH.md) and is exercised end-to-end by the sample
       backend + tools/, but it has NOT been called against the live API
       (no key exists yet) — flagged honestly in BUILD-NOTES.
     - FOOTBALL-DATA backend: api.football-data.org/v4 when the provider
       is "football-data" (token sent as the X-Auth-Token header). Its
       responses are TRANSLATED into API-Football-shaped bodies by the
       fd* functions below, so the same mapping code runs in all three
       modes. Free-plan reality (API-RESEARCH.md): current season, but
       scores are DELAYED, there are NO lineups, and Saudi Pro League /
       MLS / Europa League / FA Cup are not covered — those league pages
       show an honest "not covered" state in this mode, never sample
       data dressed as live.

   QUOTA DISCIPLINE (ScoreLine v2 lessons, from day one): the paid key's
   quota is shared by every visitor, so EVERY response goes through a
   two-tier cache (in-memory + localStorage) and is only refetched when
   stale: live board & match detail 2 min, fixtures lists 30 min,
   standings & top scorers 30 min. The board is ONE fixtures?live=all
   call — never per-match polling; detail endpoints are fetched only
   when a match is opened. When a refetch fails (quota, outage) the
   last cached body is served instead and Api.takeStaleFlag() reports
   it, so the UI can say so honestly. The manual Refresh button clears
   the cache first. Expected hit costs are documented in BUILD-NOTES. */
(function () {
  "use strict";
  var cfg = window.GL_CONFIG || {};
  /* Provider selection: an explicit "api-football"/"football-data" in
     config wins; "sample" (or no provider) falls through to whichever
     credential is present, so pasting a token alone flips the site. */
  var PROVIDER = (function () {
    var p = String(cfg.provider || "").toLowerCase();
    if (p === "api-football" || p === "football-data") return p;
    if (cfg.apiKey && String(cfg.apiKey).trim()) return "api-football";
    if (cfg.fdToken && String(cfg.fdToken).trim()) return "football-data";
    return "sample";
  })();
  var LIVE = PROVIDER !== "sample";
  var SEASON = cfg.season || 2025;

  function sample() { return window.GL_SAMPLE; }

  /* The curated competition catalogue (owner's major-only rule). This is
     product configuration, not API data: in live mode the league ids are
     passed straight to the endpoints, so the catalogue costs 0 hits. */
  /* `fd` is the competition's football-data.org v4 code, or null when
     that provider does not carry the competition at all (its free plan
     has no Europa League, FA Cup, Saudi Pro League or MLS). */
  var LEAGUES = [
    { id: 39, name: "Premier League", country: "England", colour: "#3D195B", fd: "PL" },
    { id: 140, name: "La Liga", country: "Spain", colour: "#EE8707", fd: "PD" },
    { id: 78, name: "Bundesliga", country: "Germany", colour: "#D20515", fd: "BL1" },
    { id: 135, name: "Serie A", country: "Italy", colour: "#024494", fd: "SA" },
    { id: 61, name: "Ligue 1", country: "France", colour: "#091C3E", fd: "FL1" },
    { id: 2, name: "Champions League", country: "World", colour: "#0E1E5B", fd: "CL" },
    { id: 3, name: "Europa League", country: "World", colour: "#F54B00", fd: null },
    { id: 45, name: "FA Cup", country: "England", colour: "#A6093D", fd: null },
    { id: 1, name: "World Cup", country: "World", colour: "#7A5C00", fd: "WC" },
    { id: 307, name: "Saudi Pro League", country: "Saudi Arabia", colour: "#006838", fd: null },
    { id: 253, name: "MLS", country: "USA", colour: "#00235D", fd: null }
  ];
  /* The remaining competitions on football-data.org's free plan. They
     exist ONLY in football-data mode (their ids are site-side, not
     API-Football ids, and they never appear in sample/api-football
     mode, where those ids would mean nothing). */
  var FD_EXTRA = [
    { id: 9201, name: "Championship", country: "England", colour: "#8A6D1F", fd: "ELC" },
    { id: 9202, name: "Eredivisie", country: "Netherlands", colour: "#E8710A", fd: "DED" },
    { id: 9203, name: "Primeira Liga", country: "Portugal", colour: "#1D8348", fd: "PPL" },
    { id: 9204, name: "Série A", country: "Brazil", colour: "#8A7D1B", fd: "BSA" },
    { id: 9205, name: "European Championship", country: "Europe", colour: "#2E5A88", fd: "EC" }
  ];
  var ALL_LEAGUES = LEAGUES.concat(FD_EXTRA);
  function leagueLogo(id) { return "https://media.api-sports.io/football/leagues/" + id + ".png"; }
  LEAGUES.forEach(function (l) { l.logo = leagueLogo(l.id); });
  FD_EXTRA.forEach(function (l) { l.logo = ""; });
  function leagueById(id) { return ALL_LEAGUES.filter(function (l) { return l.id === Number(id); })[0] || null; }
  function leagueByFdCode(code) { return ALL_LEAGUES.filter(function (l) { return l.fd === code; })[0] || null; }
  function publicLeagues() { return PROVIDER === "football-data" ? ALL_LEAGUES.slice() : LEAGUES.slice(); }
  /* In football-data mode a competition is covered only if the provider
     carries it (fd code present). Other modes cover the catalogue. */
  function leagueCovered(id) {
    var lg = leagueById(id);
    if (!lg) return false;
    if (PROVIDER === "football-data") return !!lg.fd;
    return LEAGUES.indexOf(lg) >= 0;
  }

  /* ---------------- response cache ---------------- */
  var LS_PREFIX = "glcache:";
  var memCache = {}, inflight = {};
  var staleServed = false, lastDataMs = 0;

  function lsRead(k) {
    try { var v = localStorage.getItem(LS_PREFIX + k); return v ? JSON.parse(v) : null; }
    catch (e) { return null; }
  }
  function lsWrite(k, ent) {
    try { localStorage.setItem(LS_PREFIX + k, JSON.stringify(ent)); } catch (e) { /* storage full/blocked: memory tier still works */ }
  }
  function lsClear() {
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(LS_PREFIX) === 0) keys.push(k); }
      keys.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { /* ignore */ }
  }
  function ttlFor(path) {
    if (path.indexOf("/standings") === 0 || path.indexOf("/players/topscorers") === 0) return 30 * 60 * 1000;
    if (path.indexOf("/fixtures?") === 0 && (path.indexOf("date=") >= 0 || path.indexOf("league=") >= 0)) return 30 * 60 * 1000;
    return 2 * 60 * 1000; /* fixtures?live=all, fixtures?id=, lineups, events, statistics */
  }
  function noteData(t) { if (t > lastDataMs) lastDataMs = t; }

  /* ---------------- backends ---------------- */
  function liveFetchJson(path) {
    var headers = {};
    headers[cfg.keyHeader || "x-apisports-key"] = cfg.apiKey;
    return fetch(cfg.apiBase + path, { headers: headers }).then(function (r) {
      if (!r.ok) throw new Error("API " + r.status);
      return r.json();
    }).then(function (j) {
      var errs = j && j.errors;
      var hasErr = errs && ((Array.isArray(errs) && errs.length) || (typeof errs === "object" && Object.keys(errs).length));
      if (!j || hasErr || !Array.isArray(j.response)) throw new Error("API error" + (hasErr ? ": " + JSON.stringify(errs).slice(0, 120) : ""));
      return j;
    });
  }

  /* Sample router: answers endpoint paths from the bundled real-shaped
     bodies. Returns a Promise of the full response envelope, exactly
     like the live backend, so mapping below never knows the difference. */
  function sampleFetchJson(path) {
    var s = sample();
    var q = {};
    path.split("?")[1] && path.split("?")[1].split("&").forEach(function (kv) {
      var p = kv.split("="); q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || "");
    });
    var base = path.split("?")[0];
    function envOf(list) { return { get: "", parameters: q, errors: [], results: list.length, paging: { current: 1, total: 1 }, response: list }; }
    function byDate(f, dstr) { return f.fixture.date.slice(0, 10) === dstr; }
    if (base === "/fixtures") {
      var pool = s.fixtures.slice();
      if (q.live === "all") return Promise.resolve(envOf(pool.filter(function (f) { return LIVE_STATES[f.fixture.status.short] === "live"; })));
      if (q.id) return Promise.resolve(envOf(pool.filter(function (f) { return String(f.fixture.id) === String(q.id); })));
      if (q.date) return Promise.resolve(envOf(pool.filter(function (f) { return byDate(f, q.date); })));
      if (q.league) {
        var inLeague = pool.filter(function (f) { return f.league.id === Number(q.league); });
        if (q.last) return Promise.resolve(envOf(inLeague.filter(function (f) { return LIVE_STATES[f.fixture.status.short] === "finished"; })
          .sort(function (a, b) { return b.fixture.timestamp - a.fixture.timestamp; }).slice(0, Number(q.last))));
        if (q.next) return Promise.resolve(envOf(inLeague.filter(function (f) { return LIVE_STATES[f.fixture.status.short] === "upcoming"; })
          .sort(function (a, b) { return a.fixture.timestamp - b.fixture.timestamp; }).slice(0, Number(q.next))));
        return Promise.resolve(envOf(inLeague));
      }
      return Promise.resolve(envOf(pool));
    }
    if (base === "/fixtures/lineups") return Promise.resolve(s.lineups[q.fixture] || envOf([]));
    if (base === "/fixtures/events") return Promise.resolve(s.events[q.fixture] || envOf([]));
    if (base === "/fixtures/statistics") return Promise.resolve(s.statistics[q.fixture] || envOf([]));
    if (base === "/standings") return Promise.resolve(s.standings[q.league] || envOf([]));
    if (base === "/players/topscorers") return Promise.resolve(s.topscorers[q.league] || envOf([]));
    return Promise.reject(new Error("sample router: unhandled path " + path));
  }

  /* ---------------- football-data.org v4 backend ----------------
     Answers the adapter's internal endpoint paths from the v4 API and
     TRANSLATES every response into the API-Football body shapes the
     mapping code below already consumes. Rate limit on the free plan
     is 10 requests/minute: the board is ONE /matches call (status
     filter server-side), fixtures-by-date is ONE call, a league page
     is standings + scorers + last + next, a match detail is the match
     object twice at most (fixture + events read the same resource) —
     and lineups/statistics are answered locally with empty bodies
     because the free plan does not have them (0 network calls). */
  function fdEnvOf(list) { return { get: "", parameters: {}, errors: [], results: list.length, paging: { current: 1, total: 1 }, response: list }; }
  function fdParseQuery(path) {
    var q = {};
    (path.split("?")[1] || "").split("&").forEach(function (kv) {
      if (!kv) return;
      var p = kv.split("="); q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || "");
    });
    return q;
  }
  function fdGet(rawPath) {
    return fetch((cfg.fdBase || "https://api.football-data.org/v4") + rawPath, {
      headers: { "X-Auth-Token": cfg.fdToken }
    }).then(function (r) {
      if (!r.ok) throw new Error("football-data API " + r.status);
      return r.json();
    });
  }
  function fdStatusFor(m) {
    var el = null;
    if (m.minute != null && m.minute !== "") { var n = parseInt(m.minute, 10); if (!isNaN(n)) el = n; }
    switch (m.status) {
      case "IN_PLAY": return { short: el != null && el > 45 ? "2H" : "1H", long: el != null && el > 45 ? "Second Half" : "First Half", elapsed: el };
      case "PAUSED": return { short: "HT", long: "Halftime", elapsed: el };
      case "FINISHED": return { short: "FT", long: "Match Finished", elapsed: el };
      case "POSTPONED": return { short: "PST", long: "Match Postponed", elapsed: null };
      case "SUSPENDED": return { short: "SUSP", long: "Match Suspended", elapsed: el };
      case "CANCELLED": return { short: "CANC", long: "Match Cancelled", elapsed: null };
      case "AWARDED": return { short: "FT", long: "Match Finished", elapsed: el };
      default: return { short: "NS", long: "Not Started", elapsed: null }; /* SCHEDULED / TIMED */
    }
  }
  function fdRound(m) {
    if (m.matchday != null) return (m.stage === "REGULAR_SEASON" ? "Regular Season - " : "Matchday ") + m.matchday;
    return m.stage ? String(m.stage).replace(/_/g, " ") : "";
  }
  function fdTeam(t, winner) {
    return { id: t.id, name: t.name, logo: t.crest || "", winner: winner == null ? null : winner };
  }
  /* v4 Match -> API-Football fixture shape. The competition is mapped
     to the SITE's league id (via its code), so grouping, favourites
     and league pages all key off the catalogue, not v4's numeric ids.
     v4 matches carry no venue — left empty, the UI shows "—". */
  function fdMatch(m) {
    var comp = m.competition || {};
    var lg = leagueByFdCode(comp.code) || { id: 9999, name: comp.name || "", country: "", logo: comp.emblem || "", colour: "#33506E" };
    var sc = m.score || {}, ft = sc.fullTime || {}, ht = sc.halfTime || {}, pens = sc.penalties || {};
    var st = fdStatusFor(m);
    var ref = (m.referees && m.referees[0] && m.referees[0].name) || null;
    return {
      fixture: {
        id: m.id, referee: ref, timezone: "UTC", date: m.utcDate,
        timestamp: Math.floor(Date.parse(m.utcDate) / 1000),
        periods: { first: null, second: null },
        venue: { id: null, name: "", city: "" },
        status: { long: st.long, short: st.short, elapsed: st.elapsed }
      },
      league: { id: lg.id, name: comp.name || lg.name, country: lg.country || "", logo: lg.logo || comp.emblem || "", flag: null, season: SEASON, round: fdRound(m) },
      teams: {
        home: fdTeam(m.homeTeam, sc.winner ? sc.winner === "HOME_TEAM" : null),
        away: fdTeam(m.awayTeam, sc.winner ? sc.winner === "AWAY_TEAM" : null)
      },
      goals: { home: ft.home == null ? null : ft.home, away: ft.away == null ? null : ft.away },
      score: {
        halftime: { home: ht.home == null ? null : ht.home, away: ht.away == null ? null : ht.away },
        fulltime: { home: ft.home == null ? null : ft.home, away: ft.away == null ? null : ft.away },
        extratime: { home: null, away: null },
        penalty: { home: pens.home == null ? null : pens.home, away: pens.away == null ? null : pens.away }
      }
    };
  }
  /* v4 Match detail -> API-Football events shape, from the goals /
     bookings / substitutions arrays the match object itself carries. */
  function fdEvents(m) {
    var out = [];
    (m.goals || []).forEach(function (g) {
      out.push({
        time: { elapsed: g.minute, extra: g.injuryTime == null ? null : g.injuryTime },
        team: { id: g.team.id, name: g.team.name },
        player: g.scorer ? { id: g.scorer.id, name: g.scorer.name } : { id: null, name: "" },
        assist: g.assist ? { id: g.assist.id, name: g.assist.name } : { id: null, name: null },
        type: "Goal",
        detail: g.type === "PENALTY" ? "Penalty" : g.type === "OWN" ? "Own Goal" : "Normal Goal",
        comments: null
      });
    });
    (m.bookings || []).forEach(function (b) {
      out.push({
        time: { elapsed: b.minute, extra: null },
        team: { id: b.team.id, name: b.team.name },
        player: b.player ? { id: b.player.id, name: b.player.name } : { id: null, name: "" },
        assist: { id: null, name: null },
        type: "Card",
        detail: b.card === "RED" ? "Red Card" : b.card === "YELLOW_RED" ? "Second Yellow card" : "Yellow Card",
        comments: null
      });
    });
    (m.substitutions || []).forEach(function (s) {
      out.push({
        time: { elapsed: s.minute, extra: null },
        team: { id: s.team.id, name: s.team.name },
        player: s.playerOut ? { id: s.playerOut.id, name: s.playerOut.name } : { id: null, name: "" },
        assist: s.playerIn ? { id: s.playerIn.id, name: s.playerIn.name } : { id: null, name: null },
        type: "subst", detail: "Substitution", comments: null
      });
    });
    return out.sort(function (a, b) { return a.time.elapsed - b.time.elapsed; });
  }
  /* v4 standings -> API-Football standings body. Only TOTAL tables are
     league tables (HOME/AWAY splits are dropped); v4's comma-joined
     form string ("W,W,D") becomes the AF layout ("WWD"); v4 rows carry
     no zone descriptions, so description stays null and no legend is
     invented. */
  function fdStandingsBody(j, lg) {
    var groups = (j.standings || []).filter(function (s) { return s.type === "TOTAL"; }).map(function (s) {
      return (s.table || []).map(function (r) {
        return {
          rank: r.position, team: { id: r.team.id, name: r.team.name, logo: r.team.crest || "" },
          points: r.points, goalsDiff: r.goalDifference, group: s.group || "",
          form: (r.form || "").replace(/,/g, ""), description: null,
          all: { played: r.playedGames, win: r.won, draw: r.draw, lose: r.lost, goals: { for: r.goalsFor, against: r.goalsAgainst } },
          home: { played: 0, win: 0, draw: 0, lose: 0, goals: { for: 0, against: 0 } },
          away: { played: 0, win: 0, draw: 0, lose: 0, goals: { for: 0, against: 0 } }
        };
      });
    }).filter(function (rows) { return rows.length; });
    return [{ league: { id: lg.id, name: (j.competition && j.competition.name) || lg.name, standings: groups } }];
  }
  function fdScorersList(j) {
    return (j.scorers || []).map(function (s) {
      return {
        player: { id: s.player.id, name: s.player.name, photo: "" },
        statistics: [{
          team: { id: s.team.id, name: s.team.name, logo: s.team.crest || "" },
          goals: { total: s.goals || 0, assists: s.assists == null ? 0 : s.assists },
          games: { appearences: s.playedMatches == null ? null : s.playedMatches }
        }]
      };
    });
  }
  function fdFetchJson(path) {
    var base = path.split("?")[0];
    var q = fdParseQuery(path);
    if (base === "/fixtures") {
      if (q.live === "all") {
        /* ONE call for the whole board — never per league. */
        return fdGet("/matches?status=IN_PLAY,PAUSED").then(function (j) { return fdEnvOf((j.matches || []).map(fdMatch)); });
      }
      if (q.id) return fdGet("/matches/" + encodeURIComponent(q.id)).then(function (m) { return fdEnvOf([fdMatch(m)]); });
      if (q.date) {
        return fdGet("/matches?dateFrom=" + encodeURIComponent(q.date) + "&dateTo=" + encodeURIComponent(q.date))
          .then(function (j) { return fdEnvOf((j.matches || []).map(fdMatch)); });
      }
      if (q.league) {
        var lg = leagueById(Number(q.league));
        if (!lg || !lg.fd) return Promise.resolve(fdEnvOf([])); /* not covered by this provider: no call, no data */
        var compPath = "/competitions/" + lg.fd + "/matches";
        if (q.last) return fdGet(compPath + "?status=FINISHED").then(function (j) {
          return fdEnvOf((j.matches || []).map(fdMatch).sort(function (a, b) { return b.fixture.timestamp - a.fixture.timestamp; }).slice(0, Number(q.last)));
        });
        if (q.next) return fdGet(compPath + "?status=SCHEDULED,TIMED").then(function (j) {
          return fdEnvOf((j.matches || []).map(fdMatch).sort(function (a, b) { return a.fixture.timestamp - b.fixture.timestamp; }).slice(0, Number(q.next)));
        });
        return fdGet(compPath).then(function (j) { return fdEnvOf((j.matches || []).map(fdMatch)); });
      }
      return Promise.resolve(fdEnvOf([]));
    }
    /* The free plan has no lineups and no statistics feed: answered
       locally (0 network calls) so the UI shows its honest states. */
    if (base === "/fixtures/lineups") return Promise.resolve(fdEnvOf([]));
    if (base === "/fixtures/statistics") return Promise.resolve(fdEnvOf([]));
    if (base === "/fixtures/events") {
      return fdGet("/matches/" + encodeURIComponent(q.fixture)).then(function (m) { return fdEnvOf(fdEvents(m)); });
    }
    if (base === "/standings") {
      var slg = leagueById(Number(q.league));
      if (!slg || !slg.fd) return Promise.resolve(fdEnvOf([]));
      return fdGet("/competitions/" + slg.fd + "/standings").then(function (j) { return fdEnvOf(fdStandingsBody(j, slg)); });
    }
    if (base === "/players/topscorers") {
      var tlg = leagueById(Number(q.league));
      if (!tlg || !tlg.fd) return Promise.resolve(fdEnvOf([]));
      return fdGet("/competitions/" + tlg.fd + "/scorers").then(function (j) { return fdEnvOf(fdScorersList(j)); });
    }
    return Promise.reject(new Error("football-data backend: unhandled path " + path));
  }

  function fetchJson(path) {
    if (PROVIDER === "football-data") return fdFetchJson(path);
    return LIVE ? liveFetchJson(path) : sampleFetchJson(path);
  }

  /* Cached GET of a full response body. Fresh cache → zero hits.
     Stale cache + failed refetch → stale body served, flag set.
     No cache + failed fetch → rejects (the UI's failure state). */
  function cachedJson(path) {
    /* Cache keys are namespaced per provider: flipping providers must
       never serve another backend's cached bodies (above all, sample
       bodies must never leak into a live mode). */
    var ck = PROVIDER + "|" + path;
    var ent = memCache[ck] || lsRead(ck);
    if (ent && typeof ent.t === "number" && ent.body) memCache[ck] = ent; else ent = null;
    if (ent && Date.now() - ent.t < ttlFor(path)) { noteData(ent.t); return Promise.resolve(ent.body); }
    if (inflight[ck]) return inflight[ck];
    var p = fetchJson(path).then(function (body) {
      var e = { t: Date.now(), body: body };
      memCache[ck] = e; lsWrite(ck, e); noteData(e.t);
      delete inflight[ck];
      return body;
    }).catch(function (err) {
      delete inflight[ck];
      if (ent) { staleServed = true; noteData(ent.t); return ent.body; }
      throw err;
    });
    inflight[ck] = p;
    return p;
  }
  function apiGet(path) { return cachedJson(path).then(function (j) { return j.response || []; }); }

  /* ---------------- mapping ---------------- */
  var LIVE_STATES = {
    "TBD": "upcoming", "NS": "upcoming",
    "1H": "live", "HT": "live", "2H": "live", "ET": "live", "BT": "live", "P": "live", "LIVE": "live",
    "SUSP": "live", "INT": "live",
    "FT": "finished", "AET": "finished", "PEN": "finished",
    "PST": "upcoming", "CANC": "upcoming", "ABD": "finished", "AWD": "finished", "WO": "finished"
  };
  function mapTeam(t, goals, colourSeed) {
    return { id: t.id, name: t.name, logo: t.logo || "", goals: goals == null ? null : goals, winner: t.winner == null ? null : t.winner, colour: colourSeed || "#33506E" };
  }
  function mapFixture(f) {
    var lg = leagueById(f.league.id) || { id: f.league.id, name: f.league.name, country: f.league.country, colour: "#33506E", logo: f.league.logo || "" };
    return {
      id: f.fixture.id, leagueId: f.league.id, leagueName: f.league.name, leagueLogo: f.league.logo || lg.logo || "",
      leagueColour: lg.colour, country: f.league.country || lg.country || "", round: f.league.round || "",
      dateISO: f.fixture.date, timestamp: f.fixture.timestamp,
      state: LIVE_STATES[f.fixture.status.short] || "upcoming",
      statusShort: f.fixture.status.short, statusLong: f.fixture.status.long || "",
      elapsed: f.fixture.status.elapsed == null ? null : f.fixture.status.elapsed,
      venue: (f.fixture.venue && f.fixture.venue.name) || "", city: (f.fixture.venue && f.fixture.venue.city) || "",
      referee: f.fixture.referee || "",
      home: mapTeam(f.teams.home, f.goals.home), away: mapTeam(f.teams.away, f.goals.away),
      ht: { home: f.score.halftime.home, away: f.score.halftime.away },
      ft: { home: f.score.fulltime.home, away: f.score.fulltime.away },
      pens: { home: f.score.penalty.home, away: f.score.penalty.away }
    };
  }
  function mapFixtures(list) { return (list || []).map(mapFixture); }
  function byTime(a, b) { return a.timestamp - b.timestamp; }

  function mapEvent(e) {
    return {
      elapsed: e.time.elapsed, extra: e.time.extra == null ? null : e.time.extra,
      teamId: e.team.id, teamName: e.team.name,
      player: e.player ? e.player.name : "", assist: e.assist ? e.assist.name : null,
      type: e.type, detail: e.detail || "", comments: e.comments || null
    };
  }
  function mapLineupSide(l) {
    function mp(p) { return { id: p.player.id, name: p.player.name, number: p.player.number, pos: p.player.pos, grid: p.player.grid || null }; }
    return {
      teamId: l.team.id, teamName: l.team.name, teamLogo: l.team.logo || "",
      formation: l.formation || "", coach: l.coach ? l.coach.name : "",
      startXI: (l.startXI || []).map(mp), substitutes: (l.substitutes || []).map(mp)
    };
  }
  function mapStandings(body) {
    if (!body || !body.length) return [];
    var groups = (body[0].league && body[0].league.standings) || [];
    return groups.map(function (rows) {
      return {
        name: (rows[0] && rows[0].group) || "",
        rows: rows.map(function (r) {
          return {
            rank: r.rank, teamId: r.team.id, team: r.team.name, logo: r.team.logo || "",
            points: r.points, played: r.all.played, win: r.all.win, draw: r.all.draw, lose: r.all.lose,
            gf: r.all.goals.for, ga: r.all.goals.against, gd: r.goalsDiff,
            form: r.form || "", description: r.description || ""
          };
        })
      };
    }).filter(function (g) { return g.rows.length; });
  }
  function mapScorers(list) {
    return (list || []).map(function (s) {
      var st = (s.statistics || [])[0] || {};
      return {
        player: s.player.name, photo: s.player.photo || "",
        teamId: st.team ? st.team.id : null, team: st.team ? st.team.name : "", teamLogo: st.team ? (st.team.logo || "") : "",
        goals: st.goals ? st.goals.total : 0, assists: st.goals && st.goals.assists != null ? st.goals.assists : 0,
        apps: st.games ? st.games.appearences : null
      };
    });
  }
  function todayStr(offsetDays) {
    var d = new Date(Date.now() + (offsetDays || 0) * 86400000);
    function p2(n) { return (n < 10 ? "0" : "") + n; }
    return d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate());
  }

  var Api = {
    isLive: function () { return LIVE; },
    provider: function () { return PROVIDER; },
    leagueCovered: leagueCovered,
    /* Quota-shield reporting for the UI (same contract as ScoreLine). */
    takeStaleFlag: function () { var s = staleServed; staleServed = false; return s; },
    dataTime: function () { return lastDataMs || null; },
    clearCache: function () { memCache = {}; inflight = {}; lsClear(); },
    getLeagues: function () { return Promise.resolve(publicLeagues()); },
    leagueById: leagueById,
    getLiveBoard: function () {
      /* The endpoint is asked for live matches only; the state filter is
         kept anyway so a stray not-started/finished row in the response
         can never leak onto the live board. */
      return apiGet("/fixtures?live=all").then(function (d) {
        return mapFixtures(d).filter(function (m) { return m.state === "live"; }).sort(byTime);
      });
    },
    getFixturesByDate: function (dateStr) {
      return apiGet("/fixtures?date=" + encodeURIComponent(dateStr)).then(function (d) { return mapFixtures(d).sort(byTime); });
    },
    /* Results = finished matches from the last `days` days (incl. today),
       newest first. One cached call per day. */
    getResults: function (days) {
      var calls = [];
      for (var i = 0; i < (days || 3); i++) calls.push(Api.getFixturesByDate(todayStr(-i)));
      return Promise.all(calls).then(function (lists) {
        var seen = {}, out = [];
        lists.forEach(function (list) {
          list.forEach(function (m) { if (m.state === "finished" && !seen[m.id]) { seen[m.id] = 1; out.push(m); } });
        });
        return out.sort(function (a, b) { return b.timestamp - a.timestamp; });
      });
    },
    getLeagueFixtures: function (leagueId) {
      var base = "/fixtures?league=" + encodeURIComponent(leagueId) + "&season=" + SEASON;
      return Promise.all([
        apiGet(base + "&last=10").then(mapFixtures).catch(function () { return []; }),
        apiGet(base + "&next=10").then(mapFixtures).catch(function () { return []; })
      ]).then(function (res) {
        return {
          results: res[0].filter(function (m) { return m.state === "finished"; }).sort(function (a, b) { return b.timestamp - a.timestamp; }),
          fixtures: res[1].filter(function (m) { return m.state === "upcoming"; }).sort(byTime)
        };
      });
    },
    getStandings: function (leagueId) {
      return apiGet("/standings?league=" + encodeURIComponent(leagueId) + "&season=" + SEASON)
        .then(mapStandings).catch(function () { return []; });
    },
    getTopScorers: function (leagueId) {
      return apiGet("/players/topscorers?league=" + encodeURIComponent(leagueId) + "&season=" + SEASON)
        .then(mapScorers).catch(function () { return []; });
    },
    /* Detail is fetched ONLY when a match is opened (3 calls: lineups,
       events, statistics — each cached 2 min). The base fixture comes
       from the board/lists when possible; fixtures?id= is the fallback. */
    getMatchDetail: function (id, baseMatch) {
      var baseP = baseMatch ? Promise.resolve(baseMatch)
        : apiGet("/fixtures?id=" + encodeURIComponent(id)).then(function (d) { return d.length ? mapFixture(d[0]) : null; });
      return baseP.then(function (base) {
        if (!base) return null;
        return Promise.all([
          apiGet("/fixtures/lineups?fixture=" + encodeURIComponent(id)).then(function (d) { return (d || []).map(mapLineupSide); }).catch(function () { return []; }),
          apiGet("/fixtures/events?fixture=" + encodeURIComponent(id)).then(function (d) { return (d || []).map(mapEvent); }).catch(function () { return []; }),
          apiGet("/fixtures/statistics?fixture=" + encodeURIComponent(id)).then(function (d) { return d || []; }).catch(function () { return []; })
        ]).then(function (res) {
          base.lineups = res[0]; base.events = res[1]; base.statistics = res[2];
          return base;
        });
      });
    },
    getNews: function () {
      if (!cfg.newsFeedUrl) return Promise.resolve({ items: LIVE ? [] : sample().news, placeholder: !LIVE });
      return fetch(cfg.newsFeedUrl).then(function (r) { return r.text(); }).then(function (xml) {
        var doc = new DOMParser().parseFromString(xml, "text/xml");
        var nodes = doc.querySelectorAll("item, entry"), items = [];
        nodes.forEach(function (n, i) {
          if (i >= 12) return;
          var linkEl = n.querySelector("link");
          items.push({
            title: (n.querySelector("title") || {}).textContent || "",
            source: "RSS",
            when: (n.querySelector("pubDate, published, updated") || {}).textContent || "",
            text: "",
            url: linkEl ? (linkEl.getAttribute("href") || linkEl.textContent || "") : ""
          });
        });
        return { items: items, placeholder: false };
      }).catch(function () { return { items: [], placeholder: true }; });
    }
  };

  window.GL_API = Api;
  window.GL_TODAY = todayStr;
})();
