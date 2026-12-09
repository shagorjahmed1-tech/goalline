/* GoalLine — app: hash routing, rendering, favourites, refresh. English only. */
(function () {
  "use strict";
  var Api = window.GL_API, I = window.GL_I18N, todayStr = window.GL_TODAY;
  function storeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { localStorage.setItem(k, v); } catch ( e) { /* storage blocked: session-only */ } }
  var lang = "en"; // English only — any stored language preference is ignored and cleared.
  try { localStorage.removeItem("goalline.lang"); } catch (e) { /* storage blocked */ }
  var favs = JSON.parse(storeGet("goalline.favs") || '{"teams":[],"leagues":[]}');
  if (!Array.isArray(favs.teams)) favs.teams = [];
  if (!Array.isArray(favs.leagues)) favs.leagues = [];
  var DATA = { board: [], today: [], results: null, leagues: [], leagueCache: {}, detailCache: {}, news: null, stale: false };
  var pending = {};
  var lastChecked = null;

  function t(k) { return I.en[k] || k; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(s, el) { return (el || document).querySelector(s); }
  function isFavTeam(id) { return favs.teams.indexOf(Number(id)) >= 0; }
  function isFavLeague(id) { return favs.leagues.indexOf(Number(id)) >= 0; }
  function saveFavs() { storeSet("goalline.favs", JSON.stringify(favs)); }
  function toggleFavTeam(id) { id = Number(id); var i = favs.teams.indexOf(id); i >= 0 ? favs.teams.splice(i, 1) : favs.teams.push(id); saveFavs(); render(); }
  function toggleFavLeague(id) { id = Number(id); var i = favs.leagues.indexOf(id); i >= 0 ? favs.leagues.splice(i, 1) : favs.leagues.push(id); saveFavs(); render(); }
  function locale() { return "en-GB"; }
  function fmtTime(iso) { var d = new Date(iso); return d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }); }
  function fmtDay(iso) { var d = new Date(iso); return d.toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" }); }
  function dateLabel(dateStr) {
    if (dateStr === todayStr(0)) return t("today");
    if (dateStr === todayStr(-1)) return t("yesterday");
    if (dateStr === todayStr(1)) return t("tomorrow");
    var d = new Date(dateStr + "T12:00:00Z");
    return d.toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
  }
  function teamLogo(tm, cls) {
    if (tm.logo) return '<img class="tlogo ' + (cls || "") + '" src="' + esc(tm.logo) + '" alt="" loading="lazy" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'">' +
      '<span class="mono ' + (cls || "") + '" style="display:none;--tc:' + esc(tm.colour || "#33506E") + '">' + esc(String(tm.name).slice(0, 3).toUpperCase()) + "</span>";
    return '<span class="mono ' + (cls || "") + '" style="--tc:' + esc(tm.colour || "#33506E") + '">' + esc(String(tm.name).slice(0, 3).toUpperCase()) + "</span>";
  }
  function allKnownMatches() {
    var seen = {}, out = [];
    function add(list) { (list || []).forEach(function (m) { if (m && !seen[m.id]) { seen[m.id] = 1; out.push(m); } }); }
    add(DATA.board); add(DATA.today); add(DATA.results);
    Object.keys(DATA.leagueCache).forEach(function (k) {
      var c = DATA.leagueCache[k];
      if (c) { add(c.fixtures); add(c.results); }
    });
    return out;
  }
  function findMatch(id) { return allKnownMatches().filter(function (m) { return String(m.id) === String(id); })[0] || null; }

  function statusCell(m) {
    if (m.state === "live") {
      if (m.statusShort === "HT") return '<span class="mst live">HT</span>';
      return '<span class="mst live"><i class="pulse-dot"></i>' + (m.elapsed != null ? m.elapsed + "′" : esc(t("live"))) + "</span>";
    }
    if (m.state === "finished") return '<span class="mst fin">' + esc(m.statusShort || "FT") + "</span>";
    if (m.statusShort === "PST") return '<span class="mst">' + esc(t("postponed")) + "</span>";
    return '<span class="mst">' + esc(fmtTime(m.dateISO)) + "</span>";
  }
  function matchRow(m) {
    function line(tm) {
      return '<div class="tline">' + teamLogo(tm) + '<span class="tname">' + esc(tm.name) +
        ' <button class="star team-star" data-team="' + esc(tm.id) + '" title="' + esc(t("fav_team")) + '">' + (isFavTeam(tm.id) ? "★" : "☆") + "</button></span>" +
        '<span class="tscore' + (m.state === "live" ? " live" : "") + '">' + (tm.goals == null ? "–" : tm.goals) + "</span></div>";
    }
    return '<article class="mrow' + (m.state === "live" ? " is-live" : "") + '" data-open="' + esc(m.id) + '">' +
      '<div class="mstat-cell">' + statusCell(m) + "</div>" +
      '<div class="mteams">' + line(m.home) + line(m.away) + "</div></article>";
  }
  function leagueHeader(lgId, opts) {
    opts = opts || {};
    var lg = Api.leagueById(lgId) || { id: lgId, name: "", country: "", logo: "", colour: "#33506E" };
    var logo = lg.logo ? '<img class="lglogo" src="' + esc(lg.logo) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : "";
    return '<div class="lghead">' + logo + '<div class="lgtitles"><strong>' + esc(lg.name) + '</strong><small>' + esc(lg.country || "") + "</small></div>" +
      (opts.link ? '<a class="lg-link" href="#/league/' + esc(lgId) + '">' + esc(t("see_league")) + " ›</a>" : "") +
      '<button class="star league-star" data-league="' + esc(lgId) + '" title="' + esc(t("fav_league")) + '">' + (isFavLeague(lgId) ? "★" : "☆") + "</button></div>";
  }
  function groupByLeague(list, linkHeads) {
    var order = [], map = {};
    list.forEach(function (m) {
      if (!map[m.leagueId]) { map[m.leagueId] = []; order.push(m.leagueId); }
      map[m.leagueId].push(m);
    });
    order.sort(function (a, b) {
      var ia = DATA.leagues.findIndex(function (l) { return l.id === a; });
      var ib = DATA.leagues.findIndex(function (l) { return l.id === b; });
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return order.map(function (lid) {
      return '<section class="group">' + leagueHeader(lid, { link: linkHeads }) +
        map[lid].map(matchRow).join("") + "</section>";
    }).join("");
  }
  function banner() {
    if (Api.isLive()) {
      var s = lastChecked ? '<div class="live-strip">' + esc(t("last_checked")) + ": " + esc(lastChecked) + " · " + esc(t("auto_refresh")) + "</div>" : "";
      if (Api.provider && Api.provider() === "football-data") s += '<div class="delay-strip">ⓘ ' + esc(t("fd_delayed_note")) + "</div>";
      if (DATA.stale) s += '<div class="stale-strip">⚠ ' + esc(t("stale_note")) + "</div>";
      return s;
    }
    return '<div class="sample-banner">⚠ ' + esc(t("sample_notice")) + "</div>";
  }
  function favMatch(m) {
    return isFavLeague(m.leagueId) || isFavTeam(m.home.id) || isFavTeam(m.away.id);
  }

  /* ---------------- views ---------------- */
  function viewHome() {
    var live = DATA.board;
    var restToday = DATA.today.filter(function (m) { return m.state !== "live"; });
    var favLive = live.filter(favMatch);
    var html = banner();
    if (favLive.length) html += '<h2 class="sec-title">★ ' + esc(t("fav_matches")) + "</h2>" + groupByLeague(favLive, true);
    html += '<h2 class="sec-title"><span class="pulse"></span>' + esc(t("live_now")) + "</h2>";
    html += live.length ? groupByLeague(live, true) : '<p class="empty">' + esc(t("no_live")) + "</p>";
    html += '<h2 class="sec-title">' + esc(t("today_matches")) + "</h2>";
    html += restToday.length ? groupByLeague(restToday, true) : '<p class="empty">' + esc(t("no_matches")) + "</p>";
    return html;
  }

  function dateChips(active) {
    var chips = "";
    for (var off = -3; off <= 7; off++) {
      var ds = todayStr(off);
      chips += '<a class="chip' + (ds === active ? " on" : "") + '" href="#/fixtures/' + ds + '">' + esc(dateLabel(ds)) + "</a>";
    }
    return '<div class="chips date-chips">' + chips + "</div>";
  }
  var fixturesCache = {};
  function viewFixtures(dateStr) {
    var ds = dateStr || todayStr(0);
    var html = banner() + '<h2 class="sec-title">' + esc(t("fixtures")) + " · " + esc(dateLabel(ds)) + "</h2>" + dateChips(ds);
    var list = fixturesCache[ds];
    if (!list) {
      ensureFixtures(ds);
      return html + '<p class="empty">…</p>';
    }
    var upcoming = list.filter(function (m) { return m.state === "upcoming"; });
    var other = list.filter(function (m) { return m.state !== "upcoming"; });
    if (upcoming.length) html += groupByLeague(upcoming, true);
    if (other.length) html += '<h3 class="sub-title">' + esc(t("today_matches")) + "</h3>" + groupByLeague(other, true);
    if (!list.length) html += '<p class="empty">' + esc(t("no_matches")) + "</p>";
    return html;
  }
  function ensureFixtures(ds) {
    if (pending["fx" + ds]) return;
    pending["fx" + ds] = 1;
    Api.getFixturesByDate(ds).then(function (list) {
      fixturesCache[ds] = list; delete pending["fx" + ds]; render();
    }).catch(function () { fixturesCache[ds] = []; delete pending["fx" + ds]; render(); });
  }

  function viewResults() {
    var html = banner() + '<h2 class="sec-title">' + esc(t("latest_results")) + "</h2>";
    if (!DATA.results) {
      if (!pending.results) {
        pending.results = 1;
        Api.getResults(3).then(function (r) { DATA.results = r; delete pending.results; render(); })
          .catch(function () { DATA.results = []; delete pending.results; render(); });
      }
      return html + '<p class="empty">…</p>';
    }
    if (!DATA.results.length) return html + '<p class="empty">' + esc(t("no_matches")) + "</p>";
    var byDate = {}, order = [];
    DATA.results.forEach(function (m) {
      var d = m.dateISO.slice(0, 10);
      if (!byDate[d]) { byDate[d] = []; order.push(d); }
      byDate[d].push(m);
    });
    return html + order.map(function (d) {
      return '<h3 class="sub-title">' + esc(dateLabel(d)) + "</h3>" + groupByLeague(byDate[d], true);
    }).join("");
  }

  function viewLeagues() {
    return banner() + '<h2 class="sec-title">' + esc(t("leagues")) + "</h2>" + DATA.leagues.map(function (lg) {
      return '<article class="card league-card" data-league-open="' + esc(lg.id) + '">' +
        (lg.logo ? '<img class="lglogo big" src="' + esc(lg.logo) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : "") +
        '<div class="lgtitles"><strong>' + esc(lg.name) + '</strong><small>' + esc(lg.country) + '</small></div>' +
        '<button class="star league-star" data-league="' + esc(lg.id) + '" title="' + esc(t("fav_league")) + '">' + (isFavLeague(lg.id) ? "★" : "☆") + '</button>' +
        '<span class="chev">›</span></article>';
    }).join("");
  }

  function formDots(form) {
    return '<span class="form">' + String(form || "").split("").map(function (c) {
      return '<i class="fd fd-' + esc(c) + '">' + esc(c) + "</i>";
    }).join("") + "</span>";
  }
  function standingsHtml(groups) {
    if (!groups || !groups.length) return '<p class="empty">' + esc(t("no_table")) + "</p>";
    return groups.map(function (g) {
      var body = g.rows.map(function (r) {
        var zone = /Champions League/i.test(r.description) ? "z-ucl" : /Europa League/i.test(r.description) ? "z-uel" : /Relegation/i.test(r.description) ? "z-rel" : "";
        return '<tr class="' + zone + '"><td>' + r.rank + '</td><td class="tl"><span class="tcell">' +
          (r.logo ? '<img class="tlogo sm" src="' + esc(r.logo) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : "") +
          "<strong>" + esc(r.team) + "</strong></span></td><td>" + r.played + "</td><td>" + r.win + "</td><td>" + r.draw + "</td><td>" + r.lose +
          "</td><td>" + r.gf + "</td><td>" + r.ga + "</td><td>" + (r.gd > 0 ? "+" : "") + r.gd + "</td><td><strong>" + r.points + "</strong></td><td>" + formDots(r.form) + "</td></tr>";
      }).join("");
      return (g.name ? '<h4 class="group-name">' + esc(g.name) + "</h4>" : "") +
        '<div class="table-wrap"><table class="standings"><thead><tr><th>#</th><th class="tl">' + esc(t("team")) + "</th><th>" + esc(t("p")) + "</th><th>" + esc(t("w")) + "</th><th>" + esc(t("d")) + "</th><th>" + esc(t("l")) + "</th><th>" + esc(t("gf")) + "</th><th>" + esc(t("ga")) + "</th><th>" + esc(t("gd")) + "</th><th>" + esc(t("pts")) + "</th><th>" + esc(t("form")) + "</th></tr></thead><tbody>" + body + "</tbody></table></div>" +
        legendFor(g);
    }).join("");
  }
  function legendFor(g) {
    var seen = {}, items = [];
    g.rows.forEach(function (r) {
      if (r.description && !seen[r.description]) { seen[r.description] = 1; items.push(r.description); }
    });
    if (!items.length) return "";
    return '<p class="hint">' + items.map(function (d) {
      var cls = /Champions League/i.test(d) ? "z-ucl" : /Europa League/i.test(d) ? "z-uel" : /Relegation/i.test(d) ? "z-rel" : "";
      return '<span class="legend-dot ' + cls + '"></span>' + esc(d);
    }).join(" &nbsp;·&nbsp; ") + "</p>";
  }
  function scorersHtml(list) {
    if (!list || !list.length) return '<p class="empty">' + esc(t("scorers_none")) + "</p>";
    return '<div class="scorer-list">' + list.map(function (s, i) {
      return '<div class="scorer-row"><span class="scorer-rank">' + (i + 1) + '</span>' +
        '<span class="scorer-name"><strong>' + esc(s.player) + '</strong><small>' +
        (s.teamLogo ? '<img class="tlogo sm" src="' + esc(s.teamLogo) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'"> ' : "") + esc(s.team) + "</small></span>" +
        '<span class="scorer-nums"><strong>' + s.goals + '</strong> <small>' + esc(t("goals_label")) + " · " + s.assists + " " + esc(t("assists_label")) + "</small></span></div>";
    }).join("") + "</div>";
  }

  function viewLeague(id) {
    var lg = Api.leagueById(id);
    if (!lg) return '<p class="empty">' + esc(t("no_matches")) + "</p>";
    var html = banner() + '<p><a href="#/leagues">‹ ' + esc(t("leagues")) + "</a></p>" +
      '<div class="league-hero">' + (lg.logo ? '<img class="lglogo xl" src="' + esc(lg.logo) + '" alt="" onerror="this.style.display=\'none\'">' : "") +
      "<div><h2>" + esc(lg.name) + "</h2><p>" + esc(lg.country) + "</p></div>" +
      '<button class="star league-star big" data-league="' + esc(lg.id) + '" title="' + esc(t("fav_league")) + '">' + (isFavLeague(lg.id) ? "★" : "☆") + "</button></div>";
    if (Api.provider && Api.provider() === "football-data" && Api.leagueCovered && !Api.leagueCovered(lg.id)) {
      return html + '<p class="empty">' + esc(t("fd_not_covered")) + "</p>";
    }
    var c = DATA.leagueCache[lg.id];
    if (!c) {
      ensureLeague(lg.id);
      return html + '<p class="empty">…</p>';
    }
    html += '<h3 class="sub-title">' + esc(t("standings")) + "</h3>" + standingsHtml(c.standings);
    html += '<h3 class="sub-title">' + esc(t("top_scorers")) + "</h3>" + scorersHtml(c.scorers);
    if (c.fixtures && c.fixtures.length) html += '<h3 class="sub-title">' + esc(t("fixtures")) + "</h3>" + c.fixtures.map(matchRow).join("");
    if (c.results && c.results.length) html += '<h3 class="sub-title">' + esc(t("latest_results")) + "</h3>" + c.results.map(matchRow).join("");
    return html;
  }
  function ensureLeague(id) {
    if (pending["lg" + id]) return;
    pending["lg" + id] = 1;
    Promise.all([Api.getStandings(id), Api.getTopScorers(id), Api.getLeagueFixtures(id)]).then(function (res) {
      DATA.leagueCache[id] = { standings: res[0], scorers: res[1], fixtures: res[2].fixtures, results: res[2].results };
      delete pending["lg" + id]; render();
    }).catch(function () {
      DATA.leagueCache[id] = { standings: [], scorers: [], fixtures: [], results: [] };
      delete pending["lg" + id]; render();
    });
  }

  /* ---------------- match detail ---------------- */
  function scorersLine(m, teamId) {
    if (!m.events) return "";
    var byPlayer = {};
    m.events.forEach(function (e) {
      if (e.type === "Goal" && e.teamId === teamId) {
        var label = e.detail === "Penalty" ? " (pen)" : e.detail === "Own Goal" ? " (og)" : "";
        byPlayer[e.player] = byPlayer[e.player] || [];
        byPlayer[e.player].push(e.elapsed + (e.extra ? "+" + e.extra : "") + "′" + label);
      }
    });
    var names = Object.keys(byPlayer);
    if (!names.length) return "";
    return '<p class="scorers">' + names.map(function (n) { return esc(n) + " " + byPlayer[n].join(", "); }).join("<br>") + "</p>";
  }
  function matchHeader(m) {
    function side(tm) {
      return '<div class="mh-side">' + teamLogo(tm, "xl") + '<span class="mh-name">' + esc(tm.name) + "</span>" + scorersLine(m, tm.id) + "</div>";
    }
    var centre = m.state === "upcoming"
      ? '<div class="mh-score vs">vs</div><div class="mh-status">' + esc(fmtTime(m.dateISO)) + "<br>" + esc(fmtDay(m.dateISO)) + "</div>"
      : '<div class="mh-score">' + (m.home.goals == null ? "–" : m.home.goals) + " – " + (m.away.goals == null ? "–" : m.away.goals) + "</div>" +
        '<div class="mh-status">' + (m.state === "live" ? '<span class="mst live"><i class="pulse-dot"></i>' + (m.statusShort === "HT" ? "HT" : (m.elapsed != null ? m.elapsed + "′" : esc(t("live")))) + "</span>"
          : esc(m.statusLong || m.statusShort)) + "</div>" +
        (m.ht.home != null ? '<div class="mh-ht">' + esc(t("half_time_score")) + ": " + m.ht.home + " – " + m.ht.away + "</div>" : "");
    return '<article class="card hero match-hero"><header><span class="series-name">' + esc(m.leagueName) + (m.round ? " · " + esc(m.round) : "") + "</span>" +
      (m.state === "live" ? '<span class="live-badge"><i></i>' + esc(t("live")) + "</span>" : "") + "</header>" +
      '<div class="mh-grid">' + side(m.home) + '<div class="mh-centre">' + centre + "</div>" + side(m.away) + "</div>" +
      (m.venue ? '<p class="venue">' + esc(m.venue) + (m.city ? ", " + esc(m.city) : "") + "</p>" : "") + "</article>";
  }

  function pitchHtml(side) {
    var rows = {};
    side.startXI.forEach(function (p) {
      var r = p.grid ? Number(String(p.grid).split(":")[0]) : 0;
      if (!r) return;
      (rows[r] = rows[r] || []).push(p);
    });
    var keys = Object.keys(rows).map(Number).sort(function (a, b) { return a - b; });
    if (!keys.length) return "";
    /* Attack at the top, goalkeeper at the bottom. */
    var html = '<div class="pitch">';
    keys.slice().reverse().forEach(function (r) {
      var line = rows[r].slice().sort(function (a, b) {
        return Number(String(a.grid).split(":")[1]) - Number(String(b.grid).split(":")[1]);
      });
      html += '<div class="pitch-row">' + line.map(function (p) {
        return '<span class="pitch-player"><i>' + esc(p.number == null ? "" : p.number) + '</i><small>' + esc(p.name) + "</small></span>";
      }).join("") + "</div>";
    });
    return html + "</div>";
  }
  function lineupsHtml(m) {
    if (!m.lineups || !m.lineups.length) {
      var noneKey = (Api.provider && Api.provider() === "football-data") ? "lineups_none_fd" : "lineups_none";
      return '<p class="empty">' + esc(t(noneKey)) + "</p>";
    }
    return m.lineups.map(function (side) {
      var groups = { G: [], D: [], M: [], F: [] };
      side.startXI.forEach(function (p) { (groups[p.pos] || groups.M).push(p); });
      function groupHtml(key, label) {
        if (!groups[key].length) return "";
        return '<h5>' + esc(label) + '</h5><ul class="xi-list">' + groups[key].map(function (p) {
          return '<li><span class="pnum">' + esc(p.number == null ? "–" : p.number) + "</span>" + esc(p.name) + "</li>";
        }).join("") + "</ul>";
      }
      return '<section class="lineup-side"><div class="lineup-head">' +
        (side.teamLogo ? '<img class="tlogo" src="' + esc(side.teamLogo) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : "") +
        "<strong>" + esc(side.teamName) + "</strong>" +
        (side.formation ? '<span class="formation-chip">' + esc(t("formation")) + " " + esc(side.formation) + "</span>" : "") + "</div>" +
        pitchHtml(side) +
        '<h4 class="sub-title">' + esc(t("starting_xi")) + "</h4>" +
        groupHtml("G", t("goalkeeper")) + groupHtml("D", t("defenders")) + groupHtml("M", t("midfielders")) + groupHtml("F", t("forwards")) +
        '<h4 class="sub-title">' + esc(t("substitutes")) + '</h4><ul class="xi-list subs">' + side.substitutes.map(function (p) {
          return '<li><span class="pnum">' + esc(p.number == null ? "–" : p.number) + "</span>" + esc(p.name) + ' <small class="pos-tag">' + esc(p.pos || "") + "</small></li>";
        }).join("") + "</ul>" +
        (side.coach ? '<p class="hint">' + esc(t("coach")) + ": <strong>" + esc(side.coach) + "</strong></p>" : "") + "</section>";
    }).join("");
  }

  function eventIcon(e) {
    if (e.type === "Goal") return '<span class="ev-ic ev-goal" title="' + esc(t("goal")) + '"></span>';
    if (e.type === "Card") return '<span class="ev-ic ' + (e.detail === "Red Card" || e.detail === "Second Yellow card" ? "ev-red" : "ev-yellow") + '"></span>';
    if (e.type === "subst") return '<span class="ev-ic ev-sub">⇄</span>';
    if (e.type === "Var") return '<span class="ev-ic ev-var">VAR</span>';
    return '<span class="ev-ic ev-dot"></span>';
  }
  function eventText(e) {
    if (e.type === "Goal") {
      var lbl = e.detail === "Penalty" ? t("penalty_goal") : e.detail === "Own Goal" ? t("own_goal") : e.detail === "Missed Penalty" ? t("penalty_missed") : t("goal");
      return "<strong>" + esc(lbl) + " — " + esc(e.player) + "</strong>" + (e.assist ? '<br><small>' + esc(t("assists_label")) + ": " + esc(e.assist) + "</small>" : "");
    }
    if (e.type === "Card") {
      var cl = e.detail === "Red Card" ? t("red_card") : e.detail === "Second Yellow card" ? t("second_yellow") : t("yellow_card");
      return esc(cl) + " — <strong>" + esc(e.player) + "</strong>";
    }
    if (e.type === "subst") return "<strong>" + esc(e.assist || "") + '</strong> <span class="sub-arrow">↑</span><br><small>' + esc(e.player) + ' <span class="sub-arrow">↓</span></small>';
    if (e.type === "Var") return "<strong>" + esc(t("var_event")) + "</strong> — " + esc(e.detail || "") + (e.player ? " · " + esc(e.player) : "");
    return "<strong>" + esc(e.player) + "</strong>" + (e.detail ? " — " + esc(e.detail) : "");
  }
  function eventsHtml(m) {
    if (!m.events || !m.events.length) return '<p class="empty">' + esc(t("events_none")) + "</p>";
    var evs = m.events.slice().sort(function (a, b) { return (a.elapsed - b.elapsed) || ((a.extra || 0) - (b.extra || 0)); });
    return '<div class="timeline">' + evs.map(function (e) {
      var sideCls = e.teamId === m.home.id ? "ev-home" : "ev-away";
      return '<div class="ev-row ' + sideCls + '"><div class="ev-card">' + eventIcon(e) + '<span class="ev-text">' + eventText(e) + '</span></div>' +
        '<span class="ev-min">' + e.elapsed + (e.extra ? "+" + e.extra : "") + "′</span>" +
        '<div class="ev-card ev-blank"></div></div>';
    }).join("") + "</div>";
  }

  var STAT_ORDER = ["Ball Possession", "expected_goals", "Total Shots", "Shots on Goal", "Shots off Goal", "Blocked Shots", "Corner Kicks", "Fouls", "Offsides", "Yellow Cards", "Red Cards", "Goalkeeper Saves", "Total passes", "Passes accurate", "Passes %"];
  var STAT_I18N = {
    "Ball Possession": "possession", "expected_goals": "expected_goals", "Total Shots": "total_shots", "Shots on Goal": "shots_on_goal",
    "Shots off Goal": "shots_off_goal", "Blocked Shots": "blocked_shots", "Corner Kicks": "corner_kicks", "Fouls": "fouls",
    "Offsides": "offsides", "Yellow Cards": "yellow_cards_stat", "Red Cards": "red_cards_stat", "Goalkeeper Saves": "goalkeeper_saves",
    "Total passes": "total_passes", "Passes accurate": "passes_accurate", "Passes %": "passes_pct"
  };
  function numVal(v) { if (v == null) return null; var n = parseFloat(String(v).replace("%", "")); return isNaN(n) ? null : n; }
  function statsHtml(m) {
    if (!m.statistics || !m.statistics.length) return '<p class="empty">' + esc(t("stats_none")) + "</p>";
    var byTeam = {};
    m.statistics.forEach(function (s) {
      var map = {};
      (s.statistics || []).forEach(function (it) { map[it.type] = it.value; });
      byTeam[s.team.id] = map;
    });
    var h = byTeam[m.home.id] || {}, a = byTeam[m.away.id] || {};
    var types = STAT_ORDER.filter(function (k) { return h[k] !== undefined || a[k] !== undefined; });
    Object.keys(h).concat(Object.keys(a)).forEach(function (k) { if (types.indexOf(k) < 0) types.push(k); });
    if (!types.length) return '<p class="empty">' + esc(t("stats_none")) + "</p>";
    return '<div class="stats-wrap"><div class="stats-head">' + teamLogo(m.home) + "<strong>" + esc(m.home.name) + "</strong><span></span><strong>" + esc(m.away.name) + "</strong>" + teamLogo(m.away) + "</div>" +
      types.map(function (k) {
        var hv = h[k], av = a[k];
        var hn = numVal(hv), an = numVal(av);
        var share = hn != null && an != null && hn + an > 0 ? Math.round(hn / (hn + an) * 100) : 50;
        return '<div class="stat-row"><span class="stat-v">' + esc(hv == null ? "–" : hv) + '</span>' +
          '<span class="stat-label">' + esc(STAT_I18N[k] ? t(STAT_I18N[k]) : k) + "</span>" +
          '<span class="stat-v r">' + esc(av == null ? "–" : av) + '</span>' +
          '<span class="stat-bar"><i class="bar-h" style="width:' + share + '%"></i><i class="bar-a" style="width:' + (100 - share) + '%"></i></span></div>';
      }).join("") + "</div>";
  }

  function infoHtml(m) {
    return '<dl class="info-list">' +
      "<dt>" + esc(t("competition")) + "</dt><dd>" + esc(m.leagueName) + (m.round ? " · " + esc(m.round) : "") + "</dd>" +
      "<dt>" + esc(t("kickoff")) + "</dt><dd>" + esc(fmtDay(m.dateISO)) + " · " + esc(fmtTime(m.dateISO)) + "</dd>" +
      "<dt>" + esc(t("venue")) + "</dt><dd>" + esc(m.venue || "—") + (m.city ? ", " + esc(m.city) : "") + "</dd>" +
      (m.referee ? "<dt>" + esc(t("referee")) + "</dt><dd>" + esc(m.referee) + "</dd>" : "") +
      "<dt>" + esc(t("status")) + "</dt><dd>" + esc(m.statusLong || m.statusShort) + "</dd>" +
      (m.ht.home != null ? "<dt>" + esc(t("half_time_score")) + "</dt><dd>" + m.ht.home + " – " + m.ht.away + "</dd>" : "") +
      (m.ft.home != null ? "<dt>" + esc(t("full_time_score")) + "</dt><dd>" + m.ft.home + " – " + m.ft.away + "</dd>" : "") +
      (m.pens.home != null ? "<dt>" + esc(t("penalties_score")) + "</dt><dd>" + m.pens.home + " – " + m.pens.away + "</dd>" : "") +
      "</dl>";
  }

  function viewMatch(id, tab) {
    var base = findMatch(id);
    var detail = DATA.detailCache[id];
    var html = banner() + '<p><a href="#/">‹ ' + esc(t("back")) + "</a></p>";
    if (!base && !detail) {
      ensureDetail(id);
      return html + '<p class="empty">…</p>';
    }
    var m = detail || base;
    if (!detail && !pending["dt" + id]) ensureDetail(id, base);
    tab = tab || (m.state === "upcoming" ? "lineups" : "events");
    var tabs = ["lineups", "events", "stats", "info"].map(function (tb) {
      return '<a class="tab' + (tab === tb ? " on" : "") + '" href="#/match/' + esc(id) + "/" + tb + '">' + esc(t(tb)) + "</a>";
    }).join("");
    html += matchHeader(m) + '<nav class="tabs">' + tabs + "</nav>";
    if (!detail) html += '<p class="empty">…</p>';
    else if (tab === "lineups") html += lineupsHtml(m);
    else if (tab === "events") html += eventsHtml(m);
    else if (tab === "stats") html += statsHtml(m);
    else html += infoHtml(m);
    return html;
  }
  function ensureDetail(id, base) {
    if (pending["dt" + id]) return;
    pending["dt" + id] = 1;
    Api.getMatchDetail(id, base || null).then(function (d) {
      if (d) DATA.detailCache[id] = d;
      delete pending["dt" + id]; render();
    }).catch(function () { delete pending["dt" + id]; render(); });
  }

  function viewNews() {
    var n = DATA.news;
    var html = banner() + '<h2 class="sec-title">' + esc(t("news")) + "</h2>";
    if (!n) return html + '<p class="empty">…</p>';
    if (n.placeholder) html += '<div class="sample-banner subtle">' + esc(t("news_placeholder")) + "</div>";
    html += (n.items || []).map(function (a) {
      return '<article class="card news-card"><h4>' + (a.url ? '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">' + esc(a.title) + "</a>" : esc(a.title)) + "</h4>" +
        (a.text ? "<p>" + esc(a.text) + "</p>" : "") +
        '<p class="venue">' + esc(a.source || "") + (a.when ? " · " + esc(a.when) : "") + "</p></article>";
    }).join("");
    return html;
  }

  function viewFavs() {
    var pool = allKnownMatches();
    var ms = pool.filter(favMatch);
    var html = banner() + '<h2 class="sec-title">★ ' + esc(t("your_favourites")) + "</h2>";
    if (!favs.teams.length && !favs.leagues.length) return html + '<p class="empty">' + esc(t("no_favs")) + "</p>";
    if (favs.leagues.length) {
      html += '<div class="chips">' + favs.leagues.map(function (id) {
        var lg = Api.leagueById(id);
        return lg ? '<a class="chip" href="#/league/' + esc(id) + '">' + esc(lg.name) + "</a>" : "";
      }).join("") + "</div>";
    }
    html += ms.length ? groupByLeague(ms, true) : '<p class="empty">' + esc(t("no_matches")) + "</p>";
    return html;
  }

  function viewSearch(q) {
    q = (q || "").toLowerCase();
    var html = banner() + '<h2 class="sec-title">' + esc(t("leagues")) + " / " + esc(t("fixtures")) + "</h2>";
    if (!q) return html + '<p class="empty">' + esc(t("no_matches")) + "</p>";
    var lgs = DATA.leagues.filter(function (l) { return l.name.toLowerCase().indexOf(q) >= 0 || l.country.toLowerCase().indexOf(q) >= 0; });
    if (lgs.length) {
      html += lgs.map(function (lg) {
        return '<article class="card league-card" data-league-open="' + esc(lg.id) + '">' +
          (lg.logo ? '<img class="lglogo big" src="' + esc(lg.logo) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : "") +
          '<div class="lgtitles"><strong>' + esc(lg.name) + '</strong><small>' + esc(lg.country) + '</small></div><span class="chev">›</span></article>';
      }).join("");
    }
    var ms = allKnownMatches().filter(function (m) {
      return m.home.name.toLowerCase().indexOf(q) >= 0 || m.away.name.toLowerCase().indexOf(q) >= 0 ||
        m.leagueName.toLowerCase().indexOf(q) >= 0 || (m.venue || "").toLowerCase().indexOf(q) >= 0;
    });
    html += ms.length ? groupByLeague(ms, true) : (lgs.length ? "" : '<p class="empty">' + esc(t("no_matches")) + "</p>");
    return html;
  }

  /* ---------------- router / chrome / load ---------------- */
  var lastHash = null;
  function render() {
    var hash = location.hash || "#/";
    var hashChanged = hash !== lastHash; lastHash = hash;
    var parts = hash.replace(/^#\//, "").split("/");
    var route = parts[0] || "";
    var main = $("#view");
    document.querySelectorAll("[data-nav]").forEach(function (a) {
      a.classList.toggle("on", a.getAttribute("data-nav") === route || (route === "" && a.getAttribute("data-nav") === ""));
    });
    if (route === "") main.innerHTML = viewHome();
    else if (route === "fixtures") main.innerHTML = viewFixtures(parts[1]);
    else if (route === "results") main.innerHTML = viewResults();
    else if (route === "leagues") main.innerHTML = viewLeagues();
    else if (route === "league") main.innerHTML = viewLeague(parts[1]);
    else if (route === "match") main.innerHTML = viewMatch(parts[1], parts[2]);
    else if (route === "news") main.innerHTML = viewNews();
    else if (route === "favourites") main.innerHTML = viewFavs();
    else if (route === "search") main.innerHTML = viewSearch(decodeURIComponent(parts.slice(1).join("/") || ""));
    else main.innerHTML = viewHome();
    if (hashChanged) window.scrollTo(0, 0);
  }

  function bindChrome() {
    document.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    var sp = $("#searchInput"); if (sp) sp.placeholder = t("search_ph");
  }

  document.addEventListener("click", function (e) {
    var star = e.target.closest(".star");
    if (star) {
      e.preventDefault(); e.stopPropagation();
      if (star.hasAttribute("data-team")) toggleFavTeam(star.getAttribute("data-team"));
      else if (star.hasAttribute("data-league")) toggleFavLeague(star.getAttribute("data-league"));
      return;
    }
    var lgc = e.target.closest("[data-league-open]");
    if (lgc && !e.target.closest("a")) { location.hash = "#/league/" + lgc.getAttribute("data-league-open"); return; }
    var card = e.target.closest("[data-open]");
    if (card) location.hash = "#/match/" + card.getAttribute("data-open");
  });

  $("#searchInput").addEventListener("input", function (e) {
    var v = e.target.value.trim();
    location.hash = v ? "#/search/" + encodeURIComponent(v) : "#/";
  });
  $("#refreshBtn").addEventListener("click", function () { if (Api.clearCache) Api.clearCache(); fixturesCache = {}; DATA.results = null; DATA.leagueCache = {}; DATA.detailCache = {}; load(true); });
  window.addEventListener("hashchange", render);

  function load(manual) {
    return Promise.all([Api.getLiveBoard(), Api.getFixturesByDate(todayStr(0)), Api.getLeagues()]).then(function (res) {
      DATA.board = res[0]; DATA.today = res[1]; DATA.leagues = res[2];
      var dt = (Api.dataTime && Api.dataTime()) || Date.now();
      lastChecked = new Date(dt).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }).then(function () {
      if (!DATA.news) return Api.getNews().then(function (n) { DATA.news = n; });
    }).then(function () {
      DATA.stale = Api.takeStaleFlag ? Api.takeStaleFlag() : false;
      render(); if (manual) bindChrome();
    }).catch(function (err) { $("#view").innerHTML = '<p class="empty">' + esc(String(err && err.message || err)) + "</p>"; });
  }

  bindChrome();
  load(false);
  if (Api.isLive()) setInterval(function () { load(false); }, (window.GL_CONFIG.refreshSeconds || 120) * 1000);
})();
