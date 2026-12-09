/* GoalLine — bundled SAMPLE data (clearly labelled in the UI).
   The bodies below are REAL-SHAPED API-Football (API-Sports) v3 responses
   — same envelope and field layout as the documented /fixtures,
   /fixtures/lineups, /fixtures/events, /fixtures/statistics, /standings
   and /players/topscorers responses — so the adapter's mapping code runs
   identically in sample and live modes. Teams, scores, lineups and events
   are fixed model data (past-season flavour, matching the API free tier's
   past-season access); fixture DATES are generated relative to today at
   load time so every default view renders. Internal consistency (event
   goals = score, standings arithmetic, lineup grids vs formations) is
   verified by tools/check.js. */
(function () {
  "use strict";

  /* ---------- date helpers (UTC, relative to now) ---------- */
  var MIN = 60000, DAY = 86400000;
  function at(minutesFromNow) { return new Date(Date.now() + minutesFromNow * MIN).toISOString(); }
  function dayStart(dayOffset) { var d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.getTime() + dayOffset * DAY; }
  function atDay(dayOffset, hour, minute) { return new Date(dayStart(dayOffset) + hour * 3600000 + (minute || 0) * MIN).toISOString(); }
  function env(response) {
    return { get: "", parameters: {}, errors: [], results: response.length, paging: { current: 1, total: 1 }, response: response };
  }

  /* ---------- leagues & teams ---------- */
  function lgLogo(id) { return "https://media.api-sports.io/football/leagues/" + id + ".png"; }
  function tmLogo(id) { return id ? "https://media.api-sports.io/football/teams/" + id + ".png" : ""; }
  function T(id, name, short, colour, logoId) {
    return { id: id, name: name, short: short, colour: colour, logo: tmLogo(logoId == null ? id : logoId) };
  }
  var LG = {
    pl: { id: 39, name: "Premier League", country: "England" },
    laliga: { id: 140, name: "La Liga", country: "Spain" },
    bundes: { id: 78, name: "Bundesliga", country: "Germany" },
    seriea: { id: 135, name: "Serie A", country: "Italy" },
    ligue1: { id: 61, name: "Ligue 1", country: "France" },
    ucl: { id: 2, name: "Champions League", country: "World" },
    uel: { id: 3, name: "Europa League", country: "World" },
    facup: { id: 45, name: "FA Cup", country: "England" },
    wc: { id: 1, name: "World Cup", country: "World" },
    saudi: { id: 307, name: "Saudi Pro League", country: "Saudi Arabia" },
    mls: { id: 253, name: "MLS", country: "USA" }
  };
  var TM = {
    arsenal: T(42, "Arsenal", "ARS", "#EF0107"), chelsea: T(49, "Chelsea", "CHE", "#034694"),
    manCity: T(50, "Manchester City", "MCI", "#6CABDD"), newcastle: T(34, "Newcastle United", "NEW", "#3A3A3A"),
    liverpool: T(40, "Liverpool", "LIV", "#C8102E"), tottenham: T(47, "Tottenham Hotspur", "TOT", "#132257"),
    manUtd: T(33, "Manchester United", "MUN", "#DA291C"), fulham: T(36, "Fulham", "FUL", "#444444"),
    villa: T(66, "Aston Villa", "AVL", "#670E36"), brighton: T(51, "Brighton & Hove Albion", "BHA", "#0057B8"),
    forest: T(65, "Nottingham Forest", "NFO", "#DD0000"), bournemouth: T(35, "Bournemouth", "BOU", "#B50E12", 0),
    brentford: T(55, "Brentford", "BRE", "#E30613"), palace: T(52, "Crystal Palace", "CRY", "#1B458F"),
    everton: T(45, "Everton", "EVE", "#003399"), westHam: T(48, "West Ham United", "WHU", "#7A263A"),
    wolves: T(39, "Wolverhampton Wanderers", "WOL", "#FDB913", 0), leicester: T(46, "Leicester City", "LEI", "#003090"),
    ipswich: T(57, "Ipswich Town", "IPS", "#3A64A3", 0), southampton: T(41, "Southampton", "SOU", "#D71920"),
    realMadrid: T(541, "Real Madrid", "RMA", "#8A6D1F"), atletico: T(530, "Atlético Madrid", "ATM", "#CB3524"),
    barcelona: T(529, "FC Barcelona", "BAR", "#A50044"), sevilla: T(536, "Sevilla", "SEV", "#C4122E"),
    athletic: T(531, "Athletic Club", "ATH", "#EE2523"), villarreal: T(533, "Villarreal", "VIL", "#998A00"),
    betis: T(543, "Real Betis", "BET", "#00954C"), osasuna: T(727, "Osasuna", "OSA", "#AB1122", 0),
    sociedad: T(548, "Real Sociedad", "RSO", "#0067B1"), mallorca: T(798, "Mallorca", "MAL", "#E20613", 0),
    rayo: T(728, "Rayo Vallecano", "RAY", "#B5A642", 0), girona: T(547, "Girona", "GIR", "#CD2534"),
    celta: T(538, "Celta de Vigo", "CEL", "#8AC3EE", 0), sevillaDup: null,
    getafe: T(546, "Getafe", "GET", "#005999", 0), valencia: T(532, "Valencia", "VAL", "#B8860B"),
    espanyol: T(540, "Espanyol", "ESP", "#007FC8", 0), leganes: T(745, "Leganés", "LEG", "#2E5A88", 0),
    alaves: T(542, "Alavés", "ALA", "#005EB1", 0), lasPalmas: T(534, "Las Palmas", "LPA", "#C7A008", 0),
    valladolid: T(720, "Real Valladolid", "VLL", "#921B8C", 0),
    bayern: T(157, "Bayern München", "BAY", "#DC052D"), psg: T(85, "Paris Saint Germain", "PSG", "#004170"),
    dortmund: T(165, "Borussia Dortmund", "BVB", "#B79A00"), leipzig: T(173, "RB Leipzig", "RBL", "#DD0741", 0),
    leverkusen: T(168, "Bayer Leverkusen", "B04", "#E32221"), inter: T(505, "Inter", "INT", "#0068A8"),
    napoli: T(492, "Napoli", "NAP", "#12A0D7"), juventus: T(496, "Juventus", "JUV", "#555555"),
    milan: T(489, "AC Milan", "MIL", "#FB090B"), marseille: T(81, "Olympique Marseille", "OM", "#2FAEE0"),
    roma: T(497, "AS Roma", "ROM", "#8E1F2F"), porto: T(212, "FC Porto", "POR", "#003DA5"),
    argentina: T(26, "Argentina", "ARG", "#75AADB"), brazil: T(6, "Brazil", "BRA", "#009739"),
    nassr: T(9001, "Al-Nassr", "NSR", "#B8860B", 0), hilal: T(9002, "Al-Hilal", "HIL", "#0057A8", 0),
    ittihad: T(9003, "Al-Ittihad", "ITT", "#8A7500", 0), ahli: T(9004, "Al-Ahli", "AHL", "#006838", 0),
    qadsiah: T(9005, "Al-Qadsiah", "QAD", "#7A1F1F", 0), ettifaq: T(9006, "Al-Ettifaq", "ETT", "#007A3D", 0),
    shabab: T(9007, "Al-Shabab", "SHA", "#666666", 0), taawoun: T(9008, "Al-Taawoun", "TAA", "#C7A008", 0),
    khaleej: T(9009, "Al-Khaleej", "KHA", "#2E7D32", 0), fateh: T(9010, "Al-Fateh", "FAT", "#1F6FB2", 0),
    riyadh: T(9011, "Al-Riyadh", "RIY", "#B03030", 0), damac: T(9012, "Damac", "DAM", "#A83232", 0),
    fayha: T(9013, "Al-Fayha", "FAY", "#E07B00", 0), wehda: T(9014, "Al-Wehda", "WEH", "#C0392B", 0),
    kholood: T(9015, "Al-Kholood", "KHO", "#5B7C99", 0), okhdood: T(9016, "Al-Okhdood", "OKH", "#3E7CB1", 0),
    raed: T(9017, "Al-Raed", "RAE", "#C8102E", 0), orobah: T(9018, "Al-Orobah", "ORO", "#2F5233", 0),
    miami: T(9101, "Inter Miami", "MIA", "#E88BB0", 0), galaxy: T(9102, "LA Galaxy", "LAG", "#00245D", 0),
    lafc: T(9103, "Los Angeles FC", "LAFC", "#8C7348", 0), orlando: T(9104, "Orlando City SC", "ORL", "#61259E", 0),
    cincinnati: T(9105, "FC Cincinnati", "CIN", "#003087", 0), columbus: T(9106, "Columbus Crew", "CLB", "#B79A00", 0),
    charlotte: T(9107, "Charlotte FC", "CHA", "#0C2340", 0), nycfc: T(9108, "New York City FC", "NYC", "#041C2C", 0),
    nyrb: T(9109, "New York Red Bulls", "NYRB", "#D71A21", 0), montreal: T(9110, "CF Montréal", "MTL", "#003DA5", 0),
    atlanta: T(9111, "Atlanta United FC", "ATL", "#80000A", 0), dcunited: T(9112, "D.C. United", "DCU", "#333333", 0),
    philadelphia: T(9113, "Philadelphia Union", "PHI", "#041C2C", 0), toronto: T(9114, "Toronto FC", "TOR", "#AC162C", 0),
    nashville: T(9115, "Nashville SC", "NSH", "#ECE83A", 0), newEngland: T(9116, "New England Revolution", "NER", "#002B5C", 0),
    chicago: T(9117, "Chicago Fire", "CHI", "#AF2626", 0), saltLake: T(9118, "Real Salt Lake", "RSL", "#013A81", 0),
    seattle: T(9119, "Seattle Sounders", "SEA", "#5D9732", 0), houston: T(9120, "Houston Dynamo", "HOU", "#F68712", 0),
    minnesota: T(9121, "Minnesota United FC", "MIN", "#231F20", 0), vancouver: T(9122, "Vancouver Whitecaps", "VAN", "#00205E", 0),
    colorado: T(9123, "Colorado Rapids", "COL", "#862633", 0), portland: T(9124, "Portland Timbers", "POR", "#00482B", 0),
    austin: T(9125, "Austin FC", "AUS", "#00B140", 0), dallas: T(9126, "FC Dallas", "DAL", "#BF0D3E", 0),
    stlouis: T(9127, "St. Louis City", "STL", "#D0006F", 0), kansas: T(9128, "Sporting Kansas City", "SKC", "#93A8C9", 0),
    sanJose: T(9129, "San Jose Earthquakes", "SJ", "#0051BA", 0)
  };
  delete TM.sevillaDup;

  /* ---------- fixture builder (documented /fixtures shape) ---------- */
  function fx(o) {
    return {
      fixture: {
        id: o.id, referee: o.ref || null, timezone: "UTC", date: o.date,
        timestamp: Math.floor(new Date(o.date).getTime() / 1000),
        periods: { first: null, second: null },
        venue: { id: null, name: o.venue, city: o.city || "" },
        status: { long: o.long, short: o.st, elapsed: o.el == null ? null : o.el }
      },
      league: { id: o.lg.id, name: o.lg.name, country: o.lg.country, logo: lgLogo(o.lg.id), flag: null, season: 2024, round: o.round },
      teams: {
        home: { id: o.home.id, name: o.home.name, logo: o.home.logo, winner: o.hw == null ? null : o.hw },
        away: { id: o.away.id, name: o.away.name, logo: o.away.logo, winner: o.aw == null ? null : o.aw }
      },
      goals: { home: o.gh == null ? null : o.gh, away: o.ga == null ? null : o.ga },
      score: {
        halftime: { home: o.hth == null ? null : o.hth, away: o.hta == null ? null : o.hta },
        fulltime: { home: o.fth == null ? null : o.fth, away: o.fta == null ? null : o.fta },
        extratime: { home: null, away: null },
        penalty: { home: o.penh == null ? null : o.penh, away: o.pena == null ? null : o.pena }
      }
    };
  }

  var FIXTURES = [
    /* ---- LIVE ---- */
    fx({ id: 1300001, lg: LG.pl, round: "Regular Season - 25", date: at(-67), st: "2H", long: "Second Half", el: 67, venue: "Etihad Stadium", city: "Manchester", ref: "M. Oliver", home: TM.manCity, away: TM.newcastle, gh: 2, ga: 1, hth: 1, hta: 1 }),
    fx({ id: 1300002, lg: LG.ucl, round: "League Phase - 7", date: at(-31), st: "1H", long: "First Half", el: 31, venue: "Allianz Arena", city: "Munich", ref: "D. Orsato", home: TM.bayern, away: TM.psg, gh: 1, ga: 1, hth: null, hta: null }),
    fx({ id: 1300003, lg: LG.seriea, round: "Regular Season - 25", date: at(-12), st: "1H", long: "First Half", el: 12, venue: "Stadio Giuseppe Meazza", city: "Milano", ref: "M. Guida", home: TM.inter, away: TM.napoli, gh: 0, ga: 0, hth: null, hta: null }),
    /* ---- FINISHED ---- */
    fx({ id: 1300004, lg: LG.pl, round: "Regular Season - 25", date: atDay(0, 12, 30), st: "FT", long: "Match Finished", venue: "Emirates Stadium", city: "London", ref: "A. Taylor", home: TM.arsenal, away: TM.chelsea, gh: 2, ga: 0, hth: 1, hta: 0, fth: 2, fta: 0, hw: true, aw: false }),
    fx({ id: 1300006, lg: LG.mls, round: "Regular Season", date: atDay(0, 6, 0), st: "FT", long: "Match Finished", venue: "Chase Stadium", city: "Fort Lauderdale", ref: "I. Elfath", home: TM.miami, away: TM.galaxy, gh: 3, ga: 2, hth: 1, hta: 1, fth: 3, fta: 2, hw: true, aw: false }),
    fx({ id: 1300009, lg: LG.ligue1, round: "Regular Season - 21", date: atDay(0, 8, 45), st: "FT", long: "Match Finished", venue: "Parc des Princes", city: "Paris", ref: "C. Turpin", home: TM.psg, away: TM.marseille, gh: 3, ga: 0, hth: 2, hta: 0, fth: 3, fta: 0, hw: true, aw: false }),
    fx({ id: 1300005, lg: LG.saudi, round: "Regular Season - 20", date: atDay(-1, 17, 0), st: "FT", long: "Match Finished", venue: "Al-Awwal Park", city: "Riyadh", ref: "S. Vincic", home: TM.nassr, away: TM.hilal, gh: 3, ga: 1, hth: 1, hta: 0, fth: 3, fta: 1, hw: true, aw: false }),
    fx({ id: 1300007, lg: LG.laliga, round: "Regular Season - 24", date: atDay(-1, 20, 0), st: "FT", long: "Match Finished", venue: "Santiago Bernabéu", city: "Madrid", ref: "J. Manzano", home: TM.realMadrid, away: TM.atletico, gh: 2, ga: 1, hth: 1, hta: 0, fth: 2, fta: 1, hw: true, aw: false }),
    fx({ id: 1300008, lg: LG.bundes, round: "Regular Season - 21", date: atDay(-1, 17, 30), st: "FT", long: "Match Finished", venue: "Signal Iduna Park", city: "Dortmund", ref: "F. Zwayer", home: TM.dortmund, away: TM.leipzig, gh: 1, ga: 1, hth: 1, hta: 0, fth: 1, fta: 1, hw: null, aw: null }),
    /* ---- UPCOMING ---- */
    fx({ id: 1300010, lg: LG.pl, round: "Regular Season - 25", date: at(120), st: "NS", long: "Not Started", venue: "Anfield", city: "Liverpool", home: TM.liverpool, away: TM.tottenham, gh: null, ga: null }),
    fx({ id: 1300020, lg: LG.ucl, round: "League Phase - 7", date: atDay(1, 20, 0), st: "NS", long: "Not Started", venue: "Santiago Bernabéu", city: "Madrid", home: TM.realMadrid, away: TM.manCity, gh: null, ga: null }),
    fx({ id: 1300011, lg: LG.laliga, round: "Regular Season - 24", date: atDay(1, 18, 30), st: "NS", long: "Not Started", venue: "Estadi Olímpic Lluís Companys", city: "Barcelona", home: TM.barcelona, away: TM.sevilla, gh: null, ga: null }),
    fx({ id: 1300012, lg: LG.saudi, round: "Regular Season - 21", date: atDay(1, 17, 30), st: "NS", long: "Not Started", venue: "Alinma Bank Stadium", city: "Jeddah", home: TM.ittihad, away: TM.nassr, gh: null, ga: null }),
    fx({ id: 1300014, lg: LG.facup, round: "4th Round", date: atDay(1, 15, 0), st: "NS", long: "Not Started", venue: "Old Trafford", city: "Manchester", home: TM.manUtd, away: TM.fulham, gh: null, ga: null }),
    fx({ id: 1300019, lg: LG.pl, round: "Regular Season - 25", date: atDay(1, 16, 0), st: "NS", long: "Not Started", venue: "Villa Park", city: "Birmingham", home: TM.villa, away: TM.brighton, gh: null, ga: null }),
    fx({ id: 1300017, lg: LG.bundes, round: "Regular Season - 21", date: atDay(1, 19, 30), st: "NS", long: "Not Started", venue: "BayArena", city: "Leverkusen", home: TM.leverkusen, away: TM.bayern, gh: null, ga: null }),
    fx({ id: 1300013, lg: LG.mls, round: "Regular Season", date: atDay(2, 2, 30), st: "NS", long: "Not Started", venue: "BMO Stadium", city: "Los Angeles", home: TM.lafc, away: TM.miami, gh: null, ga: null }),
    fx({ id: 1300015, lg: LG.uel, round: "Knockout Round Play-offs", date: atDay(2, 18, 0), st: "NS", long: "Not Started", venue: "Stadio Olimpico", city: "Rome", home: TM.roma, away: TM.porto, gh: null, ga: null }),
    fx({ id: 1300016, lg: LG.wc, round: "Qualification - South America", date: atDay(2, 23, 0), st: "NS", long: "Not Started", venue: "Estadio Monumental", city: "Buenos Aires", home: TM.argentina, away: TM.brazil, gh: null, ga: null }),
    fx({ id: 1300018, lg: LG.seriea, round: "Regular Season - 25", date: atDay(2, 19, 45), st: "NS", long: "Not Started", venue: "Allianz Stadium", city: "Turin", home: TM.juventus, away: TM.milan, gh: null, ga: null })
  ];

  /* ---------- events / lineups / statistics builders ---------- */
  var _pid = 1000, _pids = {};
  function pidFor(name) { if (!_pids[name]) _pids[name] = ++_pid; return _pids[name]; }
  function ev(el, extra, team, player, assist, type, detail) {
    return {
      time: { elapsed: el, extra: extra || null },
      team: { id: team.id, name: team.name, logo: team.logo },
      player: { id: pidFor(player), name: player },
      assist: { id: assist ? pidFor(assist) : null, name: assist || null },
      type: type, detail: detail, comments: null
    };
  }
  function goal(el, team, scorer, assist) { return ev(el, null, team, scorer, assist, "Goal", "Normal Goal"); }
  function penGoal(el, team, scorer) { return ev(el, null, team, scorer, null, "Goal", "Penalty"); }
  function card(el, team, player, kind) { return ev(el, null, team, player, null, "Card", kind); }
  function sub(el, team, out, inn) { return ev(el, null, team, out, inn, "subst", "Substitution"); }
  function pl(name, num, pos, grid) { return { player: { id: pidFor(name), name: name, number: num, pos: pos, grid: grid || null } }; }
  function lu(team, formation, coach, xi, subs) {
    return {
      team: { id: team.id, name: team.name, logo: team.logo, colors: { player: { primary: "", number: "", border: "" }, goalkeeper: { primary: "", number: "", border: "" } } },
      coach: { id: 0, name: coach, photo: "" },
      formation: formation, startXI: xi, substitutes: subs
    };
  }
  function st(team, pairs) {
    return { team: { id: team.id, name: team.name, logo: team.logo }, statistics: pairs.map(function (p) { return { type: p[0], value: p[1] }; }) };
  }
  function statPair(h, a, hTeam, aTeam) {
    var order = ["Shots on Goal", "Shots off Goal", "Total Shots", "Blocked Shots", "Shots insidebox", "Shots outsidebox", "Fouls", "Corner Kicks", "Offsides", "Ball Possession", "Yellow Cards", "Red Cards", "Goalkeeper Saves", "Total passes", "Passes accurate", "Passes %", "expected_goals"];
    function side(vals) { return order.filter(function (k) { return vals[k] !== undefined; }).map(function (k) { return [k, vals[k]]; }); }
    return env([st(hTeam, side(h)), st(aTeam, side(a))]);
  }

  var EVENTS = {}, LINEUPS = {}, STATISTICS = {};

  /* ===== 1300001 — Man City 2–1 Newcastle (LIVE 2H 67') ===== */
  EVENTS[1300001] = env([
    goal(12, TM.manCity, "E. Haaland", "P. Foden"),
    goal(34, TM.newcastle, "A. Isak", "A. Gordon"),
    card(41, TM.newcastle, "B. Guimarães", "Yellow Card"),
    goal(58, TM.manCity, "P. Foden", "K. De Bruyne"),
    sub(60, TM.manCity, "J. Grealish", "J. Doku"),
    sub(63, TM.newcastle, "H. Barnes", "J. Murphy")
  ]);
  LINEUPS[1300001] = env([
    lu(TM.manCity, "4-3-3", "Pep Guardiola", [
      pl("Ederson", 31, "G", "1:1"), pl("J. Gvardiol", 24, "D", "2:1"), pl("R. Dias", 3, "D", "2:2"), pl("M. Akanji", 25, "D", "2:3"), pl("K. Walker", 2, "D", "2:4"),
      pl("M. Kovačić", 8, "M", "3:1"), pl("Rodri", 16, "M", "3:2"), pl("K. De Bruyne", 17, "M", "3:3"),
      pl("J. Grealish", 10, "F", "4:1"), pl("E. Haaland", 9, "F", "4:2"), pl("P. Foden", 47, "F", "4:3")
    ], [
      pl("S. Ortega", 18, "G"), pl("J. Stones", 5, "D"), pl("R. Lewis", 82, "D"), pl("İ. Gündoğan", 19, "M"),
      pl("Bernardo Silva", 20, "M"), pl("Savinho", 26, "F"), pl("J. Doku", 11, "F")
    ]),
    lu(TM.newcastle, "4-3-3", "Eddie Howe", [
      pl("N. Pope", 22, "G", "1:1"), pl("D. Burn", 33, "D", "2:1"), pl("S. Botman", 4, "D", "2:2"), pl("F. Schär", 5, "D", "2:3"), pl("K. Trippier", 2, "D", "2:4"),
      pl("S. Tonali", 8, "M", "3:1"), pl("B. Guimarães", 39, "M", "3:2"), pl("Joelinton", 7, "M", "3:3"),
      pl("H. Barnes", 11, "F", "4:1"), pl("A. Isak", 14, "F", "4:2"), pl("A. Gordon", 10, "F", "4:3")
    ], [
      pl("M. Dúbravka", 1, "G"), pl("L. Kelly", 25, "D"), pl("S. Longstaff", 36, "M"), pl("J. Willock", 28, "M"),
      pl("J. Murphy", 23, "F"), pl("C. Wilson", 9, "F"), pl("M. Almirón", 24, "F")
    ])
  ]);
  STATISTICS[1300001] = statPair(
    { "Shots on Goal": 6, "Shots off Goal": 5, "Total Shots": 14, "Blocked Shots": 3, "Shots insidebox": 10, "Shots outsidebox": 4, "Fouls": 9, "Corner Kicks": 7, "Offsides": 1, "Ball Possession": "63%", "Yellow Cards": 0, "Red Cards": 0, "Goalkeeper Saves": 2, "Total passes": 512, "Passes accurate": 451, "Passes %": "88%", "expected_goals": "2.14" },
    { "Shots on Goal": 3, "Shots off Goal": 3, "Total Shots": 8, "Blocked Shots": 2, "Shots insidebox": 5, "Shots outsidebox": 3, "Fouls": 11, "Corner Kicks": 3, "Offsides": 2, "Ball Possession": "37%", "Yellow Cards": 1, "Red Cards": 0, "Goalkeeper Saves": 4, "Total passes": 298, "Passes accurate": 235, "Passes %": "79%", "expected_goals": "1.02" },
    TM.manCity, TM.newcastle);

  /* ===== 1300002 — Bayern 1–1 PSG (LIVE 1H 31') ===== */
  EVENTS[1300002] = env([
    goal(9, TM.bayern, "H. Kane", "J. Musiala"),
    card(19, TM.bayern, "D. Upamecano", "Yellow Card"),
    goal(27, TM.psg, "O. Dembélé", "A. Hakimi")
  ]);
  LINEUPS[1300002] = env([
    lu(TM.bayern, "4-2-3-1", "Vincent Kompany", [
      pl("M. Neuer", 1, "G", "1:1"), pl("A. Davies", 19, "D", "2:1"), pl("Kim Min-Jae", 3, "D", "2:2"), pl("D. Upamecano", 2, "D", "2:3"), pl("J. Kimmich", 6, "D", "2:4"),
      pl("J. Palhinha", 16, "M", "3:1"), pl("L. Goretzka", 8, "M", "3:2"),
      pl("L. Sané", 10, "M", "4:1"), pl("J. Musiala", 42, "M", "4:2"), pl("M. Olise", 17, "M", "4:3"),
      pl("H. Kane", 9, "F", "5:1")
    ], [
      pl("J. Urbig", 40, "G"), pl("J. Stanišić", 44, "D"), pl("R. Guerreiro", 22, "D"), pl("A. Pavlović", 45, "M"),
      pl("K. Coman", 11, "F"), pl("S. Gnabry", 7, "F"), pl("T. Müller", 25, "F")
    ]),
    lu(TM.psg, "4-3-3", "Luis Enrique", [
      pl("G. Donnarumma", 99, "G", "1:1"), pl("N. Mendes", 25, "D", "2:1"), pl("W. Pacho", 51, "D", "2:2"), pl("Marquinhos", 5, "D", "2:3"), pl("A. Hakimi", 2, "D", "2:4"),
      pl("W. Zaïre-Emery", 33, "M", "3:1"), pl("Vitinha", 17, "M", "3:2"), pl("F. Ruiz", 8, "M", "3:3"),
      pl("B. Barcola", 29, "F", "4:1"), pl("K. Kvaratskhelia", 7, "F", "4:2"), pl("O. Dembélé", 10, "F", "4:3")
    ], [
      pl("M. Safonov", 39, "G"), pl("L. Beraldo", 35, "D"), pl("João Neves", 87, "M"), pl("D. Doué", 14, "M"),
      pl("G. Ramos", 9, "F"), pl("K. Lee", 19, "M"), pl("S. Mayulu", 24, "M")
    ])
  ]);
  STATISTICS[1300002] = statPair(
    { "Shots on Goal": 3, "Shots off Goal": 2, "Total Shots": 6, "Blocked Shots": 1, "Shots insidebox": 4, "Shots outsidebox": 2, "Fouls": 4, "Corner Kicks": 3, "Offsides": 1, "Ball Possession": "54%", "Yellow Cards": 1, "Red Cards": 0, "Goalkeeper Saves": 1, "Total passes": 289, "Passes accurate": 252, "Passes %": "87%", "expected_goals": "0.86" },
    { "Shots on Goal": 2, "Shots off Goal": 2, "Total Shots": 5, "Blocked Shots": 1, "Shots insidebox": 3, "Shots outsidebox": 2, "Fouls": 5, "Corner Kicks": 2, "Offsides": 0, "Ball Possession": "46%", "Yellow Cards": 0, "Red Cards": 0, "Goalkeeper Saves": 2, "Total passes": 244, "Passes accurate": 205, "Passes %": "84%", "expected_goals": "0.74" },
    TM.bayern, TM.psg);

  /* ===== 1300003 — Inter 0–0 Napoli (LIVE 1H 12') — lineups only ===== */
  EVENTS[1300003] = env([]);
  LINEUPS[1300003] = env([
    lu(TM.inter, "3-5-2", "Simone Inzaghi", [
      pl("Y. Sommer", 1, "G", "1:1"), pl("A. Bastoni", 95, "D", "2:1"), pl("F. Acerbi", 15, "D", "2:2"), pl("B. Pavard", 28, "D", "2:3"),
      pl("F. Dimarco", 32, "M", "3:1"), pl("H. Mkhitaryan", 22, "M", "3:2"), pl("H. Çalhanoğlu", 20, "M", "3:3"), pl("N. Barella", 23, "M", "3:4"), pl("D. Dumfries", 2, "M", "3:5"),
      pl("L. Martínez", 10, "F", "4:1"), pl("M. Thuram", 9, "F", "4:2")
    ], [
      pl("J. Martínez", 13, "G"), pl("Y. Bisseck", 31, "D"), pl("M. Darmian", 36, "D"), pl("D. Frattesi", 16, "M"),
      pl("P. Zieliński", 7, "M"), pl("J. Correa", 11, "F"), pl("M. Taremi", 99, "F")
    ]),
    lu(TM.napoli, "4-3-3", "Antonio Conte", [
      pl("A. Meret", 1, "G", "1:1"), pl("M. Olivera", 17, "D", "2:1"), pl("A. Buongiorno", 4, "D", "2:2"), pl("A. Rrahmani", 13, "D", "2:3"), pl("G. Di Lorenzo", 22, "D", "2:4"),
      pl("A. Anguissa", 99, "M", "3:1"), pl("S. Lobotka", 68, "M", "3:2"), pl("S. McTominay", 8, "M", "3:3"),
      pl("David Neres", 7, "F", "4:1"), pl("R. Lukaku", 11, "F", "4:2"), pl("M. Politano", 21, "F", "4:3")
    ], [
      pl("E. Caprile", 14, "G"), pl("Juan Jesus", 5, "D"), pl("B. Gilmour", 6, "M"), pl("G. Raspadori", 81, "F"),
      pl("G. Simeone", 18, "F"), pl("L. Spinazzola", 37, "D"), pl("C. Ngonge", 26, "F")
    ])
  ]);

  /* ===== 1300004 — Arsenal 2–0 Chelsea (FT) ===== */
  EVENTS[1300004] = env([
    goal(23, TM.arsenal, "B. Saka", "M. Ødegaard"),
    ev(45, 1, TM.chelsea, "M. Caicedo", null, "Card", "Yellow Card"),
    sub(57, TM.chelsea, "N. Madueke", "P. Neto"),
    goal(71, TM.arsenal, "K. Havertz", "B. Saka"),
    card(84, TM.arsenal, "W. Saliba", "Yellow Card")
  ]);
  LINEUPS[1300004] = env([
    lu(TM.arsenal, "4-3-3", "Mikel Arteta", [
      pl("D. Raya", 22, "G", "1:1"), pl("J. Timber", 12, "D", "2:1"), pl("Gabriel", 6, "D", "2:2"), pl("W. Saliba", 2, "D", "2:3"), pl("B. White", 4, "D", "2:4"),
      pl("D. Rice", 41, "M", "3:1"), pl("T. Partey", 5, "M", "3:2"), pl("M. Ødegaard", 8, "M", "3:3"),
      pl("G. Martinelli", 11, "F", "4:1"), pl("K. Havertz", 29, "F", "4:2"), pl("B. Saka", 7, "F", "4:3")
    ], [
      pl("Neto", 32, "G"), pl("J. Kiwior", 15, "D"), pl("M. Lewis-Skelly", 49, "D"), pl("Jorginho", 20, "M"),
      pl("M. Merino", 23, "M"), pl("L. Trossard", 19, "F"), pl("R. Sterling", 30, "F")
    ]),
    lu(TM.chelsea, "4-2-3-1", "Enzo Maresca", [
      pl("R. Sánchez", 1, "G", "1:1"), pl("M. Cucurella", 3, "D", "2:1"), pl("L. Colwill", 6, "D", "2:2"), pl("W. Fofana", 29, "D", "2:3"), pl("R. James", 24, "D", "2:4"),
      pl("E. Fernández", 8, "M", "3:1"), pl("M. Caicedo", 25, "M", "3:2"),
      pl("J. Sancho", 19, "M", "4:1"), pl("C. Palmer", 20, "M", "4:2"), pl("N. Madueke", 11, "M", "4:3"),
      pl("N. Jackson", 15, "F", "5:1")
    ], [
      pl("F. Jörgensen", 12, "G"), pl("T. Adarabioyo", 4, "D"), pl("M. Gusto", 27, "D"), pl("R. Lavia", 45, "M"),
      pl("P. Neto", 7, "F"), pl("João Félix", 14, "F"), pl("C. Nkunku", 18, "F")
    ])
  ]);
  STATISTICS[1300004] = statPair(
    { "Shots on Goal": 5, "Shots off Goal": 6, "Total Shots": 15, "Blocked Shots": 4, "Shots insidebox": 11, "Shots outsidebox": 4, "Fouls": 10, "Corner Kicks": 6, "Offsides": 2, "Ball Possession": "56%", "Yellow Cards": 1, "Red Cards": 0, "Goalkeeper Saves": 2, "Total passes": 540, "Passes accurate": 464, "Passes %": "86%", "expected_goals": "1.87" },
    { "Shots on Goal": 2, "Shots off Goal": 4, "Total Shots": 9, "Blocked Shots": 3, "Shots insidebox": 6, "Shots outsidebox": 3, "Fouls": 13, "Corner Kicks": 4, "Offsides": 1, "Ball Possession": "44%", "Yellow Cards": 1, "Red Cards": 0, "Goalkeeper Saves": 3, "Total passes": 430, "Passes accurate": 353, "Passes %": "82%", "expected_goals": "0.92" },
    TM.arsenal, TM.chelsea);

  /* ===== 1300005 — Al-Nassr 3–1 Al-Hilal (FT) ===== */
  EVENTS[1300005] = env([
    goal(23, TM.nassr, "C. Ronaldo", "S. Mané"),
    card(38, TM.hilal, "A. Al-Bulaihi", "Yellow Card"),
    goal(54, TM.hilal, "A. Mitrović", "S. Milinković-Savić"),
    penGoal(67, TM.nassr, "C. Ronaldo"),
    sub(75, TM.nassr, "Ângelo", "Talisca"),
    goal(81, TM.nassr, "Talisca", "C. Ronaldo"),
    card(88, TM.nassr, "Otávio", "Yellow Card")
  ]);
  LINEUPS[1300005] = env([
    lu(TM.nassr, "4-2-3-1", "Stefano Pioli", [
      pl("Bento", 24, "G", "1:1"), pl("N. Boushal", 12, "D", "2:1"), pl("A. Laporte", 27, "D", "2:2"), pl("M. Simakan", 3, "D", "2:3"), pl("S. Al-Ghannam", 2, "D", "2:4"),
      pl("A. Al-Khaibari", 17, "M", "3:1"), pl("M. Brozović", 11, "M", "3:2"),
      pl("S. Mané", 10, "M", "4:1"), pl("Otávio", 25, "M", "4:2"), pl("Ângelo", 20, "M", "4:3"),
      pl("C. Ronaldo", 7, "F", "5:1")
    ], [
      pl("R. Al-Najjar", 36, "G"), pl("A. Al-Amri", 78, "D"), pl("A. Yahya", 23, "M"), pl("A. Ghareeb", 29, "F"),
      pl("Talisca", 94, "F"), pl("J. Durán", 9, "F"), pl("Wesley", 80, "F")
    ]),
    lu(TM.hilal, "4-2-3-1", "Jorge Jesus", [
      pl("Y. Bono", 37, "G", "1:1"), pl("Renan Lodi", 6, "D", "2:1"), pl("A. Al-Bulaihi", 5, "D", "2:2"), pl("K. Koulibaly", 3, "D", "2:3"), pl("João Cancelo", 20, "D", "2:4"),
      pl("N. Al-Dawsari", 16, "M", "3:1"), pl("R. Neves", 8, "M", "3:2"),
      pl("Salem Al-Dawsari", 29, "M", "4:1"), pl("S. Milinković-Savić", 22, "M", "4:2"), pl("Malcom", 77, "M", "4:3"),
      pl("A. Mitrović", 9, "F", "5:1")
    ], [
      pl("M. Al-Owais", 21, "G"), pl("M. Al-Harbi", 24, "D"), pl("H. Tambakti", 87, "D"), pl("M. Kanno", 28, "M"),
      pl("Kaio César", 27, "F"), pl("Marcos Leonardo", 11, "F"), pl("A. Al-Hamdan", 99, "F")
    ])
  ]);
  STATISTICS[1300005] = statPair(
    { "Shots on Goal": 6, "Shots off Goal": 4, "Total Shots": 13, "Blocked Shots": 3, "Shots insidebox": 10, "Shots outsidebox": 3, "Fouls": 12, "Corner Kicks": 5, "Offsides": 3, "Ball Possession": "48%", "Yellow Cards": 1, "Red Cards": 0, "Goalkeeper Saves": 3, "Total passes": 402, "Passes accurate": 326, "Passes %": "81%", "expected_goals": "2.41" },
    { "Shots on Goal": 4, "Shots off Goal": 5, "Total Shots": 12, "Blocked Shots": 3, "Shots insidebox": 8, "Shots outsidebox": 4, "Fouls": 14, "Corner Kicks": 6, "Offsides": 1, "Ball Possession": "52%", "Yellow Cards": 1, "Red Cards": 0, "Goalkeeper Saves": 3, "Total passes": 455, "Passes accurate": 382, "Passes %": "84%", "expected_goals": "1.36" },
    TM.nassr, TM.hilal);

  /* ===== 1300006 — Inter Miami 3–2 LA Galaxy (FT) ===== */
  EVENTS[1300006] = env([
    goal(12, TM.miami, "L. Messi", "L. Suárez"),
    goal(40, TM.galaxy, "G. Pec", "R. Puig"),
    goal(55, TM.miami, "L. Suárez", "J. Alba"),
    card(63, TM.miami, "S. Busquets", "Yellow Card"),
    goal(78, TM.miami, "L. Messi", "J. Alba"),
    penGoal(88, TM.galaxy, "R. Puig")
  ]);
  LINEUPS[1300006] = env([
    lu(TM.miami, "4-3-3", "Gerardo Martino", [
      pl("D. Callender", 1, "G", "1:1"), pl("J. Alba", 18, "D", "2:1"), pl("H. Martínez", 14, "D", "2:2"), pl("T. Avilés", 6, "D", "2:3"), pl("M. Weigandt", 57, "D", "2:4"),
      pl("F. Redondo", 55, "M", "3:1"), pl("S. Busquets", 5, "M", "3:2"), pl("T. Segovia", 8, "M", "3:3"),
      pl("R. Taylor", 16, "F", "4:1"), pl("L. Suárez", 9, "F", "4:2"), pl("L. Messi", 10, "F", "4:3")
    ], [
      pl("O. Ustari", 19, "G"), pl("S. Kryvtsov", 27, "D"), pl("I. Fray", 17, "D"), pl("J. Gressel", 24, "M"),
      pl("B. Cremaschi", 30, "M"), pl("D. Ruiz", 41, "M"), pl("A. Afonso", 22, "F")
    ]),
    lu(TM.galaxy, "4-2-3-1", "Greg Vanney", [
      pl("J. McCarthy", 77, "G", "1:1"), pl("J. Aude", 3, "D", "2:1"), pl("E. Garcés", 25, "D", "2:2"), pl("M. Yoshida", 4, "D", "2:3"), pl("M. Yamane", 2, "D", "2:4"),
      pl("M. Delgado", 8, "M", "3:1"), pl("E. Cerrillo", 20, "M", "3:2"),
      pl("J. Paintsil", 28, "M", "4:1"), pl("R. Puig", 10, "M", "4:2"), pl("G. Pec", 11, "M", "4:3"),
      pl("D. Joveljić", 9, "F", "5:1")
    ], [
      pl("N. Mićović", 12, "G"), pl("J. Neal", 24, "D"), pl("I. Parente", 16, "M"), pl("M. Reus", 18, "M"),
      pl("D. Fagúndez", 7, "M"), pl("M. Berry", 27, "F"), pl("M. Cuevas", 19, "D")
    ])
  ]);
  STATISTICS[1300006] = statPair(
    { "Shots on Goal": 7, "Shots off Goal": 5, "Total Shots": 16, "Blocked Shots": 4, "Shots insidebox": 12, "Shots outsidebox": 4, "Fouls": 11, "Corner Kicks": 6, "Offsides": 2, "Ball Possession": "54%", "Yellow Cards": 1, "Red Cards": 0, "Goalkeeper Saves": 3, "Total passes": 488, "Passes accurate": 415, "Passes %": "85%", "expected_goals": "2.62" },
    { "Shots on Goal": 5, "Shots off Goal": 4, "Total Shots": 11, "Blocked Shots": 2, "Shots insidebox": 8, "Shots outsidebox": 3, "Fouls": 9, "Corner Kicks": 5, "Offsides": 3, "Ball Possession": "46%", "Yellow Cards": 0, "Red Cards": 0, "Goalkeeper Saves": 4, "Total passes": 410, "Passes accurate": 336, "Passes %": "82%", "expected_goals": "1.78" },
    TM.miami, TM.galaxy);

  /* ===== events-only matches ===== */
  EVENTS[1300007] = env([
    goal(29, TM.realMadrid, "K. Mbappé", "J. Bellingham"),
    card(52, TM.atletico, "J. Giménez", "Yellow Card"),
    goal(66, TM.atletico, "A. Sørloth", "A. Griezmann"),
    sub(79, TM.realMadrid, "Rodrygo", "B. Díaz"),
    ev(90, 2, TM.realMadrid, "J. Bellingham", "Vinícius Júnior", "Goal", "Normal Goal")
  ]);
  EVENTS[1300008] = env([
    goal(18, TM.dortmund, "S. Guirassy", null),
    goal(73, TM.leipzig, "B. Šeško", "X. Simons")
  ]);
  EVENTS[1300009] = env([
    goal(15, TM.psg, "O. Dembélé", null),
    goal(44, TM.psg, "B. Barcola", "N. Mendes"),
    goal(70, TM.psg, "K. Kvaratskhelia", "O. Dembélé")
  ]);

  /* ---------- standings builders (documented /standings shape) ---------- */
  function srow(rank, team, p, w, d, l, gf, ga, form, desc, group) {
    var hp = Math.ceil(p / 2), ap = p - hp;
    var hw = Math.ceil(w / 2), hd = Math.ceil(d / 2), hl = hp - hw - hd;
    var hgf = Math.ceil(gf / 2), hga = Math.floor(ga / 2);
    return {
      rank: rank, team: { id: team.id, name: team.name, logo: team.logo },
      points: 3 * w + d, goalsDiff: gf - ga, group: group || "", form: form,
      status: "same", description: desc || null, update: "2025-02-16T00:00:00+00:00",
      all: { played: p, win: w, draw: d, lose: l, goals: { for: gf, against: ga } },
      home: { played: hp, win: hw, draw: hd, lose: hl, goals: { for: hgf, against: hga } },
      away: { played: ap, win: w - hw, draw: d - hd, lose: l - hl, goals: { for: gf - hgf, against: ga - hga } }
    };
  }
  function standingsBody(lg, groups) {
    return env([{ league: { id: lg.id, name: lg.name, country: lg.country, logo: lgLogo(lg.id), flag: null, season: 2024, standings: groups } }]);
  }
  var UCL_D = "Promotion - Champions League", UEL_D = "Promotion - Europa League", REL_D = "Relegation";
  var STANDINGS = {};
  STANDINGS[39] = standingsBody(LG.pl, [[
    srow(1, TM.liverpool, 24, 17, 5, 2, 56, 22, "WWWDW", UCL_D), srow(2, TM.arsenal, 24, 14, 8, 2, 49, 22, "WDWWD", UCL_D),
    srow(3, TM.forest, 24, 14, 5, 5, 40, 27, "WLWWW", UCL_D), srow(4, TM.chelsea, 24, 12, 7, 5, 47, 31, "DWWLD", UCL_D),
    srow(5, TM.manCity, 24, 12, 5, 7, 48, 35, "WLWLW", UEL_D), srow(6, TM.newcastle, 24, 12, 5, 7, 42, 29, "WWLWD", null),
    srow(7, TM.bournemouth, 24, 11, 7, 6, 41, 28, "WDWWD", null), srow(8, TM.villa, 24, 10, 7, 7, 34, 37, "DLWWL", null),
    srow(9, TM.fulham, 24, 9, 9, 6, 36, 32, "WDLWD", null), srow(10, TM.brighton, 24, 8, 10, 6, 35, 38, "LDDWW", null),
    srow(11, TM.brentford, 24, 9, 4, 11, 42, 42, "LWLWL", null), srow(12, TM.palace, 24, 7, 9, 8, 28, 30, "DDWDL", null),
    srow(13, TM.manUtd, 24, 8, 5, 11, 28, 34, "LWLLW", null), srow(14, TM.tottenham, 24, 8, 3, 13, 48, 37, "WLLLL", null),
    srow(15, TM.everton, 24, 6, 9, 9, 23, 31, "DDDWD", null), srow(16, TM.westHam, 24, 7, 6, 11, 29, 46, "LLWDL", null),
    srow(17, TM.wolves, 24, 5, 4, 15, 34, 52, "LLWLL", null), srow(18, TM.ipswich, 24, 3, 8, 13, 22, 49, "DLDLL", "Relegation - Championship"),
    srow(19, TM.leicester, 24, 4, 5, 15, 25, 53, "LLDLL", "Relegation - Championship"), srow(20, TM.southampton, 24, 2, 3, 19, 18, 54, "LLLLL", "Relegation - Championship")
  ]]);
  STANDINGS[140] = standingsBody(LG.laliga, [[
    srow(1, TM.realMadrid, 24, 15, 5, 4, 50, 23, "WWDLW", UCL_D), srow(2, TM.atletico, 24, 14, 7, 3, 38, 16, "WDWWW", UCL_D),
    srow(3, TM.barcelona, 24, 15, 3, 6, 64, 25, "LWWWL", UCL_D), srow(4, TM.athletic, 24, 12, 8, 4, 36, 20, "DWWDW", UCL_D),
    srow(5, TM.villarreal, 24, 11, 7, 6, 44, 35, "WLWDW", UEL_D), srow(6, TM.osasuna, 24, 8, 9, 7, 28, 32, "DDWDL", null),
    srow(7, TM.betis, 24, 9, 5, 10, 30, 31, "WDLDW", null), srow(8, TM.rayo, 24, 8, 7, 9, 27, 25, "DLWWL", null),
    srow(9, TM.girona, 24, 9, 4, 11, 32, 35, "LWLLW", null), srow(10, TM.sociedad, 24, 9, 4, 11, 20, 23, "WLLDL", null),
    srow(11, TM.mallorca, 24, 8, 7, 9, 23, 30, "DLLDW", null), srow(12, TM.celta, 24, 8, 5, 11, 35, 39, "LWLWL", null),
    srow(13, TM.sevilla, 24, 7, 7, 10, 25, 34, "DLLWD", null), srow(14, TM.getafe, 24, 6, 9, 9, 18, 19, "DDDLW", null),
    srow(15, TM.valencia, 24, 5, 8, 11, 24, 38, "DLDLD", null), srow(16, TM.espanyol, 24, 6, 5, 13, 21, 35, "LLWDL", null),
    srow(17, TM.leganes, 24, 5, 8, 11, 19, 35, "DDLDL", null), srow(18, TM.lasPalmas, 24, 6, 4, 14, 29, 41, "LLWLL", "Relegation - La Liga 2"),
    srow(19, TM.alaves, 24, 5, 7, 12, 26, 38, "DLLDL", "Relegation - La Liga 2"), srow(20, TM.valladolid, 24, 4, 3, 17, 15, 48, "LLLLD", "Relegation - La Liga 2")
  ]]);
  STANDINGS[307] = standingsBody(LG.saudi, [[
    srow(1, TM.hilal, 20, 17, 2, 1, 55, 15, "WWWWW", "AFC Champions League Elite"), srow(2, TM.ittihad, 20, 16, 2, 2, 48, 18, "WWWLW", "AFC Champions League Elite"),
    srow(3, TM.nassr, 20, 13, 5, 2, 45, 20, "WDWWW", null), srow(4, TM.qadsiah, 20, 13, 4, 3, 32, 16, "WWDLW", null),
    srow(5, TM.ahli, 20, 12, 2, 6, 33, 20, "WLWWL", null), srow(6, TM.ettifaq, 20, 8, 4, 8, 26, 30, "DLWDL", null),
    srow(7, TM.shabab, 20, 8, 3, 9, 30, 28, "LWDWL", null), srow(8, TM.taawoun, 20, 7, 6, 7, 24, 24, "DDWLD", null),
    srow(9, TM.khaleej, 20, 7, 4, 9, 25, 32, "WLLDL", null), srow(10, TM.fateh, 20, 6, 5, 9, 28, 38, "DLWLD", null),
    srow(11, TM.riyadh, 20, 6, 4, 10, 20, 35, "LLDLW", null), srow(12, TM.damac, 20, 5, 6, 9, 24, 36, "DDLWL", null),
    srow(13, TM.fayha, 20, 5, 6, 9, 16, 28, "DLDLL", null), srow(14, TM.wehda, 20, 5, 5, 10, 26, 42, "LWLLD", null),
    srow(15, TM.kholood, 20, 5, 4, 11, 22, 38, "LLWLL", null), srow(16, TM.okhdood, 20, 4, 4, 12, 18, 33, "DLLLL", REL_D),
    srow(17, TM.raed, 20, 4, 3, 13, 20, 36, "LLDLL", REL_D), srow(18, TM.orobah, 20, 4, 2, 14, 14, 40, "LLLDL", REL_D)
  ]]);
  STANDINGS[253] = standingsBody(LG.mls, [
    [
      srow(1, TM.miami, 34, 22, 8, 4, 79, 44, "WWWDW", "Playoffs", "Eastern Conference"), srow(2, TM.columbus, 34, 19, 9, 6, 72, 40, "WDWWL", "Playoffs", "Eastern Conference"),
      srow(3, TM.cincinnati, 34, 18, 5, 11, 58, 48, "LWWLW", "Playoffs", "Eastern Conference"), srow(4, TM.orlando, 34, 15, 7, 12, 59, 50, "WLDLW", "Playoffs", "Eastern Conference"),
      srow(5, TM.charlotte, 34, 14, 9, 11, 46, 37, "DWWDL", "Playoffs", "Eastern Conference"), srow(6, TM.nycfc, 34, 14, 8, 12, 54, 49, "LWDLW", "Playoffs", "Eastern Conference"),
      srow(7, TM.nyrb, 34, 11, 14, 9, 55, 50, "DDLWD", "Playoffs", "Eastern Conference"), srow(8, TM.montreal, 34, 11, 10, 13, 48, 64, "WDLWL", null, "Eastern Conference"),
      srow(9, TM.atlanta, 34, 10, 10, 14, 46, 49, "DLWLD", null, "Eastern Conference"), srow(10, TM.dcunited, 34, 10, 10, 14, 52, 70, "LDWLL", null, "Eastern Conference"),
      srow(11, TM.philadelphia, 34, 9, 10, 15, 62, 55, "DLLWL", null, "Eastern Conference"), srow(12, TM.toronto, 34, 11, 4, 19, 40, 61, "LLWLL", null, "Eastern Conference"),
      srow(13, TM.nashville, 34, 9, 9, 16, 38, 57, "DLLDL", null, "Eastern Conference"), srow(14, TM.newEngland, 34, 9, 4, 21, 37, 74, "LLDLL", null, "Eastern Conference"),
      srow(15, TM.chicago, 34, 7, 9, 18, 30, 62, "LLLDL", null, "Eastern Conference")
    ],
    [
      srow(1, TM.lafc, 34, 19, 7, 8, 63, 38, "WWWLW", "Playoffs", "Western Conference"), srow(2, TM.galaxy, 34, 19, 7, 8, 69, 46, "WLWWW", "Playoffs", "Western Conference"),
      srow(3, TM.saltLake, 34, 16, 11, 7, 65, 48, "DWWDW", "Playoffs", "Western Conference"), srow(4, TM.seattle, 34, 16, 9, 9, 51, 35, "WDWLW", "Playoffs", "Western Conference"),
      srow(5, TM.houston, 34, 15, 9, 10, 47, 39, "DLWWL", "Playoffs", "Western Conference"), srow(6, TM.minnesota, 34, 15, 7, 12, 58, 49, "WLWLW", "Playoffs", "Western Conference"),
      srow(7, TM.vancouver, 34, 13, 11, 10, 52, 48, "DDWDL", "Playoffs", "Western Conference"), srow(8, TM.colorado, 34, 15, 5, 14, 61, 60, "LWWLL", null, "Western Conference"),
      srow(9, TM.portland, 34, 12, 11, 11, 65, 56, "WDLDW", null, "Western Conference"), srow(10, TM.austin, 34, 11, 9, 14, 39, 48, "DLDLL", null, "Western Conference"),
      srow(11, TM.dallas, 34, 11, 8, 15, 54, 56, "LDLWL", null, "Western Conference"), srow(12, TM.stlouis, 34, 8, 13, 13, 49, 63, "DDDLL", null, "Western Conference"),
      srow(13, TM.kansas, 34, 8, 7, 19, 51, 66, "LLWLL", null, "Western Conference"), srow(14, TM.sanJose, 34, 6, 3, 25, 41, 78, "LLLLL", null, "Western Conference")
    ]
  ]);

  /* ---------- top scorers (documented /players/topscorers shape) ---------- */
  function scorer(name, team, lg, goals, assists, apps) {
    return {
      player: { id: pidFor(name), name: name, photo: "" },
      statistics: [{
        team: { id: team.id, name: team.name, logo: team.logo },
        league: { id: lg.id, name: lg.name, country: lg.country, logo: lgLogo(lg.id), season: 2024 },
        games: { appearences: apps, lineups: apps, minutes: apps * 82 },
        goals: { total: goals, conceded: 0, assists: assists, saves: null }
      }]
    };
  }
  var TOPSCORERS = {};
  TOPSCORERS[39] = env([
    scorer("E. Haaland", TM.manCity, LG.pl, 27, 3, 24), scorer("Mohamed Salah", TM.liverpool, LG.pl, 22, 14, 24),
    scorer("C. Palmer", TM.chelsea, LG.pl, 20, 9, 24), scorer("A. Isak", TM.newcastle, LG.pl, 19, 5, 23),
    scorer("O. Watkins", TM.villa, LG.pl, 16, 5, 24), scorer("B. Saka", TM.arsenal, LG.pl, 14, 11, 22),
    scorer("K. Havertz", TM.arsenal, LG.pl, 12, 3, 21), scorer("P. Foden", TM.manCity, LG.pl, 9, 5, 20)
  ]);
  TOPSCORERS[140] = env([
    scorer("R. Lewandowski", TM.barcelona, LG.laliga, 20, 2, 23), scorer("K. Mbappé", TM.realMadrid, LG.laliga, 17, 3, 21),
    scorer("Raphinha", TM.barcelona, LG.laliga, 13, 7, 22), scorer("A. Sørloth", TM.atletico, LG.laliga, 12, 2, 22),
    scorer("Vinícius Júnior", TM.realMadrid, LG.laliga, 11, 5, 19), scorer("A. Griezmann", TM.atletico, LG.laliga, 10, 6, 24)
  ]);
  TOPSCORERS[307] = env([
    scorer("C. Ronaldo", TM.nassr, LG.saudi, 23, 3, 19), scorer("K. Benzema", TM.ittihad, LG.saudi, 16, 6, 18),
    scorer("A. Mitrović", TM.hilal, LG.saudi, 15, 1, 17), scorer("I. Toney", TM.ahli, LG.saudi, 14, 2, 19),
    scorer("Marcos Leonardo", TM.hilal, LG.saudi, 13, 1, 18), scorer("J. Quiñones", TM.qadsiah, LG.saudi, 12, 3, 19)
  ]);
  TOPSCORERS[253] = env([
    scorer("C. Benteke", TM.dcunited, LG.mls, 23, 5, 30), scorer("L. Messi", TM.miami, LG.mls, 20, 16, 19),
    scorer("L. Suárez", TM.miami, LG.mls, 20, 9, 25), scorer("D. Bouanga", TM.lafc, LG.mls, 20, 7, 30),
    scorer("C. Hernández", TM.columbus, LG.mls, 19, 13, 27), scorer("D. Joveljić", TM.galaxy, LG.mls, 15, 6, 28)
  ]);

  var NEWS_PLACEHOLDER = [
    { title: "GoalLine news is on its way", source: "GoalLine", when: "", text: "The news feed switches on when a live data source is connected. Headlines will appear here with full source attribution and links to the original story.", url: "" },
    { title: "How the live scores will work", source: "GoalLine", when: "", text: "Once a key is added in the site config, every score, lineup and table on this site updates from API-Football automatically — the free plan covers past seasons, the current season unlocks on Pro.", url: "" }
  ];

  window.GL_SAMPLE = {
    fixtures: FIXTURES, events: EVENTS, lineups: LINEUPS, statistics: STATISTICS,
    standings: STANDINGS, topscorers: TOPSCORERS, news: NEWS_PLACEHOLDER
  };
  if (typeof module !== "undefined" && module.exports) module.exports = window.GL_SAMPLE;
})();
