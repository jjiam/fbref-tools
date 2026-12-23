// ==UserScript==
// @name         FBref Tools — Daily Watchlist + DD Analyzer
// @namespace    http://tampermonkey.net/
// @version      2.29.0
// @description  FBref daily pages: match watchlist with odds, xG and power dates. FBref head-to-head pages: DD Sum Predictor (with older meetings from worldfootball.net) and the Astro board.
// @author       AI Collaborator
// @homepageURL  https://github.com/jjiam/fbref-tools
// @supportURL   https://github.com/jjiam/fbref-tools/issues
// @updateURL    https://raw.githubusercontent.com/jjiam/fbref-tools/main/dist/fbref-tools.user.js
// @downloadURL  https://raw.githubusercontent.com/jjiam/fbref-tools/main/dist/fbref-tools.user.js
// @license      AGPL-3.0-or-later
// @match        https://fbref.com/en/matches
// @match        https://fbref.com/en/matches/*
// @match        https://fbref.com/en/stathead/matchup/teams/*
// @match        https://www.worldfootball.net/matches-today/*
// @match        https://www.worldfootball.net/match-report/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @connect      api.the-odds-api.com
// @connect      api.oddspapi.io
// @connect      query.wikidata.org
// @connect      www.wikidata.org
// @connect      nominatim.openstreetmap.org
// @connect      www.xgaura.com
// @run-at       document-idle
// @noframes
// ==/UserScript==
//
// BUILT FILE — do not edit here. Edit src/ and run `npm run build` (see README).
'use strict';
(() => {
  // src/infrastructure/dom/dates.js
  var MONTHS = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december"
  ];
  var pad = (n2) => String(n2).padStart(2, "0");
  var isoFromParts = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
  function todayISO() {
    const d = /* @__PURE__ */ new Date();
    return isoFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function addDays(iso, n2) {
    const d = /* @__PURE__ */ new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n2);
    return d.toISOString().slice(0, 10);
  }
  var DAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function longDate(iso) {
    const d = /* @__PURE__ */ new Date(iso + "T12:00:00Z");
    return `${DAY_ABBR[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  var dottedDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

  // src/infrastructure/dom/dom.js
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") node.className = v;
      else if (k === "on") for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
      else if (k in node) node[k] = v;
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c !== null && c !== void 0 && c !== false && c !== "") node.append(c);
    }
    return node;
  }
  var esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  var cellText = (cell) => cell ? clean(cell.textContent) : "";

  // src/infrastructure/dom/theme.js
  function parseRGB(c) {
    const m = c && c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  var rgb = (p) => `rgb(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)})`;
  var rgba = (p, a) => `rgba(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)}, ${a})`;
  var opaque = (c) => {
    const p = parseRGB(c);
    return p && p.a > 0.5 ? p : null;
  };
  var mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: 1 });
  function lum({ r, g, b }) {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function contrast(a, b) {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  }
  function bgOf(el2) {
    for (let n2 = el2; n2 && n2.nodeType === 1; n2 = n2.parentElement) {
      const p = opaque(getComputedStyle(n2).backgroundColor);
      if (p) return p;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }
  function readTheme(table2) {
    const fb = (s) => parseRGB(s);
    try {
      const bg = bgOf(table2);
      const dark = lum(bg) < 0.35;
      const legible = (p, fallback) => p && contrast(p, bg) >= 4.5 ? p : fb(fallback);
      const tcs = getComputedStyle(table2);
      const text2 = legible(parseRGB(tcs.color), dark ? "rgb(235, 235, 235)" : "rgb(34, 34, 34)");
      const linkEl = table2.querySelector("a[href]") || document.querySelector("a[href]");
      const accent = legible(linkEl && parseRGB(getComputedStyle(linkEl).color), dark ? "rgb(138, 180, 255)" : "rgb(0, 87, 184)");
      const th = table2.querySelector("thead th");
      let headBg = th && opaque(getComputedStyle(th).backgroundColor);
      if (!headBg || contrast(headBg, bg) < 1.04 || contrast(text2, headBg) < 4.5) {
        headBg = fb(dark ? "rgb(48, 48, 48)" : "rgb(236, 236, 236)");
      }
      let border = null;
      const td = table2.querySelector("tbody td");
      if (td) {
        const s = getComputedStyle(td);
        if (parseFloat(s.borderBottomWidth) > 0) border = opaque(s.borderBottomColor);
      }
      if (!border || contrast(border, bg) < 1.2) border = fb(dark ? "rgb(80, 80, 80)" : "rgb(204, 204, 204)");
      const white = fb("rgb(255, 255, 255)");
      const res = dark ? { win: fb("rgb(111, 220, 140)"), draw: fb("rgb(242, 193, 78)"), loss: fb("rgb(255, 138, 128)") } : { win: fb("rgb(26, 127, 55)"), draw: fb("rgb(138, 90, 0)"), loss: fb("rgb(180, 35, 24)") };
      const teams = dark ? [fb("rgb(138, 180, 255)"), fb("rgb(215, 166, 240)")] : [fb("rgb(31, 78, 154)"), fb("rgb(123, 50, 148)")];
      return {
        dark,
        font: tcs.fontFamily || "inherit",
        bg: rgb(bg),
        text: rgb(text2),
        muted: rgb(mix(text2, bg, 0.35)),
        accent: rgb(accent),
        onAccent: contrast(white, accent) >= 4.5 ? "#fff" : "#000",
        headBg: rgb(headBg),
        subtle: rgb(mix(bg, headBg, 0.5)),
        stripe: rgb(mix(bg, headBg, 0.35)),
        border: rgb(border),
        win: rgb(res.win),
        winBg: rgba(res.win, dark ? 0.18 : 0.12),
        draw: rgb(res.draw),
        drawBg: rgba(res.draw, dark ? 0.18 : 0.14),
        loss: rgb(res.loss),
        lossBg: rgba(res.loss, dark ? 0.18 : 0.1),
        teamA: rgb(teams[0]),
        teamB: rgb(teams[1])
      };
    } catch (e) {
      return {
        dark: false,
        font: "inherit",
        bg: "#fff",
        text: "#222",
        muted: "#5c5c5c",
        accent: "#0057b8",
        onAccent: "#fff",
        headBg: "#ececec",
        subtle: "#f6f6f6",
        stripe: "#f8f8f8",
        border: "#ccc",
        win: "#1a7f37",
        winBg: "rgba(26,127,55,.12)",
        draw: "#8a5a00",
        drawBg: "rgba(138,90,0,.14)",
        loss: "#b42318",
        lossBg: "rgba(180,35,24,.1)",
        teamA: "#1f4e9a",
        teamB: "#7b3294"
      };
    }
  }
  function grainURL(shade, alpha) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  // src/infrastructure/dom/time.js
  function utcOffsetMinutes(utcMs, localHHMM) {
    const m = String(localHHMM || "").match(/^(\d{1,2}):(\d{2})/);
    if (!utcMs || !m) return null;
    const d = new Date(utcMs);
    let diff = +m[1] * 60 + +m[2] - (d.getUTCHours() * 60 + d.getUTCMinutes());
    if (diff > 14 * 60) diff -= 1440;
    if (diff < -12 * 60) diff += 1440;
    return Math.round(diff / 15) * 15;
  }
  function formatOffset(min) {
    if (min === null || min === void 0) return "";
    if (min === 0) return "UTC±0";
    const a = Math.abs(min);
    return `UTC${min > 0 ? "+" : "−"}${Math.floor(a / 60)}${a % 60 ? ":" + String(a % 60).padStart(2, "0") : ""}`;
  }
  var utcClock = (ms) => new Date(ms).toISOString().slice(11, 16) + " UTC";
  var utcStamp = (ms) => `${new Date(ms).toISOString().slice(0, 10)} ${utcClock(ms)}`;

  // src/infrastructure/storage/storage.js
  var SCHEMA_VERSION = 1;
  var KEYS = {
    watchlist: "fbref_watchlist_registry",
    // array of saved matches
    power: "fbref_power_dates",
    // { "<teamId>/<teamId>": { url, powerDate, count, dates, savedAt } }
    oddsSettings: "fbref_odds_settings",
    // { enabled, autoFetch, apiKey, book ('1xbet' | 'marathonbet', both providers), disabled (exceptions), allLeagues (all on the page), includeWomen, oddspapiKey }
    oddsCache: "fbref_odds_cache",
    // before 2.9.0: { "YYYY-MM-DD": { "<league key>": { at, events } } } (moved into oddsLeagues)
    oddspapiCredits: "fbref_oddspapi_credits",
    // { limit, used, at, books: [bookmaker slugs] } from OddsPapi's /v4/account
    oddsLeagues: "fbref_odds_leagues",
    // { "<league key>": { at, events, dates: ["YYYY-MM-DD" asked for] } }
    oddsCredits: "fbref_odds_credits",
    // { remaining, used, at }
    picks: "fbref_odds_picks",
    // { "<match id>": "1" | "X" | "2" | "1X" | "12" | "X2" }
    meta: "fbref_tools_meta",
    // { schema, version, updatedAt }
    wfDays: "fbref_wf_days",
    // { "YYYY-MM-DD": { at, games: [...] } } worldfootball day lists
    wfHistory: "fbref_wf_history",
    // { "<wf id>/<wf id>": { teams, matches, at, url, fbrefPairs, accepted } }
    wfPending: "fbref_wf_pending",
    // { fbrefUrl, pairKey, teams, date, utc, wfMatchId, at } trip in progress
    wfSettings: "fbref_wf_settings",
    // { include }
    teamAliases: "fbref_team_aliases",
    // { "<fbref name, lower case>": ["<worldfootball name>", ...] }
    geoTeams: "fbref_geo_teams",
    // { "<squad id>": { at, team: { qid, name, grounds } } } from Wikidata
    geoVenues: "fbref_geo_venues",
    // { "<venue>|<squad id>": { level, lat, lon, label, source, note, at } }
    geoManual: "fbref_geo_manual",
    // { "<venue>": { lat, lon, label, at } } your fixes
    geoSettings: "fbref_geo_settings",
    // { osm }
    formLinks: "fbref_form_links",
    // { "<squad id>/<squad id>": { at, utc, compId, date, home: {id, name, path}, away: {id, name, path} } } from the day's matches
    formTeams: "fbref_form_teams",
    // { "<squad id>": { at, path, games: [...], next } } read from FBref team pages
    formState: "fbref_form_state",
    // { lastAt, pausedUntil } spacing and pause for FBref team pages
    xgSettings: "fbref_xg_settings",
    // { show: 'full' (HxG, AxG, xGdiff) | 'basic' (HxG, AxG) | 'off' }
    matchBrowser: "fbref_match_browser",
    // { on } the match browser (second tab beside the day's matches)
    xgDays: "fbref_xg_days"
    // { "YYYY-MM-DD": { at, games: [{ id, path, h, a, xh, xa, t }], next, from } } xGaura lists (7 days)
  };
  var BACKUP_KEYS = [
    "watchlist",
    "power",
    "oddsSettings",
    "picks",
    "wfHistory",
    "wfSettings",
    "teamAliases",
    "geoManual",
    "geoSettings",
    "xgSettings"
  ];
  function readObj(key, fallback) {
    let v = GM_getValue(key, fallback);
    if (typeof v === "string") {
      try {
        v = JSON.parse(v);
      } catch (e) {
        v = fallback;
      }
    }
    return v && typeof v === "object" ? v : fallback;
  }
  function readMap(key) {
    const v = readObj(key, {});
    return v && !Array.isArray(v) ? v : {};
  }
  function readList(key) {
    const v = readObj(key, []);
    return Array.isArray(v) ? v : [];
  }
  function write(key, value) {
    GM_setValue(key, value);
  }
  function onChange(key, fn) {
    if (typeof GM_addValueChangeListener !== "function") return;
    GM_addValueChangeListener(key, (name, oldValue, newValue, remote) => fn(newValue, remote));
  }
  function ensureSchema(version) {
    const meta = readMap(KEYS.meta);
    if (meta.schema === SCHEMA_VERSION && meta.version === version) return;
    write(KEYS.meta, { schema: SCHEMA_VERSION, version, updatedAt: Date.now() });
  }
  function exportData(version) {
    const data = {};
    for (const name of BACKUP_KEYS) data[name] = GM_getValue(KEYS[name], null);
    return { app: "fbref-tools", schema: SCHEMA_VERSION, version, exportedAt: (/* @__PURE__ */ new Date()).toISOString(), data };
  }
  function checkBackup(backup) {
    if (!backup || backup.app !== "fbref-tools" || typeof backup.data !== "object") {
      throw new Error("This is not an FBref Tools backup file.");
    }
    if (backup.schema > SCHEMA_VERSION) {
      throw new Error(`This backup is from a newer version (schema ${backup.schema}). Update the script first.`);
    }
    const d = backup.data;
    const parse = (v) => typeof v === "string" ? (() => {
      try {
        return JSON.parse(v);
      } catch (e) {
        return null;
      }
    })() : v;
    const list = parse(d.watchlist);
    return {
      matches: Array.isArray(list) ? list.length : 0,
      powerDates: parse(d.power) && typeof parse(d.power) === "object" ? Object.keys(parse(d.power)).length : 0,
      picks: parse(d.picks) && typeof parse(d.picks) === "object" ? Object.keys(parse(d.picks)).length : 0,
      histories: parse(d.wfHistory) && typeof parse(d.wfHistory) === "object" ? Object.keys(parse(d.wfHistory)).length : 0,
      hasSettings: !!d.oddsSettings,
      exportedAt: backup.exportedAt || ""
    };
  }
  function importData(backup) {
    checkBackup(backup);
    for (const name of BACKUP_KEYS) {
      if (backup.data[name] !== void 0 && backup.data[name] !== null) write(KEYS[name], backup.data[name]);
    }
  }

  // src/infrastructure/storage/backup.js
  function backupSection({ version, onImported }) {
    const status = el(
      "p",
      { class: "fd-hint" },
      "Saves your watchlist, power dates, selected odds and settings (including your API key) to a file."
    );
    function download() {
      const blob = new Blob([JSON.stringify(exportData(version), null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = el("a", { href: url, download: `fbref-tools-backup-${todayISO()}.json` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e3);
      status.className = "fd-ok";
      status.textContent = "Backup downloaded. It contains your API key: keep it private.";
    }
    const file = el("input", {
      type: "file",
      accept: "application/json,.json",
      style: "display:none",
      on: {
        change: async (e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = "";
          if (!f) return;
          try {
            const backup = JSON.parse(await f.text());
            const s = checkBackup(backup);
            const when = s.exportedAt ? ` from ${s.exportedAt.slice(0, 10)}` : "";
            if (!confirm(
              `Restore this backup${when}?

${s.matches} saved match(es), ${s.powerDates} power date(s), ${s.picks} selected odd(s)${s.hasSettings ? ", settings" : ""}.

This replaces what is saved now.`
            ))
              return;
            importData(backup);
            onImported();
          } catch (err) {
            status.className = "fd-err";
            status.textContent = `⚠️ ${err instanceof SyntaxError ? "That file is not valid JSON." : err.message}`;
          }
        }
      }
    });
    return [
      el("h4", {}, "Backup"),
      el(
        "div",
        { class: "fd-row" },
        el("button", { class: "fd-small-btn", type: "button", on: { click: download } }, "Export"),
        el("button", { class: "fd-small-btn", type: "button", on: { click: () => file.click() } }, "Import"),
        file
      ),
      status
    ];
  }

  // src/shared/pair-key.js
  var pairKey = (a, b) => a && b ? [a, b].sort().join("/") : null;
  function keyFromHref(href) {
    const m = String(href || "").match(/\/en\/stathead\/matchup\/teams\/([A-Za-z0-9]{8})\/([A-Za-z0-9]{8})/);
    return m ? pairKey(m[1], m[2]) : null;
  }

  // src/shared/team-match.js
  var STOP = /* @__PURE__ */ new Set([
    // Women's-team suffixes: FBref writes "Manchester City", odds feeds "Manchester City Women".
    "women",
    "womens",
    "ladies",
    "femenino",
    "feminino",
    "frauen",
    "fc",
    "afc",
    "cf",
    "sc",
    "ac",
    "ssc",
    "as",
    "cd",
    "ud",
    "rcd",
    "sv",
    "vfl",
    "vfb",
    "tsg",
    "fk",
    "sk",
    "bk",
    "sl",
    "gd",
    "ss",
    "us",
    "nk",
    "hnk",
    "gnk",
    "kv",
    "krc",
    "kaa",
    "rsc",
    "bsc",
    "pfc",
    "ofk",
    "rc",
    "sd",
    "ks",
    "cs",
    "ca",
    "se",
    "ec",
    "cr",
    "ad",
    "rb",
    "spvgg",
    "club",
    "clube",
    "de",
    "del",
    "da",
    "do",
    "the",
    "and",
    "calcio",
    "1"
  ]);
  var TOKEN_ALIASES = { utd: "united", munchen: "munich", st: "saint", dep: "deportivo" };
  var NAME_ALIASES = {
    "nott ham forest": "nottingham forest",
    wolves: "wolverhampton wanderers",
    spurs: "tottenham hotspur",
    "paris s g": "paris saint germain",
    psg: "paris saint germain",
    internazionale: "inter milan",
    qpr: "queens park rangers",
    "sporting cp": "sporting lisbon",
    "athletic club": "athletic bilbao",
    "mk dons": "milton keynes dons"
  };
  var FOLD = { ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ł: "l", ı: "i", þ: "th", ð: "d" };
  var normCache = /* @__PURE__ */ new Map();
  function norm(name) {
    if (normCache.has(name)) return normCache.get(name);
    let s = String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[øæœßđłıþð]/g, (c) => FOLD[c]).replace(/\b[a-z](?:\.[a-z])+\.?(?![a-z])/g, (m) => m.replace(/\./g, "")).replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
    s = s.replace(/\b[a-z](?: [a-z]\b)+/g, (m) => m.replace(/ /g, ""));
    s = NAME_ALIASES[s] || s;
    const toks = s.split(" ").map((t) => TOKEN_ALIASES[t] || t).filter((t) => t && !STOP.has(t));
    normCache.set(name, toks);
    return toks;
  }
  var sameWord = (x, y) => x === y || x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x) || x.endsWith(y) || y.endsWith(x));
  function similarity(a, b) {
    const A = norm(a), B = norm(b);
    if (!A.length || !B.length) return 0;
    if (A.join("") === B.join("")) return 1;
    const used = /* @__PURE__ */ new Set();
    let hit = 0;
    for (const x of A) {
      const j = B.findIndex((y, idx) => !used.has(idx) && sameWord(x, y));
      if (j >= 0) {
        used.add(j);
        hit++;
      }
    }
    const dice = 2 * hit / (A.length + B.length);
    const shorter = A.length <= B.length ? A : B;
    const contained = hit === shorter.length && shorter.some((t) => t.length >= 3);
    return contained ? Math.max(dice, 0.8) : dice;
  }
  var bestSimilarity = (names, other) => Math.max(0, ...names.filter(Boolean).map((n2) => similarity(n2, other)));

  // src/shared/same-match.js
  var BOTH_TEAMS = 0.6;
  var CLEAR = 0.9;
  var LOOSE = 0.4;
  var SAME_KICKOFF = 5 * 6e4;
  var SAME_GAME = 3 * 36e5;
  var SAME_DAY = 36 * 36e5;
  var words = (name) => norm(name).filter((w) => w.length >= 3);
  var shareWord = (names, others) => {
    const known = new Set(others.flatMap(words));
    return names.some((n2) => words(n2).some((w) => known.has(w)));
  };
  var nameScore = (names, others) => Math.max(0, ...others.filter(Boolean).map((o) => bestSimilarity(names, o)));
  function pairTeams(a, b) {
    const score = (swapped2) => {
      const home = nameScore(a.home, swapped2 ? b.away : b.home);
      const away = nameScore(a.away, swapped2 ? b.home : b.away);
      return { swapped: swapped2, home, away, lo: Math.min(home, away), hi: Math.max(home, away) };
    };
    const [straight, swapped] = [score(false), score(true)];
    const rank = (s) => s.lo + s.hi / 100;
    return rank(swapped) > rank(straight) ? swapped : straight;
  }
  function timeGap(fixture, candidate, anyTime) {
    let gap = null;
    let limit = SAME_DAY;
    const at = candidate.utc || candidate.near;
    if (fixture.utc && candidate.utc) {
      gap = Math.abs(fixture.utc - candidate.utc);
      limit = SAME_GAME;
    } else if (fixture.date && at) gap = Math.abs(Date.parse(`${fixture.date}T12:00:00Z`) - at);
    if (anyTime) return gap ?? 0;
    return gap !== null && gap <= limit ? gap : null;
  }
  var otherSex = (a, b) => typeof a.women === "boolean" && typeof b.women === "boolean" && a.women !== b.women;
  function findSameMatch(fixture, candidates, { oneTeam = false, anyTime = false } = {}) {
    let best = null;
    const clear = [];
    for (const candidate of candidates) {
      const gap = timeGap(fixture, candidate, anyTime);
      if (gap === null || otherSex(fixture, candidate)) continue;
      const sameKickoff = !!fixture.utc && !!candidate.utc && Math.abs(fixture.utc - candidate.utc) <= SAME_KICKOFF;
      const teams = pairTeams(fixture, candidate);
      const { lo, hi, swapped } = teams;
      if (sameKickoff && hi >= CLEAR) clear.push({ candidate, swapped });
      const weaker = teams.home <= teams.away ? "home" : "away";
      const loosely = lo >= LOOSE || shareWord(fixture[weaker], candidate[swapped ? otherSide(weaker) : weaker]);
      if (!(lo >= BOTH_TEAMS || sameKickoff && hi >= CLEAR && loosely)) continue;
      const score = lo + hi / 100;
      if (!best || score > best.score || score === best.score && gap < best.gap) best = { score, gap, candidate, swapped };
    }
    if (best) return { candidate: best.candidate, swapped: best.swapped };
    return oneTeam && clear.length === 1 ? clear[0] : null;
  }
  var otherSide = (side) => side === "home" ? "away" : "home";

  // src/shared/team-names.js
  var aliasKey = (n2) => String(n2 || "").trim().toLowerCase();
  var teamAliases = () => readMap(KEYS.teamAliases);
  function withAliases(names) {
    const map = teamAliases();
    const out = names.filter(Boolean);
    names.forEach((n2) => (map[aliasKey(n2)] || []).forEach((a) => out.includes(a) || out.push(a)));
    return out;
  }
  function learnAlias(fbrefName, otherNames) {
    if (!fbrefName) return;
    const map = teamAliases();
    const k = aliasKey(fbrefName);
    const list = new Set(map[k] || []);
    otherNames.filter(Boolean).forEach((n2) => list.add(n2));
    map[k] = [...list];
    write(KEYS.teamAliases, map);
  }

  // src/match-browser/match-browser.js
  var CHANNEL = "fbref-tools-match-browser";
  var TAG = "#match-browser";
  var TAB_NAME = "fbref-match-browser";
  var BASE = "https://fbref.com";
  var H2H_PATH = /^\/en\/stathead\/matchup\/teams\/[A-Za-z0-9]{8}\/[A-Za-z0-9]{8}/;
  var matchBrowser = {
    isOn: () => readMap(KEYS.matchBrowser).on === true,
    setOn: (on) => write(KEYS.matchBrowser, { on: !!on })
  };
  function isAllowedTarget(href) {
    try {
      const u = new URL(href, BASE);
      return u.origin === "https://fbref.com" && H2H_PATH.test(u.pathname);
    } catch {
      return false;
    }
  }
  function withTag(href) {
    const u = new URL(href, BASE);
    u.hash = TAG;
    return u.href;
  }
  function splitState(selfVisible, other) {
    if (!other) return "none";
    return selfVisible && other.visible ? "split" : "hidden";
  }

  // src/match-browser/ui/opener.js
  var H2H = 'a[href*="/en/stathead/matchup/teams/"]';
  var DAY_URL = /^https:\/\/fbref\.com\/en\/matches\/\d{4}-\d{2}-\d{2}$/;
  var BEAT = 1500;
  var ACK_WAIT = 700;
  var STALE = 4e3;
  var MATCH_BROWSER_CSS = `
    #fd-saved-list-panel .fd-panel-header button.fd-mb-on { background: #d4af37; color: #01371a; border-radius: 4px; }
    tr.fd-mb-row td, tr.fd-mb-row th { box-shadow: inset 0 -2px 0 #1565c0; background-color: #e3f0ff !important; }
    /* Room for the split: the columns that matter least while games are opened beside the table. */
    body.fd-mb-compact table [data-stat="score"], body.fd-mb-compact table [data-stat="attendance"],
    body.fd-mb-compact table [data-stat="referee"], body.fd-mb-compact table [data-stat="gameweek"],
    body.fd-mb-compact table [data-stat="round"] { display: none !important; }
    #fd-mb { position: fixed; left: 20px; bottom: 20px; z-index: 99997; font: 13px sans-serif; color: #01371a;
        background: #fff; border: 2px solid #01371a; border-radius: 8px; box-shadow: 0 6px 14px rgba(0,0,0,.25);
        max-width: 340px; padding: 10px 12px; }
    #fd-mb .fd-mb-h { font-weight: bold; margin-bottom: 4px; }
    #fd-mb .fd-mb-diag { color: #666; font-size: 11px; margin-top: 4px; }
    #fd-mb .fd-mb-btns { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
    #fd-mb button { cursor: pointer; border: 1px solid #01371a; background: #fff; color: #01371a; border-radius: 4px; padding: 3px 8px; font-size: 12px; }
    #fd-mb button.fd-mb-main { background: #01371a; color: #fff; }
    #fd-mb[data-mode="chip"] { padding: 5px 10px; border-radius: 16px; display: flex; gap: 8px; align-items: center; }
    #fd-mb[data-mode="chip"] .fd-mb-h { margin: 0; }
    #fd-mb[data-mode="chip"] .fd-mb-diag { margin: 0; }
    #fd-mb[hidden] { display: none !important; }
`;
  function createMatchBrowser() {
    const ch = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
    let on = matchBrowser.isOn();
    let other = null;
    let promptOpen = on;
    let dismissed = false;
    let wasSplit = false;
    let beat = 0;
    let n2 = 0;
    const waiting = /* @__PURE__ */ new Map();
    let box2 = null;
    let sig = "";
    let settled = false;
    let openedAt = 0;
    let awayAt = 0;
    let loadedAt = 0;
    let notice = "";
    let onState = () => {
    };
    const present = () => !!other && Date.now() - other.at < STALE;
    const state2 = () => splitState(document.visibilityState === "visible", present() ? other : null);
    const send2 = (m) => ch && ch.postMessage({ from: "opener", ...m });
    function openTab(url) {
      openedAt = Date.now();
      awayAt = 0;
      try {
        GM_openInTab(withTag(url || `${location.origin}/en/matches/`), { active: false, insert: true });
      } catch (err) {
        console.warn("[FBref Tools] Could not open the match browser tab:", err);
      }
    }
    function highlight(href) {
      const key = keyFromHref(href);
      document.querySelectorAll("tr.fd-mb-row").forEach((r) => r.classList.remove("fd-mb-row"));
      if (!key) return;
      for (const a of document.querySelectorAll(H2H)) {
        if (keyFromHref(a.getAttribute("href")) !== key) continue;
        const row = a.closest("tr");
        if (row) row.classList.add("fd-mb-row");
        return;
      }
    }
    if (ch)
      ch.onmessage = (e) => {
        const m = e.data || {};
        if (m.from !== "viewer") return;
        if (m.type === "pong") {
          other = { visible: !!m.visible, w: m.w, ow: m.ow, at: Date.now() };
          update();
        } else if (m.type === "ack") {
          clearTimeout(waiting.get(m.n));
          waiting.delete(m.n);
        } else if (m.type === "day" && DAY_URL.test(m.url)) {
          send2({ type: "dayack" });
          if (location.href.split("#")[0] !== m.url) location.assign(m.url);
        } else if (m.type === "away") {
          awayAt = Date.now();
          update();
        } else if (m.type === "loaded") {
          loadedAt = Date.now();
          other = { ...other || { visible: false }, at: Date.now() };
          highlight(m.href);
          update();
        }
      };
    function onClick(e) {
      if (!on) return;
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest(H2H) : null;
      if (!a) return;
      e.preventDefault();
      go(
        /** @type {HTMLAnchorElement} */
        a.href
      );
      highlight(a.getAttribute("href"));
    }
    const away = () => !present() && awayAt > loadedAt && Date.now() - awayAt < 30 * 60 * 1e3;
    function go(url) {
      if (away()) {
        notice = "The second tab is on another site: use ← Back to FBref there first.";
        setTimeout(() => {
          notice = "";
          update();
        }, 5e3);
        update();
        return;
      }
      n2++;
      const mine = n2;
      if (state2() !== "split" && !dismissed) promptOpen = true;
      send2({ type: "go", url, n: mine });
      waiting.set(
        mine,
        setTimeout(() => {
          waiting.delete(mine);
          other = null;
          openTab(url);
          update();
        }, ACK_WAIT)
      );
      update();
    }
    function diag() {
      if (notice) return notice;
      if (away()) return "second tab: away on another site (← Back to FBref returns it)";
      if (!present()) return Date.now() - openedAt < 8e3 ? "second tab: opening…" : "second tab: not found";
      const w = other.w ? `, ${other.w} px` : "";
      return `second tab: ${other.visible ? "visible" : "hidden"}${w}`;
    }
    function update() {
      const s = state2();
      if (s === "split") {
        promptOpen = false;
        wasSplit = true;
      } else if (wasSplit) {
        wasSplit = false;
        dismissed = false;
      }
      onState(s);
      if (settled) draw(s);
    }
    function draw(s) {
      if (!on) {
        if (box2) box2.hidden = true;
        sig = "";
        return;
      }
      const next = [s, promptOpen, diag()].join("|");
      if (box2 && !box2.hidden && next === sig) return;
      sig = next;
      if (!box2) {
        box2 = el("div", { id: "fd-mb" });
        document.body.appendChild(box2);
      }
      box2.hidden = false;
      const show = (...nodes) => box2.replaceChildren(...nodes.filter(Boolean));
      const off = el("button", { type: "button", title: "Turn the match browser off", on: { click: () => set(false) } }, "Turn off");
      if (promptOpen && s !== "split") {
        box2.dataset.mode = "prompt";
        show(
          el("div", { class: "fd-mb-h" }, "⇆ Match browser: open Split View"),
          el(
            "div",
            {},
            "In the tab bar, hold Alt and click the “⇆ Match browser” tab (or right-click it → Open in Split View). This message goes away when the two sides are on screen."
          ),
          el("div", { class: "fd-mb-diag" }, diag()),
          el(
            "div",
            { class: "fd-mb-btns" },
            s === "none" && (away() || Date.now() - openedAt >= 8e3) ? el("button", { type: "button", class: "fd-mb-main", on: { click: () => openTab() } }, "Open the tab again") : null,
            el(
              "button",
              {
                type: "button",
                on: {
                  click: () => {
                    dismissed = true;
                    promptOpen = false;
                    draw(state2());
                  }
                }
              },
              "Continue without split"
            ),
            off
          )
        );
      } else {
        box2.dataset.mode = "chip";
        show(
          el("span", { class: "fd-mb-h" }, `⇆ Match browser · ${s === "split" ? "split" : "not split"}`),
          el("span", { class: "fd-mb-diag" }, diag()),
          s === "none" ? el("button", { type: "button", on: { click: () => openTab() } }, "Open tab") : null,
          s === "split" ? null : el(
            "button",
            {
              type: "button",
              on: {
                click: () => {
                  dismissed = false;
                  promptOpen = true;
                  draw(state2());
                }
              }
            },
            "Steps"
          ),
          el("button", { type: "button", title: "Turn the match browser off", on: { click: () => set(false) } }, "✕")
        );
      }
    }
    function ping() {
      send2({ type: "ping", n: ++n2 });
      if (other && !present()) other = null;
      update();
    }
    function startBeat() {
      if (beat) return;
      document.addEventListener("click", onClick, false);
      beat = setInterval(ping, BEAT);
      setTimeout(() => {
        settled = true;
        update();
      }, 800);
      ping();
    }
    function set(next) {
      on = next;
      document.body.classList.toggle("fd-mb-compact", on);
      matchBrowser.setOn(next);
      if (next) {
        dismissed = false;
        promptOpen = true;
        settled = true;
        if (!present()) openTab();
        startBeat();
      } else {
        send2({ type: "close" });
        clearInterval(beat);
        beat = 0;
        document.removeEventListener("click", onClick, false);
        for (const t of waiting.values()) clearTimeout(t);
        waiting.clear();
        other = null;
        settled = false;
        sig = "";
        if (box2) box2.hidden = true;
        document.querySelectorAll("tr.fd-mb-row").forEach((r) => r.classList.remove("fd-mb-row"));
      }
      update();
    }
    return {
      isOn: () => on,
      toggle: () => set(!on),
      // the page just opened: carry on if it was left on
      start() {
        document.body.classList.toggle("fd-mb-compact", on);
        if (on) startBeat();
      },
      // for the panel button
      onState: (fn) => {
        onState = fn;
      },
      state: state2
    };
  }

  // src/match-browser/ui/viewer.js
  var FLAG = "fbref_match_browser_tab";
  function flagged() {
    try {
      return sessionStorage.getItem(FLAG) === "1";
    } catch {
      return false;
    }
  }
  function isViewer() {
    return location.hash === TAG || window.name === TAB_NAME || flagged();
  }
  function isPlaceholder() {
    return location.hash === TAG && /^\/en\/matches\/?(\d{4}-\d{2}-\d{2}\/?)?$/.test(location.pathname);
  }
  function showPlaceholder() {
    document.title = "⇆ Match browser";
    const box2 = document.createElement("div");
    box2.id = "fd-mb-placeholder";
    box2.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#f4f7f5;display:flex;align-items:center;justify-content:center;font:16px sans-serif;color:#01371a;text-align:center;padding:2em";
    box2.textContent = "⇆ Match browser. Click a Head-to-Head link on the day’s matches page in the other tab and it opens here.";
    document.body.appendChild(box2);
  }
  function askMatchesPageToShow(url) {
    return new Promise((resolve) => {
      if (typeof BroadcastChannel === "undefined") return resolve(false);
      const ch = new BroadcastChannel(CHANNEL);
      const done = (ok) => {
        clearTimeout(timer);
        ch.close();
        resolve(ok);
      };
      const timer = setTimeout(() => done(false), 700);
      ch.onmessage = (e) => {
        if (e.data && e.data.from === "opener" && e.data.type === "dayack") done(true);
      };
      ch.postMessage({ from: "viewer", type: "day", url });
    });
  }
  function startViewer() {
    if (!isViewer()) return false;
    window.name = TAB_NAME;
    try {
      sessionStorage.setItem(FLAG, "1");
    } catch {
    }
    if (typeof BroadcastChannel === "undefined") return false;
    const ch = new BroadcastChannel(CHANNEL);
    const send2 = (m) => ch.postMessage({ from: "viewer", ...m });
    let loading2 = false;
    window.addEventListener("pagehide", () => {
      if (!loading2) send2({ type: "away" });
    });
    ch.onmessage = (e) => {
      const m = e.data || {};
      if (m.from !== "opener") return;
      if (m.type === "ping") {
        send2({
          type: "pong",
          n: m.n,
          visible: document.visibilityState === "visible",
          w: window.innerWidth,
          ow: window.outerWidth,
          href: location.href
        });
      } else if (m.type === "go" && isAllowedTarget(m.url)) {
        send2({ type: "ack", n: m.n });
        loading2 = true;
        location.assign(withTag(m.url));
      } else if (m.type === "close") {
        window.close();
      }
    };
    if (isPlaceholder()) showPlaceholder();
    send2({ type: "loaded", href: location.href });
    return true;
  }

  // src/adapters/fbref/team-links.js
  var teamLink = (cell) => cell && cell.querySelector('a[href*="/en/squads/"]');
  function squadIdOf(cell) {
    const a = teamLink(cell);
    const m = a && a.getAttribute("href").match(/\/en\/squads\/([A-Za-z0-9]{8})\//);
    return m ? m[1] : null;
  }
  function fullNameOf(cell) {
    const a = teamLink(cell);
    const m = a && a.getAttribute("href").match(/\/([^/]+)-Stats(?:$|[?#])/);
    return m ? decodeURIComponent(m[1]).replace(/-/g, " ") : "";
  }

  // src/adapters/fbref/women.js
  var WOMEN_COMPS = new Set(
    [
      // International
      106,
      180,
      161,
      162,
      158,
      157,
      156,
      181,
      // England, Spain, France, Germany, Italy
      189,
      230,
      193,
      183,
      520,
      208,
      // Other leagues
      196,
      286,
      296,
      206,
      893,
      195,
      185,
      894,
      187,
      182,
      884,
      340
    ].map(String)
  );
  var WOMEN_SQUAD = /\/en\/squads\/[0-9a-f]{8}\/[^/?#]*-Women-Stats/;
  var SQUAD = /\/en\/squads\/[0-9a-f]{8}\//;
  var COMP = /\/en\/comps\/(\d+)\//;
  function mostlyWomenSquads(root) {
    const links = [...root.querySelectorAll('a[href*="/en/squads/"]')].map((a) => a.getAttribute("href") || "").filter((h) => SQUAD.test(h));
    return links.length >= 2 && links.filter((h) => WOMEN_SQUAD.test(h)).length * 2 >= links.length;
  }
  var isWomenTable = (table2, compId) => WOMEN_COMPS.has(String(compId)) || mostlyWomenSquads(table2);
  function isWomenMatchup(root) {
    const comps = [...root.querySelectorAll('a[href*="/en/comps/"]')].map((a) => ((a.getAttribute("href") || "").match(COMP) || [])[1]);
    return comps.some((id) => id && WOMEN_COMPS.has(id)) || mostlyWomenSquads(root);
  }
  var womenName = (name) => /\b(women|womens|ladies|femenin[ao]|feminin[ao]|frauen|dames)\b|\(w\)/i.test(name) ? name : `${name} (Women)`;
  var womenBadge = () => el(
    "span",
    {
      class: "fbt-women",
      title: "Women's competition",
      style: "display:inline-block;margin-left:6px;padding:0 6px;border-radius:4px;background:#ad1457;color:#fff;font:bold 11px/17px system-ui,sans-serif;vertical-align:middle;letter-spacing:0;text-transform:none"
    },
    "W"
  );
  var womenLabel = (name) => [womenName(name), womenBadge()];

  // src/adapters/fbref/daily-page.js
  var LOG = "[FBref Watchlist]";
  var UNPLAYABLE = /postponed|cancel|abandon|suspend|awarded/i;
  function dateFromHref(a) {
    const m = a && a.getAttribute("href") && a.getAttribute("href").match(/\/en\/matches\/(\d{4}-\d{2}-\d{2})\/?$/);
    return m ? m[1] : null;
  }
  function getPageDate() {
    const path = location.pathname;
    const direct = path.match(/^\/en\/matches\/(\d{4}-\d{2}-\d{2})\/?$/);
    if (direct) return direct[1];
    if (!/^\/en\/matches\/?$/.test(path)) return null;
    const h1 = document.querySelector("h1");
    const hm = h1 && h1.textContent.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
    if (hm) {
      const mi = MONTHS.indexOf(hm[1].toLowerCase());
      if (mi >= 0) return isoFromParts(hm[3], mi + 1, Number(hm[2]));
    }
    const prev2 = dateFromHref(document.querySelector(".prevnext a.prev"));
    if (prev2) return addDays(prev2, 1);
    const next = dateFromHref(document.querySelector(".prevnext a.next"));
    if (next) return addDays(next, -1);
    console.warn(`${LOG} Could not read the page date; using your local date.`);
    return todayISO();
  }
  var scheduleTables = () => [...document.querySelectorAll("table.stats_table")];
  function compIdOf(table2) {
    const m = (table2.id || "").match(/^sched_.+_(\d+)$/);
    return m ? m[1] : null;
  }
  function compNames(table2) {
    const caption = table2.querySelector("caption");
    const rawCaption = caption ? caption.textContent.trim() : "";
    const capLink = caption && caption.querySelector("a");
    const comp = clean(capLink ? capLink.textContent : rawCaption.replace(/\s*Table$/i, "")) || "Unknown Competition";
    const legacyComp = caption ? rawCaption.replace(" Table", "") : "Unknown Competition";
    return { comp, legacyComp };
  }
  function pageCompetitions() {
    const out = [];
    scheduleTables().forEach((t) => {
      const compId = compIdOf(t);
      if (!compId) return;
      const cap = t.querySelector("caption a") || t.querySelector("caption");
      const name = clean(cap ? cap.textContent.replace(/\s*Table$/, "") : t.id);
      let games = 0;
      t.querySelectorAll("tbody tr").forEach((r) => {
        if (!r.querySelector('[data-stat="home_team"]')) return;
        const score = cellText(r.querySelector('[data-stat="score"]'));
        const notes = cellText(r.querySelector('[data-stat="notes"]'));
        if (!score && !UNPLAYABLE.test(notes)) games++;
      });
      out.push({ compId, name, games, women: isWomenTable(t, compId) });
    });
    return out;
  }
  var teamName = (cell) => cellText(cell.querySelector("a") || cell);
  function readRow(row, { pageDate, comp, legacyComp, compId, women = false }) {
    const homeCell = row.querySelector('[data-stat="home_team"]');
    const awayCell = row.querySelector('[data-stat="away_team"]');
    if (!homeCell || !awayCell) return null;
    const home = teamName(homeCell);
    const away = teamName(awayCell);
    if (!home || !away) return null;
    const timeCell = row.querySelector('[data-stat="start_time"]');
    const reportLink = row.querySelector('[data-stat="match_report"] a[href]');
    const h2hLink = row.querySelector('a[href*="/en/stathead/matchup/teams/"]');
    const h2hKey = h2hLink && keyFromHref(h2hLink.getAttribute("href")) || pairKey(squadIdOf(homeCell), squadIdOf(awayCell));
    const epoch = timeCell && Number((timeCell.querySelector("[data-venue-epoch]") || {}).getAttribute?.("data-venue-epoch"));
    return {
      h2hKey,
      compId,
      utc: epoch ? epoch * 1e3 : null,
      homeNames: [home, fullNameOf(homeCell)],
      awayNames: [away, fullNameOf(awayCell)],
      id: `${pageDate}|${comp}|${home}|${away}`,
      // The ID v4 would have built, so earlier saves are still recognised.
      legacyId: `${pageDate}|${legacyComp}|${homeCell.textContent.trim()}|${awayCell.textContent.trim()}`,
      record: {
        date: pageDate,
        comp,
        home,
        away,
        time: timeCell ? cellText(timeCell.querySelector(".venuetime") || timeCell) : "",
        score: cellText(row.querySelector('[data-stat="score"]')),
        notes: cellText(row.querySelector('[data-stat="notes"]')),
        url: reportLink ? reportLink.href : "",
        // Shown as "(Women)" + W; not part of the id, so saved entries keep matching.
        ...women ? { women: true } : {}
      }
    };
  }
  function markWomenHeading(table2) {
    const wrap = document.getElementById(`all_${table2.id}`) || table2.closest(".table_wrapper");
    const h2 = wrap && wrap.querySelector(".section_heading h2");
    if (h2 && !h2.querySelector(".fbt-women")) h2.append(womenBadge());
  }
  var starCell = (row) => row.querySelector('[data-stat="notes"]') || row.querySelector('[data-stat="match_report"]') || row.lastElementChild;

  // src/adapters/fbref/matchup-page.js
  var MATCHUP_PAGES = /^\/en\/stathead\/matchup\/teams\/[A-Za-z0-9]{8}\/[A-Za-z0-9]{8}(\/|$)/;
  var historyTable = () => document.querySelector("table.stats_table") || document.querySelector("table");
  var SWITCHER = '.filter.switcher[data-controls="#switcher_games_history"]';
  function fbrefSwitcher() {
    const el2 = document.querySelector(SWITCHER);
    return el2 && el2.getClientRects().length > 0 ? el2 : null;
  }
  function switcherSpot(table2) {
    const before = document.getElementById("switcher_games_history") || document.getElementById("div_games_history_all") || table2 && table2.closest(".table_container");
    return before && before.parentElement ? { parent: before.parentElement, before } : null;
  }
  var cells = (row) => ({
    dateCell: row.querySelector('td[data-stat="date"]') || row.querySelector('th[data-stat="date"]') || row.querySelector("td"),
    scoreCell: row.querySelector('td[data-stat="score"]'),
    homeCell: row.querySelector('td[data-stat="home_team"]') || row.querySelector('td[data-stat="home"]'),
    awayCell: row.querySelector('td[data-stat="away_team"]') || row.querySelector('td[data-stat="away"]')
  });
  function namesWithoutMeetings(table2) {
    const two = (list) => {
      const names = [...new Set(list.map((s) => s.trim()).filter(Boolean))];
      return names.length === 2 ? names : null;
    };
    const fixtures = [...table2.querySelectorAll("tbody tr")].map(cells).filter((c) => c.dateCell && c.homeCell && c.awayCell);
    const heading = document.querySelector("h1");
    const m = heading && heading.textContent.match(/^\s*(.+?)\s+vs\.?\s+(.+?)\s+(?:Historical|Head-to-Head)/i);
    return two(fixtures.flatMap((c) => [c.homeCell.textContent, c.awayCell.textContent])) || two([...document.querySelectorAll("#sb_h2h .scorebox_team strong a")].map((a) => a.textContent)) || two(m ? [m[1], m[2]] : []) || [];
  }
  var playedRows = (table2) => [...table2.querySelectorAll("tbody tr")].map((row) => ({ row, ...cells(row) })).filter((c) => c.dateCell && c.scoreCell && c.homeCell && c.awayCell && /[–-]/.test(c.scoreCell.textContent));
  var dateText = (cell) => (cell.textContent.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/) || [cell.textContent.trim()])[0];
  function readHistory(table2) {
    const matches = playedRows(table2).map(({ row, dateCell, scoreCell, homeCell, awayCell }) => {
      const venueCell = row.querySelector('[data-stat="venue"]');
      return {
        dateStr: dateText(dateCell),
        score: scoreCell.textContent.trim(),
        home: homeCell.textContent.trim(),
        away: awayCell.textContent.trim(),
        venue: venueCell ? venueCell.textContent.trim() : ""
      };
    });
    const teams = [...new Set(matches.flatMap((m) => [m.home, m.away]))];
    const t = teams.length ? teams : namesWithoutMeetings(table2);
    return { matches, teams: [t[0] || "Home Team", t[1] || "Away Team"] };
  }
  var historyDates = (table2) => playedRows(table2).map(({ dateCell }) => ({ cell: dateCell, dateStr: dateText(dateCell) }));
  function readUpcoming(table2) {
    const out = [];
    const women = isWomenMatchup(table2);
    const txt = (row, stat) => {
      const c = row.querySelector(`[data-stat="${stat}"]`);
      return c ? c.textContent.trim() : "";
    };
    table2.querySelectorAll("tbody tr").forEach((row) => {
      const { dateCell, scoreCell, homeCell, awayCell } = cells(row);
      if (!dateCell || !homeCell || !awayCell) return;
      const date = (dateCell.textContent.match(/\d{4}-\d{2}-\d{2}/) || [])[0];
      const home = homeCell.textContent.trim(), away = awayCell.textContent.trim();
      if (!date || !home || !away || scoreCell && /\d/.test(scoreCell.textContent)) return;
      const vt = row.querySelector(".venuetime[data-venue-epoch]");
      const epoch = vt ? Number(vt.getAttribute("data-venue-epoch")) : NaN;
      out.push({
        date,
        utc: epoch > 0 ? epoch * 1e3 : null,
        localTime: vt ? vt.getAttribute("data-venue-time") || "" : "",
        home,
        away,
        homeNames: [home, fullNameOf(homeCell)].filter(Boolean),
        awayNames: [away, fullNameOf(awayCell)].filter(Boolean),
        homeSquad: squadIdOf(homeCell),
        awaySquad: squadIdOf(awayCell),
        comp: txt(row, "comp"),
        compId: ((row.querySelector('[data-stat="comp"] a[href*="/en/comps/"]') || {}).getAttribute?.("href") || "").match(
          /\/en\/comps\/(\d+)\//
        )?.[1] || null,
        round: txt(row, "round"),
        day: txt(row, "dayofweek"),
        venue: txt(row, "venue"),
        women
      });
    });
    return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  function nextGame(upcoming, today) {
    return upcoming.find((u) => u.date >= today) || upcoming[upcoming.length - 1] || null;
  }

  // src/domain/history/history-merge.js
  var MIN_NAME = 0.6;
  var MIN_OVERLAP = 0.6;
  var dayNum = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5);
  var near = (a, b) => Math.abs(dayNum(a) - dayNum(b)) <= 1;
  function parseScore(s) {
    const m = String(s || "").match(/(\d+)\s*[–-]\s*(\d+)/);
    return m ? [+m[1], +m[2]] : null;
  }
  function mergeHistory(fb, wf, fbTeams, { variants = fbTeams.map((t) => [t]), accepted = null } = {}) {
    const out = { ok: false, byHand: false, reason: "", names: null, added: [], overlap: { checked: 0, found: 0, disagree: 0 } };
    if (!wf || !wf.teams || wf.teams.length !== 2 || !Array.isArray(wf.matches)) {
      out.reason = "The saved worldfootball list is incomplete.";
      return out;
    }
    const [x, y] = wf.teams;
    const [A, B] = fbTeams;
    const first = wf.matches.reduce((d, m) => !d || m.date < d ? m.date : d, null);
    const inRange = first ? fb.filter((m) => m.dateStr >= first) : [];
    const tryMap = (names) => {
      let found = 0, disagree = 0;
      for (const f of inRange) {
        const s = parseScore(f.score);
        const w = wf.matches.find(
          (m) => near(m.date, f.dateStr) && (names[m.home] === f.home && names[m.away] === f.away || names[m.home] === f.away && names[m.away] === f.home)
        );
        if (!w) continue;
        if (s && names[w.home] === f.home && w.hg === s[0] && w.ag === s[1]) found++;
        else disagree++;
      }
      return { names, found, disagree };
    };
    const straight = tryMap({ [x.id]: A, [y.id]: B });
    const swapped = tryMap({ [x.id]: B, [y.id]: A });
    const nameScore2 = (a, b) => Math.min(bestSimilarity(variants[0], a.name), bestSimilarity(variants[1], b.name));
    let best;
    if (straight.found !== swapped.found) best = straight.found > swapped.found ? straight : swapped;
    else best = nameScore2(x, y) >= nameScore2(y, x) ? straight : swapped;
    out.names = best.names;
    out.overlap = { checked: inRange.length, found: best.found, disagree: best.disagree };
    if (inRange.length) {
      if (best.found / inRange.length < MIN_OVERLAP) {
        out.reason = `Only ${best.found} of FBref's ${inRange.length} meetings since ${first} are in the worldfootball list.`;
      }
    } else {
      const score = Math.max(nameScore2(x, y), nameScore2(y, x));
      if (score < MIN_NAME) {
        out.reason = `Team names don't match: worldfootball has ${x.name} and ${y.name}, FBref has ${A} and ${B}.`;
      }
    }
    if (out.reason) {
      const yours = accepted ? [accepted[x.id], accepted[y.id]] : [];
      if (!(yours.includes(A) && yours.includes(B))) return out;
      out.names = accepted;
      out.byHand = true;
    }
    for (const m of wf.matches) {
      const dup = fb.some((f) => near(f.dateStr, m.date));
      if (dup) continue;
      out.added.push({
        dateStr: m.date,
        home: out.names[m.home],
        away: out.names[m.away],
        score: `${m.hg}–${m.ag}`,
        venue: "",
        comp: m.comp || "",
        source: "wf"
      });
    }
    out.ok = true;
    return out;
  }

  // src/domain/history/wf-store.js
  var KEEP_DAYS = 7;
  var KEEP_HISTORIES = 300;
  var PENDING_TTL = 3 * 36e5;
  var wfPairKey = (a, b) => [a, b].sort().join("/");
  function saveDay(date, games) {
    if (!date || !games.length) return 0;
    const days = readMap(KEYS.wfDays);
    const byId = new Map((days[date] && days[date].games || []).map((g) => [g.id, g]));
    games.forEach((g) => byId.set(g.id, g));
    days[date] = { at: Date.now(), games: [...byId.values()] };
    Object.keys(days).sort().reverse().slice(KEEP_DAYS).forEach((d) => delete days[d]);
    write(KEYS.wfDays, days);
    return days[date].games.length;
  }
  var savedDays = () => readMap(KEYS.wfDays);
  var fixtureOf = (fx) => ({ utc: fx.utc, date: fx.date, women: fx.women, home: withAliases(fx.homeNames), away: withAliases(fx.awayNames) });
  var candidateOf = (g) => ({
    utc: g.tk ? g.t : null,
    near: g.t,
    home: [g.h, g.hs],
    away: [g.a, g.as],
    women: g.g ? g.g === "female" : void 0,
    game: g
  });
  function findGame(fx, games = null) {
    const list = games || Object.values(savedDays()).flatMap((d) => d.games || []);
    const hit = findSameMatch(fixtureOf(fx), list.map(candidateOf));
    return hit ? hit.candidate.game : null;
  }
  function candidateGames(fx, games) {
    const fixture = fixtureOf(fx);
    const scored = games.map((g) => ({ g, sc: pairTeams(fixture, candidateOf(g)) }));
    let pick;
    if (fx.utc) pick = scored.filter((x) => x.g.t && Math.abs(x.g.t - fx.utc) <= 15 * 6e4);
    if (!pick || !pick.length) pick = scored.filter((x) => x.sc.hi >= 0.5);
    return pick.sort((a, b) => b.sc.hi + b.sc.lo - a.sc.hi - a.sc.lo).slice(0, 8).map((x) => ({ ...x.g, swapped: x.sc.swapped }));
  }
  function setPending(p) {
    write(KEYS.wfPending, { ...p, at: Date.now() });
  }
  function getPending() {
    const p = readMap(KEYS.wfPending);
    return p.at && Date.now() - p.at < PENDING_TTL ? p : null;
  }
  function clearPending() {
    write(KEYS.wfPending, {});
  }
  function saveHistory(rec, fbrefPair = null) {
    if (!rec.teams) return null;
    const key = wfPairKey(rec.teams[0].id, rec.teams[1].id);
    const all = readMap(KEYS.wfHistory);
    const old = all[key] || {};
    const pairs = new Set(old.fbrefPairs || []);
    if (fbrefPair) pairs.add(fbrefPair);
    all[key] = { teams: rec.teams, matches: rec.matches, url: rec.url, at: Date.now(), fbrefPairs: [...pairs] };
    if (old.accepted) all[key].accepted = old.accepted;
    Object.entries(all).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(KEEP_HISTORIES).forEach(([k]) => delete all[k]);
    write(KEYS.wfHistory, all);
    return key;
  }
  function linkHistory(wfKey, fbrefPair) {
    const all = readMap(KEYS.wfHistory);
    const rec = all[wfKey];
    if (!rec || (rec.fbrefPairs || []).includes(fbrefPair)) return;
    rec.fbrefPairs = [...rec.fbrefPairs || [], fbrefPair];
    write(KEYS.wfHistory, all);
  }
  function acceptHistory(wfKey, fbrefPair, names) {
    const all = readMap(KEYS.wfHistory);
    const rec = all[wfKey];
    if (!rec) return;
    rec.accepted = { ...rec.accepted || {} };
    if (names) rec.accepted[fbrefPair] = names;
    else delete rec.accepted[fbrefPair];
    rec.fbrefPairs = [.../* @__PURE__ */ new Set([...rec.fbrefPairs || [], fbrefPair])];
    write(KEYS.wfHistory, all);
  }
  function discardHistory(wfKey) {
    const all = readMap(KEYS.wfHistory);
    if (!all[wfKey]) return;
    delete all[wfKey];
    write(KEYS.wfHistory, all);
  }
  function historyFor(fbrefPair, [teamA, teamB]) {
    const all = readMap(KEYS.wfHistory);
    for (const [key, rec] of Object.entries(all)) {
      if ((rec.fbrefPairs || []).includes(fbrefPair)) return { key, rec, linked: true };
    }
    let top2 = null;
    const teams = { home: withAliases([teamA]), away: withAliases([teamB]) };
    for (const [key, rec] of Object.entries(all)) {
      if (!rec.teams) continue;
      const [x, y] = rec.teams;
      const score = pairTeams(teams, { home: [x.name], away: [y.name] }).lo;
      if (score >= BOTH_TEAMS && (!top2 || score > top2.score)) top2 = { key, rec, linked: false, score };
    }
    return top2;
  }
  function wfSettings() {
    return { include: true, ...readMap(KEYS.wfSettings) };
  }
  function saveWfSettings(patch) {
    write(KEYS.wfSettings, { ...wfSettings(), ...patch });
  }

  // src/domain/history/meeting.js
  function goalsOf(score) {
    const [h, a] = String(score || "").replace(/[–—]/g, "-").split("-").map((x) => parseInt(x, 10));
    return isNaN(h) || isNaN(a) ? null : [h, a];
  }
  function meeting({ dateStr, home, away, score, venue = "", comp = "", source = "fbref" }) {
    const m = dateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const day2 = parseInt(m ? m[3] : dateStr.split(/[-/]/).pop().replace(/\D/g, ""), 10);
    if (isNaN(day2)) return null;
    const date = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(dateStr);
    const goals = goalsOf(score);
    return {
      dateStr,
      day: day2,
      month: date.getMonth(),
      time: date.getTime(),
      home,
      away,
      score,
      goals,
      winner: !goals || goals[0] === goals[1] ? "Draw" : goals[0] > goals[1] ? home : away,
      venue,
      comp,
      source
    };
  }

  // src/domain/history/match-history.js
  var tables = /* @__PURE__ */ new WeakMap();
  function fbrefPart(table2) {
    if (!tables.has(table2)) {
      const { matches, teams } = readHistory(table2);
      tables.set(table2, { teams, fbref: matches.map(meeting).filter(Boolean) });
    }
    return tables.get(table2);
  }
  function savedPart(fbref, teams, pairKey2) {
    const hit = pairKey2 ? historyFor(pairKey2, teams) : null;
    if (!hit) return { older: [], saved: null };
    const merge = mergeHistory(fbref, hit.rec, teams, {
      variants: teams.map((t) => withAliases([t])),
      accepted: (hit.rec.accepted || {})[pairKey2] || null
    });
    const older = merge.ok ? merge.added.map(meeting).filter(Boolean) : [];
    return { older, saved: { ok: merge.ok, merge, list: hit.rec, key: hit.key, linked: hit.linked } };
  }
  function matchHistory(table2) {
    const pairKey2 = keyFromHref(location.pathname);
    const { teams, fbref } = fbrefPart(table2);
    const { older, saved } = savedPart(fbref, teams, pairKey2);
    const { include } = wfSettings();
    return { pairKey: pairKey2, teams, fbref, older, include, meetings: include && older.length ? [...fbref, ...older] : fbref, saved };
  }
  var CHANGED = "fbref-tools:wf-changed";
  var historyChanged = () => document.dispatchEvent(new Event(CHANGED));
  function onHistoryChange(fn) {
    document.addEventListener(CHANGED, fn);
    onChange(KEYS.wfSettings, () => fn());
    onChange(KEYS.wfHistory, () => fn());
  }

  // src/domain/history/worldfootball.js
  var WF_ORIGIN = "https://www.worldfootball.net";
  var WF_DAY_PAGES = /^\/matches-today(\/.*)?$/;
  var WF_H2H_PAGES = /^\/match-report\/[^/]+\/[^/]+\/ma\d+\/[^/]+\/head-to-head\/?$/;
  var text = (root, sel) => {
    const n2 = root.querySelector(sel);
    return n2 ? clean(n2.textContent) : "";
  };
  var teamId = (a) => {
    const m = a && (a.getAttribute("href") || "").match(/\/teams\/(te\d+)\//);
    return m ? m[1] : null;
  };
  function isoFromDotted(s) {
    const m = String(s || "").match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
  }
  function reportPath(href) {
    const m = String(href || "").match(/(\/match-report\/[^/]+\/[^/]+\/ma\d+\/[^/]+\/)/);
    return m ? m[1] : null;
  }
  function dayPageDate(doc = document, path = location.pathname) {
    const m = path.match(/\/dn(\d{4}-\d{2}-\d{2})\/?/);
    if (m) return m[1];
    const cur = doc.querySelector(".jSlider li.current");
    if (cur) {
      const d = text(cur, ".day"), mo = text(cur, ".month").replace(".", ""), y = text(cur, ".year");
      if (d && mo && y) return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    return null;
  }
  function readDayPage(doc = document, path = location.pathname) {
    const root = doc.querySelector("#hs-content") || doc;
    const games = [];
    let comp = "";
    root.querySelectorAll(".competition-head, div.match[data-match_id]").forEach((n2) => {
      if (n2.classList.contains("competition-head")) {
        comp = text(n2, ":scope > a") || clean(n2.textContent);
        return;
      }
      const link = n2.querySelector(".match-result a[href]") || n2.querySelector(".match-more a[href]");
      const u = link && reportPath(link.getAttribute("href"));
      const h = text(n2, ".team-name-home") || text(n2, ".team-shortname-home");
      const a = text(n2, ".team-name-away") || text(n2, ".team-shortname-away");
      const t = Date.parse(n2.getAttribute("data-datetime") || "");
      if (!u || !h || !a) return;
      games.push({
        id: n2.getAttribute("data-match_id"),
        t: isNaN(t) ? null : t,
        tk: !n2.querySelector(".match-time-unknown") && !isNaN(t),
        h,
        a,
        hs: text(n2, ".team-shortname-home"),
        as: text(n2, ".team-shortname-away"),
        c: comp,
        g: n2.getAttribute("data-gender") || "",
        u
      });
    });
    return { date: dayPageDate(doc, path), games };
  }
  function readH2HPage(doc = document, path = location.pathname) {
    const board = doc.querySelector(".hs-scoreboard [data-match_id]");
    const side = (root, which) => {
      const a = root && root.querySelector(`.team-shortname-${which} a[href*="/teams/"]`);
      return a ? { id: teamId(a), name: clean(a.textContent) } : null;
    };
    let teams = board ? [side(board, "home"), side(board, "away")] : [null, null];
    const seen = /* @__PURE__ */ new Set();
    const rows = [];
    (doc.querySelector("#hs-content") || doc).querySelectorAll("tr.match[data-match_id]").forEach((r) => {
      const id = r.getAttribute("data-match_id");
      if (seen.has(id)) return;
      seen.add(id);
      if (!r.classList.contains("finished")) return;
      const score = text(r, ".match-result a").match(/^(\d+):(\d+)$/);
      const home = side(r, "home"), away = side(r, "away");
      const date = isoFromDotted(text(r, ".match-date"));
      if (!score || !home || !away || !date) return;
      const t = Date.parse(r.getAttribute("data-datetime") || "");
      rows.push({
        id,
        date,
        t: isNaN(t) ? null : t,
        rec: r.hasAttribute("data-datetime_end"),
        home: home.id,
        away: away.id,
        hg: +score[1],
        ag: +score[2],
        comp: text(r, ".season-name"),
        _names: [home, away]
      });
    });
    if ((!teams[0] || !teams[1]) && rows.length) teams = rows[0]._names;
    const ids = new Set(teams.filter(Boolean).map((x) => x.id));
    const matches = rows.filter((m2) => ids.has(m2.home) && ids.has(m2.away)).map(({ _names, ...m2 }) => m2);
    matches.sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : 0);
    const m = path.match(/\/ma(\d+)\//);
    return {
      matchId: board ? board.getAttribute("data-match_id") : m ? m[1] : null,
      utc: board ? Date.parse(board.getAttribute("data-datetime") || "") || null : null,
      teams: teams.every(Boolean) ? teams : null,
      matches,
      url: path
    };
  }

  // src/domain/history/worldfootball-ui/review.js
  function worldfootballReview({ pairKey: pairKey2, saved }, onDecide) {
    const { list, merge, key } = saved;
    const [x, y] = list.teams;
    const nameOf = { [x.id]: x.name, [y.id]: y.name };
    let names = merge.names;
    const n2 = list.matches.length;
    const done = () => {
      const p = getPending();
      if (p && p.pairKey === pairKey2) clearPending();
      onDecide();
    };
    const accept = () => {
      acceptHistory(key, pairKey2, names);
      saveWfSettings({ include: true });
      done();
    };
    const reject = () => {
      discardHistory(key);
      done();
    };
    const button2 = (cls, label, title, click) => el("button", { type: "button", class: `fd-btn ${cls}`, title, on: { click } }, label);
    const pairing = el("span", { class: "fd-review-pairs" });
    const drawPairing = () => {
      pairing.textContent = `${x.name} = ${names[x.id]} · ${y.name} = ${names[y.id]}`;
    };
    drawPairing();
    const swap = () => {
      names = { [x.id]: names[y.id], [y.id]: names[x.id] };
      drawPairing();
    };
    const rows = [...list.matches].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).flatMap((m) => [
      el("div", { class: "fd-date" }, m.date),
      el("div", { class: "fd-teams" }, `${nameOf[m.home]} vs ${nameOf[m.away]}`),
      el("div", { class: "fd-score" }, `${m.hg}–${m.ag}`),
      el("div", { class: "fd-venue", title: m.comp || "" }, m.comp || "—")
    ]);
    return el(
      "div",
      { class: "fd-review" },
      el("div", { class: "fd-warn" }, "⚠️ The saved worldfootball list doesn't match this page. Is it the right one?"),
      el("div", { class: "fd-review-why" }, merge.reason),
      el(
        "div",
        { class: "fd-review-line" },
        el("span", {}, "Teams (worldfootball = FBref): "),
        pairing,
        el("button", { type: "button", class: "fd-link", title: "Pair the teams the other way round", on: { click: swap } }, "⇄ swap")
      ),
      el(
        "div",
        { class: "fd-hist-scroll" },
        el(
          "div",
          { class: "fd-hist" },
          ...["Date", "Teams", "Score", "Competition"].map(
            (h, i) => el("div", { class: `fd-hhead${i === 2 ? " fd-score" : ""}` }, h)
          ),
          ...rows
        )
      ),
      el(
        "div",
        { class: "fd-review-line" },
        button2(
          "fd-primary",
          `Accept ${n2} meeting${n2 === 1 ? "" : "s"}`,
          "Merge the list; meetings FBref also has stay as FBref's",
          accept
        ),
        button2("fd-secondary", "Reject", "Discard the saved list", reject)
      )
    );
  }

  // src/domain/history/worldfootball-ui/line.js
  var RETURN_HASH = "#fbref-tools-dd";
  var shortDate = (ms) => new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });
  function settle({ pairKey: pairKey2, saved }) {
    if (!saved.linked) linkHistory(saved.key, pairKey2);
    const p = getPending();
    if (p && p.pairKey === pairKey2 && (saved.list.at || 0) >= p.at) clearPending();
  }
  function tripLink(label, href, pending, title) {
    return el(
      "a",
      {
        href,
        title,
        on: { click: () => setPending({ ...pending, fbrefUrl: location.pathname + location.search + RETURN_HASH }) }
      },
      label
    );
  }
  function worldfootballLine(history2, { upcoming, onToggle, onDecide }) {
    const { pairKey: pairKey2, saved, older, include } = history2;
    const parts = [];
    const yesterday = addDays(todayISO(), -1);
    const next = upcoming.find((u) => u.date >= yesterday) || null;
    const pending = {
      pairKey: pairKey2,
      teams: next ? [next.home, next.away] : [],
      homeNames: next ? next.homeNames : [],
      awayNames: next ? next.awayNames : [],
      date: next ? next.date : null,
      utc: next ? next.utc : null,
      women: next ? next.women : void 0
    };
    if (saved && saved.ok) {
      settle(history2);
      const n2 = older.length;
      const m = saved.merge;
      const checkTip = m.byHand ? `Accepted by you. ${m.reason}` : m.overlap.checked ? `Checked: ${m.overlap.found} of FBref's ${m.overlap.checked} meetings in the same period match worldfootball` + (m.overlap.disagree ? `; ${m.overlap.disagree} differ (FBref's kept)` : "") + "." : "No meetings in common to check; matched by team names.";
      if (n2) {
        const box2 = el("input", {
          type: "checkbox",
          checked: include,
          on: {
            change: (e) => {
              saveWfSettings({ include: e.target.checked });
              onToggle();
            }
          }
        });
        parts.push(el("label", { title: checkTip }, box2, `Include ${n2} older match${n2 === 1 ? "" : "es"} from worldfootball`));
      } else {
        parts.push(el("span", { title: checkTip }, "Worldfootball has no meetings FBref is missing."));
      }
      parts.push(
        el(
          "span",
          {},
          `saved ${shortDate(saved.list.at)} · `,
          tripLink(
            "refresh ↗",
            WF_ORIGIN + saved.list.url,
            { ...pending, wfMatchId: null },
            "Open the worldfootball head-to-head page again to update the list"
          )
        )
      );
      if (m.byHand) {
        const undo = () => {
          acceptHistory(saved.key, pairKey2, null);
          onDecide();
        };
        parts.push(
          el(
            "span",
            { title: checkTip },
            "accepted by you · ",
            el("button", { type: "button", class: "fd-link", title: "Review this list again", on: { click: undo } }, "undo")
          )
        );
      }
      return parts;
    }
    if (saved && !saved.ok) {
      if (saved.merge.names) return [worldfootballReview(history2, onDecide)];
      parts.push(el("span", { class: "fd-warn", title: saved.merge.reason }, "⚠️ Saved worldfootball list can't be read, not used."));
    }
    if (!next) {
      parts.push(
        el(
          "span",
          {},
          "Older matches: open this game's head-to-head page on worldfootball.net, then come back. ",
          tripLink(
            "worldfootball today ↗",
            WF_ORIGIN + "/matches-today/",
            pending,
            "Find the game there and open its Head-to-Head tab"
          )
        )
      );
      return parts;
    }
    const game = findGame(next);
    if (game) {
      parts.push(
        tripLink(
          "Older matches on worldfootball →",
          WF_ORIGIN + game.u + "head-to-head/",
          { ...pending, wfMatchId: game.id },
          `${game.h} – ${game.a} (${game.c}). The list is saved there; use "← Back to FBref" to return.`
        )
      );
    } else {
      parts.push(
        tripLink(
          `Find ${next.home} v ${next.away} on worldfootball (${dottedDate(next.date)}) →`,
          `${WF_ORIGIN}/matches-today/dn${next.date}/`,
          pending,
          "Opens that day's list on worldfootball.net; the script then points you to the game."
        )
      );
    }
    return parts;
  }

  // src/domain/history/worldfootball-ui/styles.js
  var worldfootballStyles = (D, t, g) => `
        /* Older matches from worldfootball.net */
        ${D} .fd-wf { margin: -8px 0 14px; font-size: 12px; color: ${t.muted}; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; }
        ${D} .fd-wf a { color: ${g.title}; font-weight: bold; }
        ${D} .fd-wf label { display: inline-flex; gap: 5px; align-items: center; cursor: pointer; color: ${t.text}; margin: 0; }
        ${D} .fd-wf .fd-warn { color: ${t.loss}; }
        ${D} .fd-link { font: inherit; font-weight: bold; color: ${g.title}; background: none; border: 0; padding: 0; cursor: pointer; }
        ${D} .fd-link:hover { text-decoration: underline; }
        ${D} .fd-review { flex: 1 1 100%; background: ${t.bg}; color: ${t.text}; border: 1px solid ${t.border}; border-left: 5px solid ${t.loss};
                          border-radius: 4px; padding: 10px 12px; }
        ${D} .fd-review > .fd-warn { font-weight: bold; }
        ${D} .fd-review-why { color: ${t.muted}; margin: 2px 0 8px; }
        ${D} .fd-review-line { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; margin: 8px 0; }
        ${D} .fd-review-line:last-child { margin: 10px 0 0; }
        ${D} .fd-review-pairs { font-weight: bold; }
        ${D} .fd-review .fd-btn { font-size: 13px; padding: 6px 14px; }`;

  // src/domain/dd/numbers.js
  function reduceToRoot(n2) {
    while (n2 > 9) {
      n2 = String(n2).split("").reduce((a, b) => a + parseInt(b, 10), 0);
    }
    return n2;
  }
  function getDDDigitSum(ddStr) {
    const digits = String(ddStr).replace(/\D/g, "");
    if (digits.length === 0) return null;
    return digits.split("").reduce((a, b) => a + parseInt(b, 10), 0);
  }
  function getMatchingDDs(targetRoot) {
    const matches = [];
    for (let i = 1; i <= 31; i++) {
      const raw = getDDDigitSum(String(i));
      if (reduceToRoot(raw) === targetRoot) matches.push(i);
    }
    return matches;
  }
  var powerLabel = (monthIndex, dd) => `${String(monthIndex + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;

  // src/domain/dd/analysis.js
  var exactNumbers = (meetings2, dd) => meetings2.filter((m) => m.day === dd);
  function familyNumbers(meetings2, dd) {
    const root = rootOf(dd);
    return meetings2.filter((m) => rootOf(m.day) === root);
  }
  var powerNumbers = (meetings2, dd, month) => meetings2.filter((m) => m.day === dd && m.month === month);
  var rootOf = (day2) => reduceToRoot(getDDDigitSum(day2));
  function dayNumber(dd) {
    const root = rootOf(dd);
    return { dd, sum: getDDDigitSum(dd), root, family: getMatchingDDs(root) };
  }
  function readDay(text2) {
    if (!/^\d{1,2}$/.test(text2)) return { error: "not a number" };
    const dd = parseInt(text2, 10);
    return dd < 1 || dd > 31 ? { error: "out of range" } : { dd };
  }
  function powerDate(meetings2, dd, month) {
    const hits = powerNumbers(meetings2, dd, month);
    return { label: powerLabel(month, dd), hits, record: hits.length ? { count: hits.length, dates: hits.map((m) => m.dateStr) } : null };
  }
  function teamRecord(meetings2, team) {
    const rec = { count: 0, wins: [], draws: [], losses: [] };
    for (const m of meetings2) {
      if (m.home !== team && m.away !== team) continue;
      rec.count++;
      const list = m.winner === team ? rec.wins : m.winner === "Draw" ? rec.draws : rec.losses;
      list.push({ date: m.dateStr, opp: m.home === team ? m.away : m.home, score: m.score });
    }
    for (const list of [rec.wins, rec.draws, rec.losses]) list.sort((a, b) => a.date.localeCompare(b.date));
    return rec;
  }
  var MARGIN = 10;
  function verdict(rec) {
    if (!rec.count) return null;
    const win = rec.wins.length / rec.count * 100;
    const loss = rec.losses.length / rec.count * 100;
    if (win > loss + MARGIN) return { kind: "edge", rate: win };
    if (loss > win + MARGIN) return { kind: "struggles", rate: loss };
    return { kind: "mixed", rate: null };
  }
  function analyze(meetings2, teams, dd, mode) {
    const found = mode === "exact" ? exactNumbers(meetings2, dd) : familyNumbers(meetings2, dd);
    const records = teams.map((t) => teamRecord(found, t));
    return { mode, day: dayNumber(dd), meetings: [...found].sort((a, b) => a.time - b.time), records, verdict: verdict(records[0]) };
  }

  // src/domain/dd/power-store.js
  var TTL_MS = 7 * 24 * 60 * 60 * 1e3;
  var Power = {
    KEY: KEYS.power,
    // All unexpired entries.
    all() {
      const v = readMap(KEYS.power);
      const now = Date.now();
      const out = {};
      for (const [k, r] of Object.entries(v)) {
        if (r && typeof r === "object" && now - (r.savedAt || 0) < TTL_MS) out[k] = r;
      }
      return out;
    },
    get(key) {
      return key ? Power.all()[key] || null : null;
    },
    set(key, rec) {
      const map = Power.all();
      map[key] = rec;
      write(KEYS.power, map);
    }
  };

  // src/domain/dd/styles.js
  function injectStyles(t) {
    let st = document.getElementById("fd-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "fd-style";
      document.head.appendChild(st);
    }
    const D = "#fd-dashboard";
    const paper = t.dark ? t.subtle : "#f6f3ec";
    const g = t.dark ? {
      title: "#7ad19b",
      fill: "#2a7a4b",
      fillHover: "#33905a",
      soft: "#203a2b",
      softHover: "#28503a",
      softText: "#9be0b5",
      line: "#4f9e70"
    } : {
      title: "#1d6b40",
      fill: "#1d6b40",
      fillHover: "#15532f",
      soft: "#e6f2ea",
      softHover: "#d3e9da",
      softText: "#1d6b40",
      line: "#5f9e78"
    };
    const grain = grainURL(t.dark ? 1 : 0, t.dark ? 0.06 : 0.1);
    st.textContent = `
        ${D} { background-color: ${paper}; background-image: ${grain}; color: ${t.text}; font-family: ${t.font}; font-size: 13px; line-height: 1.45;
               border: 1px solid ${t.border}; border-top: 3px solid ${t.accent}; border-radius: 4px;
               padding: 16px 18px; margin: 0 0 20px; box-sizing: border-box; text-align: left; }
        ${D} * { box-sizing: border-box; }

        /* Header + help text */
        ${D} .fd-title { margin: 0 0 6px; padding: 0; font-size: 16px; font-weight: bold; color: ${g.title};
                         border: 0; background: none; }
        ${D} .fd-help { margin: 0 0 10px; font-size: 12px; color: ${t.muted}; }
        ${D} .fd-help strong { color: ${t.text}; }
        ${D} .fd-help code { background: ${t.subtle}; color: ${t.text}; padding: 0 3px; border-radius: 2px; font-size: 12px; }
        ${D} .fd-parsed { margin: 0 0 14px; font-size: 12px; color: ${t.muted}; }
        ${D} .fd-parsed strong { color: ${t.text}; }
${worldfootballStyles(D, t, g)}
        ${D} .fd-src { display: inline-block; font-size: 10px; font-weight: bold; line-height: 1.4; padding: 0 4px; border-radius: 2px;
                       background: ${g.soft}; color: ${g.softText}; }
        ${D} .fd-team-a { color: ${t.teamA} !important; font-weight: bold; }
        ${D} .fd-team-b { color: ${t.teamB} !important; font-weight: bold; }

        /* Input row: wide box, two buttons on the right */
        ${D} .fd-controls { display: flex; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
        ${D} #fd-input { flex: 1; min-width: 120px; font: inherit; font-size: 15px; font-weight: bold; padding: 10px 14px;
                         border: 1px solid ${t.border}; border-radius: 4px; background: ${t.bg}; color: ${t.text}; }
        ${D} #fd-input::placeholder { color: ${t.muted}; font-weight: normal; }
        ${D} #fd-input:focus, ${D} button:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 1px; }
        ${D} .fd-btn { font: inherit; font-size: 14px; font-weight: bold; padding: 10px 18px; border-radius: 4px;
                       cursor: pointer; border: 1px solid ${g.line}; white-space: nowrap; }
        ${D} .fd-btn:focus-visible { outline-color: ${g.fill}; }
        ${D} .fd-primary { background: ${g.fill}; border-color: ${g.fill}; color: #fff; }
        ${D} .fd-primary:hover { background: ${g.fillHover}; border-color: ${g.fillHover}; }
        ${D} .fd-secondary { background: ${g.soft}; color: ${g.softText}; }
        ${D} .fd-secondary:hover { background: ${g.softHover}; }

        /* Results box */
        ${D} #fd-results-area { background: ${t.subtle}; padding: 16px; border-radius: 4px; font-size: 13px;
                                border: 1px solid ${t.border}; border-left: 5px solid ${t.border}; }
        ${D} #fd-results-area.fd-has-results { border-left-color: ${t.accent}; }
        ${D} .fd-idle { color: ${t.muted}; font-style: italic; }
        ${D} .fd-mode { font-size: 14px; margin-bottom: 10px; }
        ${D} .fd-error { color: ${t.loss}; font-weight: bold; }
        ${D} .fd-muted { color: ${t.muted}; }
        ${D} .fd-tiny { font-size: 11px; }

        /* Inner box holding the cards, details and history */
        ${D} .fd-inner { background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; padding: 12px; margin-bottom: 10px; }
        ${D} .fd-label { font-size: 11px; color: ${t.muted}; margin-bottom: 8px; text-transform: uppercase; letter-spacing: .5px; }

        /* Team cards: full width, stacked */
        ${D} .fd-cards { display: grid; gap: 8px; font-size: 13px; }
        ${D} .fd-team-card { cursor: pointer; padding: 8px 10px; background: ${t.subtle}; border: 1px solid ${t.border};
                             border-left: 4px solid var(--team); border-radius: 4px; }
        ${D} .fd-team-card:hover { border-color: ${t.accent}; border-left-color: var(--team); }
        ${D} .fd-team-card.fd-open { background: ${t.headBg}; }
        ${D} .fd-team-name { font-weight: bold; color: var(--team); }
        ${D} .fd-click-hint { float: right; font-size: 11px; color: ${t.muted}; }
        ${D} .fd-wtext { color: ${t.win}; }
        ${D} .fd-dtext { color: ${t.draw}; }
        ${D} .fd-ltext { color: ${t.loss}; }

        /* Sub-boxes: date details and history */
        ${D} .fd-box { margin-top: 10px; background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; padding: 12px; }
        ${D} .fd-box-title { font-size: 12px; color: ${t.muted}; margin-bottom: 8px; }
        ${D} .fd-box-title.fd-caps { font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }

        ${D} .fd-cols { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
        ${D} .fd-col { background: ${t.subtle}; border: 1px solid ${t.border}; border-top: 3px solid var(--res);
                       border-radius: 4px; padding: 8px; min-height: 60px; }
        ${D} .fd-col-title { font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: var(--res);
                             margin-bottom: 6px; font-weight: bold; }
        ${D} .fd-col-item { font-size: 12px; padding: 4px 0; border-bottom: 1px dashed ${t.border}; }
        ${D} .fd-col-item:last-child { border-bottom: 0; }
        ${D} .fd-col-item strong { color: ${t.text}; }
        ${D} .fd-col-score { color: var(--res); font-weight: bold; }
        ${D} .fd-col-w { --res: ${t.win}; }
        ${D} .fd-col-d { --res: ${t.draw}; }
        ${D} .fd-col-l { --res: ${t.loss}; }

        /* Compact history grid: DATE | TEAMS | SCORE */
        ${D} .fd-hist-scroll { max-height: 260px; overflow-y: auto; }
        ${D} .fd-hist { display: grid; grid-template-columns: 90px minmax(0, max-content) 48px minmax(0, 1fr); column-gap: 14px; align-items: center; }
        ${D} .fd-hist > div { font-size: 12px; padding: 4px 0; border-bottom: 1px solid ${t.border}; }
        ${D} .fd-hist .fd-hhead { position: sticky; top: 0; background: ${t.bg}; z-index: 1; font-size: 10px;
                                  font-weight: bold; color: ${t.muted}; text-transform: uppercase; }
        ${D} .fd-hist .fd-teams { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        ${D} .fd-hist .fd-score { text-align: right; font-weight: bold; }
        ${D} .fd-hist .fd-date { font-variant-numeric: tabular-nums; }
        ${D} .fd-hist .fd-venue { color: ${t.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        ${D} .fd-won { color: ${t.win}; font-weight: bold; }
        ${D} .fd-drawn { color: ${t.draw}; }
        ${D} .fd-lost { color: ${t.muted}; }

        /* Advice line */
        ${D} .fd-advice { background: ${t.bg}; padding: 10px; border: 1px solid ${t.border}; border-radius: 4px; font-size: 13px; }

        .fd-badge { display: inline-block; margin-left: 5px; padding: 0 4px; font-size: 10px; font-weight: bold;
                    line-height: 15px; vertical-align: 1px; white-space: nowrap; border-radius: 2px;
                    background: ${t.headBg}; color: ${t.text}; border: 1px solid ${t.border}; }
    `;
  }

  // src/domain/dd/panel.js
  function badge(dateStr) {
    const dd = dateStr.split(/[-/]/).pop();
    const sum = getDDDigitSum(dd);
    if (sum === null) return null;
    const root = reduceToRoot(sum);
    const b = document.createElement("span");
    b.className = "fd-badge";
    b.innerText = sum > 9 ? `[DD:${sum}→${root}]` : `[DD:${root}]`;
    b.title = `${dateStr} → DD: ${dd} → ${sum} → root ${root}`;
    return b;
  }
  function openDDPanel() {
    if (document.getElementById("fd-dashboard")) return;
    const table2 = historyTable();
    if (!table2) {
      alert("⚠️ No match history table found on this page.");
      return;
    }
    const theme = readTheme(table2);
    injectStyles(theme);
    let history2 = matchHistory(table2);
    const [teamA, teamB] = history2.teams;
    const srcText = () => {
      const { fbref, meetings: meetings2 } = history2;
      const older = meetings2.length - fbref.length;
      return older > 0 ? ` (${fbref.length} FBref + ${older} worldfootball)` : "";
    };
    for (const { cell, dateStr } of historyDates(table2)) {
      const b = cell.querySelector(".fd-badge") ? null : badge(dateStr);
      if (b) cell.appendChild(b);
    }
    let current = null;
    let currentDetailsKey = null;
    function updatePower(dd) {
      const span = document.getElementById("fd-power");
      const { label, hits, record } = powerDate(history2.meetings, dd, (/* @__PURE__ */ new Date()).getMonth());
      if (span) {
        span.innerHTML = `Power dates found <strong>${hits.length}</strong> <span class="fd-muted">(${label})</span>.`;
        span.title = hits.length ? `Power date ${label}:
` + hits.map((m) => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`).join("\n") + "\nSaved: matching watchlist entries get ⚡." : `No matches on ${label} (current month + DD ${dd})`;
      }
      if (history2.pairKey && record) {
        try {
          Power.set(history2.pairKey, { url: location.pathname, powerDate: label, ...record, savedAt: Date.now() });
        } catch (err) {
          console.error("[FBref Tools] Could not save power date:", err);
        }
      }
    }
    const dashboard = document.createElement("div");
    dashboard.id = "fd-dashboard";
    dashboard.innerHTML = `
        <h3 class="fd-title">📅 DD Sum Match Predictor</h3>
        <p class="fd-help">
            <strong>Analyze Exact Date</strong> = only that exact day (5 → only DD 5).<br>
            <strong>Analyze Date</strong> = all days sharing the fully-reduced digit sum
            (5 → 5, 14, 23 | 1 → 1, 10, 19, 28 | 2 → 2, 11, 20, 29).<br>
            Sums reduce fully: <code>28 → 2+8 = 10 → 1</code>, <code>29 → 2+9 = 11 → 2</code>.<br>
            <strong>Click a team</strong> for its Win / Draw / Loss date details.
        </p>
        <p class="fd-parsed">
            Parsed <strong id="fd-count">${history2.meetings.length} matches</strong><span id="fd-count-src">${srcText()}</span>.
            Comparing <span class="fd-team-a">${esc(teamA)}</span> vs <span class="fd-team-b">${esc(teamB)}</span>.
            <span id="fd-power" title="Enter a DD and analyze: power date = current month + DD">Power dates found <strong>–</strong>.</span>
        </p>
        <div class="fd-wf" id="fd-wf"></div>

        <div class="fd-controls">
            <input type="text" id="fd-input" placeholder="DD (e.g. 23)">
            <button id="fd-analyze-exact-btn" class="fd-btn fd-secondary">Analyze Exact Date</button>
            <button id="fd-analyze-btn" class="fd-btn fd-primary">Analyze Date</button>
        </div>

        <div id="fd-results-area">
            <span class="fd-idle">Awaiting input…</span>
        </div>
    `;
    if (isWomenMatchup(table2)) dashboard.querySelector(".fd-title")?.append(womenBadge());
    table2.parentNode.insertBefore(dashboard, table2);
    let lastMode = null;
    const redraw = () => {
      history2 = matchHistory(table2);
      historyChanged();
      dashboard.querySelector("#fd-count").textContent = `${history2.meetings.length} matches`;
      dashboard.querySelector("#fd-count-src").textContent = srcText();
      if (lastMode !== null) performAnalysis(lastMode);
    };
    const drawWfLine = () => dashboard.querySelector("#fd-wf").replaceChildren(
      ...worldfootballLine(history2, {
        upcoming: readUpcoming(table2),
        onToggle: redraw,
        onDecide: () => {
          redraw();
          drawWfLine();
        }
      })
    );
    drawWfLine();
    function renderTeamDetails(key) {
      const details = document.getElementById("fd-team-details");
      if (!details || !current || !current.meetings.length) return;
      const cards = dashboard.querySelectorAll(".fd-team-card");
      if (currentDetailsKey === key) {
        details.innerHTML = "";
        currentDetailsKey = null;
        cards.forEach((c) => c.classList.remove("fd-open"));
        return;
      }
      currentDetailsKey = key;
      cards.forEach((c) => c.classList.toggle("fd-open", c.getAttribute("data-teamkey") === key));
      const rec = current.records[key === "A" ? 0 : 1];
      const name = key === "A" ? teamA : teamB;
      const col = (title, icon, cls, list) => `
            <div class="fd-col fd-col-${cls}">
                <div class="fd-col-title">${icon} ${title} (${list.length})</div>
                ${list.length ? list.map(
        (e) => `
                    <div class="fd-col-item">
                        <strong>${esc(e.date)}</strong><br>
                        <span class="fd-muted">vs ${esc(e.opp)}</span>
                        <span class="fd-col-score">${esc(e.score)}</span>
                    </div>`
      ).join("") : '<div class="fd-muted fd-tiny"><em>None</em></div>'}
            </div>`;
      details.innerHTML = `
            <div class="fd-box">
                <div class="fd-box-title">
                    📋 Date details for <span class="fd-team-${key === "A" ? "a" : "b"}">${esc(name)}</span>
                    <span class="fd-tiny">(click team again to collapse)</span>
                </div>
                <div class="fd-cols">
                    ${col("Win", "✅", "w", rec.wins)}
                    ${col("Draw", "🤝", "d", rec.draws)}
                    ${col("Loss", "❌", "l", rec.losses)}
                </div>
            </div>`;
    }
    document.getElementById("fd-results-area").addEventListener("click", (e) => {
      const card2 = e.target instanceof Element && e.target.closest(".fd-team-card");
      if (card2) renderTeamDetails(card2.getAttribute("data-teamkey"));
    });
    const ERRORS = {
      "not a number": "⚠️ Please enter a day number (1–31).",
      "out of range": "⚠️ Day must be between 1 and 31."
    };
    function performAnalysis(mode) {
      lastMode = mode;
      const inputVal = (
        /** @type {HTMLInputElement} */
        document.getElementById("fd-input").value.trim()
      );
      const resultsArea = document.getElementById("fd-results-area");
      const { dd, error } = readDay(inputVal);
      if (error) {
        resultsArea.classList.remove("fd-has-results");
        resultsArea.innerHTML = `<span class="fd-error">${ERRORS[error]}</span>`;
        return;
      }
      updatePower(dd);
      const exact = mode === "exact";
      const res = analyze(history2.meetings, [teamA, teamB], dd, mode);
      const { sum, root, family } = res.day;
      const sumExpr = String(dd).split("").join("+");
      const chain2 = sum > 9 ? `${sumExpr} = ${sum} → ${root}` : `${sumExpr} = ${sum}`;
      const modeLabel = exact ? `→ exact day <strong>${dd}</strong> <span class="fd-muted fd-tiny">(Only DD: ${dd})</span>` : `→ ${chain2} → Checking records where reduced DD sum = <strong>${root}</strong> <span class="fd-muted fd-tiny">(Matches DD: ${family.join(", ")})</span>`;
      const recordsLabel = exact ? `Records on exact day ${dd} — ` : `Records with reduced DD sum ${root} — `;
      const historyLabel = `📜 Chronological Match History (${exact ? `exact DD ${dd}` : `reduced DD sum ${root}`})`;
      current = res;
      currentDetailsKey = null;
      resultsArea.classList.add("fd-has-results");
      if (!res.meetings.length) {
        resultsArea.innerHTML = `
                <div class="fd-mode">Input <strong>"${esc(inputVal)}"</strong> ${modeLabel}</div>
                <div class="fd-error">⚠️ No records found for this selection. Cannot quote a probability.</div>
            `;
        return;
      }
      const scopeTxt = exact ? `on exact day ${dd}` : `on days with this reduced DD sum`;
      const v = res.verdict;
      const advice = !v ? "" : v.kind === "edge" ? `${esc(teamA)} has a strong historical edge ${scopeTxt} (${v.rate.toFixed(1)}% win rate).` : v.kind === "struggles" ? `${esc(teamA)} historically struggles ${scopeTxt} (${v.rate.toFixed(1)}% loss rate).` : `${esc(teamA)} has mixed results ${scopeTxt}.`;
      const teamCard = (key, name, rec, color) => `
            <div class="fd-team-card" data-teamkey="${key}" style="--team:${color}">
                <span class="fd-team-name">${esc(name)}</span>
                <span class="fd-muted fd-tiny">(${rec.count} matches)</span>
                <span class="fd-click-hint">click for dates ▾</span><br>
                <span class="fd-wtext">${rec.wins.length} Wins</span> •
                <span class="fd-dtext">${rec.draws.length} Draws</span> •
                <span class="fd-ltext">${rec.losses.length} Losses</span>
            </div>`;
      const historyRows = res.meetings.map((m) => {
        const cls = (team) => m.winner === "Draw" ? "fd-drawn" : m.winner === team ? "fd-won" : "fd-lost";
        return `
                <div class="fd-date">${esc(m.dateStr)}</div>
                <div class="fd-teams"><span class="${cls(m.home)}">${esc(m.home)}</span> <span class="fd-muted">vs</span> <span class="${cls(m.away)}">${esc(m.away)}</span></div>
                <div class="fd-score">${esc(m.score)}</div>
                <div class="fd-venue" title="${m.source === "wf" ? esc(`From worldfootball.net${m.comp ? " · " + m.comp : ""}`) : esc(m.venue || "")}">${m.venue ? esc(m.venue) : m.source === "wf" ? '<span class="fd-src">WF</span>' : "—"}</div>`;
      }).join("");
      const historyCard = `
            <div class="fd-box">
                <div class="fd-box-title fd-caps">${historyLabel}</div>
                <div class="fd-hist-scroll">
                    <div class="fd-hist">
                        <div class="fd-hhead">Date</div>
                        <div class="fd-hhead">Teams</div>
                        <div class="fd-hhead fd-score">Score</div>
                        <div class="fd-hhead">Venue</div>
                        ${historyRows}
                    </div>
                </div>
            </div>`;
      resultsArea.innerHTML = `
            <div class="fd-mode">Input <strong>"${esc(inputVal)}"</strong> ${modeLabel}</div>

            <div class="fd-inner">
                <div class="fd-label">${recordsLabel}${res.meetings.length} total matches</div>
                <div class="fd-cards">
                    ${teamCard("A", teamA, res.records[0], theme.teamA)}
                    ${teamCard("B", teamB, res.records[1], theme.teamB)}
                </div>
                <div id="fd-team-details"></div>
                ${historyCard}
            </div>

            ${advice ? `<div class="fd-advice">${advice}</div>` : ""}
        `;
    }
    document.getElementById("fd-analyze-exact-btn").addEventListener("click", () => performAnalysis("exact"));
    document.getElementById("fd-analyze-btn").addEventListener("click", () => performAnalysis("family"));
  }

  // src/infrastructure/http/http.js
  var lastAt = /* @__PURE__ */ new Map();
  var queues = /* @__PURE__ */ new Map();
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function send(url, headers, timeout, asText = false) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        url,
        headers: { Accept: asText ? "text/html" : "application/json", ...headers },
        timeout,
        onload: (r) => {
          if (r.status < 200 || r.status >= 300) return reject(new Error(`HTTP ${r.status}`));
          if (asText) return resolve(r.responseText || "");
          try {
            resolve(JSON.parse(r.responseText));
          } catch (e) {
            reject(new Error("Unreadable response"));
          }
        },
        onerror: () => reject(new Error("Network error")),
        ontimeout: () => reject(new Error("Request timed out"))
      });
    });
  }
  function getJSON(url, opts = {}) {
    return queued(url, opts, false);
  }
  function getText(url, opts = {}) {
    return queued(url, opts, true);
  }
  function queued(url, { headers = {}, gapMs = 0, timeout = 2e4 } = {}, asText) {
    const host = new URL(url).host;
    const run = async () => {
      const wait = (lastAt.get(host) || 0) + gapMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastAt.set(host, Date.now());
      return send(url, headers, timeout, asText);
    };
    const p = (queues.get(host) || Promise.resolve()).then(run, run);
    queues.set(
      host,
      p.catch(() => {
      })
    );
    return p;
  }

  // src/infrastructure/http/in-turn.js
  var HANDOVER = 500;
  var sleep2 = (ms) => new Promise((r) => setTimeout(r, ms));
  function inTurn(name, fn) {
    const locks = typeof navigator !== "undefined" && navigator.locks;
    if (!locks) return Promise.resolve().then(fn);
    return new Promise((resolve, reject) => {
      const hold = async () => {
        await Promise.resolve().then(fn).then(resolve, reject);
        await sleep2(HANDOVER);
      };
      locks.request(name, hold).catch(reject);
    });
  }

  // src/domain/odds/odds-leagues.js
  var LEAGUES = [
    [9, "soccer_epl", "Premier League"],
    [10, "soccer_efl_champ", "Championship"],
    [15, "soccer_england_league1", "League One"],
    [16, "soccer_england_league2", "League Two"],
    [690, "soccer_england_efl_cup", "EFL Cup"],
    [514, "soccer_fa_cup", "FA Cup"],
    // Spain: La Liga (12) only among the leagues; Segunda División (17) left out on purpose.
    [12, "soccer_spain_la_liga", "La Liga"],
    [569, "soccer_spain_copa_del_rey", "Copa del Rey"],
    // 2. Bundesliga (33) left out on purpose.
    [20, "soccer_germany_bundesliga", "Bundesliga"],
    [521, "soccer_germany_dfb_pokal", "DFB-Pokal"],
    [183, "soccer_germany_bundesliga_women", "Frauen-Bundesliga"],
    [59, "soccer_germany_liga3", "3. Liga"],
    // Italy: Serie A (11) only; Serie B (18) left out on purpose.
    [11, "soccer_italy_serie_a", "Serie A"],
    [529, "soccer_italy_coppa_italia", "Coppa Italia"],
    [13, "soccer_france_ligue_one", "Ligue 1"],
    [60, "soccer_france_ligue_two", "Ligue 2"],
    // 60 (unverified)
    [518, "soccer_france_coupe_de_france", "Coupe de France"],
    [23, "soccer_netherlands_eredivisie", "Eredivisie"],
    [32, "soccer_portugal_primeira_liga", "Primeira Liga"],
    [40, "soccer_spl", "Scottish Premiership"],
    [37, "soccer_belgium_first_div", "Belgian Pro League"],
    [26, "soccer_turkey_super_league", "Süper Lig"],
    [27, "soccer_greece_super_league", "Super League Greece"],
    [56, "soccer_austria_bundesliga", "Austrian Bundesliga"],
    [57, "soccer_switzerland_superleague", "Swiss Super League"],
    [36, "soccer_poland_ekstraklasa", "Ekstraklasa"],
    [28, "soccer_norway_eliteserien", "Eliteserien"],
    [29, "soccer_sweden_allsvenskan", "Allsvenskan"],
    [50, "soccer_denmark_superliga", "Danish Superliga"],
    [43, "soccer_finland_veikkausliiga", "Veikkausliiga"],
    [30, "soccer_russia_premier_league", "Russian Premier League"],
    [8, "soccer_uefa_champs_league", "Champions League"],
    [181, "soccer_uefa_champs_league_women", "Champions League (Women)"],
    [19, "soccer_uefa_europa_league", "Europa League"],
    // (unverified)
    [882, "soccer_uefa_europa_conference_league", "Conference League"],
    // (unverified)
    [677, "soccer_uefa_nations_league", "UEFA Nations League"],
    [22, "soccer_usa_mls", "MLS"],
    [31, "soccer_mexico_ligamx", "Liga MX"],
    [35, "soccer_chile_campeonato", "Chilean Liga de Primera"],
    [24, "soccer_brazil_campeonato", "Brazil Série A"],
    [21, "soccer_argentina_primera_division", "Argentina Liga Profesional"],
    [14, "soccer_conmebol_copa_libertadores", "Copa Libertadores"],
    [70, "soccer_saudi_arabia_pro_league", "Saudi Pro League"],
    [65, "soccer_australia_aleague", "A-League Men"],
    [25, "soccer_japan_j_league", "J1 League"],
    [55, "soccer_korea_kleague1", "K League 1"],
    [62, "soccer_china_superleague", "Chinese Super League"],
    // National-team tournaments (no games until each one is played).
    [1, "soccer_fifa_world_cup", "FIFA World Cup"],
    [106, "soccer_fifa_world_cup_womens", "Women's World Cup"],
    [676, "soccer_uefa_european_championship", "UEFA Euro"],
    [685, "soccer_conmebol_copa_america", "Copa América"],
    [681, "soccer_concacaf_gold_cup", "CONCACAF Gold Cup"],
    [656, "soccer_africa_cup_of_nations", "Africa Cup of Nations"]
  ].map(([fb, key, name]) => ({
    fb: String(fb),
    key: String(key),
    name: String(name),
    women: WOMEN_COMPS.has(String(fb)),
    provider: "theoddsapi"
  }));
  var ODDSPAPI = [
    [63, 170, "Croatia HNL"],
    [66, 172, "Czech First League"],
    [46, 187, "Hungary NB I"],
    [47, 152, "Romania Liga I"],
    [54, 210, "Serbia SuperLiga"],
    [39, 218, "Ukrainian Premier League"],
    [67, 247, "Bulgarian First League"],
    [69, 9, "Challenger Pro League"],
    [51, 131, "Eerste Divisie"],
    [41, 241, "Colombia Primera A"],
    [58, 240, "Ecuador Liga Pro"],
    [44, 406, "Peru Liga 1"],
    [61, 693, "Paraguay División de Honor"],
    [74, 866, "Bolivia División Profesional"],
    [45, 278, "Uruguay Liga AUF"],
    [105, 231, "Venezuela Primera División"],
    [905, 28538, "Argentina Copa de la Liga"],
    [211, 28432, "Canadian Premier League"],
    [577, 495, "US Open Cup"],
    [82, 1900, "Indian Super League"],
    [64, 915, "Persian Gulf Pro League"],
    [52, 358, "South African Premiership"],
    [664, 246, "AFC Asian Cup"],
    [189, 1044, "Women's Super League"],
    [230, 1127, "Liga F (Women)"],
    [193, 1139, "Première Ligue (Women)"],
    [208, 20808, "Serie A (Women)"],
    [520, 686, "DFB-Pokal Frauen"],
    [196, 1894, "A-League Women"],
    [286, 14197, "ÖFB Frauen-Bundesliga"],
    [296, 2268, "Belgian Women's Super League"],
    [195, 2270, "Vrouwen Eredivisie (Women)"],
    [893, 34590, "WE League (Women)"],
    [206, 15091, "Brazil Série A1 (Women)"],
    [185, 201, "Toppserien (Women)"],
    [187, 214, "Damallsvenskan (Women)"],
    [894, 29918, "Swiss Women's Super League"],
    [182, 1690, "NWSL (Women)"],
    [884, 33115, "NWSL Fall Series (Women)"],
    [162, 477, "Women's Euro"],
    [180, 437, "Olympics (Women)"],
    [158, 36571, "Copa América Femenina"],
    [156, 14604, "Women's AFCON"],
    [157, 1954, "CONCACAF W Championship (Women)"],
    [161, 1692, "AFC Women's Asian Cup"],
    [340, 14193, "A-Liga (Women)"]
  ].map(([fb, tid, name]) => ({
    fb: String(fb),
    key: `op_${tid}`,
    tid: Number(tid),
    name: String(name),
    women: WOMEN_COMPS.has(String(fb)),
    provider: "oddspapi"
  }));
  LEAGUES.push(...ODDSPAPI);
  var BY_FB = new Map(LEAGUES.map((l) => [l.fb, l]));
  var leagueForComp = (compId) => BY_FB.get(String(compId)) || null;
  var leagueByKey = (key) => LEAGUES.find((l) => l.key === key) || null;

  // src/domain/odds/odds-summary.js
  var avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  var round2 = (x) => Math.round(x * 100) / 100;
  var dutch = (a, b) => 1 / (1 / a + 1 / b);
  function bookPrices(e, b) {
    const m = (b.markets || []).find((x) => x.key === "h2h");
    const price = (name) => {
      const o = m && (m.outcomes || []).find((x) => x.name === name);
      return o && o.price > 1 ? o.price : null;
    };
    const h = price(e.home_team), d = price("Draw"), a = price(e.away_team);
    return h && d && a ? { h, d, a } : null;
  }
  function singleBook(base, { h, d, a }, book) {
    const one = (p) => ({ avg: round2(p), best: { price: round2(p), book }, n: 1 });
    return {
      ...base,
      books: 1,
      source: book,
      h2h: { home: one(h), draw: one(d), away: one(a) },
      dc: { homeDraw: one(dutch(h, d)), homeAway: one(dutch(h, a)), drawAway: one(dutch(d, a)) }
    };
  }
  function summarize(e, order = null, names = {}) {
    const books = e.bookmakers || [];
    if (order) {
      const base = { id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time, books: 0 };
      for (const key of order) {
        const b = books.find((x) => x.key === key);
        const p = b && bookPrices(e, b);
        if (p) return singleBook(base, p, names[key] || b.title);
      }
      return base;
    }
    const pick = (mkey, name, point) => {
      const prices = [];
      let best = null;
      for (const b of books) {
        const m = (b.markets || []).find((x) => x.key === mkey);
        const o = m && (m.outcomes || []).find((x) => x.name === name && (point === void 0 || x.point === point));
        if (o && o.price > 1) {
          prices.push(o.price);
          if (!best || o.price > best.price) best = { price: o.price, book: b.title };
        }
      }
      return prices.length ? { avg: Math.round(avg(prices) * 100) / 100, best, n: prices.length } : null;
    };
    const out = { id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time, books: books.length };
    const home = pick("h2h", e.home_team);
    const draw = pick("h2h", "Draw");
    const away = pick("h2h", e.away_team);
    if (home || draw || away) out.h2h = { home, draw, away };
    const sets = { homeDraw: [], homeAway: [], drawAway: [] };
    const bestOf = { homeDraw: null, homeAway: null, drawAway: null };
    for (const b of books) {
      const m = (b.markets || []).find((x) => x.key === "h2h");
      const price = (name) => {
        const o = m && (m.outcomes || []).find((x) => x.name === name);
        return o && o.price > 1 ? o.price : null;
      };
      const h = price(e.home_team), d = price("Draw"), a = price(e.away_team);
      if (!h || !d || !a) continue;
      const add = (k, v) => {
        sets[k].push(v);
        if (!bestOf[k] || v > bestOf[k].price) bestOf[k] = { price: round2(v), book: b.title };
      };
      add("homeDraw", dutch(h, d));
      add("homeAway", dutch(h, a));
      add("drawAway", dutch(d, a));
    }
    if (sets.homeDraw.length) {
      const one = (k) => ({ avg: round2(avg(sets[k])), best: bestOf[k], n: sets[k].length });
      out.dc = { homeDraw: one("homeDraw"), homeAway: one("homeAway"), drawAway: one("drawAway") };
    }
    return out;
  }

  // src/domain/odds/odds.js
  var API = "https://api.the-odds-api.com";
  var OP_API = "https://api.oddspapi.io";
  var OP_BATCH = 5;
  var OP_GAP = 1100;
  var PLAYED_AFTER = 7 * 24 * 36e5;
  var sleep3 = (ms) => new Promise((r) => setTimeout(r, ms));
  var BOOKS = ["1xbet", "marathonbet"];
  var BOOK_NAMES = { "1xbet": "1xBet", marathonbet: "Marathonbet" };
  var TOA_KEY = { "1xbet": "onexbet", marathonbet: "marathonbet" };
  var bookOrder = () => {
    const def = BOOKS.includes(settings().book) ? settings().book : "1xbet";
    return [def, ...BOOKS.filter((b) => b !== def)];
  };
  function settings() {
    const saved = readObj(KEYS.oddsSettings, {});
    return {
      enabled: true,
      autoFetch: false,
      apiKey: "",
      // Bookmaker for both providers: '1xbet' or 'marathonbet' (the other is the fallback).
      book: "1xbet",
      // Exceptions: leagues never fetched, whatever the switches say.
      disabled: [],
      // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
      // Off: leagues are bought one at a time with the Odds button on their headings.
      allLeagues: true,
      // Women's competitions (e.g. the Women's Champions League) are fetched too, unless switched off.
      includeWomen: true,
      // OddsPapi key (kept in Violentmonkey only).
      oddspapiKey: "",
      ...saved,
      // 2.13.0 kept one choice per provider; 2.13.1 has one for both (Marathonbet only if it was chosen first).
      ...saved.book ? {} : { book: saved.bookmaker === "marathonbet" ? "marathonbet" : "1xbet" }
    };
  }
  var OLD_KEYS = ["region", "bookmaker", "bookmakerFallback", "oddspapiBookmaker", "oddspapiFallback", "books213"];
  function saveSettings(patch) {
    const next = { ...settings(), ...patch };
    OLD_KEYS.forEach((k) => delete next[k]);
    write(KEYS.oddsSettings, next);
    return next;
  }
  var leagues = () => LEAGUES.slice().sort((a, b) => a.name.localeCompare(b.name));
  var hasKey = (l) => !!l && !!(l.provider === "oddspapi" ? settings().oddspapiKey : settings().apiKey);
  var leagueForComp2 = (compId) => {
    const l = leagueForComp(compId);
    return hasKey(l) ? l : null;
  };
  var isTicked = (key) => !settings().disabled.includes(key);
  var isException = (key) => {
    const l = leagueByKey(key);
    return !isTicked(key) || !!(l && l.women && !settings().includeWomen);
  };
  var isEnabled = (key) => !isException(key);
  function setEnabled(key, on) {
    const off = new Set(settings().disabled);
    if (on) off.delete(key);
    else off.add(key);
    saveSettings({ disabled: [...off] });
  }
  var setAll = (on) => saveSettings({ disabled: on ? [] : LEAGUES.map((l) => l.key) });
  function markets() {
    return settings().enabled ? ["h2h"] : [];
  }
  var costPerLeague = () => markets().length;
  var credits = () => readObj(KEYS.oddsCredits, null);
  var opCredits = () => readObj(KEYS.oddspapiCredits, null);
  var isOp = (key) => (leagueByKey(key) || {}).provider === "oddspapi";
  function costOf(keys) {
    const op = keys.filter(isOp).length;
    return { credits: (keys.length - op) * costPerLeague(), requests: Math.ceil(op / OP_BATCH) };
  }
  function costText({ credits: cr, requests: rq }) {
    return rq ? cr ? `${cr} cr + ${rq} req` : `${rq} req` : `${cr} cr`;
  }
  function parseHeaders(raw) {
    const h = {};
    String(raw || "").split(/\r?\n/).forEach((line) => {
      const i = line.indexOf(":");
      if (i > 0) h[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    });
    return h;
  }
  function get(path, params = {}) {
    const key = settings().apiKey;
    if (!key) return Promise.reject(new Error("No API key set"));
    const qs = new URLSearchParams(params).toString();
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        url: `${API}${path}${qs ? "?" + qs : ""}`,
        headers: { "x-api-key": key, Accept: "application/json" },
        timeout: 2e4,
        onload: (r) => {
          const h = parseHeaders(r.responseHeaders);
          if (h["x-requests-remaining"] !== void 0) {
            write(KEYS.oddsCredits, {
              remaining: Number(h["x-requests-remaining"]),
              used: Number(h["x-requests-used"]),
              at: Date.now()
            });
          }
          if (r.status >= 200 && r.status < 300) {
            try {
              resolve(JSON.parse(r.responseText));
            } catch (e) {
              reject(new Error("Unreadable response"));
            }
            return;
          }
          let msg = `HTTP ${r.status}`;
          try {
            const j = JSON.parse(r.responseText);
            if (j && j.message) msg += ` — ${j.message}`;
          } catch (e) {
          }
          reject(new Error(msg));
        },
        onerror: () => reject(new Error("Network error")),
        ontimeout: () => reject(new Error("Request timed out"))
      });
    });
  }
  var fatal = (err) => /HTTP 401|HTTP 429|INVALID_KEY|OUT_OF_USAGE|No API key|REQUEST_LIMIT_EXCEEDED|No OddsPapi key/i.test(err.message);
  function opGet(path, params = {}) {
    const key = settings().oddspapiKey;
    if (!key) return Promise.reject(new Error("No OddsPapi key set"));
    const qs = new URLSearchParams({ ...params, apiKey: key }).toString();
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        url: `${OP_API}${path}?${qs}`,
        headers: { Accept: "application/json" },
        timeout: 3e4,
        onload: (r) => {
          let j = null;
          try {
            j = JSON.parse(r.responseText);
          } catch (e2) {
          }
          if (r.status >= 200 && r.status < 300 && j) return resolve(j);
          const e = j && j.error;
          reject(new Error(`HTTP ${r.status}${e ? ` — ${e.code || ""}${e.message ? ` ${e.message}` : ""}` : ""}`));
        },
        onerror: () => reject(new Error("Network error")),
        ontimeout: () => reject(new Error("Request timed out"))
      });
    });
  }
  async function checkOddspapi() {
    const a = await opGet("/v4/account") || {};
    const subs = Array.isArray(a.subscriptions) ? a.subscriptions : [];
    const sub = subs.find((x) => x && x.subscription_id === a.current_subscription_id) || subs[0] || a;
    const limit = Number(sub.request_limit);
    const used = Number(sub.request_count);
    if (!Number.isFinite(limit) || !Number.isFinite(used)) throw new Error("No request counts in the account answer");
    const books = sub.bookmakers && typeof sub.bookmakers === "object" ? Object.keys(sub.bookmakers) : [];
    write(KEYS.oddspapiCredits, { limit, used, at: Date.now(), books });
    return opCredits();
  }
  function summarizeOp(fx, slug) {
    const book = fx.bookmakerOdds && fx.bookmakerOdds[slug];
    const outcomes = book && book.markets && book.markets["101"] && book.markets["101"].outcomes;
    const priceOf = (id) => {
      const o = outcomes && outcomes[id];
      const p = o && (o.players && o.players["0"] && o.players["0"].price ? o.players["0"].price : o.price);
      return p > 1 ? Number(p) : null;
    };
    const h = priceOf("101"), d = priceOf("102"), a = priceOf("103");
    const start = fx.startTime ? new Date(fx.startTime).toISOString().replace(/\.\d{3}Z$/, "Z") : "";
    const base = { id: fx.fixtureId, home: fx.participant1Name || "", away: fx.participant2Name || "", start, books: 0 };
    return h && d && a ? singleBook(base, { h, d, a }, BOOK_NAMES[slug] || slug) : base;
  }
  var opList = (fixtures) => (Array.isArray(fixtures) ? fixtures : Object.values(fixtures || {})).filter((f) => f.statusId === 0 || f.statusId === void 0);
  async function fetchOddspapi(keys, onStep, errors, save) {
    const [slug, fallback] = bookOrder();
    const saveAll = (some, byLeague) => some.forEach((l) => save(l.key, { at: Date.now(), events: byLeague.get(l.key).filter((e) => e.h2h) }));
    for (let i = 0; i < keys.length; i += OP_BATCH) {
      const batch = keys.slice(i, i + OP_BATCH).map(leagueByKey).filter(Boolean);
      onStep(batch.map((l) => l.name).join(", "));
      try {
        const list = opList(
          await opGet("/v4/odds-by-tournaments", { tournamentIds: batch.map((l) => l.tid).join(","), bookmaker: slug, verbosity: 3 })
        );
        const byLeague = new Map(
          batch.map((l) => [l.key, list.filter((f) => Number(f.tournamentId) === l.tid).map((f) => summarizeOp(f, slug))])
        );
        const gaps = batch.filter((l) => byLeague.get(l.key).some((e) => !e.h2h));
        saveAll(
          batch.filter((l) => !gaps.includes(l)),
          byLeague
        );
        if (fallback && gaps.length) {
          await sleep3(OP_GAP);
          try {
            const more = opList(
              await opGet("/v4/odds-by-tournaments", {
                tournamentIds: gaps.map((l) => l.tid).join(","),
                bookmaker: fallback,
                verbosity: 3
              })
            );
            const byId = new Map(more.map((f) => [String(f.fixtureId), summarizeOp(f, fallback)]));
            for (const l of gaps)
              byLeague.set(
                l.key,
                byLeague.get(l.key).map((e) => e.h2h ? e : byId.get(String(e.id)) || e)
              );
          } catch (err) {
            errors.push(`OddsPapi fallback ${fallback}: ${err.message}`);
          }
        }
        saveAll(gaps, byLeague);
      } catch (err) {
        errors.push(`OddsPapi (${batch.map((l) => l.name).join(", ")}): ${err.message}`);
        if (fatal(err)) break;
      }
      if (i + OP_BATCH < keys.length) await sleep3(OP_GAP);
    }
    if (keys.length) await checkOddspapi().catch(() => {
    });
  }
  function dayWindow(date) {
    const [y, m, d] = date.split("-").map(Number);
    const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
    return {
      from: iso(new Date(y, m - 1, d).getTime() - 3 * 36e5),
      to: iso(new Date(y, m - 1, d + 1).getTime() + 3 * 36e5)
    };
  }
  var inWindow = (ev, { from, to }) => ev.start >= from && ev.start <= to;
  var notPlayed = (now) => (ev) => !ev.start || Date.parse(ev.start) > now - PLAYED_AFTER;
  function migrateDateCache(kept) {
    const old = readObj(KEYS.oddsCache, null);
    if (!old || !Object.keys(old).length) return kept;
    for (const [date, leaguesOfDay] of Object.entries(old)) {
      for (const [key, lg] of Object.entries(leaguesOfDay || {})) {
        const cur = kept[key] || { at: 0, events: [], dates: [] };
        const byId = new Map(cur.events.map((e) => [e.id || `${e.home}|${e.away}|${e.start}`, e]));
        (lg.events || []).forEach((e) => byId.set(e.id || `${e.home}|${e.away}|${e.start}`, e));
        kept[key] = { at: Math.max(cur.at, lg.at || 0), events: [...byId.values()], dates: [.../* @__PURE__ */ new Set([...cur.dates, date])] };
      }
    }
    write(KEYS.oddsLeagues, kept);
    write(KEYS.oddsCache, {});
    return kept;
  }
  function store(now = Date.now()) {
    const raw = migrateDateCache({ ...readObj(KEYS.oddsLeagues, {}) });
    const today = new Date(now - PLAYED_AFTER).toISOString().slice(0, 10);
    const out = {};
    for (const [key, lg] of Object.entries(raw)) {
      if (!lg) continue;
      const events = (lg.events || []).filter((e) => e.source).filter(notPlayed(now));
      const dates = (lg.dates || []).filter((d) => d >= today);
      if (events.length || dates.length) out[key] = { at: lg.at || 0, events, dates };
    }
    return out;
  }
  var league = (key) => store()[key] || null;
  function isHeld(key, date) {
    const lg = league(key);
    if (!lg) return false;
    const win = dayWindow(date);
    return lg.dates.includes(date) || lg.events.some((e) => inWindow(e, win));
  }
  function oddsFor(date) {
    const all = store();
    const win = dayWindow(date);
    const out = {};
    for (const [key, lg] of Object.entries(all)) {
      const events = lg.events.filter((e) => inWindow(e, win));
      if (events.length || lg.dates.includes(date)) out[key] = { at: lg.at, events };
    }
    return Object.keys(out).length ? out : null;
  }
  function keepLeague(key, { at, events }, date) {
    const kept = store();
    const old = kept[key] || { events: [], dates: [] };
    kept[key] = { at, events: mergeEvents(old.events, events), dates: [.../* @__PURE__ */ new Set([...old.dates, date])] };
    write(KEYS.oddsLeagues, kept);
  }
  async function fetchOdds(date, keys, { force = false, onProgress = void 0 } = {}) {
    const mk = markets();
    if (!mk.length) throw new Error("Select at least one market in ⚙️ settings");
    const asked = Date.now();
    return inTurn(
      "fbref-tools:odds",
      () => buy(date, keys, { mk, onProgress, needed: (k) => !boughtSince(k, asked) && (force || !isHeld(k, date)) })
    );
  }
  var boughtSince = (key, time) => {
    const lg = league(key);
    return !!lg && lg.at > time;
  };
  async function buy(date, keys, { mk, onProgress, needed }) {
    const all = [...new Set(keys)].filter(needed);
    const opKeys = all.filter(isOp);
    const todo = all.filter((k) => !isOp(k));
    const steps = todo.length + Math.ceil(opKeys.length / OP_BATCH);
    let step = 0;
    const errors = [];
    let fetched = 0;
    const save = (key, bought) => {
      keepLeague(key, bought, date);
      fetched++;
    };
    await fetchOddspapi(opKeys, (name) => onProgress && onProgress(++step, steps, name), errors, save);
    for (let i = 0; i < todo.length; i++) {
      const key = todo[i];
      const lg = leagueByKey(key);
      if (onProgress) onProgress(++step, steps, lg ? lg.name : key);
      try {
        const order = bookOrder().map((b) => TOA_KEY[b]);
        const names = Object.fromEntries(BOOKS.map((b) => [TOA_KEY[b], BOOK_NAMES[b]]));
        const events = await get(`/v4/sports/${key}/odds`, {
          bookmakers: order.join(","),
          markets: mk.join(","),
          oddsFormat: "decimal",
          dateFormat: "iso"
        });
        save(key, { at: Date.now(), events: (events || []).map((e) => summarize(e, order, names)).filter((e) => e.h2h) });
      } catch (err) {
        errors.push(`${lg ? lg.name : key}: ${err.message}`);
        if (fatal(err)) break;
      }
      await sleep3(250);
    }
    return { fetched, skipped: keys.length - all.length, errors };
  }
  function mergeEvents(old, fresh, now = Date.now()) {
    const started = (e) => e.start && Date.parse(e.start) <= now;
    const keep = old.filter(started);
    const ids = new Set(keep.map((e) => e.id));
    return [...keep, ...fresh.filter((e) => !ids.has(e.id) && !(started(e) && keep.some((k) => k.home === e.home && k.away === e.away)))];
  }
  var fixtureOf2 = ({ homeNames, awayNames, utc, women }) => ({ utc, women, home: withAliases(homeNames), away: withAliases(awayNames) });
  var candidatesOf = (events, leagueKey) => (events || []).map((ev) => ({
    utc: ev.start ? Date.parse(ev.start) : null,
    home: [ev.home],
    away: [ev.away],
    women: !!(leagueByKey(leagueKey) || {}).women,
    ev,
    leagueKey
  }));
  function oddsOf(ev, swapped, leagueKey, at) {
    const h2h = ev.h2h && (swapped ? { home: ev.h2h.away, draw: ev.h2h.draw, away: ev.h2h.home } : ev.h2h);
    const lgInfo = leagueByKey(leagueKey);
    let dc = ev.dc || null;
    if (!dc && ev.h2h && ev.h2h.home && ev.h2h.draw && ev.h2h.away) {
      const v = (x, y) => ({ avg: round2(dutch(x.avg, y.avg)), best: null, n: 0 });
      dc = { homeDraw: v(ev.h2h.home, ev.h2h.draw), homeAway: v(ev.h2h.home, ev.h2h.away), drawAway: v(ev.h2h.draw, ev.h2h.away) };
    }
    if (dc && swapped) dc = { homeDraw: dc.drawAway, homeAway: dc.homeAway, drawAway: dc.homeDraw };
    return { league: lgInfo ? lgInfo.name : leagueKey, leagueKey, books: ev.books, source: ev.source || null, h2h, dc, at };
  }
  function matchFixture(date, leagueKey, game) {
    const day2 = oddsFor(date);
    const lg = day2 && day2[leagueKey];
    if (!lg) return null;
    const hit = findSameMatch(fixtureOf2(game), candidatesOf(lg.events, leagueKey), { anyTime: true });
    return hit ? oddsOf(hit.candidate.ev, hit.swapped, leagueKey, lg.at) : null;
  }
  function findKept(game) {
    if (!game.utc) return null;
    const kept = store();
    const near2 = Object.entries(kept).flatMap(([key, lg]) => candidatesOf(lg.events, key)).filter((c) => c.utc && Math.abs(c.utc - game.utc) <= SAME_KICKOFF);
    const hit = findSameMatch(fixtureOf2(game), near2);
    if (!hit) return null;
    const { ev, leagueKey } = hit.candidate;
    return oddsOf(ev, hit.swapped, leagueKey, kept[leagueKey].at);
  }
  var Odds = {
    settings,
    findKept,
    mergeEvents,
    saveSettings,
    leagues,
    leagueForComp: leagueForComp2,
    leagueByKey,
    bookOrder,
    BOOK_NAMES,
    hasKey,
    isOp,
    costOf,
    costText,
    opCredits,
    checkOddspapi,
    isEnabled,
    isException,
    isTicked,
    setEnabled,
    setAll,
    markets,
    costPerLeague,
    credits,
    fetchOdds,
    oddsFor,
    isHeld,
    league,
    matchFixture
  };

  // src/domain/odds/picks.js
  var KEEP_DAYS2 = 30;
  var PICKS_KEY = KEYS.picks;
  function picks() {
    return readMap(KEYS.picks);
  }
  function togglePick(id, label) {
    const p = picks();
    if (p[id] === label) delete p[id];
    else p[id] = label;
    const cutoff = new Date(Date.now() - KEEP_DAYS2 * 864e5).toISOString().slice(0, 10);
    Object.keys(p).forEach((k) => {
      const d = k.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < cutoff) delete p[k];
    });
    write(KEYS.picks, p);
    return p;
  }

  // src/domain/odds/odds-ui/format.js
  var OUTCOMES = [
    { label: "1", get: (o) => o.h2h && o.h2h.home, tip: "Home win" },
    { label: "X", get: (o) => o.h2h && o.h2h.draw, tip: "Draw" },
    { label: "2", get: (o) => o.h2h && o.h2h.away, tip: "Away win" },
    { label: "1X", get: (o) => o.dc && o.dc.homeDraw, tip: "Home or draw (double chance)" },
    { label: "12", get: (o) => o.dc && o.dc.homeAway, tip: "Home or away (double chance)" },
    { label: "X2", get: (o) => o.dc && o.dc.drawAway, tip: "Draw or away (double chance)" }
  ];
  var fmt = (o) => o && o.avg ? o.avg.toFixed(2) : "–";
  function oddsTitle(o) {
    if (!o) return "";
    const top2 = (label, x) => x && x.best ? `${label} ${x.best.price.toFixed(2)} (${x.best.book})` : null;
    const lines = [o.source ? `${o.source} · ${o.league}` : `Average of ${o.books} bookmaker${o.books === 1 ? "" : "s"} · ${o.league}`];
    const b = (o.source ? [] : [
      o.h2h && top2("1", o.h2h.home),
      o.h2h && top2("X", o.h2h.draw),
      o.h2h && top2("2", o.h2h.away),
      o.dc && top2("1X", o.dc.homeDraw),
      o.dc && top2("12", o.dc.homeAway),
      o.dc && top2("X2", o.dc.drawAway)
    ]).filter(Boolean);
    if (o.dc) lines.push("Double chance = splitting a stake across both results at these 1X2 prices");
    if (b.length) lines.push("Best: " + b.join(", "));
    if (o.at) lines.push("Fetched " + new Date(o.at).toLocaleString([], { dateStyle: "short", timeStyle: "short" }));
    return lines.join("\n");
  }
  function oddsBoxes(o, picked, onPick) {
    const box2 = (k, v, dc) => {
      const has = !!(v && v.avg);
      return el(
        "span",
        {
          class: "fd-pill" + (dc ? " fd-pill-dc" : "") + (has ? " fd-pickable" : "") + (picked === k ? " fd-picked" : ""),
          on: {
            click: (e) => {
              e.stopPropagation();
              if (has) onPick(k);
            }
          }
        },
        el("span", { class: "fd-pill-k" }, k),
        el("span", { class: "fd-pill-v" }, fmt(v))
      );
    };
    const cells3 = [];
    if (o.h2h) cells3.push(box2("1", o.h2h.home), box2("X", o.h2h.draw), box2("2", o.h2h.away));
    if (o.dc) cells3.push(box2("1X", o.dc.homeDraw, true), box2("12", o.dc.homeAway, true), box2("X2", o.dc.drawAway, true));
    return cells3.length ? el("div", { class: "fd-odds-grid", title: oddsTitle(o) }, cells3) : null;
  }

  // src/domain/odds/odds-ui/targets.js
  var pageLeagues = () => pageCompetitions().map((p) => ({ ...p, league: Odds.leagueForComp(p.compId) }));
  function oddsTargets(pageDate) {
    const all = Odds.settings().allLeagues;
    const byKey = /* @__PURE__ */ new Map();
    pageLeagues().forEach((p) => {
      if (!p.league || !p.games || Odds.isException(p.league.key)) return;
      if (!all && !(pageDate && Odds.isHeld(p.league.key, pageDate))) return;
      const t = byKey.get(p.league.key) || { key: p.league.key, name: p.league.name, games: 0 };
      t.games += p.games;
      byKey.set(p.league.key, t);
    });
    return [...byKey.values()];
  }
  var isPastDate = (date) => date < todayISO();
  function oddsForInfo(info) {
    if (!info || !info.leagueKey || !Odds.settings().enabled || Odds.isException(info.leagueKey)) return null;
    try {
      return Odds.matchFixture(info.record.date, info.leagueKey, info);
    } catch (err) {
      return null;
    }
  }

  // src/domain/odds/odds-ui/columns.js
  function createOddsColumns({ infoOf, onPick }) {
    function ensureCells(tr, header) {
      const cells3 = tr.querySelectorAll(":scope > .fd-odds-col");
      if (cells3.length === OUTCOMES.length) return cells3;
      cells3.forEach((c) => c.remove());
      const tag = header || tr.classList.contains("thead") ? "th" : "td";
      OUTCOMES.forEach(({ label, tip }, i) => {
        const c = document.createElement(tag);
        c.className = "fd-odds-col";
        if (!header && tag === "td") {
          c.addEventListener("click", () => {
            const info = infoOf(tr);
            if (info && c.getAttribute("data-v")) onPick(info, label);
          });
        }
        if (header) {
          c.setAttribute("scope", "col");
          c.setAttribute("data-label", label);
          c.title = tip + (i >= 3 ? " — calculated from the 1X2 prices" : "");
          c.addEventListener(
            "click",
            (e) => {
              e.stopPropagation();
              e.preventDefault();
            },
            true
          );
        }
        tr.appendChild(c);
      });
      return tr.querySelectorAll(":scope > .fd-odds-col");
    }
    function render() {
      const on = Odds.settings().enabled;
      const pk = picks();
      scheduleTables().forEach((t) => {
        const compId = compIdOf(t);
        const lg = compId && Odds.leagueForComp(compId);
        if (!on || !lg || !Odds.isEnabled(lg.key)) {
          t.querySelectorAll(".fd-odds-col").forEach((c) => c.remove());
          return;
        }
        t.querySelectorAll("thead tr").forEach((tr) => ensureCells(tr, true));
        t.querySelectorAll("tbody tr").forEach((tr) => {
          const cells3 = ensureCells(tr, false);
          const info = infoOf(tr);
          const odds = info ? oddsForInfo(info) : null;
          cells3.forEach((c, i) => {
            const v = odds ? OUTCOMES[i].get(odds) : null;
            const has = !!(v && v.avg);
            c.setAttribute("data-v", has ? v.avg.toFixed(2) : "");
            c.classList.toggle("fd-pickable", !!info && has);
            c.classList.toggle("fd-picked", !!info && has && pk[info.id] === OUTCOMES[i].label);
            c.title = !info ? "" : has ? `${OUTCOMES[i].label} · ${odds.source ? odds.source : `average of ${v.n || odds.books} bookmaker(s)`}` + (v.best && !odds.source ? ` · best ${v.best.price.toFixed(2)} (${v.best.book})` : "") + " · click to select" : odds ? "No price" : 'No odds yet — use "Fetch odds" in the 📋 watchlist';
          });
        });
      });
    }
    return { render };
  }

  // src/domain/odds/odds-ui/enable-dialog.js
  var BTN = "padding:6px 14px;border-radius:6px;font:bold 13px system-ui,sans-serif;cursor:pointer;";
  function askEnableLeague({ league: league2, keptAgo, cost, canFetch, womenOff }) {
    return new Promise((resolve) => {
      const done = (yes2) => {
        document.removeEventListener("keydown", onKey, true);
        overlay.remove();
        resolve(yes2);
      };
      const onKey = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          done(false);
        }
      };
      const what = keptAgo ? `Its odds are already kept (fetched ${keptAgo} ago) and will fill the table. No credits.` : canFetch ? cost === "1 req" ? "Its odds will be fetched: 1 OddsPapi request." : `Its odds will be fetched: ${cost === "1 cr" ? "1 credit" : cost} (free if it has no games).` : "No odds are kept for it yet. Add its provider key in ⚙️ to fetch them.";
      const yes = el(
        "button",
        {
          type: "button",
          class: "fd-enable-yes",
          style: `${BTN}border:1px solid #1d6b40;background:#1d6b40;color:#fff`,
          on: { click: () => done(true) }
        },
        "Enable"
      );
      const box2 = el(
        "div",
        {
          class: "fd-enable-dialog",
          role: "dialog",
          "aria-modal": "true",
          style: "max-width:380px;margin:18vh auto 0;padding:18px 20px;border-radius:10px;background:#fff;color:#1a1a1a;box-shadow:0 10px 40px rgba(0,0,0,.35);font:14px/1.45 system-ui,sans-serif"
        },
        el("h3", { style: "margin:0 0 8px;font-size:16px" }, `Enable ${league2.name}?`, league2.women ? womenBadge() : null),
        el("p", { style: "margin:0 0 6px" }, `${league2.name} is one of your exceptions, so its odds aren't fetched or shown.`),
        el("p", { style: "margin:0 0 6px" }, what),
        womenOff ? el("p", { style: "margin:0 0 6px" }, "This also turns on Include women's competitions.") : null,
        el("p", { style: "margin:0 0 14px;color:#555;font-size:12px" }, "The game stays in your watchlist either way."),
        el(
          "div",
          { style: "display:flex;gap:8px;justify-content:flex-end" },
          el(
            "button",
            {
              type: "button",
              class: "fd-enable-no",
              style: `${BTN}border:1px solid #9aa;background:#fff;color:#234`,
              on: { click: () => done(false) }
            },
            "Not now"
          ),
          yes
        )
      );
      const overlay = el(
        "div",
        {
          class: "fd-enable-overlay",
          style: "position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.35)",
          on: { click: (e) => e.target === overlay && done(false) }
        },
        box2
      );
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
      yes.focus();
    });
  }

  // src/domain/odds/odds-ui/heading.js
  var ago = (ms) => {
    const m = Math.round((Date.now() - ms) / 6e4);
    return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
  };
  var STYLE = "margin-left:8px;padding:0 7px;border:1px solid #9aa;border-radius:4px;background:#fff;cursor:pointer;font:12px/18px system-ui,sans-serif;vertical-align:middle;color:#234";
  function renderHeadingRefresh({ pageDate, refresh, buy: buy2, busy, past }) {
    const s = Odds.settings();
    scheduleTables().forEach((table2) => {
      const wrap = document.getElementById(`all_${table2.id}`) || table2.closest(".table_wrapper");
      const h2 = wrap && wrap.querySelector(".section_heading h2");
      if (!h2) return;
      const old = h2.querySelector(".fd-league-refresh, .fd-league-buy");
      const league2 = Odds.leagueForComp(compIdOf(table2));
      const usable = league2 && s.enabled && Odds.hasKey(league2) && !past && !Odds.isException(league2.key);
      const kept = usable && Odds.isHeld(league2.key, pageDate) ? Odds.league(league2.key) : null;
      const cost = Odds.costText(Odds.costOf([league2 ? league2.key : ""]));
      const unplayed = [...table2.querySelectorAll("tbody tr")].some(
        (r) => r.querySelector('[data-stat="home_team"]') && !r.querySelector('[data-stat="score"]')?.textContent.trim()
      );
      let btn = null;
      if (kept) btn = refreshButton(league2, kept, cost, busy, refresh);
      else if (usable && !s.allLeagues && unplayed) btn = buyButton(league2, cost, busy, buy2);
      if (!btn) {
        if (old) old.remove();
        return;
      }
      if (old) old.replaceWith(btn);
      else h2.append(btn);
    });
  }
  function buyButton(league2, cost, busy, buy2) {
    return el(
      "button",
      {
        type: "button",
        class: "fd-league-buy",
        disabled: !!busy,
        title: `Fetch ${league2.name} odds: all its upcoming games, kept until played (${cost}${league2.provider === "oddspapi" ? ", OddsPapi" : "; free if it has no games"}).`,
        style: STYLE,
        on: {
          click: (e) => {
            e.preventDefault();
            e.stopPropagation();
            buy2(league2.key);
          }
        }
      },
      `Odds · ${cost}`
    );
  }
  function refreshButton(league2, kept, cost, busy, refresh) {
    return el(
      "button",
      {
        type: "button",
        class: "fd-league-refresh",
        disabled: !!busy,
        title: `${league2.name}: odds fetched ${ago(kept.at)} ago. ↻ buys them again (${cost === "1 cr" ? "1 credit" : cost === "1 req" ? "1 OddsPapi request" : cost}).`,
        style: STYLE,
        on: {
          click: (e) => {
            e.preventDefault();
            e.stopPropagation();
            refresh(league2.key);
          }
        }
      },
      "↻"
    );
  }

  // src/domain/odds/odds-ui/settings-section.js
  var creditsLine = (who, c, none) => `${who} · ` + (c ? `Credits left: ${c.remaining} (used ${c.used}) · ${new Date(c.at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}` : none);
  function oddsSection({ rerender, applyOdds }) {
    const s = Odds.settings();
    const cr = Odds.credits();
    const onPage = /* @__PURE__ */ new Map();
    pageLeagues().forEach((p) => {
      if (p.league) onPage.set(p.league.key, (onPage.get(p.league.key) || 0) + p.games);
    });
    const save = (patch) => {
      Odds.saveSettings(patch);
      rerender();
      applyOdds();
    };
    const keyInput = el("input", {
      type: "password",
      value: s.apiKey,
      placeholder: "The Odds API key",
      title: "Kept in Violentmonkey only, never in the code",
      style: "flex:1; min-width:150px"
    });
    const opKeyInput = el("input", {
      type: "password",
      value: s.oddspapiKey,
      placeholder: "OddsPapi key",
      title: "Kept in Violentmonkey only, never in the code",
      style: "flex:1; min-width:150px"
    });
    const op = Odds.opCredits();
    const opLine = el(
      "p",
      { class: "fd-hint fd-op-credits" },
      creditsLine("OddsPapi", op && { remaining: op.limit - op.used, used: op.used, at: op.at }, "Credits left: shown after Save.")
    );
    const def = Odds.bookOrder()[0];
    const other = Odds.bookOrder()[1];
    const bookSelect = el(
      "select",
      {
        class: "fd-book",
        title: `${Odds.BOOK_NAMES[other]} is used where ${Odds.BOOK_NAMES[def]} has no price`,
        on: { change: (e) => save({ book: e.target.value }) }
      },
      el("option", { value: def, selected: true }, `${Odds.BOOK_NAMES[def]} (default)`),
      el("option", { value: other }, Odds.BOOK_NAMES[other])
    );
    const saveOpKey = () => {
      Odds.saveSettings({ oddspapiKey: opKeyInput.value.trim() });
      if (!opKeyInput.value.trim()) return save({});
      opLine.textContent = "Checking…";
      Odds.checkOddspapi().then(
        () => save({}),
        (err) => opLine.textContent = `Check failed: ${err.message}`
      );
    };
    const all = s.allLeagues;
    const noWomen = !s.includeWomen;
    const leagueRows = Odds.leagues().map(
      (l) => el(
        "label",
        { title: `${l.key} · FBref competition ${l.fb}` },
        el("input", {
          type: "checkbox",
          checked: Odds.isTicked(l.key) && !(l.women && noWomen),
          disabled: l.women && noWomen,
          on: {
            change: (e) => {
              Odds.setEnabled(l.key, e.target.checked);
              rerender();
              applyOdds();
            }
          }
        }),
        l.name,
        l.provider === "oddspapi" ? el("span", { class: "fd-provider", title: s.oddspapiKey ? "Odds from OddsPapi" : "Needs an OddsPapi key" }, "OddsPapi") : null,
        Odds.isException(l.key) ? el("span", { class: "fd-exception" }, "exception") : null,
        l.women ? womenBadge() : null,
        onPage.has(l.key) ? el("span", { class: "fd-games" }, `${onPage.get(l.key)} on this page`) : null
      )
    );
    return [
      el("h4", {}, "Odds"),
      el(
        "label",
        {},
        el("input", { type: "checkbox", checked: s.enabled, on: { change: (e) => save({ enabled: e.target.checked }) } }),
        "Show leagues with games and odds"
      ),
      el(
        "label",
        {},
        el("input", { type: "checkbox", checked: s.autoFetch, on: { change: (e) => save({ autoFetch: e.target.checked }) } }),
        "Fetch odds automatically when a daily page opens (uses credits)"
      ),
      el(
        "div",
        { class: "fd-row" },
        keyInput,
        el(
          "button",
          { class: "fd-small-btn fd-solid", type: "button", on: { click: () => save({ apiKey: keyInput.value.trim() }) } },
          "Save"
        )
      ),
      el("p", { class: "fd-hint" }, creditsLine("The Odds API", cr, "Credits left: shown after the first request.")),
      el(
        "div",
        { class: "fd-row" },
        opKeyInput,
        el("button", { class: "fd-small-btn fd-solid", type: "button", on: { click: saveOpKey } }, "Save")
      ),
      opLine,
      el("div", { class: "fd-row", style: "margin-top:8px" }, el("span", { class: "fd-label" }, "Bookmaker:"), bookSelect),
      el("h4", {}, "Leagues"),
      el(
        "label",
        { class: "fd-master" },
        el("input", { type: "checkbox", checked: all, on: { change: (e) => save({ allLeagues: e.target.checked }) } }),
        "All leagues on the page"
      ),
      el(
        "p",
        { class: "fd-hint", style: "margin:0 0 6px" },
        all ? '"Fetch odds" covers every league with odds coverage on the page you are on, except the exceptions below.' : 'Off: buy leagues one at a time with "Odds · 1 cr" on their headings. Exceptions below never get that button.'
      ),
      el("p", { class: "fd-hint", style: "margin:0 0 6px" }, "Exceptions (unticked) are never fetched, whichever way the switch is set."),
      el(
        "div",
        { class: "fd-row", style: "margin-bottom:6px" },
        el(
          "button",
          {
            class: "fd-small-btn",
            type: "button",
            on: {
              click: () => {
                Odds.setAll(true);
                rerender();
                applyOdds();
              }
            }
          },
          "Clear exceptions"
        ),
        el(
          "button",
          {
            class: "fd-small-btn",
            type: "button",
            on: {
              click: () => {
                Odds.setAll(false);
                rerender();
                applyOdds();
              }
            }
          },
          "Make all exceptions"
        )
      ),
      el(
        "label",
        { class: "fd-women-switch" },
        el("input", { type: "checkbox", checked: s.includeWomen, on: { change: (e) => save({ includeWomen: e.target.checked }) } }),
        "Include women's competitions",
        womenBadge()
      ),
      el("div", { class: "fd-league-list" }, leagueRows)
    ];
  }

  // src/domain/odds/odds-ui/strip.js
  function oddsStrip({ pageDate, state: state2, runFetch }) {
    const s = Odds.settings();
    if (!s.enabled) return null;
    if (!s.apiKey && !s.oddspapiKey) {
      return el(
        "div",
        { class: "fd-odds-strip" },
        el("span", { class: "fd-strip-text" }, "⚽ Odds: add your The Odds API key (and/or OddsPapi key) in ⚙️ settings.")
      );
    }
    const busy = state2.busy;
    const all = pageLeagues();
    const covered = all.filter((p) => p.league && p.games);
    const targets = oddsTargets(pageDate);
    const held = new Set(targets.filter((t) => Odds.isHeld(t.key, pageDate)).map((t) => t.key));
    const missing = targets.filter((t) => !held.has(t.key));
    const cost = Odds.costText(Odds.costOf(missing.map((t) => t.key)));
    const op = Odds.opCredits();
    const games = targets.reduce((n2, t) => n2 + t.games, 0);
    const past = isPastDate(pageDate);
    const text2 = busy || `⚽ ${pageDate}: ${covered.length} of ${all.length} competitions have odds coverage · ${targets.length} enabled (${games} game${games === 1 ? "" : "s"}) · odds for ${targets.length - missing.length}/${targets.length}` + (past ? " · past date, nothing to fetch" : "") + (!s.allLeagues && !past ? ' · "All leagues on the page" is off: use Odds on a competition heading' : "") + (s.oddspapiKey && op ? ` · OddsPapi: ${op.limit - op.used} left` : "");
    const tip = [
      "Enabled leagues with games:",
      ...targets.map((t) => `  ${t.name}: ${t.games}${held.has(t.key) ? " ✓ kept" : ""}`),
      "",
      "No odds coverage:",
      ...all.filter((p) => !p.league).map((p) => `  ${p.name}`)
    ].join("\n");
    return el(
      "div",
      { class: "fd-odds-strip" },
      el("span", { class: "fd-strip-text", title: tip }, text2),
      el(
        "button",
        {
          class: "fd-small-btn fd-solid",
          type: "button",
          disabled: !!busy || past || !missing.length,
          title: `The Odds API: one request per league not held yet, ${Odds.costPerLeague()} credit(s) each, free when a league has no games. OddsPapi: one request per 5 leagues ("req"), counted even when empty. Odds are kept until the games are played, so other days reuse them.`,
          on: { click: () => runFetch(false, false) }
        },
        `Fetch odds (${cost})`
      ),
      el(
        "button",
        {
          class: "fd-small-btn",
          type: "button",
          disabled: !!busy || past || !targets.length,
          title: `Fetch again for all ${targets.length} enabled leagues`,
          on: {
            click: () => {
              if (confirm(
                `Refresh odds for ${targets.length} league(s)? Uses ${Odds.costText(Odds.costOf(targets.map((t) => t.key)))}.`
              ))
                runFetch(false, true);
            }
          }
        },
        "Refresh all"
      ),
      state2.lastErrors.length ? el(
        "div",
        { class: "fd-err", title: state2.lastErrors.join("\n") },
        `⚠️ ${state2.lastErrors.length} error(s) — hover for details`
      ) : null
    );
  }

  // src/domain/odds/watchlist-store.js
  var WATCHLIST_KEY = KEYS.watchlist;
  function loadWatchlist() {
    const seen = /* @__PURE__ */ new Set();
    return readList(KEYS.watchlist).filter(
      (m) => m && typeof m === "object" && typeof m.id === "string" && !seen.has(m.id) && seen.add(m.id)
    );
  }
  function saveWatchlist(list) {
    write(KEYS.watchlist, list);
  }

  // src/domain/odds/watchlist/panel.js
  function sortMatches(list) {
    const s = (v) => v || "";
    return [...list].sort(
      (a, b) => s(a.date).localeCompare(s(b.date)) || s(a.time).localeCompare(s(b.time)) || s(a.comp).localeCompare(s(b.comp)) || s(a.home).localeCompare(s(b.home))
    );
  }
  function joinWithDots(parts) {
    const out = [];
    parts.filter(Boolean).forEach((p, i) => {
      if (i) out.push(" • ");
      out.push(p);
    });
    return out;
  }
  function createWatchlistPanel(deps) {
    const { state: state2, update, onPick } = deps;
    const badge2 = el("span", { class: "fd-badge", hidden: true });
    const panel = el("div", { id: "fd-saved-list-panel" });
    const isOpen = () => panel.classList.contains("open");
    const trigger = el(
      "button",
      {
        id: "fd-watchlist-trigger",
        type: "button",
        title: "Open watchlist",
        on: {
          click: () => {
            const open = !isOpen();
            if (open) render();
            panel.classList.toggle("open", open);
          }
        }
      },
      "📋",
      badge2
    );
    document.body.append(trigger, panel);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") panel.classList.remove("open");
    });
    function renderItem(m, today, pk) {
      const title = `${m.home || "?"} vs ${m.away || "?"}`;
      let status;
      if (m.score) status = `Score: ${m.score}` + (m.notes ? ` · ${m.notes}` : "");
      else if (m.notes) status = m.notes;
      else if (m.date && m.date < today) status = "No result recorded (open that day's page to refresh)";
      else status = null;
      const dateLink = m.date ? el("a", { href: `/en/matches/${m.date}` }, m.date) : null;
      const powerIcon = m.power ? el(
        "span",
        {
          class: "fd-power",
          title: `Power date ${m.power.date}: ${m.power.count} match${m.power.count === 1 ? "" : "es"} on that day in the head-to-head`
        },
        "⚡"
      ) : null;
      return el(
        "div",
        { class: "fd-watch-item" },
        el(
          "div",
          { class: "fd-match-info" },
          m.url ? el("a", { class: "fd-match-title", href: m.url }, title) : el("span", { class: "fd-match-title" }, title),
          powerIcon,
          el(
            "div",
            { class: "fd-match-meta" },
            joinWithDots([dateLink, m.time, m.women ? el("span", {}, ...womenLabel(m.comp)) : m.comp])
          ),
          status ? el("div", { class: "fd-match-meta" }, status) : null,
          m.odds ? oddsBoxes(m.odds, pk[m.id], (label) => onPick(m.id, label)) : null
        ),
        el(
          "button",
          {
            type: "button",
            class: "fd-remove-btn",
            title: "Remove",
            on: { click: () => update((list) => list.filter((x) => x.id !== m.id)) }
          },
          "✕"
        )
      );
    }
    function render(list = loadWatchlist()) {
      const today = todayISO();
      const hasPast = list.some((m) => m.date && m.date < today);
      const settingsOpen = state2.view === "settings";
      const header = el(
        "div",
        { class: "fd-panel-header" },
        el("span", {}, settingsOpen ? "⚙️ Settings" : `📋 Watchlist (${list.length})`),
        el(
          "div",
          {},
          el(
            "button",
            {
              type: "button",
              title: settingsOpen ? "Back to watchlist" : "Settings (odds, leagues, backup)",
              on: {
                click: () => {
                  state2.view = settingsOpen ? "list" : "settings";
                  render();
                }
              }
            },
            settingsOpen ? "📋" : "⚙️"
          ),
          deps.matchBrowser ? el(
            "button",
            {
              type: "button",
              class: deps.matchBrowser.isOn() ? "fd-mb-on" : "",
              title: deps.matchBrowser.isOn() ? "Match browser is on: Head-to-Head links open in the second tab (click to turn off)" : "Match browser: open Head-to-Head links in a second tab beside this one",
              on: {
                click: () => {
                  deps.matchBrowser.toggle();
                  render();
                }
              }
            },
            "⇆"
          ) : null,
          el(
            "button",
            {
              type: "button",
              title: "Remove matches from before today",
              disabled: !hasPast,
              on: {
                click: () => {
                  if (confirm("Remove all saved matches from before today?")) {
                    const t = todayISO();
                    update((l) => l.filter((m) => !(m.date && m.date < t)));
                  }
                }
              }
            },
            "🧹"
          ),
          el(
            "button",
            {
              type: "button",
              title: "Clear all",
              disabled: list.length === 0,
              on: {
                click: () => {
                  if (confirm("Clear all saved matches?")) update(() => []);
                }
              }
            },
            "🗑️"
          ),
          el(
            "button",
            {
              type: "button",
              title: "Close",
              on: { click: () => panel.classList.remove("open") }
            },
            "✕"
          )
        )
      );
      const pk = picks();
      const body = settingsOpen ? el("div", { class: "fd-panel-body" }, deps.settings()) : el(
        "div",
        { class: "fd-panel-body" },
        deps.strip(),
        list.length ? sortMatches(list).map((m) => renderItem(m, today, pk)) : el("div", { class: "fd-empty" }, "No matches saved.", el("br"), "Click the ☆ on any row to add one.")
      );
      const same = panel.dataset.view === state2.view;
      const oldBody = panel.querySelector(".fd-panel-body");
      const oldList = panel.querySelector(".fd-league-list");
      const top2 = same && oldBody ? oldBody.scrollTop : 0;
      const listTop = same && oldList ? oldList.scrollTop : 0;
      panel.replaceChildren(header, body);
      panel.dataset.view = state2.view;
      if (top2) body.scrollTop = top2;
      const newList = body.querySelector(".fd-league-list");
      if (listTop && newList) newList.scrollTop = listTop;
    }
    function setCount(n2) {
      badge2.textContent = String(n2);
      badge2.hidden = n2 === 0;
    }
    return {
      render,
      renderIfOpen: (list) => {
        if (isOpen()) render(list);
      },
      setCount,
      isOpen,
      showList: () => {
        state2.view = "list";
        render();
      }
    };
  }

  // src/domain/odds/watchlist/styles.js
  var WATCHLIST_CSS = `
    .fd-save-btn {
        cursor: pointer; background: transparent; border: none; font-size: 18px;
        color: #01371a; margin-left: 8px; padding: 0 4px; line-height: 1;
        transition: transform 0.1s, color 0.2s; vertical-align: middle;
    }
    /* Star drawn with CSS so it adds no text to the cell (keeps FBref's CSV export clean). */
    .fd-save-btn::before { content: '☆'; }
    .fd-save-btn.saved::before { content: '★'; }
    .fd-save-btn:hover { transform: scale(1.3); color: #d4af37; }
    .fd-save-btn.saved { color: #d4af37; }
    .fd-saved-row td, .fd-saved-row th { background-color: #fff9c4 !important; }

    #fd-watchlist-trigger {
        position: fixed; bottom: 20px; right: 20px; z-index: 99998;
        background: #01371a; color: #fff; border: none; border-radius: 50%;
        width: 60px; height: 60px; font-size: 24px; cursor: pointer;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3); display: flex;
        align-items: center; justify-content: center;
    }
    #fd-watchlist-trigger:hover { background: #026937; }
    #fd-watchlist-trigger .fd-badge {
        position: absolute; top: -2px; right: -2px; min-width: 20px; height: 20px;
        padding: 0 5px; box-sizing: border-box; border-radius: 10px;
        background: #d4af37; color: #01371a; font: bold 11px/20px sans-serif; text-align: center;
    }
    #fd-watchlist-trigger .fd-badge[hidden] { display: none; }

    #fd-saved-list-panel {
        position: fixed; bottom: 90px; right: 20px; width: 360px; max-height: 60vh;
        background: #fff; border: 2px solid #01371a; border-radius: 8px;
        box-shadow: 0 8px 16px rgba(0,0,0,0.2); z-index: 99999;
        display: none; flex-direction: column; font-family: sans-serif;
        font-size: 13px; overflow: hidden;
    }
    #fd-saved-list-panel.open { display: flex; }

    .fd-panel-header {
        background: #01371a; color: #fff; padding: 12px 15px; font-weight: bold;
        display: flex; justify-content: space-between; align-items: center;
    }
    .fd-panel-header button {
        background: transparent; border: none; color: #fff; cursor: pointer; font-size: 16px;
    }
    .fd-panel-header button:disabled { opacity: 0.35; cursor: default; }
    .fd-panel-body { overflow-y: auto; flex: 1; background: #f9f9f9; }

    .fd-watch-item {
        padding: 10px 15px; border-bottom: 1px solid #e0e0e0; display: flex;
        justify-content: space-between; align-items: flex-start; gap: 10px; background: #fff;
    }
    .fd-match-info { flex: 1; line-height: 1.4; }
    .fd-match-title { color: #000; font-size: 13px; font-weight: bold; }
    .fd-power { margin-left: 4px; cursor: help; }
    a.fd-match-title { text-decoration: none; }
    a.fd-match-title:hover { text-decoration: underline; }
    .fd-match-meta { color: #666; font-size: 11px; margin-top: 2px; }
    .fd-match-meta a { color: inherit; }

    .fd-remove-btn {
        background: #fff; color: #c00; border: 1px solid #c00; border-radius: 4px;
        padding: 2px 6px; cursor: pointer; font-size: 11px; font-weight: bold;
    }
    .fd-remove-btn:hover { background: #c00; color: #fff; }

    .fd-empty { text-align: center; color: #747678; padding: 30px 15px; font-style: italic; }
    /* Odds in watchlist entries: one compact row of small bordered boxes */
    .fd-odds-grid { display: flex; flex-wrap: nowrap; gap: 3px; margin-top: 5px; cursor: help; }
    .fd-pill { flex: 1 1 0; min-width: 0; display: flex; justify-content: center; align-items: baseline; gap: 3px;
        padding: 1px 2px; border: 1px solid #c9dccf; border-radius: 2px; background: #f4f8f5;
        font-size: 10px; line-height: 1.35; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .fd-pill-k { color: #4a5a50; font-size: 9px; }
    .fd-pill-v { color: #01371a; font-weight: bold; }
    .fd-pill.fd-pill-dc { background: #fff; }
    .fd-pill.fd-pickable { cursor: pointer; }
    .fd-pill.fd-pickable:hover { border-color: #1d6b40; }
    /* Selected odd (style D: solid green fill) */
    .fd-pill.fd-picked { background: #1d6b40; border-color: #1d6b40; }
    .fd-pill.fd-picked .fd-pill-k, .fd-pill.fd-picked .fd-pill-v { color: #fff; }

    /* Odds columns appended to FBref tables. Values are drawn from data attributes,
       so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-odds-col, td.fd-odds-col { min-width: 2.8em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-odds-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-odds-col::after { content: attr(data-label); }
    td.fd-odds-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; }
    td.fd-odds-col.fd-pickable { cursor: pointer; }
    th.fd-xg-col, td.fd-xg-col { min-width: 2.6em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-xg-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-xg-col::after { content: attr(data-label); }
    td.fd-xg-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; color: #4a3fb5; }
    td.fd-xg-col::after { content: attr(data-v); }
    td.fd-xg-col[data-sign="home"] { color: #1e6b3a; font-weight: 600; }
    td.fd-xg-col[data-sign="away"] { color: #a8431a; font-weight: 600; }
    td.fd-odds-col.fd-pickable:hover { box-shadow: inset 0 0 0 1px #1d6b40; }
    td.fd-odds-col.fd-picked { background: #1d6b40 !important; color: #fff !important; font-weight: bold; }
    td.fd-odds-col::after { content: attr(data-v); }

    /* Odds strip (top of watchlist) + settings view */
    .fd-odds-strip { padding: 8px 15px; background: #eef6f1; border-bottom: 1px solid #cfe3d6; font-size: 12px;
        display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: #223; }
    .fd-odds-strip .fd-strip-text { flex: 1 1 100%; cursor: default; }
    .fd-small-btn { font: inherit; font-size: 11px; font-weight: bold; padding: 0 8px; border-radius: 4px; cursor: pointer;
        border: 1px solid #1d6b40; background: #fff; color: #1d6b40; height: 24px; line-height: 22px; box-sizing: border-box; margin: 0; }
    .fd-small-btn.fd-solid { background: #1d6b40; color: #fff; }
    .fd-small-btn:disabled { opacity: .45; cursor: default; }
    .fd-settings { padding: 10px 15px; background: #fff; }
    .fd-settings h4 { margin: 12px 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: #555; }
    .fd-settings h4:first-child { margin-top: 0; }
    .fd-settings label { display: flex; align-items: center; gap: 6px; font-size: 12px; margin: 3px 0; color: #222; cursor: pointer; }
    /* One compact height for keys, dropdowns and buttons; !important so a host page's select/input styles can't win. */
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select, #fd-saved-list-panel .fd-small-btn {
        height: 24px !important; min-height: 0 !important; line-height: 22px !important; margin: 0 !important;
        box-sizing: border-box !important; font-size: 12px !important; vertical-align: middle; }
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select {
        font-family: inherit; padding: 0 6px !important; border: 1px solid #bbb; border-radius: 4px; background: #fff; color: #222; }
    #fd-saved-list-panel .fd-settings input[type="password"] { min-width: 0 !important; }
    #fd-saved-list-panel .fd-settings select { width: auto !important; min-width: 0 !important; max-width: 170px !important; padding-right: 2px !important; }
    #fd-saved-list-panel .fd-small-btn { padding: 0 8px !important; font-size: 11px !important; }
    #fd-saved-list-panel input[type="checkbox"] { width: 14px !important; height: 14px !important; min-width: 0 !important;
        min-height: 0 !important; padding: 0 !important; margin: 0 !important; flex: none; }
    .fd-settings .fd-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 3px 0; }
    .fd-settings .fd-label { width: 72px; font-size: 12px; color: #222; }
    .fd-settings .fd-hint { color: #666; font-size: 11px; margin: 2px 0 0; }
    .fd-league-list { border: 1px solid #e0e0e0; border-radius: 4px; max-height: 230px; overflow-y: auto; padding: 4px 8px; }
    .fd-league-list .fd-games { margin-left: auto; color: #1d6b40; font-weight: bold; font-size: 11px; white-space: nowrap; }
    .fd-err { color: #b42318; font-size: 11px; cursor: help; }
    .fd-league-list .fd-provider { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #e3ecf7; color: #1f4a7a; font-size: 10px; font-weight: bold; }
    .fd-league-list .fd-exception { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #fde2e2; color: #8a1c1c; font-size: 10px; font-weight: bold; }
    .fd-settings label.fd-master { font-weight: bold; margin-bottom: 6px; }
    .fd-settings .fd-ok { color: #1d6b40; font-size: 11px; margin: 4px 0 0; }
`;

  // src/adapters/sources/nominatim.js
  var URL_ = "https://nominatim.openstreetmap.org/search";
  var HEADERS = { "User-Agent": "FBref-Tools-userscript/1 (personal use; Violentmonkey)" };
  var OSM_CREDIT = "© OpenStreetMap contributors";
  async function searchPlace(q) {
    const res = await getJSON(`${URL_}?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, { headers: HEADERS, gapMs: 1100 });
    return parsePlaces(res);
  }
  function parsePlaces(res) {
    return (Array.isArray(res) ? res : []).map((r) => ({
      lat: +r.lat,
      lon: +r.lon,
      name: r.display_name || r.name || "",
      stadium: (r.category || r.class) === "leisure" && /stadium|sports_centre|pitch/.test(r.type || "")
    })).filter((r) => isFinite(r.lat) && isFinite(r.lon)).sort((a, b) => Number(b.stadium) - Number(a.stadium));
  }

  // src/adapters/sources/wikidata.js
  var SPARQL = "https://query.wikidata.org/sparql";
  var API2 = "https://www.wikidata.org/w/api.php";
  var HEADERS2 = { "Api-User-Agent": "FBref-Tools-userscript/1 (personal use)" };
  var GAP = 300;
  var VENUE_TYPES = /* @__PURE__ */ new Set(["Q483110", "Q1154710", "Q1076486", "Q641226", "Q17350442", "Q13033698", "Q19827218"]);
  var VENUE_WORDS = /stadium|stadion|stade|estadio|est[aá]dio|stadio|arena|ground|park|field|sportpark|venue/i;
  var qid = (uri) => String(uri || "").split("/").pop();
  function parsePoint(wkt) {
    const m = String(wkt || "").match(/Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
    return m ? { lat: +m[2], lon: +m[1] } : null;
  }
  var day = (v) => v ? String(v).slice(0, 10).replace(/^\+/, "") : null;
  function teamQuery(squadId) {
    return `SELECT ?team ?teamLabel ?ground ?groundLabel ?coord ?start ?end
  (GROUP_CONCAT(DISTINCT ?name; separator="|") AS ?names) WHERE {
  ?team wdt:P8642 "${squadId.replace(/[^A-Za-z0-9]/g, "")}" .
  OPTIONAL {
    ?team p:P115 ?st . ?st ps:P115 ?ground .
    OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
    OPTIONAL { ?ground wdt:P625 ?coord }
    OPTIONAL { ?ground rdfs:label|skos:altLabel ?name }
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,nl,de,fr,es,it,pt,mul". }
} GROUP BY ?team ?teamLabel ?ground ?groundLabel ?coord ?start ?end`;
  }
  function parseTeam(json) {
    const rows = json && json.results && json.results.bindings || [];
    if (!rows.length) return null;
    const v = (r, k) => r[k] ? r[k].value : null;
    const grounds = /* @__PURE__ */ new Map();
    for (const r of rows) {
      const g = v(r, "ground");
      const pt = parsePoint(v(r, "coord"));
      if (!g || !pt) continue;
      const key = `${qid(g)}|${day(v(r, "start"))}|${day(v(r, "end"))}`;
      const names = (v(r, "names") || "").split("|").filter(Boolean);
      const label = v(r, "groundLabel") || names[0] || qid(g);
      grounds.set(key, {
        qid: qid(g),
        label,
        names: [.../* @__PURE__ */ new Set([label, ...names])],
        ...pt,
        start: day(v(r, "start")),
        end: day(v(r, "end"))
      });
    }
    return { qid: qid(v(rows[0], "team")), name: v(rows[0], "teamLabel"), grounds: [...grounds.values()] };
  }
  async function teamByFbrefId(squadId) {
    const json = await getJSON(`${SPARQL}?format=json&query=${encodeURIComponent(teamQuery(squadId))}`, { headers: HEADERS2, gapMs: GAP });
    return parseTeam(json);
  }
  async function searchVenue(name) {
    const s = await getJSON(
      `${API2}?action=wbsearchentities&format=json&origin=*&type=item&limit=7&language=en&uselang=en&search=${encodeURIComponent(name)}`,
      { headers: HEADERS2, gapMs: GAP }
    );
    const ids = (s && s.search || []).map((x) => x.id).filter(Boolean);
    if (!ids.length) return [];
    const e = await getJSON(
      `${API2}?action=wbgetentities&format=json&origin=*&props=claims|labels|aliases|descriptions&ids=${ids.join("|")}`,
      { headers: HEADERS2, gapMs: GAP }
    );
    return parseVenues(e, ids);
  }
  function parseVenues(json, order) {
    const ents = json && json.entities || {};
    const out = [];
    for (const id of order) {
      const en = ents[id];
      if (!en || !en.claims) continue;
      const c = en.claims.P625 && en.claims.P625[0] && en.claims.P625[0].mainsnak.datavalue;
      if (!c) continue;
      const types = (en.claims.P31 || []).map((x) => x.mainsnak.datavalue && x.mainsnak.datavalue.value.id).filter(Boolean);
      const labels = Object.values(en.labels || {}).map((l) => l.value);
      const aliases = Object.values(en.aliases || {}).flat().map((a) => a.value);
      const desc = Object.values(en.descriptions || {}).map((d) => d.value).join(" ");
      if (!types.some((t) => VENUE_TYPES.has(t)) && !VENUE_WORDS.test(desc)) continue;
      const label = en.labels && en.labels.en && en.labels.en.value || labels[0] || id;
      out.push({ qid: id, label, names: [.../* @__PURE__ */ new Set([label, ...labels, ...aliases])], lat: c.value.latitude, lon: c.value.longitude });
    }
    return out;
  }

  // src/astro/geo.js
  var TEAM_TTL = 90 * 864e5;
  var MISS_TTL = 7 * 864e5;
  var NAME_OK = 0.8;
  var GENERIC = /\b(stadium|stadion|stade|estadio|estádio|estadi|stadio|arena|the|de|of|het)\b/gi;
  function venueSimilarity(a, b) {
    const strip = (s) => {
      const t = String(s || "").replace(GENERIC, " ").replace(/\s+/g, " ").trim();
      return t || String(s || "");
    };
    return Math.max(similarity(strip(a), strip(b)), similarity(a, b) === 1 ? 1 : 0);
  }
  var bestName = (names, venue) => Math.max(0, ...names.map((n2) => venueSimilarity(n2, venue)));
  var vkey = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  var geoSettings = () => ({ osm: true, ...readMap(KEYS.geoSettings) });
  var saveGeoSettings = (patch) => write(KEYS.geoSettings, { ...geoSettings(), ...patch });
  var manualPlaces = () => readMap(KEYS.geoManual);
  function setManualPlace(venue, place) {
    const all = manualPlaces();
    if (place) all[vkey(venue)] = { ...place, at: Date.now() };
    else delete all[vkey(venue)];
    write(KEYS.geoManual, all);
    const cache = readMap(KEYS.geoVenues);
    Object.keys(cache).filter((k) => k.startsWith(vkey(venue) + "|")).forEach((k) => delete cache[k]);
    write(KEYS.geoVenues, cache);
  }
  function parseCoordinates(text2) {
    const s = String(text2 || "");
    const m = s.match(/(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)/) || s.match(/[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/) || s.match(/@(-?[\d.]+),(-?[\d.]+)/);
    if (!m) return null;
    const lat = +m[1], lon = +m[2];
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }
  var teamPromises = /* @__PURE__ */ new Map();
  function teamFor(squadId) {
    if (!squadId) return Promise.resolve(null);
    const cache = readMap(KEYS.geoTeams);
    const hit = cache[squadId];
    if (hit && Date.now() - hit.at < (hit.team ? TEAM_TTL : MISS_TTL)) return Promise.resolve(hit.team);
    if (!teamPromises.has(squadId)) {
      teamPromises.set(
        squadId,
        teamByFbrefId(squadId).then((team) => {
          const c = readMap(KEYS.geoTeams);
          c[squadId] = { at: Date.now(), team };
          write(KEYS.geoTeams, c);
          return team;
        }).finally(() => teamPromises.delete(squadId))
      );
    }
    return teamPromises.get(squadId);
  }
  function groundOn(grounds, date) {
    if (!grounds || !grounds.length) return null;
    const covering = grounds.filter((g) => (!g.start || g.start <= date) && (!g.end || g.end >= date));
    if (covering.length) return { ground: covering[0], dated: !!(covering[0].start || covering[0].end) || grounds.length === 1 };
    const sorted = grounds.slice().sort((a, b) => String(b.start || "").localeCompare(String(a.start || "")));
    return { ground: grounds.length === 1 ? grounds[0] : sorted[0], dated: false };
  }
  var rowPromises = /* @__PURE__ */ new Map();
  function groundAnswer(team, venue, date) {
    const on = team && groundOn(team.grounds, date);
    if (!on) return null;
    return {
      level: "medium",
      lat: on.ground.lat,
      lon: on.ground.lon,
      label: on.ground.label,
      qid: on.ground.qid,
      source: "ground",
      note: `FBref calls it "${venue}". Wikidata: ${team.name}'s home ground ${on.ground.label}` + (on.dated ? "" : " (no dates in Wikidata, may be a former ground)") + "."
    };
  }
  var cachedTeam = (squadId) => {
    const t = readMap(KEYS.geoTeams)[squadId];
    return t ? t.team : null;
  };
  async function resolvePlace(row) {
    const k = `${vkey(row.venue)}|${row.homeSquad || ""}`;
    const fix = manualPlaces()[vkey(row.venue)];
    if (fix) return { level: "high", lat: fix.lat, lon: fix.lon, label: fix.label || row.venue, source: "manual", note: "Your fix" };
    if (!row.venue) return { level: "none", note: "FBref gives no venue for this match." };
    const forDate = (base) => base.source === "ground" ? groundAnswer(cachedTeam(row.homeSquad), row.venue, row.date) || { level: "none", note: "Home ground not known." } : base;
    const hit = readMap(KEYS.geoVenues)[k];
    const fresh = hit && (hit.level !== "none" || Date.now() - hit.at < MISS_TTL) && (hit.source !== "ground" || cachedTeam(row.homeSquad));
    if (fresh) return forDate(hit);
    if (!rowPromises.has(k)) {
      rowPromises.set(
        k,
        lookUp(row).then((res) => {
          if (!res.failed) {
            const c = readMap(KEYS.geoVenues);
            c[k] = res.source === "ground" ? { source: "ground", level: "medium", at: Date.now() } : { ...res, at: Date.now() };
            write(KEYS.geoVenues, c);
          }
          return res;
        }).finally(() => rowPromises.delete(k))
      );
    }
    return forDate(await rowPromises.get(k));
  }
  async function lookUp({ venue, homeSquad, date }) {
    const errors = [];
    let team = null;
    try {
      team = await teamFor(homeSquad);
    } catch (e) {
      errors.push(`Wikidata team: ${e.message}`);
    }
    if (team && team.grounds.length) {
      const named = team.grounds.map((g) => ({ g, s: bestName(g.names, venue) })).sort((a, b) => b.s - a.s)[0];
      if (named.s >= NAME_OK) {
        return {
          level: "high",
          lat: named.g.lat,
          lon: named.g.lon,
          label: named.g.label,
          qid: named.g.qid,
          source: "wikidata",
          note: `Wikidata: ${named.g.label}, home ground of ${team.name}`
        };
      }
    }
    try {
      const found = (await searchVenue(venue)).map((v) => ({ v, s: bestName(v.names, venue) })).sort((a, b) => b.s - a.s)[0];
      if (found && found.s >= NAME_OK) {
        return {
          level: "high",
          lat: found.v.lat,
          lon: found.v.lon,
          label: found.v.label,
          qid: found.v.qid,
          source: "wikidata",
          note: `Wikidata: ${found.v.label}`
        };
      }
    } catch (e) {
      errors.push(`Wikidata search: ${e.message}`);
    }
    const ground = groundAnswer(team, venue, date);
    if (ground) return ground;
    if (geoSettings().osm) {
      try {
        const q = venue;
        const places = await searchPlace(q);
        if (places.length) {
          const p = places[0];
          return {
            level: p.stadium ? "medium" : "low",
            lat: p.lat,
            lon: p.lon,
            label: p.name.split(",")[0],
            source: "osm",
            note: `OpenStreetMap search for "${q}": ${p.name}${p.stadium ? "" : " (not marked as a stadium)"}. ${OSM_CREDIT}`
          };
        }
      } catch (e) {
        errors.push(`OpenStreetMap: ${e.message}`);
      }
    }
    if (errors.length) return { level: "none", failed: true, note: `Look-up failed (${errors.join("; ")}). Will retry next time.` };
    return { level: "none", note: `"${venue}" was not found. Click to enter it yourself.` };
  }

  // src/astro/panel/styles.js
  function injectAstroStyles(t) {
    let st = document.getElementById("fa-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "fa-style";
      document.head.appendChild(st);
    }
    const A = "#fd-astro";
    const paper = t.dark ? t.subtle : "#f6f3ec";
    const g = t.dark ? { title: "#7ad19b", fill: "#2a7a4b", fillHover: "#33905a", soft: "#203a2b", softText: "#9be0b5", warn: "#f0b35a" } : { title: "#1d6b40", fill: "#1d6b40", fillHover: "#15532f", soft: "#e6f2ea", softText: "#1d6b40", warn: "#8a5a00" };
    st.textContent = `
        ${A} { position: relative; background-color: ${paper}; background-image: ${grainURL(t.dark ? 1 : 0, t.dark ? 0.06 : 0.1)};
               color: ${t.text}; font-family: ${t.font}; font-size: 13px; line-height: 1.5; text-align: left;
               border: 1px solid ${t.border}; border-top: 3px solid ${t.accent}; border-radius: 4px; padding: 16px 18px; margin: 0 0 20px; }
        ${A} * { box-sizing: border-box; }
        ${A} .fa-title { margin: 0 0 12px; padding: 0; font-size: 16px; font-weight: bold; color: ${g.title}; border: 0; background: none; }
        ${A} .fa-close { position: absolute; top: 8px; right: 10px; border: 0; background: none; color: ${t.muted}; font-size: 15px; cursor: pointer; }
        ${A} .fa-grid { display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 6px 16px; margin: 0 0 14px; }
        ${A} .fa-grid dt { color: ${t.muted}; font-weight: normal; margin: 0; }
        ${A} .fa-grid dd { margin: 0; }
        ${A} .fa-grid a { color: ${g.title}; }
        ${A} .fa-note, ${A} .fa-muted { color: ${t.muted}; font-size: 12px; }
        ${A} .fa-level { display: inline-block; padding: 0 6px; border-radius: 3px; font-size: 11px; font-weight: bold; }
        ${A} .fa-high { background: ${g.soft}; color: ${g.softText}; }
        ${A} .fa-medium, ${A} .fa-low { background: ${t.drawBg}; color: ${g.warn}; }
        ${A} .fa-none { background: ${t.lossBg}; color: ${t.loss}; }
        ${A} .fa-warn, ${A} .fa-err { color: ${t.loss}; }
        ${A} .fa-ok { color: ${g.title}; }
        ${A} .fa-fix { border-top: 1px solid ${t.border}; padding-top: 12px; }
        ${A} .fa-fix-title { font-size: 12px; color: ${t.muted}; margin-bottom: 6px; }
        ${A} .fa-fix-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
        ${A} .fa-fix-row label { display: flex; flex-direction: column; gap: 2px; font-size: 11px; color: ${t.muted}; margin: 0; }
        ${A} .fa-fix-row input { width: 140px; padding: 6px 8px; font: inherit; font-size: 13px; color: ${t.text}; background: ${t.bg};
               border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-btn { padding: 6px 12px; font: inherit; font-size: 12px; font-weight: bold; border-radius: 4px; cursor: pointer;
               border: 1px solid ${g.fill}; background: ${g.soft}; color: ${g.softText}; }
        ${A} .fa-btn.fa-solid { background: ${g.fill}; color: #fff; }
        ${A} .fa-btn.fa-solid:hover { background: ${g.fillHover}; }
        ${A} .fa-msg { display: block; margin-top: 6px; font-size: 12px; min-height: 1em; }
        ${A} .fa-next { margin-left: auto; padding: 8px 22px; font-size: 13px; }
        ${A} .fa-page[hidden] { display: none; }
        ${A} .fa-status { margin: 10px 0; }
        ${A} .fa-actions { margin-top: 14px; display: flex; gap: 8px; align-items: center; }
        ${A} .fa-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; margin: 6px 0 12px; align-items: start; }
        ${A} .fa-box { min-width: 0; overflow-x: auto; }
        ${A} .fa-box-title { margin: 0 0 2px; padding: 0; font-size: 13px; font-weight: bold; color: ${g.title}; border: 0; background: none; }
        ${A} .fa-box-sub { font-size: 11px; color: ${t.muted}; margin: 0 0 8px; }
        ${A} .fa-box-title { margin-bottom: 6px; }
        ${A} .fa-box-foot { font-size: 11px; color: ${t.muted}; margin: 6px 0 0; }
        ${A} .fa-box .fa-table { width: 100%; }
        ${A} .fa-nowrap { white-space: nowrap; }
        ${A} .fa-details { margin: 4px 0 0; }
        ${A} .fa-details summary { cursor: pointer; color: ${g.title}; font-weight: bold; font-size: 12px; }
        ${A} .fa-details .fa-table { margin-bottom: 10px; }
        ${A} .fa-table { border-collapse: collapse; margin: 4px 0 0; font-size: 13px; background: ${t.bg}; }
        ${A} .fa-table th, ${A} .fa-table td { border: 1px solid ${t.border}; padding: 4px 10px; text-align: left; }
        ${A} .fa-table th { background: ${t.headBg}; font-weight: bold; }
        ${A} .fa-table .fa-num { text-align: right; font-variant-numeric: tabular-nums; }
    `;
  }

  // src/astro/zodiac.js
  var SIGNS = [
    "Aries",
    "Taurus",
    "Gemini",
    "Cancer",
    "Leo",
    "Virgo",
    "Libra",
    "Scorpio",
    "Sagittarius",
    "Capricorn",
    "Aquarius",
    "Pisces"
  ];
  var SIGN_GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map((g) => g + String.fromCharCode(65038));
  var norm360 = (x) => (x % 360 + 360) % 360;
  function signOf(lon) {
    const l = norm360(lon);
    let index = Math.floor(l / 30);
    const inSign = l - index * 30;
    let deg = Math.floor(inSign);
    let min = Math.round((inSign - deg) * 60);
    if (min === 60) {
      min = 0;
      deg += 1;
    }
    if (deg === 30) {
      deg = 0;
      index = (index + 1) % 12;
    }
    return {
      index,
      name: SIGNS[index],
      glyph: SIGN_GLYPHS[index],
      deg,
      min,
      text: `${deg}°${String(min).padStart(2, "0")}′ ${SIGNS[index]}`
    };
  }
  function houseFromCusps(lon, cusps) {
    const sign = Math.floor(norm360(lon) / 30);
    for (let n2 = 1; n2 <= 12; n2++) if (Math.floor(norm360(cusps[n2]) / 30) === sign) return n2;
    return null;
  }

  // src/astro/ephemeris.js
  var SWE_VERSION = "1.6.0";
  var SWE_BASE = `https://cdn.jsdelivr.net/npm/@swisseph/browser@${SWE_VERSION}/dist/`;
  var BODIES = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  var loading = null;
  function loadEphemeris(importer = (url) => import(
    /* webpackIgnore: true */
    url
  )) {
    if (!loading) {
      loading = (async () => {
        const mod = await importer(SWE_BASE + "swisseph-browser.js");
        const Swe = mod.SwissEphemeris || mod.default && mod.default.SwissEphemeris;
        if (!Swe) throw new Error("SwissEphemeris not found in the module");
        const swe = new Swe();
        await swe.init(SWE_BASE + "swisseph.wasm");
        let files = true;
        try {
          await swe.loadStandardEphemeris();
        } catch (e) {
          files = false;
          console.warn("[FBref Tools] Swiss Ephemeris files not loaded, using Moshier:", e);
        }
        window.addEventListener("pagehide", () => {
          try {
            swe.close();
          } catch (e) {
          }
        });
        return { swe, mod, files };
      })();
      loading.catch(() => {
        loading = null;
      });
    }
    return loading;
  }
  async function wholeSignChart({ utc, lat, lon }, importer) {
    const { swe, mod, files } = await loadEphemeris(importer);
    const F = mod.CalculationFlag;
    const flags = files ? F.SwissEphemeris | F.Speed : F.MoshierEphemeris | F.Speed;
    const jd = swe.dateToJulianDay(new Date(utc));
    const h = swe.calculateHouses(jd, lat, lon, mod.HouseSystem.WholeSign);
    const planetsFlags = [];
    const planets = BODIES.map((name) => {
      const p = swe.calculatePosition(jd, mod.Planet[name], flags);
      planetsFlags.push(p.flags);
      return {
        name,
        lon: p.longitude,
        lat: p.latitude,
        dist: p.distance,
        speed: p.longitudeSpeed,
        retro: p.longitudeSpeed < 0,
        sign: signOf(p.longitude),
        house: houseFromCusps(p.longitude, h.cusps)
      };
    });
    const used = planets.length ? planetsFlags[0] : 0;
    const ephemeris = used & F.SwissEphemeris ? "Swiss Ephemeris files (JPL-based)" : used & F.JPLEphemeris ? "JPL" : "Moshier";
    return { jd, asc: h.ascendant, mc: h.mc, cusps: h.cusps, ephemeris, planets };
  }

  // src/astro/significators.js
  var TRADITIONAL = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  var SIG_SORT = ["Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  var HOUSE_ORDER = [1, 7, 2, 8, 10, 4];
  var RULER = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
  var ASPECTS = [
    { type: "Conjunction", angle: 0 },
    { type: "Sextile", angle: 60 },
    { type: "Square", angle: 90 },
    { type: "Trine", angle: 120 },
    { type: "Opposition", angle: 180 }
  ];
  var MAX_ORB = 5;
  var MEAN_SPEED = { Mercury: 0.9856, Venus: 0.9856, Mars: 0.524, Jupiter: 0.0831, Saturn: 0.0335 };
  var isStationary = (p) => MEAN_SPEED[p.name] !== void 0 && Math.abs(p.speed) < MEAN_SPEED[p.name] * 0.05;
  var ordinal = (n2) => `${n2}${n2 % 100 >= 11 && n2 % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n2 % 10] || "th"}`;
  function formatOrb(deg) {
    let d = Math.floor(deg);
    let m = Math.round((deg - d) * 60);
    if (m === 60) {
      d += 1;
      m = 0;
    }
    return `${d}.${String(m).padStart(2, "0")}`;
  }
  var houseSign = (chart, house) => Math.floor(norm360(chart.cusps[house]) / 30);
  function significatorTable(chart, { teamA = "TeamA", teamB = "TeamB" } = {}) {
    const DESIGNATE = { 1: teamA, 7: teamB, 2: `${teamA} resources`, 8: `${teamB} resources`, 10: "Referee", 4: "Pitch", 5: "Book" };
    const byName = Object.fromEntries(chart.planets.map((p) => [p.name, p]));
    return HOUSE_ORDER.map((house) => {
      const name = RULER[houseSign(chart, house)];
      const p = byName[name];
      const retro = !!(p && p.retro), station = !!(p && isStationary(p));
      const mark = retro ? "ᴿ" : station ? "ˢ" : "";
      return {
        house,
        designate: DESIGNATE[house],
        planets: chart.planets.filter((q) => TRADITIONAL.includes(q.name) && q.house === house).map((q) => q.name),
        ruler: { name, retro, station, house: p ? p.house : null, text: p ? `${name}${mark}, ${ordinal(p.house)}` : name }
      };
    });
  }
  var significatorOrder = (rows) => [...new Set(rows.map((r) => r.ruler.name))];
  var separation = (a, b) => Math.abs(norm360(a - b + 180) - 180);
  function aspectsOf(chart) {
    const ps = TRADITIONAL.map((n2) => chart.planets.find((p) => p.name === n2)).filter(Boolean);
    const out = [];
    const dt = 1e-3;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const A = ps[i], B = ps[j];
        const sep = separation(A.lon, B.lon);
        const later = separation(A.lon + A.speed * dt, B.lon + B.speed * dt);
        for (const { type, angle } of ASPECTS) {
          const orb = Math.abs(sep - angle);
          if (orb > MAX_ORB) continue;
          const applying = Math.abs(later - angle) < orb;
          out.push({ a: A.name, b: B.name, type, orb, applying, text: `${A.name} ${type} ${B.name} (${applying ? "A" : "S"})` });
        }
      }
    }
    return out;
  }
  function significatorAspects(chart, rows) {
    const order = significatorOrder(rows);
    return aspectsOf(chart).map((x) => {
      const ia = order.indexOf(x.a), ib = order.indexOf(x.b);
      if (ia < 0 && ib < 0) return null;
      const sig = ia < 0 ? x.b : ib < 0 ? x.a : ia <= ib ? x.a : x.b;
      return { ...x, sig, key: `${[x.a, x.b].sort().join("|")}|${x.type}|${x.applying ? "A" : "S"}` };
    }).filter(Boolean);
  }
  function mergeAspects(charts) {
    const table2 = [];
    for (const { label, chart, rows } of charts) {
      for (const x of significatorAspects(chart, rows)) {
        let row = table2.find((r) => r.key === x.key);
        if (!row) {
          row = { key: x.key, sig: x.sig, text: x.text, orbs: {} };
          table2.push(row);
        }
        row.orbs[label] = formatOrb(x.orb);
      }
    }
    table2.sort((p, q) => SIG_SORT.indexOf(p.sig) - SIG_SORT.indexOf(q.sig) || (p.text < q.text ? -1 : p.text > q.text ? 1 : 0));
    return { labels: charts.map((c) => c.label), rows: table2 };
  }

  // src/astro/sripati.js
  var SANDHI = 0.05;
  var dist = (from, to) => norm360(to - from);
  function madhyas(asc, mc) {
    const M = [];
    M[10] = norm360(mc);
    M[1] = norm360(asc);
    M[4] = norm360(mc + 180);
    M[7] = norm360(asc + 180);
    const Q = dist(M[10], M[1]);
    M[11] = norm360(M[10] + Q / 3);
    M[12] = norm360(M[10] + 2 * Q / 3);
    const R = dist(M[1], M[4]);
    M[2] = norm360(M[1] + R / 3);
    M[3] = norm360(M[1] + 2 * R / 3);
    M[5] = norm360(M[11] + 180);
    M[6] = norm360(M[12] + 180);
    M[8] = norm360(M[2] + 180);
    M[9] = norm360(M[3] + 180);
    return M;
  }
  function sandhis(M) {
    const S = [];
    for (let n2 = 1; n2 <= 12; n2++) S[n2] = norm360(M[n2] + dist(M[n2], M[n2 % 12 + 1]) / 2);
    return S;
  }
  var prev = (n2) => (n2 + 10) % 12 + 1;
  function sripatiFrame(asc, mc) {
    const M = madhyas(asc, mc);
    const S = sandhis(M);
    return Array.from({ length: 12 }, (_, i) => ({ house: i + 1, start: S[prev(i + 1)], mid: M[i + 1], end: S[i + 1] }));
  }
  function placeIn(frame, lon) {
    for (const h of frame) {
      const span = dist(h.start, h.end);
      const along = dist(h.start, lon);
      if (along >= span) continue;
      const toMid = dist(h.start, h.mid);
      const strength = along < toMid ? along / toMid : dist(lon, h.end) / dist(h.mid, h.end);
      return { house: h.house, strength, sandhi: strength < SANDHI };
    }
    return null;
  }
  function signDegree(lon) {
    let i = Math.floor(norm360(lon) / 30);
    let d = Math.floor(norm360(lon) - i * 30);
    let m = Math.round((norm360(lon) - i * 30 - d) * 60);
    if (m === 60) {
      m = 0;
      d += 1;
    }
    if (d === 30) {
      d = 0;
      i = (i + 1) % 12;
    }
    return `${SIGNS[i]} ${d}°${String(m).padStart(2, "0")}′`;
  }
  var pct = (s) => `${Math.round(s * 100)}%`;
  function sripatiTable(chart, { teamA = "TeamA", teamB = "TeamB" } = {}) {
    const DESIGNATE = { 1: teamA, 7: teamB, 2: `${teamA} resources`, 8: `${teamB} resources`, 10: "Referee", 4: "Pitch" };
    const frame = sripatiFrame(chart.asc, chart.mc);
    const placed = chart.planets.filter((p) => TRADITIONAL.includes(p.name)).map((p) => ({ p, at: placeIn(frame, p.lon) })).filter((x) => x.at);
    const byName = Object.fromEntries(placed.map((x) => [x.p.name, x]));
    const rows = HOUSE_ORDER.map((house) => {
      const mid = frame[house - 1].mid;
      const name = RULER[Math.floor(mid / 30)];
      const r = byName[name];
      const retro = !!(r && r.p.retro);
      const station = !!(r && isStationary(r.p));
      const mark = retro ? "ᴿ" : station ? "ˢ" : "";
      return {
        house,
        designate: DESIGNATE[house],
        midpoint: signDegree(mid),
        planets: placed.filter((x) => x.at.house === house).map((x) => ({ name: x.p.name, text: `${x.p.name} (${pct(x.at.strength)}${x.at.sandhi ? ", sandhi" : ""})` })),
        ruler: {
          name,
          retro,
          station,
          house: r ? r.at.house : null,
          strength: r ? r.at.strength : null,
          text: r ? `${name}${mark}, ${ordinal(r.at.house)} (${pct(r.at.strength)})` : name
        }
      };
    });
    return { frame, rows };
  }

  // src/astro/panel/board.js
  var num = (x, d = 4) => typeof x === "number" && isFinite(x) ? x.toFixed(d) : "—";
  var teamNames = (game) => ({
    teamA: game.homeNames && game.homeNames[1] || game.home,
    teamB: game.awayNames && game.awayNames[1] || game.away
  });
  function table(headers, rows) {
    const cell = (c) => c && typeof c === "object" ? el("td", { class: c.cls || "", title: c.title || "" }, c.text) : el("td", {}, c);
    return el(
      "table",
      { class: "fa-table" },
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          headers.map((h) => el("th", {}, h))
        )
      ),
      el(
        "tbody",
        {},
        rows.map((r) => el("tr", {}, r.map(cell)))
      )
    );
  }
  var box = (title, content, foot, titleTip = "") => el(
    "section",
    { class: "fa-box" },
    el("h4", { class: "fa-box-title", title: titleTip }, title),
    content,
    foot ? el("div", { class: "fa-box-foot" }, foot) : null
  );
  var rulerCell = (r) => ({
    text: r.ruler.text,
    cls: "fa-nowrap",
    title: r.ruler.retro ? "ᴿ retrograde" : r.ruler.station ? "ˢ stationary" : ""
  });
  var n = (text2) => ({ text: text2, cls: "fa-num" });
  function aspectsBox(merged) {
    const content = merged.rows.length ? table(
      ["Significator", "Aspect", ...merged.labels.map((l) => `Orb ${l}`)],
      merged.rows.map((r) => [r.sig, r.text, ...merged.labels.map((l) => n(r.orbs[l] || "—"))])
    ) : el("p", { class: "fa-muted" }, "No aspects within 5° involving a significator.");
    return box(
      `Significator Aspects — Longitudinal (${merged.labels.join(", ")})`,
      content,
      null,
      `Conjunction, sextile, square, trine, opposition · orb ≤ ${MAX_ORB}° · (A) applying, (S) separating`
    );
  }
  var actions = (...buttons) => el("div", { class: "fa-actions" }, ...buttons);
  var button = (label, onClick, cls = "fa-btn") => el("button", { class: cls, type: "button", on: { click: onClick } }, label);
  function positionsBox(charts) {
    const angle = (name, lon, chart) => [
      name,
      n(`${num(lon)}°`),
      `${signOf(lon).glyph} ${signOf(lon).text}`,
      "—",
      "—",
      n(String(houseFromCusps(lon, chart.cusps)))
    ];
    return el(
      "details",
      { class: "fa-details" },
      el("summary", {}, "Positions"),
      ...charts.map(
        ({ label, chart }) => el(
          "div",
          {},
          el("div", { class: "fa-box-sub" }, `${label}: Julian day ${num(chart.jd, 6)}`),
          table(
            ["Point", "Longitude", "Sign", "Latitude", "Speed (°/day)", "House"],
            [
              ...chart.planets.map((p) => [
                p.name,
                n(`${num(p.lon)}°`),
                `${p.sign.glyph} ${p.sign.text}${p.retro ? " ℞" : ""}`,
                n(`${num(p.lat)}°`),
                n(num(p.speed)),
                n(String(p.house))
              ]),
              angle("ASC", chart.asc, chart),
              angle("MC", chart.mc, chart),
              angle("DSC", chart.asc + 180, chart),
              angle("IC", chart.mc + 180, chart)
            ]
          )
        )
      )
    );
  }
  function showWholeSignBoard(page, { game, utc, lat, lon, back, sripati }) {
    const names = teamNames(game);
    page.replaceChildren(
      el("h3", { class: "fa-title" }, `🔭 Astro — ${names.teamA} v ${names.teamB}`, game.women ? womenBadge() : null),
      el(
        "p",
        { class: "fa-muted" },
        `T = ${utcStamp(utc)} (kick-off) · T60 = ${utcClock(utc + 36e5)} · ${lat.toFixed(4)}, ${lon.toFixed(4)} · whole-sign houses · @swisseph/browser ${SWE_VERSION}`,
        el("span", { class: "fa-eph" })
      ),
      el("div", { class: "fa-status" }, "Loading the Swiss Ephemeris…"),
      actions(button("← Back", back))
    );
    const status = page.querySelector(".fa-status");
    const times = [
      ["T", "Inception", utc],
      ["T60", "Inception + 60 minutes", utc + 36e5]
    ];
    Promise.all(times.map(([, , t]) => wholeSignChart({ utc: t, lat, lon }))).then(
      (results) => {
        const charts = times.map(([label, desc, t], i) => ({
          label,
          desc,
          utc: t,
          chart: results[i],
          rows: significatorTable(results[i], names)
        }));
        page.querySelector(".fa-eph").textContent = ` · ${results[0].ephemeris}`;
        status.replaceWith(
          el(
            "div",
            { class: "fa-board" },
            ...charts.map(
              (c) => box(
                `Table of Significators — ${c.label} (${c.desc})`,
                table(
                  ["House", "Designate", "Planets", "Ruler"],
                  c.rows.map((r) => [
                    n(String(r.house)),
                    r.designate,
                    r.planets.length ? r.planets.join("; ") : "—",
                    rulerCell(r)
                  ])
                ),
                `${utcClock(c.utc)} · Ascendant ${signOf(c.chart.asc).glyph} ${signOf(c.chart.asc).text}`
              )
            ),
            aspectsBox(mergeAspects(charts))
          ),
          positionsBox(charts)
        );
        page.querySelector(".fa-actions").replaceWith(
          actions(
            button("← Back", back),
            button("Sripati →", () => sripati(charts), "fa-btn fa-solid fa-next")
          )
        );
        page.append(page.querySelector(".fa-actions"));
      },
      (e) => {
        status.className = "fa-status fa-err";
        status.textContent = `⚠️ Couldn't load or run the Swiss Ephemeris: ${e && e.message ? e.message : e}. It is loaded from cdn.jsdelivr.net; the page or a blocker may be stopping it.`;
      }
    );
  }
  function showSripatiBoard(page, { game, charts, back }) {
    const names = teamNames(game);
    const sr = charts.map((c) => ({ ...c, ...sripatiTable(c.chart, names) }));
    page.replaceChildren(
      el("h3", { class: "fa-title" }, `🔭 Astro — Sripati — ${names.teamA} v ${names.teamB}`, game.women ? womenBadge() : null),
      el(
        "p",
        { class: "fa-muted" },
        `T = ${utcStamp(charts[0].utc)} (kick-off) · T60 = ${utcClock(charts[1].utc)} · Sripati houses, rebuilt from the Ascendant and MC · a planet under 5% strength is at the sandhi (house junction) and gives no effect`
      ),
      el(
        "div",
        { class: "fa-board" },
        ...sr.map(
          (c) => box(
            `Sripati Table of Significators — ${c.label} (${c.desc})`,
            table(
              ["House", "Designate", "Planets", "Ruler"],
              c.rows.map((r) => [
                n(String(r.house)),
                r.designate,
                r.planets.length ? r.planets.map((p) => p.text).join("; ") : "—",
                rulerCell(r)
              ])
            ),
            `${utcClock(c.utc)} · Ascendant ${signDegree(c.chart.asc)} · MC ${signDegree(c.chart.mc)}`
          )
        ),
        aspectsBox(mergeAspects(sr))
      ),
      el(
        "details",
        { class: "fa-details" },
        el("summary", {}, "Positions"),
        ...sr.map(
          (c) => el(
            "div",
            {},
            el("div", { class: "fa-box-sub" }, `${c.label} (${c.desc})`),
            table(
              ["House", "Arambha sandhi (opening junction)", "Bhava madhya (house midpoint)", "Virama sandhi (closing junction)"],
              c.frame.map((h) => [n(String(h.house)), signDegree(h.start), signDegree(h.mid), signDegree(h.end)])
            )
          )
        )
      ),
      actions(button("← Back", back))
    );
  }

  // src/astro/panel/panel.js
  var LEVEL = { high: "sure", medium: "likely", low: "uncertain", none: "not found" };
  var yourTime = (ms) => new Date(ms).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  var mapLink = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  function kickoffOf(game) {
    const offset = game.utc ? utcOffsetMinutes(game.utc, game.localTime) : null;
    return { localTime: game.localTime || null, utc: game.utc || null, offset };
  }
  function openAstroPanel() {
    if (document.getElementById("fd-astro")) return;
    const table2 = historyTable();
    if (!table2) {
      alert("⚠️ No match history table found on this page.");
      return;
    }
    injectAstroStyles(readTheme(table2));
    const game = nextGame(readUpcoming(table2), todayISO());
    if (game) game.women = isWomenMatchup(table2);
    const panel = el("div", { id: "fd-astro" });
    const close = el("button", { class: "fa-close", type: "button", title: "Close", on: { click: () => panel.remove() } }, "✕");
    const anchor = document.getElementById("fd-dashboard") || table2;
    anchor.parentNode.insertBefore(panel, anchor);
    if (!game) {
      panel.append(
        close,
        el("h3", { class: "fa-title" }, "🔭 Astro"),
        el("p", { class: "fa-muted" }, "No upcoming game on this page: every row in the history already has a score.")
      );
      return;
    }
    const k = kickoffOf(game);
    const rows = [
      ["Game", el("strong", {}, `${game.home} v ${game.away}`)],
      ["Competition", [game.comp, game.round && game.round !== game.comp ? game.round : ""].filter(Boolean).join(" · ") || "—"],
      ["Date", `${longDate(game.date)} (${game.date})`],
      ["Venue", game.venue || "—"],
      ["Local kick-off", k.localTime ? el("span", {}, el("strong", {}, k.localTime), " venue time") : "not on FBref yet"],
      [
        "UTC offset",
        k.offset !== null ? el(
          "span",
          { title: `FBref: venue time ${k.localTime} = ${utcClock(k.utc)}` },
          el("strong", {}, formatOffset(k.offset)),
          " at the venue that day"
        ) : "unknown (no kick-off time)"
      ],
      ["Kick-off (UTC)", k.utc ? el("strong", {}, utcStamp(k.utc)) : "—"],
      ["Your time", k.utc ? yourTime(k.utc) : "—"]
    ];
    const place = el("dd", { class: "fa-place" }, "Looking up…");
    const lat = el("input", { type: "text", inputMode: "decimal", placeholder: "e.g. 53.5096", "aria-label": "Latitude" });
    const lon = el("input", { type: "text", inputMode: "decimal", placeholder: "e.g. -1.1139", "aria-label": "Longitude" });
    const msg = el("span", { class: "fa-msg" });
    [lat, lon].forEach(
      (f) => f.addEventListener("paste", (e) => {
        const c = parseCoordinates(e.clipboardData.getData("text"));
        if (c) {
          e.preventDefault();
          lat.value = c.lat;
          lon.value = c.lon;
        }
      })
    );
    const save = () => {
      const la = Number(String(lat.value).replace(",", ".")), lo = Number(String(lon.value).replace(",", "."));
      if (!lat.value.trim() || !lon.value.trim() || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
        msg.className = "fa-msg fa-err";
        msg.textContent = "Enter a latitude (−90 to 90) and a longitude (−180 to 180).";
        return;
      }
      setManualPlace(game.venue || `${game.home} home`, { lat: la, lon: lo, label: game.venue || "" });
      msg.className = "fa-msg fa-ok";
      msg.textContent = "Saved for this venue.";
      lookUp2();
    };
    const reset = () => {
      setManualPlace(game.venue || `${game.home} home`, null);
      msg.className = "fa-msg";
      msg.textContent = "Your fix removed.";
      lookUp2();
    };
    function showPlace(p) {
      if (p.lat === void 0) {
        place.replaceChildren(el("span", { class: "fa-warn" }, "⚠️ " + p.note), " Enter the coordinates below.");
        return;
      }
      lat.value = p.lat;
      lon.value = p.lon;
      place.replaceChildren(
        el("strong", {}, `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`),
        " ",
        el("span", { class: `fa-level fa-${p.level}` }, LEVEL[p.level]),
        " ",
        el("a", { href: mapLink(p.lat, p.lon), target: "_blank", rel: "noopener", title: "Check on the map" }, "map ↗"),
        el("div", { class: "fa-note" }, p.note)
      );
    }
    function lookUp2() {
      place.textContent = "Looking up…";
      resolvePlace({ venue: game.venue || `${game.home} home`, homeSquad: game.homeSquad, date: game.date }).then(
        showPlace,
        (e) => showPlace({ level: "none", note: `Look-up failed: ${e.message}` })
      );
    }
    const page1 = el("div", { class: "fa-page" });
    const page2 = el("div", { class: "fa-page", hidden: true });
    const page3 = el("div", { class: "fa-page", hidden: true });
    const show = (page) => [page1, page2, page3].forEach((p) => p.hidden = p !== page);
    const goNext = () => {
      const la = Number(String(lat.value).replace(",", ".")), lo = Number(String(lon.value).replace(",", "."));
      if (!k.utc) {
        msg.className = "fa-msg fa-err";
        msg.textContent = "No kick-off time on FBref yet, so there is nothing to calculate.";
        return;
      }
      if (!lat.value.trim() || !lon.value.trim() || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
        msg.className = "fa-msg fa-err";
        msg.textContent = "Enter a latitude and longitude first.";
        return;
      }
      show(page2);
      showWholeSignBoard(page2, {
        game,
        utc: k.utc,
        lat: la,
        lon: lo,
        back: () => show(page1),
        sripati: (charts) => {
          show(page3);
          showSripatiBoard(page3, { game, charts, back: () => show(page2) });
        }
      });
    };
    page1.append(
      el("h3", { class: "fa-title" }, "🔭 Astro — next game", game.women ? womenBadge() : null),
      el(
        "dl",
        { class: "fa-grid" },
        rows.flatMap(([dt, dd]) => [el("dt", {}, dt), el("dd", {}, dd)]),
        el("dt", {}, "Location"),
        place
      ),
      el(
        "div",
        { class: "fa-fix" },
        el("div", { class: "fa-fix-title" }, "Location wrong? Enter it here (kept for this venue):"),
        el(
          "div",
          { class: "fa-fix-row" },
          el("label", {}, "Latitude", lat),
          el("label", {}, "Longitude", lon),
          el("button", { class: "fa-btn fa-solid", type: "button", on: { click: save } }, "Save"),
          el(
            "button",
            { class: "fa-btn", type: "button", title: "Forget your fix and look the venue up again", on: { click: reset } },
            "Use looked-up"
          ),
          el(
            "button",
            {
              class: "fa-btn fa-solid fa-next",
              type: "button",
              title: "Calculate the positions for this kick-off and place",
              on: { click: goNext }
            },
            "Continue →"
          )
        ),
        msg
      )
    );
    panel.append(close, page1, page2, page3);
    lookUp2();
  }

  // src/astro/panel/places-settings.js
  function placesSection(rerender) {
    const g = geoSettings();
    const fixes = Object.keys(manualPlaces());
    return [
      el("h4", {}, "Places (Astro tab)"),
      el(
        "label",
        {},
        el("input", {
          type: "checkbox",
          checked: g.osm,
          on: {
            change: (e) => {
              saveGeoSettings({ osm: e.target.checked });
              rerender();
            }
          }
        }),
        "Use OpenStreetMap when Wikidata doesn't know a venue"
      ),
      el("p", { class: "fd-hint" }, "Venues are looked up once and remembered. OpenStreetMap data © OpenStreetMap contributors."),
      el(
        "div",
        { class: "fd-row" },
        el(
          "span",
          { class: "fd-hint", style: "margin:0" },
          fixes.length ? `Your fixed venues: ${fixes.length}` : "No fixed venues (enter coordinates in the Astro tab to fix one)."
        ),
        fixes.length ? el(
          "button",
          {
            class: "fd-small-btn",
            type: "button",
            title: fixes.join("\n"),
            on: {
              click: () => {
                if (confirm(`Remove your ${fixes.length} fixed venue(s)?`)) {
                  fixes.forEach((v) => setManualPlace(v, null));
                  rerender();
                }
              }
            }
          },
          "Clear"
        ) : null
      )
    ];
  }

  // src/domain/form/team-page.js
  var KEEP = 10;
  function readTeamGames(doc) {
    const table2 = doc.querySelector("table#matchlogs_for");
    if (!table2) return null;
    const games = [];
    let next = null;
    table2.querySelectorAll("tbody tr").forEach((row) => {
      const txt = (stat) => cellText(row.querySelector(`[data-stat="${stat}"]`));
      const date = (txt("date").match(/\d{4}-\d{2}-\d{2}/) || [])[0];
      if (!date) return;
      const vt = row.querySelector("[data-venue-epoch]");
      const epoch = vt ? Number(vt.getAttribute("data-venue-epoch")) : NaN;
      const utc = epoch > 0 ? epoch * 1e3 : null;
      const result = txt("result").charAt(0);
      if (!result || !"WDL".includes(result)) {
        if (next === null) next = utc || Date.parse(date + "T12:00:00Z");
        return;
      }
      const oppCell = row.querySelector('[data-stat="opponent"]');
      const oppLink = oppCell && oppCell.querySelector("a");
      games.push({
        date,
        utc,
        comp: txt("comp"),
        venue: { Home: "H", Away: "A", Neutral: "N" }[txt("venue")] || "",
        result,
        gf: txt("goals_for"),
        ga: txt("goals_against"),
        opp: cellText(oppLink || oppCell)
      });
    });
    return { games: games.slice(-KEEP), next };
  }

  // src/domain/form/form.js
  var FORM_GAMES = 5;
  var LINKS_TTL = 7 * 24 * 36e5;
  var AFTER_KICKOFF = 3 * 36e5;
  var RECHECK = 6 * 36e5;
  var GAP2 = 3e3;
  var PAUSE = 36e5;
  var KEEP_TEAMS = 200;
  function saveLinks(key, rec) {
    if (!key || !rec.home || !rec.away) return;
    const all = readMap(KEYS.formLinks);
    const now = Date.now();
    for (const [k, r] of Object.entries(all)) if (!r || now - (r.at || 0) > LINKS_TTL) delete all[k];
    all[key] = { ...rec, at: now };
    write(KEYS.formLinks, all);
  }
  function linksFor(key) {
    const r = key ? readMap(KEYS.formLinks)[key] : null;
    return r && r.home && r.away && Date.now() - (r.at || 0) <= LINKS_TTL ? r : null;
  }
  function isFresh(rec, now = Date.now()) {
    if (!rec || !rec.at) return false;
    const done = rec.next ? rec.next + AFTER_KICKOFF : 0;
    if (done > rec.at) return now < done;
    return now - rec.at < RECHECK;
  }
  var keptTeam = (id) => readMap(KEYS.formTeams)[id] || null;
  function keepTeam(id, rec) {
    const all = readMap(KEYS.formTeams);
    all[id] = rec;
    Object.entries(all).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(KEEP_TEAMS).forEach(([k]) => delete all[k]);
    write(KEYS.formTeams, all);
  }
  var FormError = class extends Error {
    /** @param {'paused'|'refused'|'failed'} kind */
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  };
  var state = () => readMap(KEYS.formState);
  var pausedUntil = () => Math.max(0, Number(state().pausedUntil) || 0);
  var sleep4 = (ms) => new Promise((r) => setTimeout(r, ms));
  var chain = Promise.resolve();
  function queued2(ready, fn) {
    const turn = async () => {
      const wait = ready() ? 0 : (Number(state().lastAt) || 0) + GAP2 - Date.now();
      if (wait > 0) await sleep4(Math.min(wait, GAP2));
      const got = ready();
      if (got) return got;
      if (pausedUntil() > Date.now()) throw new FormError("paused", "FBref asked us to slow down; trying again later.");
      write(KEYS.formState, { ...state(), lastAt: Date.now() });
      return fn();
    };
    const run = chain.then(() => inTurn("fbref-tools:team-pages", turn));
    chain = run.catch(() => {
    });
    return run;
  }
  var looksLikeChallenge = (html) => !html.includes("matchlogs_for") && /challenge-platform|cf-chl|Just a moment|rate limit/i.test(html);
  async function readTeamPage(path) {
    let res;
    try {
      res = await fetch(path, { credentials: "same-origin" });
    } catch (err) {
      throw new FormError("failed", "Could not reach FBref.");
    }
    const html = await res.text();
    if (res.status === 403 || res.status === 429 || res.status === 503 || looksLikeChallenge(html)) {
      write(KEYS.formState, { ...state(), pausedUntil: Date.now() + PAUSE });
      throw new FormError("refused", "FBref refused the request (too many requests or a browser check). Paused for an hour.");
    }
    if (!res.ok) throw new FormError("failed", `FBref answered ${res.status}.`);
    const read = readTeamGames(new DOMParser().parseFromString(html, "text/html"));
    if (!read) throw new FormError("failed", "No Scores & Fixtures table on the team page.");
    return read;
  }
  async function formOf(team) {
    const kept = keptTeam(team.id);
    const ready = () => {
      const rec = keptTeam(team.id);
      return isFresh(rec) ? { rec, kept: true } : null;
    };
    const have = ready();
    if (have) return have;
    try {
      return await queued2(ready, async () => {
        const read = await readTeamPage(team.path);
        const rec = { at: Date.now(), path: team.path, ...read };
        keepTeam(team.id, rec);
        return { rec, kept: false };
      });
    } catch (err) {
      if (kept && kept.games) return { rec: kept, kept: true, stale: err };
      throw err;
    }
  }
  var pairKeyOfPage = () => keyFromHref(location.pathname);

  // src/domain/form/xgaura.js
  var XG_ORIGIN = "https://www.xgaura.com";
  var WAT = 36e5;
  var ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
  var addDays2 = (date, n2) => ymd(Date.parse(date + "T12:00:00Z") + n2 * 864e5);
  var xgDateOf = (utc) => ymd(utc + WAT);
  function dayUrl(date, now = Date.now()) {
    const today = xgDateOf(now);
    const named = { [addDays2(today, -1)]: "yesterday", [today]: "today", [addDays2(today, 1)]: "tomorrow" }[date];
    return `${XG_ORIGIN}/${named ? `${named}-predictions` : `predictions/${date}`}?all=1`;
  }
  var MONTHS2 = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function titleDate(title) {
    const m = String(title || "").match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})\b/);
    const mi = m ? MONTHS2.indexOf(m[2].toLowerCase()) : -1;
    return mi < 0 ? null : `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  var num2 = (s) => {
    const n2 = parseFloat(String(s || "").replace(/[^\d.+-]/g, ""));
    return isNaN(n2) ? null : n2;
  };
  function restOf(doc) {
    const more = doc.querySelector(".more-wrap[data-src]");
    const src = more ? more.getAttribute("data-src") : "";
    return /^\/(?!\/)/.test(src) ? XG_ORIGIN + src : null;
  }
  function readDay2(doc) {
    const games = /* @__PURE__ */ new Map();
    doc.querySelectorAll("a.fm-fx[data-id]").forEach((a) => {
      const q = (sel) => a.querySelector(sel);
      const all = (sel) => [...a.querySelectorAll(sel)].map((b) => clean(b.textContent));
      const names = all(".fm-fx-m .fm-fx-r b");
      const xg = all(".xgr-xg b").map(parseFloat);
      if (names.length < 2 || xg.length < 2 || xg.some(isNaN)) return;
      const ts = q("time[data-ts]");
      const sec = ts ? Number(ts.getAttribute("data-ts")) : NaN;
      const id = a.getAttribute("data-id");
      const sc = all(".fm-fx-m .fm-fx-r em.sc").map(num2);
      const gl = all(".xgr-gl b").map(num2);
      const pk = q(".xgr-pk");
      const section = a.closest("section");
      const lg = section && section.querySelector("h3 span");
      games.set(id, {
        id,
        path: a.getAttribute("href") || "",
        h: names[0],
        a: names[1],
        xh: xg[0],
        xa: xg[1],
        t: sec > 0 ? sec * 1e3 : null,
        p: all(".xgr-1x2 b").map(num2),
        o25: gl[0] ?? null,
        btts: gl[1] ?? null,
        pick: pk ? {
          label: clean((pk.querySelector("b") || {}).textContent),
          prob: num2((pk.querySelector("em") || {}).textContent),
          odds: num2((pk.querySelector("u") || {}).textContent),
          ev: clean((pk.querySelector("i") || {}).textContent).replace(/^EV\s*/, ""),
          verdict: clean((pk.querySelector("small") || {}).textContent)
        } : null,
        league: lg ? clean((lg.querySelector("a, b") || {}).textContent) : "",
        country: lg ? clean((lg.querySelector("small") || {}).textContent) : "",
        status: ts ? "" : clean((q(".fm-fx-t") || {}).textContent),
        score: sc.length === 2 && sc.every((n2) => n2 !== null) ? sc : null,
        note: clean((q(".fm-fx-m .xt") || {}).textContent)
      });
    });
    return { date: titleDate(doc.title), games: [...games.values()], next: restOf(doc) };
  }

  // src/domain/form/xg.js
  var KEEP_DAYS3 = 7;
  var DAY_V = 3;
  var MAX_PARTS = 4;
  var XG_SHOW = ["full", "basic", "off"];
  function xgSettings() {
    const s = readMap(KEYS.xgSettings);
    return { show: XG_SHOW.includes(s.show) ? s.show : "full" };
  }
  function saveXgSettings(patch) {
    write(KEYS.xgSettings, { ...xgSettings(), ...patch });
  }
  var xgDiff = (x) => Math.round((x.home - x.away) * 100) / 100;
  var fmtDiff = (d) => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d).toFixed(2);
  var FRESH_OPEN = 30 * 6e4;
  var FRESH_DONE = 24 * 36e5;
  var GAP3 = 1500;
  var dayOf = (info, pageDate) => info && info.utc ? xgDateOf(info.utc) : pageDate;
  function datesFor(infos, pageDate) {
    const set = new Set(infos.map((i) => dayOf(i, pageDate)));
    if (!set.size) set.add(pageDate);
    return [...set].sort();
  }
  function isFresh2(rec, date, now = Date.now()) {
    if (!rec || !rec.at || rec.v !== DAY_V || !Array.isArray(rec.games)) return false;
    if (rec.next && rec.from !== dayUrl(date, now)) return false;
    return now - rec.at < (date < xgDateOf(now) ? FRESH_DONE : FRESH_OPEN);
  }
  function keepDay(date, rec) {
    const all = readMap(KEYS.xgDays);
    all[date] = rec;
    Object.keys(all).sort().reverse().slice(KEEP_DAYS3).forEach((d) => delete all[d]);
    write(KEYS.xgDays, all);
  }
  var readPage = async (url) => readDay2(new DOMParser().parseFromString(await getText(url, { gapMs: GAP3 }), "text/html"));
  async function firstPart(date) {
    const kept = readMap(KEYS.xgDays)[date];
    if (isFresh2(kept, date)) return kept;
    try {
      const from = dayUrl(date);
      const read = await readPage(from);
      if (read.date && read.date !== date) throw new Error(`xGaura sent the list for ${read.date} instead of ${date}`);
      const rec = { v: DAY_V, at: Date.now(), games: read.games, next: read.next, from };
      keepDay(date, rec);
      return rec;
    } catch (err) {
      if (kept && Array.isArray(kept.games)) return { ...kept, next: null };
      throw err;
    }
  }
  async function loadDay(date, infos, pageDate = date) {
    let rec = await firstPart(date);
    const withDay = () => rec.games.map((g) => ({ ...g, day: date }));
    const missing = () => {
      const games = withDay();
      return infos.some((i) => i && dayOf(i, pageDate) === date && !xgFor(i, pageDate, games));
    };
    for (let n2 = 0; rec.next && n2 < MAX_PARTS && missing(); n2++) {
      try {
        const part = await readPage(rec.next);
        if (!part.games.length) throw new Error("no games in the rest of the list");
        const byId = new Map([...rec.games, ...part.games].map((g) => [g.id, g]));
        rec = { ...rec, games: [...byId.values()], next: part.next === rec.next ? null : part.next };
        keepDay(date, rec);
      } catch (err) {
        console.warn("[FBref Tools] xGaura, rest of the list:", err);
        return { games: withDay(), short: err.message };
      }
    }
    return { games: withDay(), short: "" };
  }
  async function loadDays(infos, pageDate) {
    const games = [], short = [], errors = [];
    for (const date of datesFor(infos, pageDate)) {
      try {
        const day2 = await loadDay(date, infos, pageDate);
        games.push(...day2.games);
        if (day2.short) short.push(date);
      } catch (err) {
        errors.push(`${date}: ${err.message}`);
      }
    }
    return { games, short, errors };
  }
  function xgFor(info, pageDate, games) {
    const fixture = { utc: info.utc, date: pageDate, home: withAliases(info.homeNames), away: withAliases(info.awayNames) };
    const candidates = games.map((g) => ({ utc: g.t, near: g.t || Date.parse(g.day + "T12:00:00Z"), home: [g.h], away: [g.a], game: g }));
    const hit = findSameMatch(fixture, candidates, { oneTeam: true });
    if (!hit) return null;
    const { swapped } = hit;
    const { game } = hit.candidate;
    return swapped ? { home: game.xa, away: game.xh, game, swapped } : { home: game.xh, away: game.xa, game, swapped };
  }

  // src/domain/form/xg-ui/h2h-card.js
  var XG_CARD_CSS = `
#fd-xg{flex:1 1 360px;min-width:300px;padding:2px 0 2px 14px;border-left:1px solid #ddd}
#fd-xg .fd-xg-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:4px}
#fd-xg .fd-xg-h{font-weight:bold}
#fd-xg .fd-xg-odds{display:flex;align-items:flex-end;gap:6px}
#fd-xg .fd-xg-odds .fd-xg-c b{background:#fff;border:1px solid #d5d5d5;min-width:34px}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b{cursor:pointer}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b:hover{border-color:#1d6b40}
#fd-xg .fd-xg-odds .fd-xg-c.fd-picked b{background:#1d6b40;border-color:#1d6b40;color:#fff;font-weight:bold}
#fd-xg .fd-xg-odds > small{font-size:10px;color:#777;padding-bottom:5px}
#fd-xg .fd-xg-nodds{font-size:11px;color:#888;max-width:220px;text-align:right}
#fd-xg .fd-xg-lg{color:#666;font-size:12px;margin-bottom:6px}
#fd-xg .fd-xg-grid{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#fd-xg .fd-xg-teams{display:grid;grid-template-columns:auto auto;column-gap:8px;row-gap:2px;font-size:13px}
#fd-xg .fd-xg-teams .fd-xg-n{font-weight:600}
#fd-xg .fd-xg-teams .fd-xg-v{text-align:right;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-sc{font-weight:bold}
#fd-xg .fd-xg-cells{display:flex;gap:4px;align-items:flex-end}
#fd-xg .fd-xg-c{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-xg .fd-xg-c small{font-size:10px;color:#777}
#fd-xg .fd-xg-c b{display:inline-block;min-width:30px;padding:4px 2px;text-align:center;border-radius:5px;background:#e6e3fb;color:#222;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-goals .fd-xg-c b{background:#d6e2ec}
#fd-xg .fd-xg-c.fd-top b{outline:2px solid #7c6ff7}
#fd-xg .fd-xg-diff{font-size:12px;color:#444}
#fd-xg .fd-xg-diff b[data-sign="home"]{color:#1e6b3a}#fd-xg .fd-xg-diff b[data-sign="away"]{color:#a8431a}
#fd-xg .fd-xg-pick{border-left:3px solid #7c6ff7;border-radius:5px;background:#f6f5fe;padding:4px 8px;font-size:12px;line-height:1.35}
#fd-xg .fd-xg-pick small{display:block;color:#666;text-transform:uppercase;letter-spacing:.04em;font-size:10px}
#fd-xg .fd-xg-pick .fd-ev-up{color:#1e6b3a}#fd-xg .fd-xg-pick .fd-ev-dn{color:#b3261e}
#fd-xg .fd-xg-foot{margin-top:6px;font-size:12px}
#fd-xg .fd-xg-note{color:#666;font-size:12px}
`;
  var pct2 = (n2) => n2 === null || n2 === void 0 ? "–" : `${n2}`;
  var kickoff = (utc) => utc ? new Date(utc).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  function cells2(labels, values, cls, top2 = -1) {
    return el(
      "span",
      { class: `fd-xg-cells ${cls}` },
      labels.map(
        (l, i) => el("span", { class: `fd-xg-c${i === top2 ? " fd-top" : ""}` }, el("small", {}, l), el("b", {}, pct2(values[i])))
      )
    );
  }
  function view(x) {
    const g = x.game;
    const flip = (arr) => x.swapped && arr && arr.length === 3 ? [arr[2], arr[1], arr[0]] : arr || [];
    const score = g.score ? x.swapped ? [g.score[1], g.score[0]] : g.score : null;
    return { g, p: flip(g.p), score };
  }
  function oddsRow(match) {
    if (!Odds.settings().enabled) return "";
    let o = null;
    try {
      o = Odds.findKept(match);
    } catch (err) {
      console.warn("[FBref Tools] Kept odds:", err);
    }
    if (!o) return el("span", { class: "fd-xg-nodds" }, "No odds kept for this game: fetch them on the day’s matches page.");
    const vals = OUTCOMES.map((c) => {
      const v = c.get(o);
      return v && v.avg ? v.avg.toFixed(2) : null;
    });
    const pickId = match.pickId || null;
    const picked = pickId ? picks()[pickId] : null;
    const at = o.at ? ` · fetched ${new Date(o.at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}` : "";
    return el(
      "span",
      { class: "fd-xg-odds", title: `${o.source || `Average of ${o.books} bookmakers`} · ${o.league}${at}` },
      el(
        "span",
        { class: "fd-xg-cells" },
        OUTCOMES.map((c, i) => {
          const can = !!pickId && vals[i] !== null;
          return el(
            "span",
            {
              class: `fd-xg-c${can ? " fd-pickable" : ""}${can && picked === c.label ? " fd-picked" : ""}`,
              on: {
                click: () => {
                  if (!can) return;
                  togglePick(pickId, c.label);
                  refreshOdds(match);
                }
              }
            },
            el("small", {}, c.label),
            el("b", {}, pct2(vals[i]))
          );
        })
      ),
      el("small", {}, o.source || "avg"),
      pickId ? "" : el("small", { title: NO_PICK }, " (not selectable)")
    );
  }
  var NO_PICK = "Open this page from the day’s matches (its Head-to-Head link) to select an odd; then it counts as a pick everywhere.";
  function refreshOdds(match) {
    const old = document.querySelector("#fd-xg .fd-xg-top > .fd-xg-odds, #fd-xg .fd-xg-top > .fd-xg-nodds");
    if (old && match) old.replaceWith(oddsRow(match) || "");
  }
  var top = (title, match) => el("div", { class: "fd-xg-top" }, el("div", { class: "fd-xg-h" }, title), match ? oddsRow(match) : "");
  function card(box2, match, x) {
    const { g, p, score } = view(x);
    const d = xgDiff(x);
    const fav = p.length === 3 ? p.indexOf(Math.max(...p)) : -1;
    const when = g.status || kickoff(g.t || match.utc);
    const pk = g.pick;
    box2.replaceChildren(
      top(`xG ${match.home} vs ${match.away}`, match),
      el(
        "div",
        { class: "fd-xg-lg" },
        [g.country, g.league].filter(Boolean).join(" · ") + (when ? ` · ${when}` : ""),
        x.swapped ? " · listed the other way round on xGaura" : ""
      ),
      el(
        "div",
        { class: "fd-xg-grid" },
        el(
          "span",
          { class: "fd-xg-teams" },
          el("span", { class: "fd-xg-n", title: `xGaura: ${x.swapped ? g.a : g.h}` }, match.home),
          el("span", { class: "fd-xg-v" }, x.home.toFixed(2), score ? el("span", { class: "fd-xg-sc" }, `  ${score[0]}`) : ""),
          el("span", { class: "fd-xg-n", title: `xGaura: ${x.swapped ? g.h : g.a}` }, match.away),
          el("span", { class: "fd-xg-v" }, x.away.toFixed(2), score ? el("span", { class: "fd-xg-sc" }, `  ${score[1]}`) : "")
        ),
        cells2(["1", "X", "2"], p, "fd-xg-1x2", fav),
        cells2(["O2.5", "BTTS"], [g.o25, g.btts], "fd-xg-goals"),
        pk && pk.label ? el(
          "span",
          { class: "fd-xg-pick" },
          el("small", {}, pk.verdict || "Model pick"),
          el("b", {}, pk.label),
          el("br"),
          pk.prob !== null ? `${pk.prob}%` : "",
          pk.odds !== null ? ` @${pk.odds.toFixed(2)}` : "",
          pk.ev ? el("span", { class: pk.ev.startsWith("-") || pk.ev.startsWith("−") ? "fd-ev-dn" : "fd-ev-up" }, ` EV ${pk.ev}`) : ""
        ) : ""
      ),
      el(
        "div",
        { class: "fd-xg-diff" },
        "xGdiff ",
        el("b", { "data-sign": d > 0 ? "home" : d < 0 ? "away" : "level" }, fmtDiff(d)),
        d ? ` · advantage ${d > 0 ? match.home : match.away}` : " · level",
        g.note ? ` · ${g.note}` : ""
      ),
      el("div", { class: "fd-xg-foot" }, el("a", { href: XG_ORIGIN + g.path, target: "_blank", rel: "noopener" }, "Open on xGaura ↗"))
    );
  }
  function showXgCard(wrap, match) {
    if (xgSettings().show === "off") return null;
    const box2 = el("div", { id: "fd-xg" });
    wrap.append(box2);
    onChange(PICKS_KEY, (v, remote) => {
      if (remote) refreshOdds(match);
    });
    const note = (text2) => box2.replaceChildren(
      top(match ? `xG ${match.home} vs ${match.away}` : "xG (xGaura)", match && match.utc ? match : null),
      el("p", { class: "fd-xg-note" }, text2)
    );
    if (!match || !match.utc) {
      note("No upcoming game found for this pair. Open the page from the day’s matches to see xGaura’s numbers.");
      return null;
    }
    note("Loading…");
    const date = xgDateOf(match.utc);
    const info = { utc: match.utc, homeNames: match.homeNames, awayNames: match.awayNames };
    return loadDay(date, [info]).then(
      ({ games, short }) => {
        const x = xgFor(info, date, games);
        if (x) card(box2, match, x);
        else if (short) note("Not found: part of xGaura’s list could not be read. Reload the page to try again.");
        else note("This game is not on xGaura’s list.");
      },
      (err) => note(`Could not read xGaura’s list: ${err.message}`)
    );
  }

  // src/domain/form/form-ui/box.js
  var CSS = `
#fd-h2h-boxes{display:flex;flex-wrap:wrap;gap:12px;border:1px solid #ccc;border-radius:6px;background:#fafafa;color:#222;padding:8px 12px;margin:10px 0;font-size:13px;max-width:1180px}
#fd-form{flex:1 1 380px;min-width:300px}
#fd-form .fd-form-h{display:flex;justify-content:space-between;gap:12px;font-weight:bold;margin-bottom:6px}
#fd-form .fd-form-h a.fd-form-fixtures{font:normal 11px/1.6 ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:#666;text-decoration:none}
#fd-form .fd-form-h a.fd-form-fixtures:hover{color:#01371a;text-decoration:underline}
#fd-form .fd-form-row{display:flex;align-items:center;gap:10px;padding:4px 0;border-top:1px solid #e6e6e6}
#fd-form .fd-form-team{min-width:190px;max-width:260px}
#fd-form .fd-form-team a{font-weight:bold;text-decoration:none}
#fd-form .fd-form-side{color:#666;font-size:11px;margin-left:4px}
#fd-form .fd-form-chips{display:flex;gap:4px}
#fd-form .fd-form-g{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-form .fd-fm{display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:4px;color:#fff;font-weight:bold;cursor:default}
#fd-form .fd-fm-w{background:#1e8a3c}#fd-form .fd-fm-d{background:#8a8f98}#fd-form .fd-fm-l{background:#c62828}
#fd-form .fd-form-v{font-size:10px;color:#777;line-height:1}
#fd-form .fd-form-sum{color:#444;font-size:12px}
#fd-form .fd-form-note{color:#666;font-size:12px;margin:2px 0}
#fd-form .fd-form-err{color:#b3261e;font-size:12px}
`;
  var VENUE = { H: "Home", A: "Away", N: "Neutral" };
  var nameOfPath = (path) => decodeURIComponent((String(path).match(/\/([^/]+)-Stats$/) || [])[1] || "").replace(/-/g, " ");
  function gameOfPage(links, table2) {
    const women = isWomenMatchup(table2);
    if (links && links.utc) {
      const side = (t) => [t.name, nameOfPath(t.path)].filter(Boolean);
      return {
        utc: links.utc,
        home: links.home.name,
        away: links.away.name,
        homeNames: side(links.home),
        awayNames: side(links.away),
        compId: links.compId || null,
        date: links.date || null,
        pickId: links.pickId || null,
        women
      };
    }
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const up = nextGame(readUpcoming(table2), today);
    return up && up.utc ? {
      utc: up.utc,
      home: up.home,
      away: up.away,
      homeNames: up.homeNames,
      awayNames: up.awayNames,
      compId: up.compId,
      date: up.date,
      women
    } : null;
  }
  var fmtDate = (d) => {
    const t = /* @__PURE__ */ new Date(d + "T12:00:00Z");
    return isNaN(t.getTime()) ? d : t.toLocaleDateString(void 0, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  };
  function chip(g) {
    const where = VENUE[g.venue] ? `${VENUE[g.venue]} v ` : "v ";
    const title = `${fmtDate(g.date)} · ${g.comp}
${where}${g.opp} · ${g.gf}–${g.ga}`;
    return el(
      "span",
      { class: "fd-form-g" },
      el("span", { class: `fd-fm fd-fm-${g.result.toLowerCase()}`, title }, g.result),
      el("span", { class: "fd-form-v" }, g.venue || "·")
    );
  }
  function teamCell(team, side) {
    return el(
      "span",
      { class: "fd-form-team" },
      el("a", { href: team.path, title: "FBref team page" }, team.name),
      el("span", { class: "fd-form-side" }, side)
    );
  }
  function fill(row, team, side, result) {
    const games = result.rec.games.slice(-FORM_GAMES);
    const count = (r) => games.filter((g) => g.result === r).length;
    row.replaceChildren(
      teamCell(team, side),
      games.length ? el("span", { class: "fd-form-chips" }, games.map(chip)) : el("span", { class: "fd-form-note" }, "No results this season yet."),
      games.length ? el("span", { class: "fd-form-sum" }, `W${count("W")} D${count("D")} L${count("L")}`) : "",
      result.stale ? el("span", { class: "fd-form-err", title: result.stale.message }, "(older copy)") : ""
    );
  }
  function failed(row, team, side, err) {
    const msg = err instanceof FormError ? err.message : "Could not read the team page.";
    row.replaceChildren(teamCell(team, side), el("span", { class: "fd-form-err" }, msg));
  }
  function fixturesLink(game) {
    const date = game && game.date || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const href = `https://fbref.com/en/matches/${date}`;
    return el(
      "a",
      {
        class: "fd-form-fixtures",
        href,
        title: `All matches on ${fmtDate(date)} · last ${FORM_GAMES} results, newest on the right, all competitions`,
        on: {
          click: (e) => {
            if (!isViewer() || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            const to = (
              /** @type {HTMLAnchorElement} */
              e.currentTarget.href
            );
            askMatchesPageToShow(to).then((ok) => {
              if (!ok) location.assign(to);
            });
          }
        }
      },
      "Other fixtures"
    );
  }
  function showForm() {
    if (document.getElementById("fd-form")) return null;
    const table2 = historyTable();
    if (!table2) return null;
    const anchor = table2.closest(".table_wrapper") || table2;
    if (!document.getElementById("fd-form-css")) document.head.append(el("style", { id: "fd-form-css" }, CSS + XG_CARD_CSS));
    const box2 = el("div", { id: "fd-form" }, el("div", { class: "fd-form-h" }, "Recent form"));
    const wrap = el("div", { id: "fd-h2h-boxes" }, box2);
    anchor.parentNode.insertBefore(wrap, anchor);
    const links = linksFor(pairKeyOfPage());
    const game = gameOfPage(links, table2);
    box2.firstChild.append(fixturesLink(game));
    const shown2 = { box: box2, table: table2, game };
    try {
      const xg = showXgCard(wrap, game);
      if (xg) xg.catch((err) => console.warn("[FBref Tools] xGaura card:", err));
    } catch (err) {
      console.warn("[FBref Tools] xGaura card:", err);
    }
    if (!links) {
      box2.append(
        el(
          "p",
          { class: "fd-form-note" },
          "Open this page from the day’s matches (its Head-to-Head link) to see each team’s recent form."
        )
      );
      return shown2;
    }
    const sides = [
      [links.home, "home"],
      [links.away, "away"]
    ];
    for (const [team, side] of sides) {
      const row = el("div", { class: "fd-form-row" }, teamCell(team, side), el("span", { class: "fd-form-note" }, "Loading…"));
      box2.append(row);
      formOf(team).then(
        (result) => fill(row, team, side, result),
        (err) => failed(row, team, side, err)
      );
    }
    return shown2;
  }

  // src/domain/form/form-ui/capture.js
  var H2H2 = 'a[href*="/en/stathead/matchup/teams/"]';
  function teamOf(cell) {
    const link = cell && cell.querySelector('a[href*="/en/squads/"]');
    const id = squadIdOf(cell);
    if (!link || !id) return null;
    return { id, name: cellText(link), path: new URL(link.getAttribute("href"), location.origin).pathname };
  }
  var idOf = () => null;
  function onActivate(e) {
    const a = e.target instanceof Element ? e.target.closest(H2H2) : null;
    const row = a && a.closest("tr");
    if (!row) return;
    const home = teamOf(row.querySelector('[data-stat="home_team"]'));
    const away = teamOf(row.querySelector('[data-stat="away_team"]'));
    const key = keyFromHref(a.getAttribute("href"));
    if (!home || !away || !key) return;
    const vt = row.querySelector("[data-venue-epoch]");
    const epoch = vt ? Number(vt.getAttribute("data-venue-epoch")) : NaN;
    try {
      const table2 = row.closest("table");
      saveLinks(key, {
        home,
        away,
        utc: epoch > 0 ? epoch * 1e3 : null,
        compId: table2 ? compIdOf(table2) : null,
        date: getPageDate(),
        pickId: idOf(row)
      });
    } catch (err) {
      console.warn("[FBref Tools] Could not save team links:", err);
    }
  }
  function captureFormLinks(opts = {}) {
    if (opts.idOf) idOf = opts.idOf;
    document.addEventListener("mousedown", onActivate, true);
    document.addEventListener("click", onActivate, true);
  }

  // src/domain/form/xg-ui/columns.js
  var ALL = [
    { label: "HxG", tip: "Home team’s expected goals (xGaura model)" },
    { label: "AxG", tip: "Away team’s expected goals (xGaura model)" },
    { label: "xGdiff", tip: "xGdiff = HxG − AxG: positive = home team better, negative = away team better" }
  ];
  var shown = () => ({ full: ALL, basic: ALL.slice(0, 2), off: [] })[xgSettings().show];
  function createXgColumns({ infoOf, pageDate }) {
    let games = null;
    let short = false;
    let loading2 = null;
    let infosAtLoad = [];
    const paired = /* @__PURE__ */ new Map();
    function place(tr, header, cols) {
      let cells3 = [...tr.querySelectorAll(":scope > .fd-xg-col")];
      const want = cols.map((c) => c.label).join("|");
      if (cells3.map((c) => c.getAttribute("data-col")).join("|") !== want) {
        cells3.forEach((c) => c.remove());
        const tag = header || tr.classList.contains("thead") ? "th" : "td";
        cells3 = cols.map(({ label, tip }) => {
          const c = document.createElement(tag);
          c.className = "fd-xg-col";
          c.setAttribute("data-col", label);
          if (header) {
            c.setAttribute("scope", "col");
            c.setAttribute("data-label", label);
            c.title = tip;
            c.addEventListener(
              "click",
              (e) => {
                e.stopPropagation();
                e.preventDefault();
              },
              true
            );
          }
          return c;
        });
      }
      cells3.forEach((c) => tr.appendChild(c));
      return cells3;
    }
    function pairing(info) {
      if (!paired.has(info.id)) paired.set(info.id, xgFor(info, pageDate, games));
      return paired.get(info.id);
    }
    function fill2(c, label, x, info) {
      c.removeAttribute("data-sign");
      if (!info) {
        c.setAttribute("data-v", "");
        c.title = "";
        return;
      }
      if (!x) {
        c.setAttribute("data-v", "");
        c.title = short ? "Not found: part of xGaura’s list could not be read. Reload the page to try again." : "Not on xGaura’s list";
        return;
      }
      const g = x.game;
      const source = `xGaura: ${g.h} v ${g.a} · xG ${g.xh.toFixed(2)}–${g.xa.toFixed(2)}` + (x.swapped ? " (listed the other way round)" : "");
      if (label === "xGdiff") {
        const d = xgDiff(x);
        const who = d > 0 ? `advantage ${info.homeNames[0]} (home)` : d < 0 ? `advantage ${info.awayNames[0]} (away)` : "level";
        c.setAttribute("data-v", fmtDiff(d));
        c.setAttribute("data-sign", d > 0 ? "home" : d < 0 ? "away" : "level");
        c.title = `xGdiff = HxG − AxG = ${x.home.toFixed(2)} − ${x.away.toFixed(2)} = ${fmtDiff(d)} · ${who}
${source}`;
        return;
      }
      c.setAttribute("data-v", (label === "HxG" ? x.home : x.away).toFixed(2));
      c.title = `${source}
${XG_ORIGIN}${g.path}`;
    }
    function render() {
      const cols = shown();
      if (!cols.length || !games || !games.length) {
        document.querySelectorAll(".fd-xg-col").forEach((c) => c.remove());
        return;
      }
      scheduleTables().forEach((t) => {
        t.querySelectorAll("thead tr").forEach((tr) => place(tr, true, cols));
        t.querySelectorAll("tbody tr").forEach((tr) => {
          const cells3 = place(tr, false, cols);
          const info = infoOf(tr);
          const x = info ? pairing(info) : null;
          cells3.forEach((c, i) => fill2(c, cols[i].label, x, info));
        });
      });
    }
    async function load(infos) {
      infosAtLoad = infos;
      if (xgSettings().show === "off") {
        render();
        return null;
      }
      loading2 = loadDays(infos, pageDate);
      const res = await loading2;
      if (res.errors.length) console.warn("[FBref Tools] xGaura:", res.errors.join("; "));
      games = res.games;
      short = res.short.length > 0;
      paired.clear();
      render();
      return res;
    }
    function apply() {
      if (xgSettings().show !== "off" && !games && !loading2) return load(infosAtLoad);
      render();
      return null;
    }
    return { render, load, apply };
  }

  // src/domain/form/xg-ui/settings-section.js
  var CHOICES = [
    ["full", "HxG · AxG · xGdiff"],
    ["basic", "HxG · AxG"],
    ["off", "Off"]
  ];
  function xgSection({ applyXg }) {
    const cur = xgSettings().show;
    return [
      el("h4", {}, "xG (xGaura)"),
      el(
        "div",
        { class: "fd-row" },
        el("span", { class: "fd-label" }, "Columns:"),
        el(
          "select",
          {
            class: "fd-xg-show",
            title: "Which xG columns the day’s matches page shows. Off asks nothing from xGaura.",
            on: {
              change: (e) => {
                saveXgSettings({ show: e.target.value });
                applyXg();
              }
            }
          },
          CHOICES.map(([v, label]) => el("option", { value: v, selected: v === cur }, label))
        )
      ),
      el("p", { class: "fd-hint" }, "xGdiff = HxG − AxG: positive = home team better, negative = away team better.")
    ];
  }

  // src/pages/settings-view.js
  function settingsView({ version, rerender, applyOdds, applyXg = () => {
  }, back, onImported }) {
    return el(
      "div",
      { class: "fd-settings" },
      oddsSection({ rerender, applyOdds }),
      xgSection({ applyXg }),
      placesSection(rerender),
      backupSection({ version, onImported }),
      el(
        "div",
        { class: "fd-row", style: "margin-top:10px" },
        el("button", { class: "fd-small-btn", type: "button", on: { click: back } }, "← Back to watchlist")
      )
    );
  }

  // src/pages/daily.js
  var LOG2 = "[FBref Watchlist]";
  var DAILY_PAGES = /^\/en\/matches\/?(\d{4}-\d{2}-\d{2}\/?)?$/;
  function runDaily({ version }) {
    const pageDate = getPageDate();
    if (!pageDate) return;
    const style = document.createElement("style");
    style.textContent = WATCHLIST_CSS + MATCH_BROWSER_CSS;
    document.head.appendChild(style);
    captureFormLinks({ idOf: (tr) => (infoOfRow(tr) || {}).id || null });
    const matchBrowser2 = isViewer() ? null : createMatchBrowser();
    const btnInfo = /* @__PURE__ */ new WeakMap();
    const infoOfRow = (tr) => {
      const btn = tr.querySelector(".fd-save-btn");
      return btn && btnInfo.get(btn) || null;
    };
    const pageInfos = () => [...document.querySelectorAll(".fd-save-btn")].map((b) => btnInfo.get(b)).filter(Boolean);
    const state2 = { view: "list", busy: "", lastErrors: [] };
    function update(fn) {
      const next = fn(loadWatchlist());
      saveWatchlist(next);
      refreshUI(next);
    }
    function pick(id, label) {
      togglePick(id, label);
      columns.render();
      panel.renderIfOpen();
    }
    const oddsColumns = createOddsColumns({ infoOf: infoOfRow, onPick: (info, label) => pick(info.id, label) });
    const xgColumns = createXgColumns({ infoOf: infoOfRow, pageDate });
    const columns = {
      render() {
        oddsColumns.render();
        xgColumns.render();
      }
    };
    const panel = createWatchlistPanel({
      state: state2,
      update,
      onPick: pick,
      matchBrowser: matchBrowser2,
      strip: () => oddsStrip({ pageDate, state: state2, runFetch }),
      settings: () => settingsView({
        version,
        rerender: () => panel.render(),
        applyOdds,
        applyXg: () => xgColumns.apply(),
        back: () => panel.showList(),
        onImported: () => {
          applyOdds();
          refreshUI();
          panel.render();
        }
      })
    });
    function refreshUI(list = loadWatchlist()) {
      const ids = new Set(list.map((m) => m.id));
      document.querySelectorAll(".fd-save-btn").forEach((btn) => {
        const info = btnInfo.get(btn);
        if (!info) return;
        const saved = ids.has(info.id);
        const label = saved ? "Remove from watchlist" : "Add to watchlist";
        btn.classList.toggle("saved", saved);
        btn.setAttribute("aria-pressed", String(saved));
        btn.setAttribute("aria-label", label);
        btn.title = label;
        const row = btn.closest("tr");
        if (row) row.classList.toggle("fd-saved-row", saved);
      });
      panel.setCount(list.length);
      panel.renderIfOpen(list);
    }
    function powerFor(info) {
      const p = info && Power.get(info.h2hKey);
      return p ? { date: p.powerDate, count: p.count, url: p.url } : null;
    }
    function reconcile(infos) {
      const list = loadWatchlist();
      let changed = false;
      for (const info of infos) {
        const i = list.findIndex((m) => m.id === info.id || m.id === info.legacyId);
        if (i < 0) continue;
        const old = list[i];
        const power = powerFor(info);
        const odds = oddsForInfo(info);
        const merged = { ...old, ...info.record, id: info.id, url: info.record.url || old.url || "" };
        if (power) merged.power = power;
        if (odds) merged.odds = odds;
        if (JSON.stringify(merged) !== JSON.stringify(old)) {
          list[i] = merged;
          changed = true;
        }
      }
      if (changed) saveWatchlist(list);
      refreshUI(list);
    }
    function applyOdds() {
      columns.render();
      renderHeadingRefresh({
        pageDate,
        busy: state2.busy,
        past: isPastDate(pageDate),
        refresh: (key) => runFetch(false, true, [key]),
        buy: (key) => runFetch(false, false, [key])
      });
      const infos = pageInfos();
      if (infos.length) reconcile(infos);
    }
    async function runFetch(auto, force, keys = null) {
      if (state2.busy || isPastDate(pageDate)) return;
      const targets = keys ? keys.map((key) => ({ key })) : oddsTargets(pageDate);
      if (!targets.length) return;
      state2.lastErrors = [];
      const showBusy = (text2) => {
        state2.busy = text2;
        panel.renderIfOpen();
        renderHeadingRefresh({ pageDate, busy: state2.busy, past: false, refresh: () => {
        }, buy: () => {
        } });
      };
      showBusy("Fetching odds…");
      try {
        const res = await Odds.fetchOdds(
          pageDate,
          targets.map((t) => t.key),
          {
            force,
            onProgress: (i, n2, name) => showBusy(`Fetching odds ${i}/${n2}: ${name}…`)
          }
        );
        state2.lastErrors = res.errors || [];
      } catch (err) {
        state2.lastErrors = [err.message];
      }
      state2.busy = "";
      applyOdds();
      panel.renderIfOpen();
    }
    function toggle(btn) {
      const info = btnInfo.get(btn);
      if (!info) return;
      let added = false;
      update((list) => {
        if (list.some((m) => m.id === info.id)) return list.filter((m) => m.id !== info.id);
        added = true;
        const entry = { id: info.id, ...info.record, savedAt: Date.now() };
        const power = powerFor(info);
        if (power) entry.power = power;
        const odds = oddsForInfo(info);
        if (odds) entry.odds = odds;
        return [...list, entry];
      });
      if (added) oddsOnStar(info);
    }
    async function oddsOnStar(info) {
      const s = Odds.settings();
      const key = info.leagueKey;
      if (!key || !s.enabled || !Odds.isException(key)) return;
      const league2 = Odds.leagueByKey(key);
      if (!league2) return;
      const canFetch = Odds.hasKey(league2) && !isPastDate(pageDate);
      const held = Odds.isHeld(key, pageDate);
      const kept = held ? Odds.league(key) : null;
      const womenOff = !!league2.women && !s.includeWomen;
      const yes = await askEnableLeague({
        league: league2,
        keptAgo: kept ? ago(kept.at) : null,
        cost: Odds.costText(Odds.costOf([key])),
        canFetch,
        womenOff
      });
      if (!yes) return;
      Odds.setEnabled(key, true);
      if (womenOff) Odds.saveSettings({ includeWomen: true });
      panel.renderIfOpen();
      if (!held && canFetch) await runFetch(false, false, [key]);
      else applyOdds();
    }
    function scan() {
      const fresh = [];
      scheduleTables().forEach((table2) => {
        const { comp, legacyComp } = compNames(table2);
        const compId = compIdOf(table2);
        const league2 = Odds.leagueForComp(compId);
        const women = isWomenTable(table2, compId);
        if (women) markWomenHeading(table2);
        table2.querySelectorAll("tbody tr").forEach((row) => {
          if (row.querySelector(".fd-save-btn")) return;
          const info = readRow(row, { pageDate, comp, legacyComp, compId, women });
          if (!info) return;
          info.leagueKey = league2 ? league2.key : null;
          const btn = el("button", {
            type: "button",
            class: "fd-save-btn",
            on: {
              click: (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggle(btn);
              }
            }
          });
          btnInfo.set(btn, info);
          starCell(row).appendChild(btn);
          fresh.push(info);
        });
      });
      if (fresh.length) {
        reconcile(fresh);
        console.log(`${LOG2} Added stars to ${fresh.length} rows (page date ${pageDate}).`);
        applyOdds();
      }
    }
    if (matchBrowser2) {
      matchBrowser2.start();
      matchBrowser2.onState(() => panel.renderIfOpen());
    }
    refreshUI();
    scan();
    xgColumns.load(pageInfos()).catch((err) => console.warn(`${LOG2} xGaura:`, err));
    {
      const s = Odds.settings();
      applyOdds();
      if (s.enabled && (s.apiKey || s.oddspapiKey) && s.autoFetch && !isPastDate(pageDate)) runFetch(true, false);
    }
    let scheduled = false;
    function scheduleScan() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        scan();
      }, 250);
    }
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const n2 of m.addedNodes) {
          if (!(n2 instanceof Element)) continue;
          if (/^(TABLE|TBODY|TR)$/.test(n2.tagName) || n2.querySelector("table")) {
            scheduleScan();
            return;
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
    onChange(WATCHLIST_KEY, (v, remote) => {
      if (remote) refreshUI();
    });
    onChange(PICKS_KEY, (v, remote) => {
      if (remote) {
        columns.render();
        panel.renderIfOpen();
      }
    });
    onChange(Power.KEY, () => {
      const infos = pageInfos();
      if (infos.length) reconcile(infos);
    });
  }

  // src/pages/tabs.js
  var tabs = [];
  function registerTab(tab) {
    if (!tabs.some((t) => t.id === tab.id)) tabs.push(tab);
  }
  var FLOAT = "position: fixed !important; right: 30px !important; z-index: 2147483646 !important; background: #01371a !important; color: #fff !important; padding: 10px 15px !important; border-radius: 5px !important; font-weight: bold !important; text-decoration: none !important; box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important;";
  function makeLink(tab) {
    const a = document.createElement("a");
    a.id = tab.id;
    a.href = "javascript:void(0)";
    a.textContent = tab.label;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const panel = tab.panelId && document.getElementById(tab.panelId);
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
      else tab.open();
      refreshTabs();
    });
    return a;
  }
  var wrapOf = (tab) => document.getElementById(tab.wrapId);
  function refreshTabs() {
    const own = document.querySelector("[data-fd-switcher]");
    if (!own) return;
    for (const t of tabs) {
      const w = wrapOf(t);
      if (w) w.classList.toggle("current", !!(t.panelId && document.getElementById(t.panelId)));
    }
  }
  function mountTabs() {
    const todo = tabs.filter((t) => !document.getElementById(t.id));
    if (!todo.length) return;
    const table2 = historyTable();
    const original = fbrefSwitcher();
    if (original) {
      for (const t of todo) {
        const wrap = document.createElement("div");
        wrap.id = t.wrapId;
        wrap.appendChild(makeLink(t));
        original.appendChild(wrap);
      }
      return;
    }
    const spot = switcherSpot(table2);
    if (spot) {
      let own = document.querySelector("[data-fd-switcher]");
      if (!own) {
        own = document.createElement("div");
        own.className = "filter switcher";
        own.setAttribute("data-controls", SWITCHER.match(/"(.*)"/)[1]);
        own.setAttribute("data-fd-switcher", "1");
        spot.parent.insertBefore(own, spot.before);
      }
      for (const t of todo) {
        const wrap = document.createElement("div");
        wrap.id = t.wrapId;
        const a = makeLink(t);
        a.className = "sr_preset";
        wrap.appendChild(a);
        own.appendChild(wrap);
      }
      refreshTabs();
      new MutationObserver(refreshTabs).observe(document.body, { childList: true, subtree: true });
      return;
    }
    todo.forEach((t, i) => {
      const a = makeLink(t);
      a.style.cssText = FLOAT + `bottom: ${100 + 50 * i}px !important;`;
      document.body.appendChild(a);
    });
  }

  // src/domain/h2h-summary/average.js
  var AVERAGE_CSS = `
#fd-form .fd-h2h-avg{margin-top:10px}
#fd-form .fd-h2h-v{min-width:42px;font-variant-numeric:tabular-nums}
#fd-form .fd-h2h-new{margin-left:auto;padding-left:10px;border-left:3px solid #01371a;color:#01371a;white-space:nowrap}
#fd-form .fd-h2h-new b{margin-right:6px}
#fd-form .fd-h2h-h .fd-h2h-newhead{color:#01371a;font-weight:bold}
`;
  function goalAverages(meetings2) {
    const played = meetings2.filter((m) => m.goals);
    const goals = /* @__PURE__ */ new Map();
    for (const { home, away, goals: g } of played) {
      goals.set(home, (goals.get(home) || 0) + g[0]);
      goals.set(away, (goals.get(away) || 0) + g[1]);
    }
    const games = played.length;
    return { games, teams: [...goals].map(([name, g]) => ({ name, goals: g, avg: g / games })) };
  }
  function inGameOrder(teams, game) {
    if (!game || teams.length !== 2) return teams;
    const homeFirst = bestSimilarity([game.home, ...game.homeNames || []], teams[0].name) >= bestSimilarity([game.home, ...game.homeNames || []], teams[1].name);
    return homeFirst ? teams : [teams[1], teams[0]];
  }
  function averageBlock(meetings2, game, older = null) {
    const { games, teams } = goalAverages(meetings2);
    const head = el(
      "div",
      { class: "fd-form-h fd-h2h-h" },
      "Head-to-head average",
      el("small", {}, games ? `FBref table · ${games} meeting${games === 1 ? "" : "s"}` : "FBref table"),
      older ? el("small", { class: "fd-h2h-newhead" }, `with worldfootball · ${games + older.extra.games} meetings`) : null
    );
    if (!games && !older)
      return el(
        "div",
        { class: "fd-h2h-avg" },
        head,
        el("p", { class: "fd-form-note" }, "No past meetings in FBref’s head-to-head table.")
      );
    const shown2 = games ? teams : older.extra.teams.map((t) => ({ name: t.name, goals: 0, avg: 0 }));
    const both = teams.reduce((s, t) => s + t.goals, 0);
    const more = (name) => older ? older.extra.teams.find((x) => x.name === name) : null;
    const allGames = older ? games + older.extra.games : games;
    const allBoth = older ? both + older.extra.teams.reduce((s, t) => s + t.goals, 0) : both;
    return el(
      "div",
      { class: "fd-h2h-avg" },
      head,
      inGameOrder(shown2, game).map(
        (t) => el(
          "div",
          { class: "fd-form-row fd-h2h-row" },
          el("span", { class: "fd-form-team" }, t.name),
          el("b", { class: "fd-h2h-v", title: `${t.goals} goals in ${games} meetings` }, games ? t.avg.toFixed(2) : "–"),
          el("span", { class: "fd-form-sum" }, games ? `goals per game (${t.goals} in ${games})` : "no meetings on FBref"),
          more(t.name) ? el(
            "span",
            { class: "fd-h2h-new", title: `FBref's table plus ${older.added} older meetings from worldfootball` },
            el("b", {}, ((t.goals + more(t.name).goals) / allGames).toFixed(2)),
            `(${t.goals + more(t.name).goals} in ${allGames})`
          ) : null
        )
      ),
      el(
        "div",
        { class: "fd-form-note" },
        games ? `Both teams: ${(both / games).toFixed(2)} goals per game.` : "Both teams: no meetings on FBref",
        older ? el("span", { class: "fd-h2h-newhead" }, ` · with worldfootball: ${(allBoth / allGames).toFixed(2)}`) : null
      )
    );
  }

  // src/domain/h2h-summary/scorebox.js
  var SCOREBOX_CSS = `
.fd-sb-line{position:relative}
.fd-sb-new{position:absolute;left:50%;margin-left:64px;white-space:nowrap;text-align:left;font-weight:bold;color:#01371a;border-left:3px solid #01371a;padding-left:8px}
.fd-sb-note{font-size:12px;color:#01371a;margin-top:4px}
`;
  var shortDate2 = (ms) => new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });
  function sideOf(name, teams) {
    const i = teams.indexOf(name);
    if (i >= 0) return i;
    return bestSimilarity([name], teams[0]) >= bestSimilarity([name], teams[1]) ? 0 : 1;
  }
  var KINDS = { win: "w", draw: "d", loss: "l", goal: "goals" };
  var meetings = (n2) => `${n2} meeting${n2 === 1 ? "" : "s"}`;
  var LABEL = { w: ["win", "wins"], d: ["draw", "draws"], l: ["loss", "losses"], goals: ["goal", "goals"] };
  function renderScoreboxSide(totals) {
    document.querySelectorAll(".fd-sb-new, .fd-sb-own, .fd-sb-note").forEach((n2) => n2.remove());
    document.querySelectorAll(".fd-sb-line").forEach((n2) => n2.classList.remove("fd-sb-line"));
    if (!totals) return;
    const boxes = [...document.querySelectorAll("#sb_h2h .scorebox_team")];
    if (!boxes.length) return;
    let own = 0;
    for (const box2 of boxes) {
      const link = box2.querySelector("strong a");
      if (!link) continue;
      const extra = totals.extra.teams[sideOf(link.textContent.trim(), totals.teams)];
      let counts = 0;
      for (const line of box2.children) {
        const m = line.tagName === "DIV" && line.textContent.trim().match(/^(\d+)\s+(win|draw|loss|goal)/);
        if (!m) continue;
        counts++;
        const key = KINDS[m[2]];
        const n2 = +m[1] + extra[key];
        line.classList.add("fd-sb-line");
        line.append(
          el(
            "span",
            { class: "fd-sb-new", title: `FBref: ${m[1]} · with ${totals.added} older meetings from worldfootball: ${n2}` },
            `${n2} ${LABEL[key][n2 === 1 ? 0 : 1]}`
          )
        );
      }
      if (counts) continue;
      own++;
      const title = `From ${meetings(totals.added)} on worldfootball; FBref has none`;
      for (const key of ["w", "d", "l", "goals"])
        box2.append(
          el(
            "div",
            { class: "fd-sb-line fd-sb-own" },
            " ",
            // FBref's column: empty, but as tall as a count
            el("span", { class: "fd-sb-new", title }, `${extra[key]} ${LABEL[key][extra[key] === 1 ? 0 : 1]}`)
          )
        );
    }
    const meta = document.querySelector("#sb_h2h .scorebox_meta");
    if (meta)
      meta.append(
        el(
          "div",
          { class: "fd-sb-note" },
          own ? `Green-bar figures: ${meetings(totals.added)} from worldfootball, FBref has none (saved ${shortDate2(totals.savedAt)}).` : `Green-bar figures: FBref's totals plus ${totals.added} older meeting${totals.added === 1 ? "" : "s"} from worldfootball (saved ${shortDate2(totals.savedAt)}).`
        )
      );
  }

  // src/domain/h2h-summary/tally.js
  function tally(entries, names) {
    const t = names.map((name) => ({ name, w: 0, d: 0, l: 0, goals: 0 }));
    const by = new Map(t.map((x) => [x.name, x]));
    let games = 0;
    for (const e of entries) {
      const H = by.get(e.home);
      const A = by.get(e.away);
      if (!e.goals || !H || !A || H === A) continue;
      const [h, a] = e.goals;
      games++;
      H.goals += h;
      A.goals += a;
      if (h > a) {
        H.w++;
        A.l++;
      } else if (h < a) {
        A.w++;
        H.l++;
      } else {
        H.d++;
        A.d++;
      }
    }
    return { games, teams: t };
  }

  // src/domain/h2h-summary/summary.js
  function olderTotals({ teams, older, include, saved }) {
    if (!include || !older.length) return null;
    return { teams, extra: tally(older, teams), added: older.length, savedAt: saved.list.at };
  }
  function showSummary({ box: box2, table: table2, game }) {
    if (!document.getElementById("fd-h2h-css")) {
      const style = document.createElement("style");
      style.id = "fd-h2h-css";
      style.textContent = AVERAGE_CSS + SCOREBOX_CSS;
      document.head.append(style);
    }
    let shown2 = null;
    const draw = () => {
      try {
        const history2 = matchHistory(table2);
        const older = olderTotals(history2);
        const next = averageBlock(history2.fbref, game, older);
        if (shown2 && shown2.isConnected) shown2.replaceWith(next);
        else box2.append(next);
        shown2 = next;
        renderScoreboxSide(older);
      } catch (err) {
        console.warn("[FBref Tools] Head-to-head average:", err);
      }
    };
    draw();
    onHistoryChange(draw);
  }

  // src/pages/matchup.js
  function registerTabs() {
    registerTab({ id: "fd-btn", wrapId: "fd-tab-wrap", label: "Analyze", panelId: "fd-dashboard", open: openDDPanel });
    registerTab({ id: "fd-astro-btn", wrapId: "fd-astro-wrap", label: "Astro", panelId: "fd-astro", open: openAstroPanel });
  }
  function openIfReturning() {
    if (location.hash !== RETURN_HASH) return;
    history.replaceState(null, "", location.pathname + location.search);
    openDDPanel();
    const dash = document.getElementById("fd-dashboard");
    if (dash) dash.scrollIntoView({ block: "start" });
    refreshTabs();
  }
  function runMatchup() {
    const start = () => {
      registerTabs();
      mountTabs();
      try {
        const form = showForm();
        if (form) showSummary(form);
      } catch (err) {
        console.error("[FBref Tools] Recent form failed:", err);
      }
      openIfReturning();
    };
    if (document.readyState === "complete" || document.readyState === "interactive") {
      start();
    } else {
      window.addEventListener("load", start);
    }
  }

  // src/pages/worldfootball.js
  var LOG3 = "[FBref Tools · worldfootball]";
  var CSS2 = `
    #fd-wf-bar { position: fixed; left: 16px; bottom: 16px; z-index: 2147483646; max-width: min(560px, calc(100vw - 32px));
        background: #fff; color: #1f2a24; border: 1px solid #c9dccf; border-left: 4px solid #1d6b40; border-radius: 6px;
        box-shadow: 0 6px 18px rgba(0,0,0,.18); padding: 10px 34px 10px 12px; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    #fd-wf-bar b { color: #1d6b40; }
    #fd-wf-bar .fd-wf-row { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 6px; }
    #fd-wf-bar a.fd-wf-btn { display: inline-block; padding: 4px 10px; border-radius: 4px; font-weight: 600; text-decoration: none;
        background: #1d6b40; color: #fff; }
    #fd-wf-bar a.fd-wf-btn:hover { background: #15532f; }
    #fd-wf-bar a.fd-wf-btn.fd-wf-soft { background: #e6f2ea; color: #1d6b40; }
    #fd-wf-bar .fd-wf-x { position: absolute; top: 4px; right: 6px; border: 0; background: none; font-size: 16px; cursor: pointer; color: #555; }
    #fd-wf-bar .fd-wf-warn { color: #b42318; }
    #fd-wf-bar .fd-wf-picks { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; max-height: 40vh; overflow-y: auto; }
    #fd-wf-bar .fd-wf-pick { text-align: left; font: inherit; padding: 4px 8px; border: 1px solid #c9dccf; border-radius: 4px;
        background: #f6faf7; color: #1f2a24; cursor: pointer; }
    #fd-wf-bar .fd-wf-pick:hover { border-color: #1d6b40; background: #e6f2ea; }
    #fd-wf-bar .fd-wf-pick small { color: #5c6b62; }
    .fd-wf-target { outline: 3px solid #1d6b40 !important; outline-offset: 2px; border-radius: 3px; }
`;
  function bar(...children) {
    if (!document.getElementById("fd-wf-style")) {
      document.head.append(el("style", { id: "fd-wf-style" }, CSS2));
    }
    const old = document.getElementById("fd-wf-bar");
    if (old) old.remove();
    const b = el(
      "div",
      { id: "fd-wf-bar", role: "status" },
      el("button", { class: "fd-wf-x", type: "button", title: "Close", on: { click: () => b.remove() } }, "×"),
      ...children
    );
    document.body.append(b);
    return b;
  }
  var backLink = (p) => el(
    "a",
    { class: "fd-wf-btn fd-wf-soft", href: "https://fbref.com" + p.fbrefUrl },
    `← Back to FBref${p.teams && p.teams.length ? ` (${p.teams.join(" v ")})` : ""}`
  );
  function runDay() {
    const { date, games } = readDayPage();
    if (!date || !games.length) {
      console.info(`${LOG3} No games read on this page.`);
      return;
    }
    const total = saveDay(date, games);
    console.info(`${LOG3} Saved ${games.length} games for ${date} (${total} that day).`);
    const p = getPending();
    const lookingFor = p && p.teams && p.teams.length === 2 && p.date;
    if (!lookingFor) {
      bar(
        el(
          "span",
          {},
          el("b", {}, "FBref Tools: "),
          `saved ${games.length} games for ${dottedDate(date)}. FBref head-to-head pages can now link to them.`
        )
      );
      return;
    }
    const fx = {
      date: p.date,
      utc: p.utc,
      women: p.women,
      homeNames: p.homeNames && p.homeNames.length ? p.homeNames : [p.teams[0]],
      awayNames: p.awayNames && p.awayNames.length ? p.awayNames : [p.teams[1]]
    };
    const g = findGame(fx, games);
    if (g) {
      const row = document.querySelector(`div.match[data-match_id="${g.id}"]`);
      if (row) {
        row.classList.add("fd-wf-target");
        row.scrollIntoView({ block: "center" });
      }
      bar(
        el("div", {}, el("b", {}, "FBref Tools: "), `found ${g.h} – ${g.a}.`),
        el(
          "div",
          { class: "fd-wf-row" },
          el("a", { class: "fd-wf-btn", href: g.u + "head-to-head/" }, "Open head-to-head →"),
          backLink(p)
        )
      );
      return;
    }
    const picks2 = candidateGames(fx, games);
    const choose = (c) => {
      const [h, a] = c.swapped ? [
        [c.a, c.as],
        [c.h, c.hs]
      ] : [
        [c.h, c.hs],
        [c.a, c.as]
      ];
      learnAlias(p.teams[0], h);
      learnAlias(p.teams[1], a);
      setPending({ ...p, wfMatchId: c.id });
      location.href = c.u + "head-to-head/";
    };
    const kickoff2 = p.utc ? new Date(p.utc).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    const near2 = [addDays(p.date, -1), addDays(p.date, 1)].filter((d) => d !== date);
    bar(
      el("div", { class: "fd-wf-warn" }, `Couldn't recognise ${p.teams.join(" v ")} in the ${dottedDate(date)} list.`),
      picks2.length ? el(
        "div",
        {},
        el("div", {}, `Is it one of these${kickoff2 ? ` (kick-off ${kickoff2})` : ""}? Your pick is remembered.`),
        el(
          "div",
          { class: "fd-wf-picks" },
          picks2.map(
            (c) => el(
              "button",
              { class: "fd-wf-pick", type: "button", on: { click: () => choose(c) } },
              `${c.h} – ${c.a} `,
              el("small", {}, c.c)
            )
          )
        )
      ) : null,
      el(
        "div",
        { class: "fd-wf-row" },
        ...near2.map((d) => el("a", { class: "fd-wf-btn fd-wf-soft", href: `/matches-today/dn${d}/` }, `Try ${dottedDate(d)}`)),
        backLink(p)
      )
    );
  }
  function sameTeams([a, b], teams) {
    const [x, y] = teams;
    return pairTeams({ home: withAliases([a]), away: withAliases([b]) }, { home: [x.name], away: [y.name] }).lo >= BOTH_TEAMS;
  }
  function runH2H() {
    const h = readH2HPage();
    if (!h.teams || !h.matches.length) {
      console.info(`${LOG3} No meetings read on this page.`);
      bar(el("span", { class: "fd-wf-warn" }, "FBref Tools: no past meetings found on this page."));
      return;
    }
    const p = getPending();
    const sameGame = p && (p.wfMatchId && p.wfMatchId === h.matchId || p.teams && p.teams.length === 2 && sameTeams(p.teams, h.teams));
    saveHistory(h, sameGame ? p.pairKey : null);
    const span = `${h.matches[h.matches.length - 1].date.slice(0, 4)}–${h.matches[0].date.slice(0, 4)}`;
    console.info(`${LOG3} Saved ${h.matches.length} meetings (${span}).`);
    bar(
      el(
        "div",
        {},
        el("b", {}, "FBref Tools: "),
        `saved ${h.matches.length} meetings of ${h.teams[0].name} and ${h.teams[1].name} (${span}).`
      ),
      sameGame ? el("div", { class: "fd-wf-row" }, Object.assign(backLink(p), { className: "fd-wf-btn" })) : el("div", {}, "They'll be used on the FBref head-to-head page for these teams.")
    );
  }
  function runWorldfootball() {
    if (WF_H2H_PAGES.test(location.pathname)) runH2H();
    else runDay();
  }

  // src/main.js
  var VERSION = "2.29.0";
  var WF_PAGES = { test: (p) => WF_DAY_PAGES.test(p) || WF_H2H_PAGES.test(p) };
  var MODULES = [
    { name: "Daily Match Watchlist", host: "fbref.com", pages: DAILY_PAGES, run: () => runDaily({ version: VERSION }) },
    { name: "DD Sum Predictor", host: "fbref.com", pages: MATCHUP_PAGES, run: () => runMatchup() },
    { name: "Worldfootball capture", host: "www.worldfootball.net", pages: WF_PAGES, run: () => runWorldfootball() }
  ];
  console.info(`[FBref Tools] v${VERSION} loaded on ${location.pathname}`);
  try {
    try {
      ensureSchema(VERSION);
    } catch (err) {
      console.warn("[FBref Tools] Could not record the storage version:", err);
    }
    const path = location.pathname;
    let started = 0;
    let placeholder = false;
    if (location.hostname === "fbref.com") {
      try {
        placeholder = startViewer() && isPlaceholder();
      } catch (err) {
        console.error("[FBref Tools] Match browser tab failed to start:", err);
      }
    }
    for (const mod of MODULES) {
      if (placeholder || location.hostname !== mod.host || !mod.pages.test(path)) continue;
      try {
        mod.run();
        started++;
        console.info(`[FBref Tools] ${mod.name} started`);
      } catch (err) {
        console.error(`[FBref Tools] ${mod.name} failed to start:`, err);
      }
    }
    if (!started && !placeholder) console.info("[FBref Tools] No module runs on this page.");
  } catch (err) {
    console.error("[FBref Tools] Script failed while loading:", err);
  }
})();
