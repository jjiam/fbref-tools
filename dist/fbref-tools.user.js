// ==UserScript==
// @name         FBref Tools — Daily Watchlist + Day Numbers
// @namespace    http://tampermonkey.net/
// @version      3.11.1
// @description  FBref daily pages: match watchlist with odds, xG and power dates. FBref head-to-head pages: Day Numbers (with older meetings from worldfootball.net) and the Astro board.
// @author       AI Collaborator
// @homepageURL  https://github.com/jjiam/matchday-tools
// @supportURL   https://github.com/jjiam/matchday-tools/issues
// @updateURL    https://raw.githubusercontent.com/jjiam/matchday-tools/main/dist/fbref-tools.user.js
// @downloadURL  https://raw.githubusercontent.com/jjiam/matchday-tools/main/dist/fbref-tools.user.js
// @license      AGPL-3.0-or-later
// @match        https://fbref.com/en/matches
// @match        https://fbref.com/en/matches/*
// @match        https://fbref.com/en/stathead/matchup/teams/*
// @match        https://www.worldfootball.net/matches-today/*
// @match        https://www.worldfootball.net/match-report/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_listValues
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
// BUILT FILE — do not edit here. Edit src/ and run `npm run build` (see docs/guide.md).
'use strict';
(() => {
  // src/infrastructure/storage/items.js
  var isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  var text = (v) => typeof v === "string";
  var number = (v) => typeof v === "number" && Number.isFinite(v);
  var flag = (v) => typeof v === "boolean";
  var optional = (fits) => (v) => v === void 0 || v === null || fits(v);
  var oneOf = (...values) => (v) => values.includes(v);
  var listOf = (fits) => (v) => Array.isArray(v) && v.every((entry) => fits(entry));
  var mapOf = (fits) => (v) => isMap(v) && Object.values(v).every((entry) => fits(entry));
  var shape = (fields) => (v) => isMap(v) && Object.entries(fields).every(([name, fits]) => fits(v[name]));
  var DAY = 864e5;
  var KEEP_DAYS = 5;
  var keptSince = () => Date.now() - KEEP_DAYS * DAY;
  var forDays = (kind, time) => ({
    read: (v) => {
      const since = keptSince();
      return Object.fromEntries(Object.entries(kind.read(v)).filter(([key, entry]) => !(time(entry, key) < since)));
    }
  });
  var savedOn = (entry) => entry.at;
  var endOfDay = (id) => /^\d{4}-\d{2}-\d{2}/.test(id) ? Date.parse(id.slice(0, 10)) + DAY : Number.NaN;
  var entries = (fits) => ({
    read: (v) => isMap(v) ? Object.fromEntries(Object.entries(v).filter(([, entry]) => fits(entry))) : {}
  });
  var list = (fits) => ({ read: (v) => Array.isArray(v) ? v.filter((entry) => fits(entry)) : [] });
  var fresh = (standard) => Array.isArray(standard) ? [...standard] : standard;
  var settings = (fields) => ({
    read: (v) => Object.fromEntries(
      Object.entries(fields).map(([name, [standard, fits]]) => [name, isMap(v) && fits(v[name]) ? v[name] : fresh(standard)])
    )
  });
  var single = (fits) => ({ read: (v) => fits(v) ? v : null });
  var prices = (names) => optional(shape(Object.fromEntries(names.map((n2) => [n2, number]))));
  var ODDS = { h2h: prices(["home", "draw", "away"]), dc: prices(["homeDraw", "homeAway", "drawAway"]) };
  var teamLink = shape({ id: text, name: text, path: text });
  var ITEMS = {
    // ── Yours ──
    // Saved matches; id = "<date>|<competition>|<home>|<away>"
    // (until 5 days after the match; damaged extras are left out, not the match)
    watchlist: {
      read: (v) => {
        const texts = ["date", "comp", "home", "away", "time", "score", "notes", "url"];
        const extras = {
          ...Object.fromEntries(texts.map((n2) => [n2, text])),
          power: shape({ date: text, count: number }),
          odds: shape(ODDS)
        };
        const good = (m) => Object.fromEntries(Object.entries(m).filter(([name, value]) => !extras[name] || extras[name](value)));
        const since = keptSince();
        return list(shape({ id: text })).read(v).filter((m) => !(endOfDay(m.id) < since)).map(good);
      }
    },
    // "<match id>": "1" | "X" | "2" | "1X" | "12" | "X2"
    // (until 5 days after the match)
    selectedOdds: forDays(entries(text), (_, id) => endOfDay(id)),
    // "<team id>/<team id>": head-to-head pages with a power date (5 days)
    powerDates: forDays(entries(shape({ powerDate: text, count: number, savedAt: number })), (found) => found.savedAt),
    oddsSettings: settings({
      enabled: [true, flag],
      autoFetch: [false, flag],
      // The keys are kept in Violentmonkey only.
      apiKey: ["", text],
      oddspapiKey: ["", text],
      // Bookmaker for both providers; the other one is the fallback.
      book: ["1xbet", oneOf("1xbet", "marathonbet")],
      // Exceptions: leagues never fetched, whatever the switches say.
      disabled: [[], listOf(text)],
      // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
      // Off: leagues are bought one at a time with the Odds button on their headings.
      allLeagues: [true, flag],
      // Women's competitions are fetched too, unless switched off.
      includeWomen: [true, flag]
    }),
    // Which xG columns: 'full' = HxG, AxG, xGdiff; 'basic' = HxG, AxG; 'diff' = xGdiff; 'off' = none (and nothing is asked from xGaura)
    xgSettings: settings({ show: ["full", oneOf("full", "basic", "diff", "off")] }),
    worldfootballSettings: settings({ include: [true, flag] }),
    placeSettings: settings({ osm: [true, flag] }),
    matchBrowser: settings({ on: [false, flag] }),
    // Team names hidden; the secret makes this browser's codes its own
    hiddenNames: settings({ on: [false, flag], secret: ["", text] }),
    // "<match id>": when you chose to see its names (until 5 days after the match)
    revealedNames: forDays(entries(number), (_, id) => endOfDay(id)),
    // "<FBref name, lower case>": the names you taught the script for it
    teamNames: entries(listOf(text)),
    // "<venue, lower case>": your own coordinates for it
    venueFixes: entries(shape({ lat: number, lon: number })),
    // ── Bought ──
    // "<league key>": all its upcoming games, and played ones until 5 days after kick-off; dates: the page dates it was bought for
    // (paid for: one damaged game must not cost the whole league)
    keptOdds: {
      read: (v) => {
        const leagues3 = entries(shape({ at: number, dates: listOf(text), events: Array.isArray })).read(v);
        const game = shape({ home: text, away: text, start: text, source: text, ...ODDS });
        const since = keptSince();
        const firstDay = new Date(since).toISOString().slice(0, 10);
        const kept = Object.entries(leagues3).map(([key, lg]) => {
          const events = lg.events.filter((e) => game(e) && (!e.start || Date.parse(e.start) > since));
          return [key, { ...lg, events, dates: lg.dates.filter((d) => d >= firstDay) }];
        });
        return Object.fromEntries(kept.filter(([, lg]) => lg.events.length || lg.dates.length));
      }
    },
    oddsCredits: single(shape({ remaining: number, at: number })),
    oddspapiCredits: single(shape({ limit: number, used: number, at: number })),
    // ── Read from other sites, and read again when needed ──
    // "<date>": worldfootball day lists (until 5 days after that day)
    worldfootballDays: forDays(
      entries(shape({ at: number, games: listOf(shape({ id: text, h: text, a: text, u: text })) })),
      (_, date) => endOfDay(date)
    ),
    // "<their team id>/<their team id>": worldfootball head-to-head lists, the FBref pages they belong to, your decisions
    worldfootballLists: entries(
      shape({
        at: number,
        url: text,
        teams: (v) => Array.isArray(v) && v.length === 2 && v.every(shape({ id: text, name: text })),
        matches: listOf(shape({ date: text, home: text, away: text, hg: number, ag: number })),
        fbrefPairs: optional(listOf(text)),
        accepted: optional(mapOf(mapOf(text)))
      })
    ),
    // The detour to worldfootball: where to return to, and for which game (3 hours)
    worldfootballDetour: single(shape({ at: number, pairKey: optional(text), teams: listOf(text) })),
    // "<date>": xGaura lists (5 days after they were read)
    xgDays: forDays(
      entries(shape({ at: number, from: text, games: listOf(shape({ id: text, h: text, a: text, xh: number, xa: number })) })),
      savedOn
    ),
    // "<team id>/<team id>": both teams' links, from the day's matches (5 days)
    teamLinks: forDays(entries(shape({ at: number, home: teamLink, away: teamLink })), savedOn),
    // "<team id>": results read from its FBref page (5 days)
    teamForm: forDays(
      entries(shape({ at: number, path: text, games: listOf(shape({ date: text, result: text })), next: optional(number) })),
      savedOn
    ),
    // "<team id>": its home grounds, from Wikidata
    venueTeams: entries(shape({ at: number, team: optional(shape({ grounds: listOf(shape({ names: listOf(text) })) })) })),
    // "<venue>|<team id>": where it was found
    venues: entries(shape({ level: text, at: number })),
    // ── The script's own ──
    // Spacing and pause of requests to FBref
    fbrefRequests: settings({ lastAt: [0, number], pausedUntil: [0, number] }),
    install: settings({ schema: [0, number], version: ["", text] })
  };

  // src/infrastructure/storage/storage.js
  var PREFIX = "fbt_";
  var keyOf = (name) => PREFIX + name;
  var fitting = (name, value) => ITEMS[name].read(value);
  var read = (name) => fitting(name, GM_getValue(keyOf(name)));
  function write(name, value) {
    GM_setValue(keyOf(name), value);
  }
  function onChange(name, fn) {
    if (typeof GM_addValueChangeListener !== "function") return;
    GM_addValueChangeListener(keyOf(name), (key, oldValue, newValue, remote) => fn(remote));
  }
  var SCHEMA = 2;
  function startStorage(version) {
    const { schema, version: before } = read("install");
    if (schema === SCHEMA && before === version) return;
    if (!schema) {
      const old = GM_getValue("fbref_odds_settings") || {};
      const { apiKey, oddspapiKey } = read("oddsSettings");
      write("oddsSettings", {
        ...read("oddsSettings"),
        apiKey: apiKey || old.apiKey || "",
        oddspapiKey: oddspapiKey || old.oddspapiKey || ""
      });
      const { pausedUntil: pausedUntil2 } = GM_getValue("fbref_form_state") || {};
      if (pausedUntil2 > Date.now()) write("fbrefRequests", { lastAt: 0, pausedUntil: pausedUntil2 });
    }
    GM_deleteValue(PREFIX + "worldfootballTrip");
    write("install", { schema: SCHEMA, version });
  }
  function purge(now = Date.now()) {
    const { apiKey, oddspapiKey } = read("oddsSettings");
    const { pausedUntil: pausedUntil2 } = read("fbrefRequests");
    const kept = {};
    if (apiKey || oddspapiKey) kept[keyOf("oddsSettings")] = { apiKey, oddspapiKey };
    if (pausedUntil2 > now) kept[keyOf("fbrefRequests")] = { pausedUntil: pausedUntil2 };
    for (const [key, value] of Object.entries(kept)) GM_setValue(key, value);
    for (const key of GM_listValues()) if (!(key in kept)) GM_deleteValue(key);
  }

  // src/shared/time.js
  var MINUTE = 6e4;
  var HOUR = 60 * MINUTE;
  var DAY2 = 24 * HOUR;

  // src/shared/kick-offs.js
  function kickOffTimes(said) {
    const times = [];
    for (const { source, utc } of said) {
      if (!utc) continue;
      const same = times.find((t) => Math.abs(t.utc - utc) < MINUTE);
      if (same) same.sources.push(source);
      else times.push({ utc, sources: [source] });
    }
    return times;
  }

  // src/shared/order.js
  var ascending = (a, b) => {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  };

  // src/shared/pair-key.js
  var pairKey = (a, b) => a && b ? [a, b].sort(ascending).join("/") : null;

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
  var SAME_KICKOFF = 5 * MINUTE;
  var SAME_GAME = 3 * HOUR;
  var SAME_DAY = 36 * HOUR;
  var words = (name) => norm(name).filter((w) => w.length >= 3);
  var shareWord = (names, others) => {
    const known2 = new Set(others.flatMap(words));
    return names.some((n2) => words(n2).some((w) => known2.has(w)));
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
  function judge(fixture, candidate, anyTime) {
    const gap = timeGap(fixture, candidate, anyTime);
    if (gap === null || otherSex(fixture, candidate)) return null;
    const sameKickoff = !!fixture.utc && !!candidate.utc && Math.abs(fixture.utc - candidate.utc) <= SAME_KICKOFF;
    const teams = pairTeams(fixture, candidate);
    const { lo, hi, swapped } = teams;
    const weaker = teams.home <= teams.away ? "home" : "away";
    const loosely = lo >= LOOSE || shareWord(fixture[weaker], candidate[swapped ? otherSide(weaker) : weaker]);
    return {
      candidate,
      swapped,
      score: lo + hi / 100,
      gap,
      both: lo >= BOTH_TEAMS || sameKickoff && hi >= CLEAR && loosely,
      one: (sameKickoff || anyTime) && hi >= CLEAR
    };
  }
  var better = (a, b) => a.score > b.score || a.score === b.score && a.gap < b.gap;
  function findSameMatch(fixture, candidates, { oneTeam = false, anyTime = false } = {}) {
    const judged = candidates.map((c) => judge(fixture, c, anyTime)).filter(Boolean);
    const pick = ({ candidate, swapped }) => ({ candidate, swapped });
    const both = judged.filter((j) => j.both);
    if (both.length) return pick(both.reduce((best, j) => better(j, best) ? j : best));
    const one = judged.filter((j) => j.one);
    return oneTeam && one.length === 1 ? pick(one[0]) : null;
  }
  var otherSide = (side) => side === "home" ? "away" : "home";

  // src/shared/team-names.js
  var aliasKey = (n2) => String(n2 || "").trim().toLowerCase();
  var teamAliases = () => read("teamNames");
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
    const list2 = new Set(map[k] || []);
    otherNames.filter(Boolean).forEach((n2) => list2.add(n2));
    map[k] = [...list2];
    write("teamNames", map);
  }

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
  function localDate(iso) {
    const d = /* @__PURE__ */ new Date(iso + "T12:00:00Z");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(void 0, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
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
  var button = (label, click, props = {}) => el("button", { type: "button", ...props, on: { click } }, label);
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
  var LIGHT = {
    text: parseRGB("rgb(34, 34, 34)"),
    accent: parseRGB("rgb(0, 87, 184)"),
    head: parseRGB("rgb(236, 236, 236)"),
    border: parseRGB("rgb(204, 204, 204)"),
    win: parseRGB("rgb(26, 127, 55)"),
    draw: parseRGB("rgb(138, 90, 0)"),
    loss: parseRGB("rgb(180, 35, 24)"),
    teamA: parseRGB("rgb(31, 78, 154)"),
    teamB: parseRGB("rgb(123, 50, 148)"),
    winBg: 0.12,
    // how strongly a result colours its background
    drawBg: 0.14,
    lossBg: 0.1
  };
  var DARK = {
    text: parseRGB("rgb(235, 235, 235)"),
    accent: parseRGB("rgb(138, 180, 255)"),
    head: parseRGB("rgb(48, 48, 48)"),
    border: parseRGB("rgb(80, 80, 80)"),
    win: parseRGB("rgb(111, 220, 140)"),
    draw: parseRGB("rgb(242, 193, 78)"),
    loss: parseRGB("rgb(255, 138, 128)"),
    teamA: parseRGB("rgb(138, 180, 255)"),
    teamB: parseRGB("rgb(215, 166, 240)"),
    winBg: 0.18,
    // how strongly a result colours its background
    drawBg: 0.18,
    lossBg: 0.18
  };
  var WHITE = parseRGB("rgb(255, 255, 255)");
  function headOf(table2) {
    const th = table2.querySelector("thead th");
    return th && opaque(getComputedStyle(th).backgroundColor);
  }
  function borderOf(table2) {
    const td = table2.querySelector("tbody td");
    const s = td && getComputedStyle(td);
    return s && Number.parseFloat(s.borderBottomWidth) > 0 ? opaque(s.borderBottomColor) : null;
  }
  function themeOf(table2) {
    const bg = bgOf(table2);
    const dark = lum(bg) < 0.35;
    const own = dark ? DARK : LIGHT;
    const legible = (p, fallback) => p && contrast(p, bg) >= 4.5 ? p : fallback;
    const tcs = getComputedStyle(table2);
    const text3 = legible(parseRGB(tcs.color), own.text);
    const link = table2.querySelector("a[href]") || document.querySelector("a[href]");
    const accent = legible(link && parseRGB(getComputedStyle(link).color), own.accent);
    const head = headOf(table2);
    const headBg = head && contrast(head, bg) >= 1.04 && contrast(text3, head) >= 4.5 ? head : own.head;
    const line2 = borderOf(table2);
    const border = line2 && contrast(line2, bg) >= 1.2 ? line2 : own.border;
    return {
      dark,
      font: tcs.fontFamily || "inherit",
      bg: rgb(bg),
      text: rgb(text3),
      muted: rgb(mix(text3, bg, 0.35)),
      accent: rgb(accent),
      onAccent: contrast(WHITE, accent) >= 4.5 ? "#fff" : "#000",
      headBg: rgb(headBg),
      subtle: rgb(mix(bg, headBg, 0.5)),
      stripe: rgb(mix(bg, headBg, 0.35)),
      border: rgb(border),
      win: rgb(own.win),
      winBg: rgba(own.win, own.winBg),
      draw: rgb(own.draw),
      drawBg: rgba(own.draw, own.drawBg),
      loss: rgb(own.loss),
      lossBg: rgba(own.loss, own.lossBg),
      teamA: rgb(own.teamA),
      teamB: rgb(own.teamB)
    };
  }
  var PLAIN = {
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
  function readTheme(table2) {
    try {
      return themeOf(table2);
    } catch (e) {
      return PLAIN;
    }
  }
  function grainURL(shade, alpha) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  // src/infrastructure/dom/look.js
  var COLOR = {
    // The boxes and buttons on the matches page, and figures added to FBref's own
    green: "#01371a",
    gold: "#d4af37",
    // The panels on head-to-head pages, dialogs, what can be clicked, the better side
    panelGreen: "#1d6b40",
    panelGreenHover: "#15532f",
    panelGreenSoft: "#e6f2ea",
    greenLine: "#c9dccf",
    greenTint: "#f4f8f5",
    // behind small boxes
    boxGrey: "#f9f9f9",
    // behind larger ones
    // Won and lost; what went wrong
    win: "#1a7f37",
    red: "#b42318",
    // xG: the away side is better
    awayBetter: "#a8431a",
    // Text, and less important text (both readable on white: 16:1 and 6.7:1)
    text: "#222",
    quiet: "#5c5c5c",
    // Lines around boxes, and lighter ones between rows
    line: "#ccc",
    rowLine: "#e0e0e0",
    // Quiet buttons
    buttonLine: "#9aa"
  };
  var PAPER = "#f6f3ec";
  var ON_LIGHT = {
    title: COLOR.panelGreen,
    fill: COLOR.panelGreen,
    fillHover: COLOR.panelGreenHover,
    soft: COLOR.panelGreenSoft,
    softHover: "#d3e9da",
    softText: COLOR.panelGreen,
    line: "#5f9e78",
    warn: "#8a5a00"
  };
  var ON_DARK = {
    title: "#7ad19b",
    fill: "#2a7a4b",
    fillHover: "#33905a",
    soft: "#203a2b",
    softHover: "#28503a",
    softText: "#9be0b5",
    line: "#4f9e70",
    warn: "#f0b35a"
  };
  var panelGreens = (dark) => dark ? ON_DARK : ON_LIGHT;
  var buttonColours = (g = ON_LIGHT) => ({
    solid: `background: ${g.fill}; border-color: ${g.fill}; color: #fff;`,
    soft: `background: ${g.soft}; color: ${g.softText};`
  });
  var paperOf = (t) => `background-color: ${t.dark ? t.subtle : PAPER}; background-image: ${grainURL(t.dark ? 1 : 0, t.dark ? 0.06 : 0.1)};`;
  var LIGHT_PAPER = paperOf({ dark: false });
  var paperPanel = (id, t) => `
        ${id} { ${paperOf(t)}
               color: ${t.text}; font-family: ${t.font}; font-size: 13px; line-height: 1.5; text-align: left;
               border: 1px solid ${t.border}; border-top: 3px solid ${t.accent}; border-radius: 4px; padding: 16px 18px; margin: 0 0 20px; }
        ${id}, ${id} * { box-sizing: border-box; }
        ${id} .fd-title { margin: 0 0 12px; padding: 0; font-size: 16px; font-weight: bold; color: ${panelGreens(t.dark).title};
                         border: 0; background: none; }`;
  var FONT = "system-ui,sans-serif";
  var LAYER = {
    matchBrowser: 99997,
    watchlistButton: 99998,
    watchlist: 99999,
    overPage: 2147483646,
    // dialogs, the message on worldfootball.net, the way back to the first tab
    wholePage: 2147483647
    // the match browser's empty second tab
  };
  function addStyles(id, css) {
    let style = document.getElementById(id);
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.append(style);
    }
    if (style.textContent !== css) style.textContent = css;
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
  var localClock = (ms) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  var localDay = (ms) => new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });
  var localStamp = (ms) => new Date(ms).toLocaleString([], { dateStyle: "short", timeStyle: "short" });
  var utcClock = (ms) => new Date(ms).toISOString().slice(11, 16) + " UTC";
  var utcStamp = (ms) => `${new Date(ms).toISOString().slice(0, 10)} ${utcClock(ms)}`;

  // src/shared/women.js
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
  var womenName = (name) => /\b(women|womens|ladies|femenin[ao]|feminin[ao]|frauen|dames)\b|\(w\)/i.test(name) ? name : `${name} (Women)`;
  var BADGE_CSS = `
    .fbt-women { display: inline-block !important; margin-left: 6px !important; padding: 0 6px !important; border-radius: 4px !important;
        background: #ad1457 !important; color: #fff !important; font: bold 11px/17px ${FONT} !important; vertical-align: middle !important;
        letter-spacing: 0 !important; text-transform: none !important; }
`;
  function womenBadge() {
    addStyles("fd-women-css", BADGE_CSS);
    return el("span", { class: "fbt-women", title: "Women's competition" }, "W");
  }
  var womenLabel = (name) => [womenName(name), womenBadge()];

  // src/adapters/fbref/addresses.js
  var FBREF = "https://fbref.com";
  var DAILY_PAGES = /^\/en\/matches\/?(\d{4}-\d{2}-\d{2}\/?)?$/;
  var dayPath = (date = "") => `/en/matches/${date}`;
  var dateOfDayPath = (path) => (String(path || "").match(/^\/en\/matches\/(\d{4}-\d{2}-\d{2})\/?$/) || [])[1] || null;
  var MATCHUP_PAGES = /^\/en\/stathead\/matchup\/teams\/[A-Za-z0-9]{8}\/[A-Za-z0-9]{8}(\/|$)/;
  var MATCHUP_LINK = 'a[href*="/en/stathead/matchup/teams/"]';
  var matchupLinks = (root = document) => (
    /** @type {any} */
    [...root.querySelectorAll(MATCHUP_LINK)]
  );
  var matchupLinkAt = (target) => target instanceof Element ? target.closest(MATCHUP_LINK) : null;
  function keyFromHref(href) {
    const m = String(href || "").match(/\/en\/stathead\/matchup\/teams\/([A-Za-z0-9]{8})\/([A-Za-z0-9]{8})/);
    return m ? pairKey(m[1], m[2]) : null;
  }
  var COMP_LINK = 'a[href*="/en/comps/"]';
  var compIdOfHref = (href) => (String(href || "").match(/\/en\/comps\/(\d+)\//) || [])[1] || null;

  // src/adapters/fbref/kick-off.js
  function kickOffOf(node) {
    const time = node && node.querySelector("[data-venue-epoch]");
    const epoch = time ? Number(time.getAttribute("data-venue-epoch")) : Number.NaN;
    return epoch > 0 ? epoch * 1e3 : null;
  }

  // src/adapters/fbref/team-links.js
  var teamLink2 = (cell) => cell && cell.querySelector('a[href*="/en/squads/"]');
  function squadIdOf(cell) {
    const a = teamLink2(cell);
    const m = a && a.getAttribute("href").match(/\/en\/squads\/([A-Za-z0-9]{8})\//);
    return m ? m[1] : null;
  }
  function fullNameOfPath(path) {
    const m = String(path || "").match(/\/([^/]+)-Stats(?:$|[?#])/);
    return m ? decodeURIComponent(m[1]).replace(/-/g, " ") : "";
  }
  var fullNameOf = (cell) => fullNameOfPath(teamLink2(cell)?.getAttribute("href"));
  function teamOf(cell) {
    const link = teamLink2(cell);
    const id = squadIdOf(cell);
    if (!link || !id) return null;
    return { id, name: cellText(link), path: new URL(link.getAttribute("href"), location.origin).pathname };
  }

  // src/adapters/fbref/women.js
  var WOMEN_SQUAD = /\/en\/squads\/[0-9a-f]{8}\/[^/?#]*-Women-Stats/;
  var SQUAD = /\/en\/squads\/[0-9a-f]{8}\//;
  function mostlyWomenSquads(root) {
    const links = [...root.querySelectorAll('a[href*="/en/squads/"]')].map((a) => a.getAttribute("href") || "").filter((h) => SQUAD.test(h));
    return links.length >= 2 && links.filter((h) => WOMEN_SQUAD.test(h)).length * 2 >= links.length;
  }
  var isWomenTable = (table2, compId) => WOMEN_COMPS.has(String(compId)) || mostlyWomenSquads(table2);
  function isWomenMatchup(root) {
    const comps = [...root.querySelectorAll(COMP_LINK)].map((a) => compIdOfHref(a.getAttribute("href")));
    return comps.some((id) => id && WOMEN_COMPS.has(id)) || mostlyWomenSquads(root);
  }

  // src/adapters/fbref/daily-page.js
  var LOG = "[FBref Watchlist]";
  var UNPLAYABLE = /postponed|cancel|abandon|suspend|awarded/i;
  function getPageDate() {
    const path = location.pathname;
    if (!DAILY_PAGES.test(path)) return null;
    const direct = dateOfDayPath(path);
    if (direct) return direct;
    const hm = cellText(document.querySelector("h1")).match(/(?<![a-z])([a-z]+) (\d{1,2}), ?(\d{4})/i);
    if (hm) {
      const mi = MONTHS.indexOf(hm[1].toLowerCase());
      if (mi >= 0) return isoFromParts(hm[3], mi + 1, Number(hm[2]));
    }
    const dayOf2 = (sel) => dateOfDayPath(document.querySelector(sel)?.getAttribute("href"));
    const prev2 = dayOf2(".prevnext a.prev");
    if (prev2) return addDays(prev2, 1);
    const next = dayOf2(".prevnext a.next");
    if (next) return addDays(next, -1);
    console.warn(`${LOG} Could not read the page date; using your local date.`);
    return todayISO();
  }
  var scheduleTables = () => [...document.querySelectorAll("table.stats_table")];
  function compIdOf(table2) {
    const m = (table2.id || "").match(/^sched_.+_(\d+)$/);
    return m ? m[1] : null;
  }
  var nameIn = (table2) => cellText(table2.querySelector("caption a") || table2.querySelector("caption")).replace(/ ?Table$/i, "");
  var compNameOf = (table2) => nameIn(table2) || "Unknown Competition";
  var gamesToPlay = (table2) => [...table2.querySelectorAll("tbody tr")].filter(
    (row3) => row3.querySelector('[data-stat="home_team"]') && !cellText(row3.querySelector('[data-stat="score"]')) && !UNPLAYABLE.test(cellText(row3.querySelector('[data-stat="notes"]')))
  ).length;
  function pageCompetitions() {
    const out = [];
    scheduleTables().forEach((t) => {
      const compId = compIdOf(t);
      if (!compId) return;
      out.push({ compId, name: nameIn(t) || t.id, games: gamesToPlay(t), women: isWomenTable(t, compId) });
    });
    return out;
  }
  var teamName = (cell) => cellText(cell.querySelector("a") || cell);
  function readRow(row3, about) {
    const homeCell = row3.querySelector('[data-stat="home_team"]');
    const awayCell = row3.querySelector('[data-stat="away_team"]');
    if (!homeCell || !awayCell) return null;
    const home = teamName(homeCell);
    const away = teamName(awayCell);
    if (!home || !away) return null;
    const timeCell = row3.querySelector('[data-stat="start_time"]');
    const reportLink = row3.querySelector('[data-stat="match_report"] a[href]');
    const h2hLink = matchupLinks(row3)[0];
    return {
      ...about,
      home,
      away,
      homeNames: [home, fullNameOf(homeCell)],
      awayNames: [away, fullNameOf(awayCell)],
      utc: kickOffOf(timeCell),
      time: timeCell ? cellText(timeCell.querySelector(".venuetime") || timeCell) : "",
      score: cellText(row3.querySelector('[data-stat="score"]')),
      notes: cellText(row3.querySelector('[data-stat="notes"]')),
      url: reportLink ? reportLink.href : "",
      // Its head-to-head link, else its two team IDs.
      h2hKey: h2hLink && keyFromHref(h2hLink.getAttribute("href")) || pairKey(squadIdOf(homeCell), squadIdOf(awayCell))
    };
  }
  var nameCells = (row3) => ({
    home: row3.querySelector('[data-stat="home_team"]'),
    away: row3.querySelector('[data-stat="away_team"]'),
    venue: row3.querySelector('[data-stat="venue"]'),
    star: starCell(row3)
  });
  function gameOfMatchupLink(link) {
    const row3 = link.closest("tr");
    if (!row3) return null;
    const home = teamOf(row3.querySelector('[data-stat="home_team"]'));
    const away = teamOf(row3.querySelector('[data-stat="away_team"]'));
    const key = keyFromHref(link.getAttribute("href"));
    if (!home || !away || !key) return null;
    const table2 = row3.closest("table");
    return { key, row: row3, home, away, utc: kickOffOf(row3), compId: table2 ? compIdOf(table2) : null };
  }
  function headingOf(table2) {
    const wrap = document.getElementById(`all_${table2.id}`) || table2.closest(".table_wrapper");
    return wrap && wrap.querySelector(".section_heading h2");
  }
  var isHeaderRow = (tr) => tr.classList.contains("thead");
  function extraCells(row3, { cls, columns, heading: heading2, onNew }) {
    const old = [...row3.querySelectorAll(`:scope > .${cls}`)];
    if (old.length === columns.length) return old;
    old.forEach((cell) => cell.remove());
    return columns.map((column2) => {
      const cell = document.createElement(heading2 || isHeaderRow(row3) ? "th" : "td");
      cell.className = cls;
      if (heading2) asHeading(cell, column2);
      onNew(cell, column2);
      row3.append(cell);
      return cell;
    });
  }
  function asHeading(cell, { label, tip }) {
    cell.setAttribute("scope", "col");
    cell.setAttribute("data-label", label);
    cell.title = tip;
    const keepFromSorting = (e) => {
      e.stopPropagation();
      e.preventDefault();
    };
    cell.addEventListener("click", keepFromSorting, true);
  }
  var SPARE_COLUMNS = ["score", "attendance", "referee", "gameweek", "round"].map((name) => `[data-stat="${name}"]`);
  var starCell = (row3) => row3.querySelector('[data-stat="notes"]') || row3.querySelector('[data-stat="match_report"]') || row3.lastElementChild;

  // src/adapters/fbref/scorebox.js
  var KINDS = { win: "w", draw: "d", loss: "l", goal: "goals" };
  var TEAM_PICTURES = "img.teamlogo";
  var scoreboxTeamNames = () => [...document.querySelectorAll("#sb_h2h .scorebox_team strong a")].map((a) => a.textContent);
  function readScorebox() {
    const boxes = [...document.querySelectorAll("#sb_h2h .scorebox_team")].flatMap((box2) => {
      const link = box2.querySelector("strong a");
      return link ? [{ box: box2, name: link.textContent.trim(), counts: countsOf(box2) }] : [];
    });
    return { boxes, meta: document.querySelector("#sb_h2h .scorebox_meta") };
  }
  function countsOf(box2) {
    return [...box2.children].flatMap((line2) => {
      const m = line2.tagName === "DIV" && line2.textContent.trim().match(/^(\d+)\s+(win|draw|loss|goal)/);
      return m ? [{ line: line2, kind: KINDS[m[2]], n: Number(m[1]) }] : [];
    });
  }

  // src/adapters/fbref/matchup-page.js
  var historyTable = () => document.querySelector("table.stats_table") || document.querySelector("table");
  var blockOf = (table2) => table2.closest(".table_wrapper") || table2;
  var SWITCHED = "#switcher_games_history";
  var SWITCHER = `.filter.switcher[data-controls="${SWITCHED}"]`;
  function fbrefSwitcher() {
    const el2 = document.querySelector(SWITCHER);
    return el2 && el2.getClientRects().length > 0 ? el2 : null;
  }
  var SWITCHER_LINK = "sr_preset";
  function makeSwitcher() {
    const own = document.createElement("div");
    own.className = "filter switcher";
    own.setAttribute("data-controls", SWITCHED);
    return own;
  }
  function switcherSpot(table2) {
    const before = document.getElementById("switcher_games_history") || document.getElementById("div_games_history_all") || table2 && table2.closest(".table_container");
    return before && before.parentElement ? { parent: before.parentElement, before } : null;
  }
  var cells = (row3) => ({
    dateCell: row3.querySelector('td[data-stat="date"]') || row3.querySelector('th[data-stat="date"]') || row3.querySelector("td"),
    scoreCell: row3.querySelector('td[data-stat="score"]'),
    homeCell: row3.querySelector('td[data-stat="home_team"]') || row3.querySelector('td[data-stat="home"]'),
    awayCell: row3.querySelector('td[data-stat="away_team"]') || row3.querySelector('td[data-stat="away"]')
  });
  function namesWithoutMeetings(table2) {
    const two = (list2) => {
      const names = [...new Set(list2.map((s) => s.trim()).filter(Boolean))];
      return names.length === 2 ? names : null;
    };
    const fixtures = [...table2.querySelectorAll("tbody tr")].map(cells).filter((c) => c.dateCell && c.homeCell && c.awayCell);
    const [teams, rest] = cellText(document.querySelector("h1")).split(/ (?:Historical|Head-to-Head)/i);
    return two(fixtures.flatMap((c) => [c.homeCell.textContent, c.awayCell.textContent])) || two(scoreboxTeamNames()) || two(rest === void 0 ? [] : teams.split(/ vs\.? /i)) || [];
  }
  function tellingTexts(table2) {
    const rows = [...table2.querySelectorAll("tbody tr")].map((row3) => ({ venue: row3.querySelector('[data-stat="venue"]'), ...cells(row3) }));
    const teamCells = rows.flatMap(({ homeCell, awayCell }) => [homeCell, awayCell]).filter(Boolean);
    const [teams, rest] = cellText(document.querySelector("h1")).split(/ (?:Historical|Head-to-Head)/i);
    const inHeading = rest === void 0 ? [] : teams.split(/ vs\.? /i);
    const names = [...teamCells.flatMap((cell) => [cellText(cell), fullNameOf(cell)]), ...scoreboxTeamNames(), ...inHeading];
    const tidy = (texts) => [...new Set(texts.map((text3) => text3.trim()).filter(Boolean))];
    return { names: tidy(names), venues: tidy(rows.map(({ venue }) => cellText(venue))) };
  }
  var playedRows = (table2) => [...table2.querySelectorAll("tbody tr")].map((row3) => ({ row: row3, ...cells(row3) })).filter((c) => c.dateCell && c.scoreCell && c.homeCell && c.awayCell && /[–-]/.test(c.scoreCell.textContent));
  var dateText = (cell) => (cell.textContent.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/) || [cell.textContent.trim()])[0];
  var matchOfRow = ({ row: row3, dateCell, scoreCell: scoreCell2, homeCell, awayCell }) => {
    const venueCell = row3.querySelector('[data-stat="venue"]');
    return {
      dateStr: dateText(dateCell),
      score: scoreCell2.textContent.trim(),
      home: homeCell.textContent.trim(),
      away: awayCell.textContent.trim(),
      venue: venueCell ? venueCell.textContent.trim() : ""
    };
  };
  function readHistory(table2) {
    const matches = playedRows(table2).map(matchOfRow);
    const teams = [...new Set(matches.flatMap((m) => [m.home, m.away]))];
    const t = teams.length ? teams : namesWithoutMeetings(table2);
    return { matches, teams: [t[0] || "Home Team", t[1] || "Away Team"] };
  }
  var selectedMatches = (table2) => table2.classList.contains("isolate") ? playedRows(table2).filter(({ row: row3 }) => row3.classList.contains("rowSum")).map(matchOfRow) : null;
  function onSelection(table2, onChange2) {
    new MutationObserver(onChange2).observe(table2, { attributes: true, attributeFilter: ["class"] });
  }
  var historyDates = (table2) => playedRows(table2).map(({ dateCell }) => ({ cell: dateCell, dateStr: dateText(dateCell) }));
  function readUpcoming(table2) {
    const out = [];
    const women = isWomenMatchup(table2);
    const txt = (row3, stat) => {
      const c = row3.querySelector(`[data-stat="${stat}"]`);
      return c ? c.textContent.trim() : "";
    };
    table2.querySelectorAll("tbody tr").forEach((row3) => {
      const { dateCell, scoreCell: scoreCell2, homeCell, awayCell } = cells(row3);
      if (!dateCell || !homeCell || !awayCell) return;
      const date = (dateCell.textContent.match(/\d{4}-\d{2}-\d{2}/) || [])[0];
      const home = homeCell.textContent.trim(), away = awayCell.textContent.trim();
      if (!date || !home || !away || scoreCell2 && /\d/.test(scoreCell2.textContent)) return;
      const vt = row3.querySelector(".venuetime[data-venue-epoch]");
      out.push({
        date,
        utc: kickOffOf(row3),
        localTime: vt ? vt.getAttribute("data-venue-time") || "" : "",
        home,
        away,
        homeNames: [home, fullNameOf(homeCell)].filter(Boolean),
        awayNames: [away, fullNameOf(awayCell)].filter(Boolean),
        homeSquad: squadIdOf(homeCell),
        awaySquad: squadIdOf(awayCell),
        comp: txt(row3, "comp"),
        compId: compIdOfHref(row3.querySelector(`[data-stat="comp"] ${COMP_LINK}`)?.getAttribute("href")),
        round: txt(row3, "round"),
        day: txt(row3, "dayofweek"),
        venue: txt(row3, "venue"),
        women
      });
    });
    return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }
  function nextGame(upcoming2, today) {
    return upcoming2.find((u) => u.date >= today) || upcoming2[upcoming2.length - 1] || null;
  }

  // src/adapters/fbref/team-page.js
  var KEEP = 10;
  var isChallenge = (html) => !html.includes("matchlogs_for") && /challenge-platform|cf-chl|Just a moment|rate limit/i.test(html);
  function readTeamGames(doc) {
    const table2 = doc.querySelector("table#matchlogs_for");
    if (!table2) return null;
    const games = [];
    let next = null;
    table2.querySelectorAll("tbody tr").forEach((row3) => {
      const txt = (stat) => cellText(row3.querySelector(`[data-stat="${stat}"]`));
      const date = (txt("date").match(/\d{4}-\d{2}-\d{2}/) || [])[0];
      if (!date) return;
      const utc = kickOffOf(row3);
      const result = txt("result").charAt(0);
      if (!result || !"WDL".includes(result)) {
        if (next === null) next = utc || Date.parse(date + "T12:00:00Z");
        return;
      }
      const oppCell = row3.querySelector('[data-stat="opponent"]');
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

  // src/match-browser/match-browser.js
  var CHANNEL = "fbref-tools-match-browser";
  var TAG = "#match-browser";
  var TAB_NAME = "fbref-match-browser";
  var matchBrowser = {
    isOn: () => read("matchBrowser").on,
    setOn: (on) => write("matchBrowser", { on: !!on })
  };
  function isAllowedTarget(href) {
    try {
      const u = new URL(href, FBREF);
      return u.origin === FBREF && MATCHUP_PAGES.test(u.pathname);
    } catch {
      return false;
    }
  }
  function withTag(href) {
    const u = new URL(href, FBREF);
    u.hash = TAG;
    return u.href;
  }
  function splitState(selfVisible, other) {
    if (!other) return "none";
    return selfVisible && other.visible ? "split" : "hidden";
  }

  // src/match-browser/session.js
  var STALE = 4e3;
  var OPENING = 8e3;
  var AWAY = 30 * MINUTE;
  var newSession = (on) => ({
    on,
    steps: on,
    dismissed: false,
    settled: false,
    wasSplit: false,
    tab: null,
    openedAt: 0,
    leftAt: 0,
    loadedAt: 0,
    notice: ""
  });
  var isPresent = (s, now) => !!s.tab && now - s.tab.at < STALE;
  var isAway = (s, now) => !isPresent(s, now) && s.leftAt > s.loadedAt && now - s.leftAt < AWAY;
  var splitOf = (s, now, onScreen2) => splitState(onScreen2, isPresent(s, now) ? s.tab : null);
  var isOpening = (s, now) => now - s.openedAt < OPENING;
  var answered = (s, { visible, w }, now) => ({ ...s, tab: { visible: !!visible, w, at: now } });
  var loaded = (s, now) => ({ ...s, loadedAt: now, tab: { ...s.tab || { visible: false }, at: now } });
  var left = (s, now) => ({ ...s, leftAt: now });
  var gone = (s) => ({ ...s, tab: null });
  var forgetStale = (s, now) => isPresent(s, now) ? s : gone(s);
  var opened = (s, now) => ({ ...s, openedAt: now, leftAt: 0 });
  var settle = (s) => ({ ...s, settled: true });
  var notify = (s, notice) => ({ ...s, notice });
  var linkSent = (s, split) => split !== "split" && !s.dismissed ? { ...s, steps: true } : s;
  var dismissSteps = (s) => ({ ...s, dismissed: true, steps: false });
  var askForSteps = (s) => ({ ...s, dismissed: false, steps: true });
  var turnOn = (s) => ({ ...askForSteps(s), on: true, settled: true });
  var turnOff = (s) => ({ ...s, on: false, settled: false, tab: null });
  function noteSplit(s, split) {
    if (split === "split") return { ...s, steps: false, wasSplit: true };
    return s.wasSplit ? { ...s, wasSplit: false, dismissed: false } : s;
  }
  function tabText(s, now) {
    if (s.notice) return s.notice;
    if (isAway(s, now)) return "second tab: away on another site (← Back to FBref returns it)";
    if (!isPresent(s, now)) return isOpening(s, now) ? "second tab: opening…" : "second tab: not found";
    return `second tab: ${s.tab.visible ? "visible" : "hidden"}${s.tab.w ? `, ${s.tab.w} px` : ""}`;
  }
  function viewOf(s, now, onScreen2) {
    if (!s.on) return null;
    const split = splitOf(s, now, onScreen2);
    const text3 = tabText(s, now);
    if (s.steps && split !== "split")
      return { mode: "prompt", split, text: text3, canOpen: split === "none" && (isAway(s, now) || !isOpening(s, now)) };
    return { mode: "chip", split, text: text3, canOpen: split === "none" };
  }

  // src/match-browser/ui/status-box.js
  var OFF = { title: "Turn the match browser off" };
  var steps = ({ text: text3, canOpen }, on) => [
    el("div", { class: "fd-mb-h" }, "⇆ Match browser: open Split View"),
    el(
      "div",
      {},
      "In the tab bar, hold Alt and click the “⇆ Match browser” tab (or right-click it → Open in Split View). This message goes away when the two sides are on screen."
    ),
    el("div", { class: "fd-mb-diag" }, text3),
    el(
      "div",
      { class: "fd-mb-btns" },
      canOpen ? button("Open the tab again", on.openTab, { class: "fd-mb-main" }) : null,
      button("Continue without split", on.dismiss),
      button("Turn off", on.off, OFF)
    )
  ];
  var line = ({ split, text: text3, canOpen }, on) => [
    el("span", { class: "fd-mb-h" }, `⇆ Match browser · ${split === "split" ? "split" : "not split"}`),
    el("span", { class: "fd-mb-diag" }, text3),
    canOpen ? button("Open tab", on.openTab) : null,
    split === "split" ? null : button("Steps", on.steps),
    button("✕", on.off, OFF)
  ];
  function createStatusBox(on) {
    let box2 = null;
    let drawn = "";
    return function show(view) {
      const next = view ? JSON.stringify(view) : "";
      if (next === drawn) return;
      drawn = next;
      if (!view) {
        box2.hidden = true;
        return;
      }
      if (!box2) {
        box2 = el("div", { id: "fd-mb" });
        document.body.appendChild(box2);
      }
      box2.hidden = false;
      box2.dataset.mode = view.mode;
      box2.replaceChildren(...(view.mode === "prompt" ? steps(view, on) : line(view, on)).filter(Boolean));
    };
  }

  // src/match-browser/ui/opener.js
  var BEAT = 1500;
  var ACK_WAIT = 700;
  var SETTLE = 800;
  var NOTICE = 5e3;
  var isDayUrl = (url) => typeof url === "string" && url.startsWith(`${FBREF}/`) && !!dateOfDayPath(url.slice(FBREF.length));
  var isPlainClick = (e) => !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
  var onScreen = () => document.visibilityState === "visible";
  var unmarkRow = () => document.querySelectorAll("tr.fd-mb-row").forEach((r) => r.classList.remove("fd-mb-row"));
  function markRow(href) {
    unmarkRow();
    const key = keyFromHref(href);
    const link = key && matchupLinks().find((a) => keyFromHref(a.getAttribute("href")) === key);
    link?.closest("tr")?.classList.add("fd-mb-row");
  }
  function openInTab(url) {
    try {
      GM_openInTab(withTag(url || location.origin + dayPath()), { active: false, insert: true });
    } catch (err) {
      console.warn("[FBref Tools] Could not open the match browser tab:", err);
    }
  }
  function createMatchBrowser() {
    let now = newSession(matchBrowser.isOn());
    let onState = () => {
    };
    const split = () => splitOf(now, Date.now(), onScreen());
    const show = createStatusBox({
      openTab: () => openTab(),
      dismiss: () => redraw2(dismissSteps(now)),
      steps: () => redraw2(askForSteps(now)),
      off: () => turn(false)
    });
    function redraw2(next) {
      now = next;
      show(viewOf(now, Date.now(), onScreen()));
    }
    function change(next) {
      now = next;
      const s = split();
      now = noteSplit(now, s);
      onState(s);
      if (now.settled) redraw2(now);
    }
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
    const send = (message) => channel && channel.postMessage({ from: "opener", ...message });
    let count2 = 0;
    const waiting = /* @__PURE__ */ new Map();
    const heard = {
      pong: (m) => change(answered(now, m, Date.now())),
      ack({ n: n2 }) {
        clearTimeout(waiting.get(n2));
        waiting.delete(n2);
      },
      // "OTHER FIXTURES" in the second tab: show that day here.
      day({ url }) {
        if (!isDayUrl(url)) return;
        send({ type: "dayack" });
        if (location.href.split("#")[0] !== url) location.assign(url);
      },
      away: () => change(left(now, Date.now())),
      loaded({ href }) {
        markRow(href);
        change(loaded(now, Date.now()));
      }
    };
    if (channel)
      channel.onmessage = (e) => {
        const m = e.data || {};
        if (m.from === "viewer" && Object.hasOwn(heard, m.type)) heard[m.type](m);
      };
    function openTab(url) {
      now = opened(now, Date.now());
      openInTab(url);
    }
    function onClick(e) {
      const link = isPlainClick(e) && matchupLinkAt(e.target);
      if (!link) return;
      e.preventDefault();
      if (isAway(now, Date.now())) sayAway();
      else sendLink(link.href);
      markRow(link.getAttribute("href"));
    }
    function sayAway() {
      change(notify(now, "The second tab is on another site: use ← Back to FBref there first."));
      setTimeout(() => change(notify(now, "")), NOTICE);
    }
    function sendLink(url) {
      const n2 = ++count2;
      const noAnswer = () => {
        waiting.delete(n2);
        now = gone(now);
        openTab(url);
        change(now);
      };
      send({ type: "go", url, n: n2 });
      waiting.set(n2, setTimeout(noAnswer, ACK_WAIT));
      change(linkSent(now, split()));
    }
    let beat = 0;
    function ping() {
      send({ type: "ping", n: ++count2 });
      change(forgetStale(now, Date.now()));
    }
    function startBeat() {
      if (beat) return;
      document.addEventListener("click", onClick, false);
      beat = setInterval(ping, BEAT);
      setTimeout(() => change(settle(now)), SETTLE);
      ping();
    }
    function stopBeat() {
      clearInterval(beat);
      beat = 0;
      document.removeEventListener("click", onClick, false);
      for (const timer of waiting.values()) clearTimeout(timer);
      waiting.clear();
    }
    const makeRoom = () => document.body.classList.toggle("fd-mb-compact", now.on);
    function turn(on) {
      matchBrowser.setOn(on);
      if (on) {
        const found = isPresent(now, Date.now());
        now = turnOn(now);
        makeRoom();
        if (!found) openTab();
        startBeat();
        change(now);
      } else {
        send({ type: "close" });
        stopBeat();
        unmarkRow();
        redraw2(turnOff(now));
        makeRoom();
        change(now);
      }
    }
    return {
      isOn: () => now.on,
      toggle: () => turn(!now.on),
      // the page just opened: carry on if it was left on
      start() {
        makeRoom();
        if (now.on) startBeat();
      },
      // for the panel button
      onState: (fn) => {
        onState = fn;
      },
      state: split
    };
  }

  // src/match-browser/ui/styles.js
  var MATCH_BROWSER_CSS = `
    #fd-saved-list-panel .fd-panel-header button.fd-mb-on { background: ${COLOR.gold}; color: ${COLOR.green}; border-radius: 4px; }
    tr.fd-mb-row td, tr.fd-mb-row th { box-shadow: inset 0 -2px 0 #1565c0; background-color: #e3f0ff !important; }
    /* Room for the split: the columns that matter least while games are opened beside the table. */
    ${SPARE_COLUMNS.map((column2) => `body.fd-mb-compact table ${column2}`).join(", ")} { display: none !important; }
    #fd-mb { position: fixed; left: 20px; bottom: 20px; z-index: ${LAYER.matchBrowser}; font: 13px sans-serif; color: ${COLOR.green};
        background: #fff; border: 2px solid ${COLOR.green}; border-radius: 8px; box-shadow: 0 6px 14px rgba(0,0,0,.25);
        max-width: 340px; padding: 10px 12px; }
    #fd-mb .fd-mb-h { font-weight: bold; margin-bottom: 4px; }
    #fd-mb .fd-mb-diag { color: ${COLOR.quiet}; font-size: 11px; margin-top: 4px; }
    #fd-mb .fd-mb-btns { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
    #fd-mb button { cursor: pointer; border: 1px solid ${COLOR.green}; background: #fff; color: ${COLOR.green}; border-radius: 4px; padding: 3px 8px; font-size: 12px; }
    #fd-mb button.fd-mb-main { background: ${COLOR.green}; color: #fff; }
    #fd-mb[data-mode="chip"] { padding: 5px 10px; border-radius: 16px; display: flex; gap: 8px; align-items: center; }
    #fd-mb[data-mode="chip"] .fd-mb-h { margin: 0; }
    #fd-mb[data-mode="chip"] .fd-mb-diag { margin: 0; }
    #fd-mb[hidden] { display: none !important; }
`;
  var SECOND_TAB_CSS = `
    #fd-mb-placeholder { position: fixed; inset: 0; z-index: ${LAYER.wholePage}; background: ${COLOR.greenTint}; display: flex; align-items: center;
        justify-content: center; font: 16px sans-serif; color: ${COLOR.green}; text-align: center; padding: 2em; }
`;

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
    return location.hash === TAG && DAILY_PAGES.test(location.pathname);
  }
  function showPlaceholder() {
    document.title = "⇆ Match browser";
    addStyles("fd-mb-tab-css", SECOND_TAB_CSS);
    const box2 = document.createElement("div");
    box2.id = "fd-mb-placeholder";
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
    const send = (m) => ch.postMessage({ from: "viewer", ...m });
    let loading2 = false;
    window.addEventListener("pagehide", () => {
      if (!loading2) send({ type: "away" });
    });
    ch.onmessage = (e) => {
      const m = e.data || {};
      if (m.from !== "opener") return;
      if (m.type === "ping") {
        send({
          type: "pong",
          n: m.n,
          visible: document.visibilityState === "visible",
          w: window.innerWidth,
          ow: window.outerWidth,
          href: location.href
        });
      } else if (m.type === "go" && isAllowedTarget(m.url)) {
        send({ type: "ack", n: m.n });
        loading2 = true;
        location.assign(withTag(m.url));
      } else if (m.type === "close") {
        window.close();
      }
    };
    if (isPlaceholder()) showPlaceholder();
    send({ type: "loaded", href: location.href });
    return true;
  }

  // src/domain/watchlist/watchlist-store.js
  function loadWatchlist() {
    const seen = /* @__PURE__ */ new Set();
    return read("watchlist").filter((m) => !seen.has(m.id) && seen.add(m.id));
  }
  function saveWatchlist(list2) {
    write("watchlist", list2);
  }

  // src/domain/hidden-names/styles.js
  var CODE = "font: 600 13px ui-monospace, Consolas, monospace; letter-spacing: .06em;";
  var HIDDEN_NAMES_CSS = `
    [data-fd-code] { font-size: 0 !important; }
    [data-fd-code] > * { display: none !important; }
    [data-fd-code]::before { content: attr(data-fd-code); ${CODE} color: ${COLOR.text}; }
    .fd-cover { font-size: 0 !important; }
    .fd-cover::before { content: attr(data-fd-shown); font-size: var(--fd-size); line-height: var(--fd-line); }
    .fd-hidden-note { font-size: 0 !important; }
    .fd-match-title.fd-code { ${CODE} }
    .fd-eye { cursor: pointer; background: transparent; border: none; margin: 0 0 0 4px; padding: 0 4px; font-size: 15px; line-height: 1;
        vertical-align: middle; opacity: .45; }
    .fd-eye::before { content: '👁'; }
    .fd-eye:hover, .fd-eye.fd-eye-open { opacity: 1; }
`;

  // src/domain/hidden-names/cover.js
  var SHOWN = "data-fd-shown";
  var COVER = "fd-cover";
  var LEAVE = "script, style, noscript, textarea, select";
  var HINTS = ["title", "aria-label"];
  function createCover({ swap, silent, mute, muted }) {
    const hints = /* @__PURE__ */ new Map();
    let observer = null;
    function texts() {
      const walker = document.createTreeWalker(document.body, window.NodeFilter.SHOW_TEXT);
      const found = [];
      while (walker.nextNode()) {
        const node = (
          /** @type {Text} */
          walker.currentNode
        );
        if (node.data.trim() && !node.parentElement.closest(LEAVE)) found.push(node);
      }
      return found;
    }
    function coverText(node) {
      const around = node.parentElement;
      const shown3 = around.closest(mute) ? muted : swap(node.data);
      const covered = around.classList.contains(COVER);
      if (shown3 === node.data) {
        if (covered) uncover(around);
        return;
      }
      if (covered) {
        around.setAttribute(SHOWN, shown3);
        return;
      }
      const { fontSize, lineHeight } = getComputedStyle(around);
      const cover = document.createElement("span");
      cover.className = COVER;
      cover.setAttribute(SHOWN, shown3);
      cover.style.setProperty("--fd-size", fontSize);
      cover.style.setProperty("--fd-line", lineHeight);
      node.replaceWith(cover);
      cover.append(node);
    }
    const uncover = (cover) => cover.replaceWith(...cover.childNodes);
    function coverHints() {
      for (const e of document.body.querySelectorAll("[title], [aria-label]"))
        for (const name of HINTS) {
          const text3 = e.getAttribute(name);
          const shown3 = e.matches(silent) ? "" : swap(text3 || "");
          if (!text3 || shown3 === text3) continue;
          hints.set(e, { ...hints.get(e), [name]: { was: text3, shown: shown3 } });
          e.setAttribute(name, shown3);
        }
    }
    function coverAll() {
      texts().forEach(coverText);
      coverHints();
      observer.takeRecords();
    }
    function start() {
      if (observer) return;
      observer = new MutationObserver(coverAll);
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: HINTS });
      coverAll();
    }
    function stop() {
      if (!observer) return;
      observer.disconnect();
      observer = null;
      document.querySelectorAll(`.${COVER}`).forEach(uncover);
      for (const [e, all] of hints)
        for (const [name, { was, shown: shown3 }] of Object.entries(all)) if (e.getAttribute(name) === shown3) e.setAttribute(name, was);
      hints.clear();
    }
    return { start, stop };
  }

  // src/domain/hidden-names/eye.js
  function eyeButton(hidden, onToggle) {
    const title = hidden ? "Show the team names of this match" : "Hide the team names of this match";
    const click = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onToggle();
    };
    return button("", click, { class: `fd-eye${hidden ? "" : " fd-eye-open"}`, title, "aria-label": title });
  }

  // src/domain/hidden-names/code.js
  var SIGNS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var LENGTH = 4;
  function numberOf(text3) {
    let n2 = 2166136261;
    for (const sign of text3) n2 = Math.imul(n2 ^ sign.codePointAt(0), 16777619);
    n2 = Math.imul(n2 ^ n2 >>> 15, 739982445);
    n2 = Math.imul(n2 ^ n2 >>> 12, 695872825);
    return (n2 ^ n2 >>> 15) >>> 0;
  }
  function codeOf(name, date, secret) {
    const n2 = numberOf(`${secret}|${date}|${name}`);
    return Array.from({ length: LENGTH }, (_, i) => SIGNS[(n2 >>> 5 * i) % SIGNS.length]).join("");
  }

  // src/domain/hidden-names/hidden-names-store.js
  var hidingSettings = () => read("hiddenNames");
  var saveHidingSettings = (settings3) => write("hiddenNames", { ...hidingSettings(), ...settings3 });
  var isRevealed = (id) => id in read("revealedNames");
  function saveRevealed(id, revealed) {
    const all = { ...read("revealedNames") };
    if (revealed) all[id] = Date.now();
    else delete all[id];
    write("revealedNames", all);
  }

  // src/domain/hidden-names/hidden-names.js
  var isHiding = () => hidingSettings().on;
  var isHidden = (id) => isHiding() && !isRevealed(id);
  var toggleNames = (id) => saveRevealed(id, isHidden(id));
  function switchHiding(on) {
    const secret = hidingSettings().secret || crypto.randomUUID();
    saveHidingSettings({ on, secret });
  }
  function shownNames({ id, date, home, away, notes = "" }) {
    if (!isHidden(id)) return { hidden: false, home, away, notes };
    const { secret } = hidingSettings();
    const [homeCode, awayCode] = [home, away].map((name) => codeOf(name, date, secret));
    return { hidden: true, home: homeCode, away: awayCode, notes: notes.replaceAll(home, homeCode).replaceAll(away, awayCode) };
  }

  // src/domain/hidden-names/rows.js
  var MARK = "data-fd-code";
  function createHiddenRows({ infoOf: infoOf2, onToggle }) {
    function mark(row3, info) {
      const { hidden, home, away, notes } = shownNames({ id: info.id, ...info.record });
      const cells3 = nameCells(row3);
      const codes = [
        [cells3.home, home],
        [cells3.away, away],
        [cells3.venue, "–"]
      ];
      for (const [cell, code] of codes) {
        if (!cell) continue;
        if (hidden) cell.setAttribute(MARK, code);
        else cell.removeAttribute(MARK);
      }
      cells3.star.classList.toggle("fd-hidden-note", hidden && notes !== info.record.notes);
      const eye = row3.querySelector(".fd-eye");
      if (eye) eye.remove();
      if (!isHiding()) return;
      const toggle = () => {
        toggleNames(info.id);
        onToggle();
      };
      cells3.star.append(eyeButton(hidden, toggle));
    }
    function render() {
      for (const table2 of scheduleTables())
        for (const row3 of table2.querySelectorAll("tbody tr")) {
          const info = infoOf2(row3);
          if (info) mark(row3, info);
        }
    }
    return { render };
  }

  // src/domain/hidden-names/settings-section.js
  function hiddenNamesSection({ apply }) {
    const change = (e) => {
      switchHiding(e.target.checked);
      apply();
    };
    return [
      el("h4", {}, "Team names"),
      el("label", {}, el("input", { type: "checkbox", class: "fd-hide-names", checked: isHiding(), on: { change } }), "Hide team names"),
      el(
        "p",
        { class: "fd-hint" },
        "Codes in place of the names, new ones every day, so you judge a match before you know who plays. The eye beside a match shows its names."
      )
    ];
  }

  // src/domain/hidden-names/swap.js
  var escaped = (text3) => text3.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  function swapper(pairs) {
    const known2 = new Map(pairs.filter(([text3]) => text3 && text3.length > 1));
    if (!known2.size) return (text3) => text3;
    const any = [...known2.keys()].sort((a, b) => b.length - a.length).map(escaped).join("|");
    const words2 = new RegExp(`(?<![\\p{L}\\p{N}])(?:${any})(?![\\p{L}\\p{N}])`, "gu");
    return (text3) => text3.replace(words2, (found) => known2.get(found));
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

  // src/domain/odds/odds-settings.js
  var BOOKS = ["1xbet", "marathonbet"];
  var BOOK_NAMES = { "1xbet": "1xBet", marathonbet: "Marathonbet" };
  var bookOrder = () => {
    const def = settings2().book;
    return [def, ...BOOKS.filter((b) => b !== def)];
  };
  var settings2 = () => read("oddsSettings");
  function saveSettings(patch) {
    const next = { ...settings2(), ...patch };
    write("oddsSettings", next);
    return next;
  }
  var leagues = () => LEAGUES.slice().sort((a, b) => a.name.localeCompare(b.name));
  var hasKey = (l) => !!l && !!(l.provider === "oddspapi" ? settings2().oddspapiKey : settings2().apiKey);
  var leagueForComp2 = (compId) => {
    const l = leagueForComp(compId);
    return hasKey(l) ? l : null;
  };
  var isTicked = (key) => !settings2().disabled.includes(key);
  var isException = (key) => {
    const l = leagueByKey(key);
    return !isTicked(key) || !!(l && l.women && !settings2().includeWomen);
  };
  function setEnabled(key, on) {
    const off = new Set(settings2().disabled);
    if (on) off.delete(key);
    else off.add(key);
    saveSettings({ disabled: [...off] });
  }
  var clearExceptions = () => saveSettings({ disabled: [] });
  var exceptAll = () => saveSettings({ disabled: LEAGUES.map((l) => l.key) });

  // src/domain/odds/kept-odds.js
  function dayWindow(date) {
    const midnight = Date.parse(`${date}T00:00:00Z`);
    const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");
    return { from: iso(midnight - 4 * HOUR), to: iso(midnight + DAY2 + 8 * HOUR) };
  }
  var inWindow = (ev, { from, to }) => ev.start >= from && ev.start <= to;
  var keptOdds = () => read("keptOdds");
  var league = (key) => keptOdds()[key] || null;
  function isHeld(key, date) {
    const lg = league(key);
    if (!lg) return false;
    const win = dayWindow(date);
    return lg.dates.includes(date) || lg.events.some((e) => inWindow(e, win));
  }
  function oddsFor(date) {
    const all = keptOdds();
    const win = dayWindow(date);
    const out = {};
    for (const [key, lg] of Object.entries(all)) {
      const events = lg.events.filter((e) => inWindow(e, win));
      if (events.length || lg.dates.includes(date)) out[key] = { at: lg.at, events };
    }
    return Object.keys(out).length ? out : null;
  }
  function keepLeague(key, { at, events }, date) {
    const kept = keptOdds();
    const old = kept[key] || { events: [], dates: [] };
    kept[key] = { at, events: mergeEvents(old.events, events), dates: [.../* @__PURE__ */ new Set([...old.dates, date])] };
    write("keptOdds", kept);
  }
  function addKeptOdds(leagues3) {
    const kept = keptOdds();
    for (const [key, theirs] of Object.entries(leagues3)) {
      const ours = kept[key];
      if (!ours) {
        kept[key] = theirs;
        continue;
      }
      const [newer, older] = ours.at >= theirs.at ? [ours, theirs] : [theirs, ours];
      const known2 = new Set(newer.events.map((e) => e.id));
      kept[key] = {
        at: newer.at,
        events: [...newer.events, ...older.events.filter((e) => !known2.has(e.id))],
        dates: [.../* @__PURE__ */ new Set([...newer.dates, ...older.dates])]
      };
    }
    write("keptOdds", kept);
  }
  function mergeEvents(old, fresh2, now = Date.now()) {
    const started = (e) => e.start && Date.parse(e.start) <= now;
    const keep2 = old.filter(started);
    const ids = new Set(keep2.map((e) => e.id));
    return [...keep2, ...fresh2.filter((e) => !ids.has(e.id) && !(started(e) && keep2.some((k) => k.home === e.home && k.away === e.away)))];
  }

  // src/domain/odds/find-odds.js
  var fixtureOf = ({ homeNames, awayNames, utc, women }) => ({ utc, women, home: withAliases(homeNames), away: withAliases(awayNames) });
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
    if (dc && swapped) dc = { homeDraw: dc.drawAway, homeAway: dc.homeAway, drawAway: dc.homeDraw };
    return { league: lgInfo ? lgInfo.name : leagueKey, leagueKey, source: ev.source, h2h, dc, at };
  }
  function onDay(date, leagueKey, game) {
    const day2 = oddsFor(date);
    const lg = day2 && day2[leagueKey];
    if (!lg) return null;
    const hit = findSameMatch(fixtureOf(game), candidatesOf(lg.events, leagueKey), { anyTime: true, oneTeam: true });
    return hit && { ev: hit.candidate.ev, swapped: hit.swapped, leagueKey, at: lg.at };
  }
  function anywhere(game) {
    const date = game.date || (game.utc ? new Date(game.utc).toISOString().slice(0, 10) : null);
    if (!date) return null;
    const own = leagueForComp(game.compId);
    const asOnMatchesPage = own && onDay(date, own.key, game);
    if (asOnMatchesPage) return asOnMatchesPage;
    const kept = keptOdds();
    const fixture = fixtureOf(game);
    const inOwn = own && game.utc ? candidatesOf((kept[own.key] || {}).events, own.key) : [];
    const hit = findSameMatch(fixture, inOwn, { oneTeam: true }) || onlyMatch(fixture, date);
    if (!hit) return null;
    const { ev, leagueKey } = hit.candidate;
    return { ev, swapped: hit.swapped, leagueKey, at: kept[leagueKey].at };
  }
  function onlyMatch(fixture, date) {
    const thatDay = Object.entries(oddsFor(date) || {}).flatMap(([key, lg]) => candidatesOf(lg.events, key));
    const find = (candidates) => findSameMatch(fixture, candidates, { anyTime: true });
    const hit = find(thatDay);
    return hit && !find(thatDay.filter((c) => c !== hit.candidate)) ? hit : null;
  }
  var shown = (found) => found && oddsOf(found.ev, found.swapped, found.leagueKey, found.at);
  var matchFixture = (date, leagueKey, game) => shown(onDay(date, leagueKey, game));
  var findKept = (game) => shown(anywhere(game));
  function keptKickOff(game) {
    const found = anywhere(game);
    const utc = found && Date.parse(found.ev.start);
    return utc ? { utc, at: found.at } : null;
  }

  // src/infrastructure/http/http.js
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function parseHeaders(raw) {
    const out = {};
    String(raw || "").split(/\r?\n/).forEach((line2) => {
      const i = line2.indexOf(":");
      if (i > 0) out[line2.slice(0, i).trim().toLowerCase()] = line2.slice(i + 1).trim();
    });
    return out;
  }
  function request(url, { headers = {}, timeout = 2e4 } = {}) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        url,
        headers,
        timeout,
        onload: (r) => resolve({
          status: r.status,
          ok: r.status >= 200 && r.status < 300,
          headers: parseHeaders(r.responseHeaders),
          text: r.responseText || ""
        }),
        onerror: () => reject(new Error("Network error")),
        ontimeout: () => reject(new Error("Request timed out"))
      });
    });
  }
  function parseJSON(text3) {
    try {
      return JSON.parse(text3);
    } catch (err) {
      throw new Error("Unreadable response", { cause: err });
    }
  }
  var lastAt = /* @__PURE__ */ new Map();
  var queues = /* @__PURE__ */ new Map();
  function queued(url, { headers = {}, gapMs = 0, timeout = 2e4 } = {}) {
    const host = new URL(url).host;
    const run = async () => {
      const wait = (lastAt.get(host) || 0) + gapMs - Date.now();
      if (wait > 0) await sleep(wait);
      lastAt.set(host, Date.now());
      const answer = await request(url, { headers, timeout });
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
      return answer.text;
    };
    const p = (queues.get(host) || Promise.resolve()).then(run, run);
    queues.set(
      host,
      p.catch(() => {
      })
    );
    return p;
  }
  var getJSON = (url, opts = {}) => queued(url, { ...opts, headers: { Accept: "application/json", ...opts.headers } }).then(parseJSON);
  var getText = (url, opts = {}) => queued(url, { ...opts, headers: { Accept: "text/html", ...opts.headers } });

  // src/infrastructure/http/in-turn.js
  var HANDOVER = 500;
  function inTurn(name, fn) {
    const locks = typeof navigator !== "undefined" && navigator.locks;
    if (!locks) return Promise.resolve().then(fn);
    return new Promise((resolve, reject) => {
      const hold = async () => {
        await Promise.resolve().then(fn).then(resolve, reject);
        await sleep(HANDOVER);
      };
      locks.request(name, hold).catch(reject);
    });
  }

  // src/domain/odds/odds-summary.js
  var round2 = (x) => Math.round(x * 100) / 100;
  var dutch = (a, b) => 1 / (1 / a + 1 / b);
  function readGames(games, toStored) {
    return games.flatMap((game) => {
      try {
        return [toStored(game)];
      } catch (err) {
        console.warn("[FBref Tools] A game in the odds answer could not be read:", err, game);
        return [];
      }
    });
  }
  function bookPrices(e, b) {
    const m = (b.markets || []).find((x) => x.key === "h2h");
    const price = (name) => {
      const o = m && (m.outcomes || []).find((x) => x.name === name);
      return o && o.price > 1 ? o.price : null;
    };
    const h = price(e.home_team), d = price("Draw"), a = price(e.away_team);
    return h && d && a ? { h, d, a } : null;
  }
  function priced(game, { h, d, a }, source) {
    return {
      ...game,
      source,
      h2h: { home: round2(h), draw: round2(d), away: round2(a) },
      dc: { homeDraw: round2(dutch(h, d)), homeAway: round2(dutch(h, a)), drawAway: round2(dutch(d, a)) }
    };
  }
  function summarize(e, order, names = {}) {
    const base = { id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time };
    for (const key of order) {
      const b = (e.bookmakers || []).find((x) => x.key === key);
      const p = b && bookPrices(e, b);
      if (p) return priced(base, p, names[key] || b.title);
    }
    return base;
  }

  // src/domain/odds/odds-error.js
  var OddsError = class extends Error {
    /** @param {'no key'|'refused'|'failed'} kind  refused: the key is not accepted or its credits are used up */
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  };
  var STATUSES = [401, 429];
  var CODES = /^(INVALID_KEY|OUT_OF_USAGE|REQUEST_LIMIT_EXCEEDED)/;
  var kindOf = (status, code) => STATUSES.includes(status) || CODES.test(code || "") ? "refused" : "failed";
  var stopsBuying = (err) => err instanceof OddsError && err.kind !== "failed";

  // src/domain/odds/the-odds-api.js
  var API = "https://api.the-odds-api.com";
  var GAP = 250;
  var BOOK_KEYS = { "1xbet": "onexbet", marathonbet: "marathonbet" };
  var NAMES = Object.fromEntries(BOOKS.map((b) => [BOOK_KEYS[b], BOOK_NAMES[b]]));
  var credits = () => read("oddsCredits");
  function keepCredits(headers) {
    if (headers["x-requests-remaining"] === void 0) return;
    write("oddsCredits", {
      remaining: Number(headers["x-requests-remaining"]),
      used: Number(headers["x-requests-used"]),
      at: Date.now()
    });
  }
  function reasonOf(text3) {
    try {
      return JSON.parse(text3) || {};
    } catch (err) {
      return {};
    }
  }
  async function ask(path, params = {}) {
    const key = settings2().apiKey;
    if (!key) throw new OddsError("no key", "No API key set");
    const answer = await request(`${API}${path}?${new URLSearchParams(params)}`, {
      headers: { "x-api-key": key, Accept: "application/json" }
    });
    keepCredits(answer.headers);
    if (answer.ok) return answer;
    const { message, error_code: code } = reasonOf(answer.text);
    throw new OddsError(kindOf(answer.status, code), `HTTP ${answer.status}${message ? ` — ${message}` : ""}`);
  }
  async function checkTheOddsApi() {
    const { headers } = await ask("/v4/sports");
    if (headers["x-requests-remaining"] === void 0) throw new Error("No credit count in the answer");
  }
  async function buyFromTheOddsApi(keys, { onStep, save, onError }) {
    const books = bookOrder().map((b) => BOOK_KEYS[b]);
    for (const key of keys) {
      const { name } = leagueByKey(key) || { name: key };
      onStep(name);
      try {
        const answer = await ask(`/v4/sports/${key}/odds`, {
          bookmakers: books.join(","),
          markets: "h2h",
          // 1X2 only: double chance is worked out from it
          oddsFormat: "decimal",
          dateFormat: "iso"
        });
        const events = parseJSON(answer.text);
        if (!Array.isArray(events)) throw new Error("Unreadable response");
        save(key, { at: Date.now(), events: readGames(events, (e) => summarize(e, books, NAMES)).filter((e) => e.h2h) });
      } catch (err) {
        onError(`${name}: ${err.message}`);
        if (stopsBuying(err)) break;
      }
      await sleep(GAP);
    }
  }

  // src/domain/odds/oddspapi.js
  var API2 = "https://api.oddspapi.io";
  var BATCH = 5;
  var GAP2 = 1100;
  var requestsFor = (leagueCount) => Math.ceil(leagueCount / BATCH);
  var opCredits = () => read("oddspapiCredits");
  async function get(path, params = {}) {
    const key = settings2().oddspapiKey;
    if (!key) throw new OddsError("no key", "No OddsPapi key set");
    const answer = await request(`${API2}${path}?${new URLSearchParams({ ...params, apiKey: key })}`, {
      headers: { Accept: "application/json" },
      timeout: 3e4
    });
    let body = null;
    try {
      body = JSON.parse(answer.text);
    } catch (err) {
    }
    if (answer.ok && body) return body;
    const e = body && body.error;
    const why = e ? ` — ${e.code || ""}${e.message ? ` ${e.message}` : ""}` : "";
    throw new OddsError(kindOf(answer.status, e && e.code), `HTTP ${answer.status}${why}`);
  }
  async function checkOddspapi() {
    const a = await get("/v4/account") || {};
    const subs = Array.isArray(a.subscriptions) ? a.subscriptions : [];
    const sub = subs.find((x) => x && x.subscription_id === a.current_subscription_id) || subs[0] || a;
    const limit = Number(sub.request_limit);
    const used = Number(sub.request_count);
    if (!Number.isFinite(limit) || !Number.isFinite(used)) throw new Error("No request counts in the account answer");
    const books = sub.bookmakers && typeof sub.bookmakers === "object" ? Object.keys(sub.bookmakers) : [];
    write("oddspapiCredits", { limit, used, at: Date.now(), books });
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
    const base = { id: fx.fixtureId, home: fx.participant1Name || "", away: fx.participant2Name || "", start };
    return h && d && a ? priced(base, { h, d, a }, BOOK_NAMES[slug] || slug) : base;
  }
  async function upcoming(leagues3, book) {
    const fixtures = await get("/v4/odds-by-tournaments", {
      tournamentIds: leagues3.map((l) => l.tid).join(","),
      bookmaker: book,
      verbosity: 3
    });
    const list2 = Array.isArray(fixtures) ? fixtures : Object.values(fixtures || {});
    return list2.filter((f) => f && (f.statusId === 0 || f.statusId === void 0));
  }
  async function buyBatch(batch, { save, onError }) {
    const [book, fallback] = bookOrder();
    const saveLeague = (l, events) => save(l.key, { at: Date.now(), events: events.filter((e) => e.h2h) });
    const list2 = await upcoming(batch, book);
    const gaps = [];
    for (const l of batch) {
      const events = readGames(
        list2.filter((f) => Number(f.tournamentId) === l.tid),
        (f) => summarizeOp(f, book)
      );
      if (events.some((e) => !e.h2h)) gaps.push({ l, events });
      else saveLeague(l, events);
    }
    if (!gaps.length) return;
    await sleep(GAP2);
    const byId = /* @__PURE__ */ new Map();
    try {
      const more = await upcoming(
        gaps.map((g) => g.l),
        fallback
      );
      readGames(more, (f) => summarizeOp(f, fallback)).forEach((e) => byId.set(String(e.id), e));
    } catch (err) {
      onError(`OddsPapi fallback ${fallback}: ${err.message}`);
    }
    for (const { l, events } of gaps) {
      const filled = events.map((e) => e.h2h ? e : byId.get(String(e.id)) || e);
      saveLeague(l, filled);
    }
  }
  async function buyFromOddspapi(keys, { onStep, save, onError }) {
    if (!keys.length) return;
    for (let i = 0; i < keys.length; i += BATCH) {
      const batch = keys.slice(i, i + BATCH).map(leagueByKey).filter(Boolean);
      const names = batch.map((l) => l.name).join(", ");
      onStep(names);
      try {
        await buyBatch(batch, { save, onError });
      } catch (err) {
        onError(`OddsPapi (${names}): ${err.message}`);
        if (stopsBuying(err)) break;
      }
      if (i + BATCH < keys.length) await sleep(GAP2);
    }
    await checkOddspapi().catch((err) => console.warn("[FBref Tools] OddsPapi requests left:", err));
  }

  // src/domain/odds/buy-odds.js
  var isOp = (key) => (leagueByKey(key) || {}).provider === "oddspapi";
  var byProvider = (keys) => ({ op: keys.filter(isOp), toa: keys.filter((k) => !isOp(k)) });
  function costOf(keys) {
    const { op, toa } = byProvider(keys);
    return { credits: toa.length, requests: requestsFor(op.length) };
  }
  function costText({ credits: cr, requests: rq }) {
    return rq ? cr ? `${cr} cr + ${rq} req` : `${rq} req` : `${cr} cr`;
  }
  var boughtSince = (key, time) => {
    const lg = league(key);
    return !!lg && lg.at > time;
  };
  async function fetchOdds(date, keys, { force = false, onProgress = () => {
  } } = {}) {
    if (!settings2().enabled) throw new Error("Odds are switched off in ⚙️ settings");
    const asked = Date.now();
    const needed = (key) => !boughtSince(key, asked) && (force || !isHeld(key, date));
    return inTurn("fbref-tools:odds", () => buy(date, keys, needed, onProgress));
  }
  async function buy(date, keys, needed, onProgress) {
    const wanted = [...new Set(keys)].filter((key) => needed(key));
    const { op, toa } = byProvider(wanted);
    const steps2 = requestsFor(op.length) + toa.length;
    let step = 0;
    let fetched = 0;
    const errors = [];
    const report = {
      onStep: (name) => onProgress(++step, steps2, name),
      onError: (message) => errors.push(message),
      save: (key, bought) => {
        keepLeague(key, bought, date);
        fetched++;
      }
    };
    await buyFromOddspapi(op, report);
    await buyFromTheOddsApi(toa, report);
    return { fetched, skipped: keys.length - wanted.length, errors };
  }

  // src/domain/odds/odds.js
  var Odds = {
    // settings and leagues
    settings: settings2,
    saveSettings,
    BOOK_NAMES,
    bookOrder,
    leagues,
    leagueByKey,
    leagueForComp: leagueForComp2,
    hasKey,
    isTicked,
    isException,
    setEnabled,
    clearExceptions,
    exceptAll,
    // kept odds
    isHeld,
    league,
    matchFixture,
    findKept,
    // buying
    costOf,
    costText,
    fetchOdds,
    credits,
    checkTheOddsApi,
    opCredits,
    checkOddspapi
  };

  // src/domain/odds/selected-odds.js
  var selectedOdds = () => read("selectedOdds");
  function toggleSelectedOdd(id, label) {
    const p = selectedOdds();
    if (p[id] === label) delete p[id];
    else p[id] = label;
    write("selectedOdds", p);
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
  var fmt = (price) => price ? price.toFixed(2) : "–";
  function oddsTitle(o) {
    const lines = [`${o.source} · ${o.league}`];
    if (o.dc) lines.push("Double chance = splitting a stake across both results at these 1X2 prices");
    if (o.at) lines.push("Fetched " + localStamp(o.at));
    return lines.join("\n");
  }
  function oddsBoxes(o, picked, onPick) {
    const box2 = (k, v, dc) => {
      const has = !!v;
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
  var warned = false;
  function oddsForInfo(info) {
    if (!info || !info.leagueKey || !Odds.settings().enabled || Odds.isException(info.leagueKey)) return null;
    try {
      return Odds.matchFixture(info.record.date, info.leagueKey, info);
    } catch (err) {
      if (!warned) console.warn("[FBref Tools] Could not look up kept odds:", err);
      warned = true;
      return null;
    }
  }

  // src/domain/odds/odds-ui/columns.js
  var COLUMNS = OUTCOMES.map(({ label, tip }, i) => ({ label, tip: tip + (i >= 3 ? " — calculated from the 1X2 prices" : "") }));
  function createOddsColumns({ infoOf: infoOf2, onPick }) {
    function place(row3, heading2) {
      const onNew = (cell, { label }) => {
        if (cell.tagName !== "TD") return;
        cell.addEventListener("click", () => {
          const info = infoOf2(row3);
          if (info && cell.getAttribute("data-v")) onPick(info, label);
        });
      };
      return extraCells(row3, { cls: "fd-odds-col", columns: COLUMNS, heading: heading2, onNew });
    }
    function render() {
      const on = Odds.settings().enabled;
      const pk = selectedOdds();
      scheduleTables().forEach((t) => {
        const compId = compIdOf(t);
        const lg = compId && Odds.leagueForComp(compId);
        if (!on || !lg || Odds.isException(lg.key)) {
          t.querySelectorAll(".fd-odds-col").forEach((c) => c.remove());
          return;
        }
        t.querySelectorAll("thead tr").forEach((tr) => place(tr, true));
        t.querySelectorAll("tbody tr").forEach((tr) => {
          const cells3 = place(tr, false);
          const info = infoOf2(tr);
          const odds = info ? oddsForInfo(info) : null;
          cells3.forEach((c, i) => {
            const v = odds ? OUTCOMES[i].get(odds) : null;
            const has = !!v;
            c.setAttribute("data-v", has ? v.toFixed(2) : "");
            c.classList.toggle("fd-pickable", !!info && has);
            c.classList.toggle("fd-picked", !!info && has && pk[info.id] === OUTCOMES[i].label);
            c.title = !info ? "" : has ? `${OUTCOMES[i].label} · ${odds.source} · click to select` : odds ? "No price" : 'No odds yet — use "Fetch odds" in the 📋 watchlist';
          });
        });
      });
    }
    return { render };
  }

  // src/domain/odds/odds-ui/enable-dialog.js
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
      const yes = button("Enable", () => done(true), { class: "fd-enable-yes" });
      const box2 = el(
        "div",
        {
          class: "fd-enable-dialog",
          role: "dialog",
          "aria-modal": "true"
        },
        el("h3", {}, `Enable ${league2.name}?`, league2.women ? womenBadge() : null),
        el("p", {}, `${league2.name} is one of your exceptions, so its odds aren't fetched or shown.`),
        el("p", {}, what),
        womenOff ? el("p", {}, "This also turns on Include women's competitions.") : null,
        el("p", { class: "fd-enable-note" }, "The game stays in your watchlist either way."),
        el(
          "div",
          { class: "fd-enable-buttons" },
          button("Not now", () => done(false), { class: "fd-enable-no" }),
          yes
        )
      );
      const overlay = el(
        "div",
        {
          class: "fd-enable-overlay",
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
  function renderHeadingRefresh({ pageDate, refresh, buy: buy2, busy, past }) {
    const s = Odds.settings();
    scheduleTables().forEach((table2) => {
      const h2 = headingOf(table2);
      if (!h2) return;
      const old = h2.querySelector(".fd-league-refresh, .fd-league-buy");
      const league2 = Odds.leagueForComp(compIdOf(table2));
      const usable = league2 && s.enabled && Odds.hasKey(league2) && !past && !Odds.isException(league2.key);
      const kept = usable && Odds.isHeld(league2.key, pageDate) ? Odds.league(league2.key) : null;
      const cost = Odds.costText(Odds.costOf([league2 ? league2.key : ""]));
      let btn = null;
      if (kept) btn = refreshButton(league2, { kept, cost, busy, refresh });
      else if (usable && !s.allLeagues && gamesToPlay(table2) > 0) btn = buyButton(league2, { cost, busy, buy: buy2 });
      if (!btn) {
        if (old) old.remove();
        return;
      }
      if (old) old.replaceWith(btn);
      else h2.append(btn);
    });
  }
  function buyButton(league2, { cost, busy, buy: buy2 }) {
    return button(
      `Odds · ${cost}`,
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        buy2(league2.key);
      },
      {
        class: "fd-league-buy",
        disabled: !!busy,
        title: `Fetch ${league2.name} odds: all its upcoming games, kept until played (${cost}${league2.provider === "oddspapi" ? ", OddsPapi" : "; free if it has no games"}).`
      }
    );
  }
  function refreshButton(league2, { kept, cost, busy, refresh }) {
    return button(
      "↻",
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        refresh(league2.key);
      },
      {
        class: "fd-league-refresh",
        disabled: !!busy,
        title: `${league2.name}: odds fetched ${ago(kept.at)} ago. ↻ buys them again (${cost === "1 cr" ? "1 credit" : cost === "1 req" ? "1 OddsPapi request" : cost}).`
      }
    );
  }

  // src/domain/odds/odds-ui/settings-section.js
  var heading = (text3) => el("h4", {}, text3);
  var hint = (text3) => el("p", { class: "fd-hint fd-intro" }, text3);
  var row = (...content) => el("div", { class: "fd-row" }, ...content);
  var smallButton = (label, click) => button(label, click, { class: "fd-small-btn" });
  var saveButton = (click) => button("Save", click, { class: "fd-small-btn fd-solid" });
  var checkbox = (checked, onChange2, more = {}) => el("input", { type: "checkbox", checked, ...more, on: { change: (e) => onChange2(e.target.checked) } });
  var keyInput = (value, placeholder) => el("input", {
    type: "password",
    value,
    placeholder,
    title: "Kept in Violentmonkey only, never in the code",
    class: "fd-key"
  });
  function creditsText(who, credits2, none) {
    if (!credits2) return `${who} · ${none}`;
    const at = localStamp(credits2.at);
    return `${who} · Credits left: ${credits2.remaining} (used ${credits2.used}) · ${at}`;
  }
  function provider({ name, setting, credits: credits2, check }, s, save) {
    const input = keyInput(s[setting], `${name} key`);
    const line2 = el("p", { class: "fd-hint fd-credits" }, creditsText(name, credits2, "Credits left: shown after Save."));
    const saveKey = () => {
      const key = input.value.trim();
      Odds.saveSettings({ [setting]: key });
      if (!key) return save({});
      line2.textContent = "Checking…";
      check().then(
        () => save({}),
        (err) => line2.textContent = `Check failed: ${err.message}`
      );
    };
    return [row(input, saveButton(saveKey)), line2];
  }
  var theOddsApi = (s, save) => provider({ name: "The Odds API", setting: "apiKey", credits: Odds.credits(), check: Odds.checkTheOddsApi }, s, save);
  function oddsPapi(s, save) {
    const c = Odds.opCredits();
    const credits2 = c && { remaining: c.limit - c.used, used: c.used, at: c.at };
    return provider({ name: "OddsPapi", setting: "oddspapiKey", credits: credits2, check: Odds.checkOddspapi }, s, save);
  }
  function bookmaker(save) {
    const [def, other] = Odds.bookOrder();
    const select = el(
      "select",
      {
        class: "fd-book",
        title: `${Odds.BOOK_NAMES[other]} is used where ${Odds.BOOK_NAMES[def]} has no price`,
        on: { change: (e) => save({ book: e.target.value }) }
      },
      el("option", { value: def, selected: true }, `${Odds.BOOK_NAMES[def]} (default)`),
      el("option", { value: other }, Odds.BOOK_NAMES[other])
    );
    return el("div", { class: "fd-row fd-books" }, el("span", { class: "fd-label" }, "Bookmaker:"), select);
  }
  function gamesOnPage() {
    const games = /* @__PURE__ */ new Map();
    pageLeagues().forEach((p) => {
      if (p.league) games.set(p.league.key, (games.get(p.league.key) || 0) + p.games);
    });
    return games;
  }
  function leagueRow(l, s, games, onTick) {
    const off = l.women && !s.includeWomen;
    const providerTip = s.oddspapiKey ? "Odds from OddsPapi" : "Needs an OddsPapi key";
    return el(
      "label",
      { title: `${l.key} · FBref competition ${l.fb}` },
      checkbox(Odds.isTicked(l.key) && !off, (on) => onTick(l.key, on), { disabled: off }),
      l.name,
      l.provider === "oddspapi" ? el("span", { class: "fd-provider", title: providerTip }, "OddsPapi") : null,
      Odds.isException(l.key) ? el("span", { class: "fd-exception" }, "exception") : null,
      l.women ? womenBadge() : null,
      games.has(l.key) ? el("span", { class: "fd-games" }, `${games.get(l.key)} on this page`) : null
    );
  }
  function leagues2(s, save, changed) {
    const games = gamesOnPage();
    const then = (act) => () => {
      act();
      changed();
    };
    const tick = (key, on) => then(() => Odds.setEnabled(key, on))();
    return [
      heading("Leagues"),
      el(
        "label",
        { class: "fd-master" },
        checkbox(s.allLeagues, (allLeagues) => save({ allLeagues })),
        "All leagues on the page"
      ),
      hint(
        s.allLeagues ? '"Fetch odds" covers every league with odds coverage on the page you are on, except the exceptions below.' : 'Off: buy leagues one at a time with "Odds · 1 cr" on their headings. Exceptions below never get that button.'
      ),
      hint("Exceptions (unticked) are never fetched, whichever way the switch is set."),
      el(
        "div",
        { class: "fd-row fd-above" },
        smallButton("Clear exceptions", then(Odds.clearExceptions)),
        smallButton("Make all exceptions", then(Odds.exceptAll))
      ),
      el(
        "label",
        { class: "fd-women-switch" },
        checkbox(s.includeWomen, (includeWomen) => save({ includeWomen })),
        "Include women's competitions",
        womenBadge()
      ),
      el(
        "div",
        { class: "fd-league-list" },
        Odds.leagues().map((l) => leagueRow(l, s, games, tick))
      )
    ];
  }
  function oddsSection({ rerender, applyOdds }) {
    const s = Odds.settings();
    const changed = () => {
      rerender();
      applyOdds();
    };
    const save = (patch) => {
      Odds.saveSettings(patch);
      changed();
    };
    return [
      heading("Odds"),
      el(
        "label",
        {},
        checkbox(s.enabled, (enabled) => save({ enabled })),
        "Show leagues with games and odds"
      ),
      el(
        "label",
        {},
        checkbox(s.autoFetch, (autoFetch) => save({ autoFetch })),
        "Fetch odds automatically when a daily page opens (uses credits)"
      ),
      ...theOddsApi(s, save),
      ...oddsPapi(s, save),
      bookmaker(save),
      ...leagues2(s, save, changed)
    ];
  }

  // src/domain/odds/odds-ui/styles.js
  var ODDS_CSS = `
    /* Odds in watchlist entries: one compact row of small bordered boxes */
    .fd-odds-grid { display: flex; flex-wrap: nowrap; gap: 3px; margin-top: 5px; cursor: help; }
    .fd-pill { flex: 1 1 0; min-width: 0; display: flex; justify-content: center; align-items: baseline; gap: 3px;
        padding: 1px 2px; border: 1px solid ${COLOR.greenLine}; border-radius: 2px; background: ${COLOR.greenTint};
        font-size: 10px; line-height: 1.35; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .fd-pill-k { color: ${COLOR.quiet}; font-size: 9px; }
    .fd-pill-v { color: ${COLOR.green}; font-weight: bold; }
    .fd-pill.fd-pill-dc { background: #fff; }
    .fd-pill.fd-pickable { cursor: pointer; }
    .fd-pill.fd-pickable:hover { border-color: ${COLOR.panelGreen}; }
    /* Selected odd (style D: solid green fill) */
    .fd-pill.fd-picked { background: ${COLOR.panelGreen}; border-color: ${COLOR.panelGreen}; }
    .fd-pill.fd-picked .fd-pill-k, .fd-pill.fd-picked .fd-pill-v { color: #fff; }

    /* Odds columns appended to FBref tables. Values are drawn from data attributes,
       so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-odds-col, td.fd-odds-col { min-width: 2.8em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-odds-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-odds-col::after { content: attr(data-label); }
    td.fd-odds-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; }
    td.fd-odds-col.fd-pickable { cursor: pointer; }
    td.fd-odds-col.fd-pickable:hover { box-shadow: inset 0 0 0 1px ${COLOR.panelGreen}; }
    td.fd-odds-col.fd-picked { background: ${COLOR.panelGreen} !important; color: #fff !important; font-weight: bold; }
    td.fd-odds-col::after { content: attr(data-v); }

    /* The line on top of the watchlist, and the leagues in the settings */
    .fd-odds-strip { padding: 8px 15px; background: ${COLOR.panelGreenSoft}; border-bottom: 1px solid ${COLOR.greenLine}; font-size: 12px;
        display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: ${COLOR.text}; }
    .fd-odds-strip .fd-strip-text { flex: 1 1 100%; cursor: default; }
    .fd-league-list { border: 1px solid ${COLOR.rowLine}; border-radius: 4px; max-height: 230px; overflow-y: auto; padding: 4px 8px; }
    .fd-league-list .fd-games { margin-left: auto; color: ${COLOR.panelGreen}; font-weight: bold; font-size: 11px; white-space: nowrap; }
    .fd-league-list .fd-provider { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #e3ecf7; color: #1f4a7a; font-size: 10px; font-weight: bold; }
    .fd-league-list .fd-exception { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #fde2e2; color: #8a1c1c; font-size: 10px; font-weight: bold; }

    /* Inside FBref's own headings, so !important: its styles must not win. */
    .fd-league-buy, .fd-league-refresh { margin-left: 8px !important; padding: 0 7px !important; border: 1px solid ${COLOR.buttonLine} !important;
        border-radius: 4px !important; background: #fff !important; cursor: pointer !important; font: 12px/18px ${FONT} !important;
        vertical-align: middle !important; color: ${COLOR.text} !important; }

    .fd-enable-overlay { position: fixed; inset: 0; z-index: ${LAYER.overPage}; background: rgba(0,0,0,.35); }
    .fd-enable-overlay .fd-enable-dialog { max-width: 380px; margin: 18vh auto 0; padding: 18px 20px; border-radius: 10px;
        background: #fff; color: ${COLOR.text}; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px/1.45 ${FONT}; }
    .fd-enable-dialog h3 { margin: 0 0 8px; font-size: 16px; }
    .fd-enable-dialog p { margin: 0 0 6px; }
    .fd-enable-dialog p.fd-enable-note { margin: 0 0 14px; color: ${COLOR.quiet}; font-size: 12px; }
    .fd-enable-buttons { display: flex; gap: 8px; justify-content: flex-end; }
    .fd-enable-dialog .fd-enable-buttons button { padding: 6px 14px; border: 1px solid ${COLOR.buttonLine}; border-radius: 6px;
        background: #fff; color: ${COLOR.text}; font: bold 13px ${FONT}; cursor: pointer; }
    .fd-enable-dialog .fd-enable-buttons .fd-enable-yes { ${buttonColours().solid} }
`;

  // src/domain/odds/odds-ui/strip.js
  function oddsStrip({ pageDate, status, fetchMissing, refreshAll }) {
    const s = Odds.settings();
    if (!s.enabled) return null;
    if (!s.apiKey && !s.oddspapiKey) {
      return el(
        "div",
        { class: "fd-odds-strip" },
        el("span", { class: "fd-strip-text" }, "⚽ Odds: add your The Odds API key (and/or OddsPapi key) in ⚙️ settings.")
      );
    }
    const busy = status.busy;
    const all = pageLeagues();
    const covered = all.filter((p) => p.league && p.games);
    const targets = oddsTargets(pageDate);
    const held = new Set(targets.filter((t) => Odds.isHeld(t.key, pageDate)).map((t) => t.key));
    const missing = targets.filter((t) => !held.has(t.key));
    const cost = Odds.costText(Odds.costOf(missing.map((t) => t.key)));
    const op = Odds.opCredits();
    const games = targets.reduce((n2, t) => n2 + t.games, 0);
    const past = isPastDate(pageDate);
    const text3 = busy || `⚽ ${pageDate}: ${covered.length} of ${all.length} competitions have odds coverage · ${targets.length} enabled (${games} game${games === 1 ? "" : "s"}) · odds for ${targets.length - missing.length}/${targets.length}` + (past ? " · past date, nothing to fetch" : "") + (!s.allLeagues && !past ? ' · "All leagues on the page" is off: use Odds on a competition heading' : "") + (s.oddspapiKey && op ? ` · OddsPapi: ${op.limit - op.used} left` : "");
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
      el("span", { class: "fd-strip-text", title: tip }, text3),
      button(`Fetch odds (${cost})`, fetchMissing, {
        class: "fd-small-btn fd-solid",
        disabled: !!busy || past || !missing.length,
        title: `The Odds API: one request per league not held yet, 1 credit each, free when a league has no games. OddsPapi: one request per 5 leagues ("req"), counted even when empty. Odds are kept until the games are played, so other days reuse them.`
      }),
      button(
        "Refresh all",
        () => {
          if (confirm(`Refresh odds for ${targets.length} league(s)? Uses ${Odds.costText(Odds.costOf(targets.map((t) => t.key)))}.`))
            refreshAll();
        },
        {
          class: "fd-small-btn",
          disabled: !!busy || past || !targets.length,
          title: `Fetch again for all ${targets.length} enabled leagues`
        }
      ),
      status.errors.length ? el("div", { class: "fd-err", title: status.errors.join("\n") }, `⚠️ ${status.errors.length} error(s) — hover for details`) : null
    );
  }

  // src/domain/odds/enable-league.js
  function enableOffer(key, pageDate, past) {
    const s = settings2();
    const league2 = key && leagueByKey(key);
    if (!league2 || !s.enabled || !isException(key)) return null;
    const held = isHeld(key, pageDate);
    const canFetch = hasKey(league2) && !past;
    return {
      league: league2,
      keptAt: held ? league(key).at : null,
      cost: costText(costOf([key])),
      canFetch,
      womenOff: !!league2.women && !s.includeWomen,
      mustBuy: !held && canFetch
    };
  }
  function acceptOffer({ league: league2, womenOff }) {
    setEnabled(league2.key, true);
    if (womenOff) saveSettings({ includeWomen: true });
  }

  // src/domain/watchlist/saved-matches.js
  function matchOf(row3) {
    const { pageDate, comp, home, away, time, score, notes, url } = row3;
    return {
      id: `${pageDate}|${comp}|${home}|${away}`,
      // women: shown as "(Women)" + W; not part of the id, so saved entries keep matching.
      record: { date: pageDate, comp, home, away, time, score, notes, url, ...row3.women ? { women: true } : {} },
      h2hKey: row3.h2hKey,
      compId: row3.compId,
      utc: row3.utc,
      homeNames: row3.homeNames,
      awayNames: row3.awayNames
    };
  }
  function toggleMatch(list2, info, look2, now = Date.now()) {
    if (list2.some((m) => m.id === info.id)) return { list: list2.filter((m) => m.id !== info.id), added: false };
    return { list: [...list2, { id: info.id, ...info.record, savedAt: now, ...known(look2(info)) }], added: true };
  }
  function updateMatches(list2, infos, look2) {
    const next = [...list2];
    let changed = false;
    for (const info of infos) {
      const i = next.findIndex((m) => m.id === info.id);
      if (i < 0) continue;
      const old = next[i];
      const merged = { ...old, ...info.record, id: info.id, url: info.record.url || old.url || "", ...known(look2(info)) };
      if (JSON.stringify(merged) === JSON.stringify(old)) continue;
      next[i] = merged;
      changed = true;
    }
    return changed ? next : null;
  }
  var known = (found) => Object.fromEntries(Object.entries(found).filter(([, value]) => value));
  function sortMatches(list2) {
    const s = (v) => v || "";
    return [...list2].sort(
      (a, b) => s(a.date).localeCompare(s(b.date)) || s(a.time).localeCompare(s(b.time)) || s(a.comp).localeCompare(s(b.comp)) || s(a.home).localeCompare(s(b.home))
    );
  }
  function resultText(m, today) {
    if (m.score) return `Score: ${m.score}` + (m.notes ? ` · ${m.notes}` : "");
    if (m.notes) return m.notes;
    return isPastMatch(m, today) ? "No result recorded (open that day's page to refresh)" : null;
  }
  var isPastMatch = (m, today) => !!m.date && m.date < today;
  var withoutPast = (list2, today) => list2.filter((m) => !isPastMatch(m, today));

  // src/domain/watchlist/item.js
  function joinWithDots(parts) {
    const out = [];
    parts.filter(Boolean).forEach((p, i) => {
      if (i) out.push(" • ");
      out.push(p);
    });
    return out;
  }
  function powerMark({ date, count: count2 }) {
    const title = `Power date ${date}: ${count2} match${count2 === 1 ? "" : "es"} on that day in the head-to-head`;
    return el("span", { class: "fd-power", title }, "⚡");
  }
  function matchItem(m, { today, picked, hiding, onPick, onRemove, onNames }) {
    const { hidden, home, away, notes } = shownNames(m);
    const title = `${home || "?"} vs ${away || "?"}`;
    const titleClass = `fd-match-title${hidden ? " fd-code" : ""}`;
    const day2 = m.date ? el("a", { href: dayPath(m.date) }, m.date) : null;
    const comp = m.women ? el("span", {}, ...womenLabel(m.comp)) : m.comp;
    const result = resultText({ ...m, notes }, today);
    return el(
      "div",
      { class: "fd-watch-item" },
      el(
        "div",
        { class: "fd-match-info" },
        m.url ? el("a", { class: titleClass, href: m.url }, title) : el("span", { class: titleClass }, title),
        hiding ? eyeButton(hidden, onNames) : null,
        m.power ? powerMark(m.power) : null,
        el("div", { class: "fd-match-meta" }, joinWithDots([day2, m.time, comp])),
        result ? el("div", { class: "fd-match-meta" }, result) : null,
        m.odds ? oddsBoxes(m.odds, picked, onPick) : null
      ),
      button("✕", onRemove, { class: "fd-remove-btn", title: "Remove" })
    );
  }

  // src/domain/watchlist/panel.js
  function redraw(panel, view, header, body) {
    const same = panel.dataset.view === view;
    const topOf = (selector) => same && panel.querySelector(selector)?.scrollTop || 0;
    const top2 = topOf(".fd-panel-body");
    const listTop = topOf(".fd-league-list");
    panel.replaceChildren(header, body);
    panel.dataset.view = view;
    if (top2) body.scrollTop = top2;
    const leagues3 = body.querySelector(".fd-league-list");
    if (listTop && leagues3) leagues3.scrollTop = listTop;
  }
  function createWatchlistPanel({ update, onPick, onNames, matchBrowser: matchBrowser2, strip, settings: settings3 }) {
    let view = "list";
    const badge = el("span", { class: "fd-badge", hidden: true });
    const panel = el("div", { id: "fd-saved-list-panel" });
    const isOpen = () => panel.classList.contains("open");
    const close = () => panel.classList.remove("open");
    const openOrClose = () => {
      const open = !isOpen();
      if (open) render();
      panel.classList.toggle("open", open);
    };
    const trigger = el(
      "button",
      { id: "fd-watchlist-trigger", type: "button", title: "Open watchlist", on: { click: openOrClose } },
      "📋",
      badge
    );
    document.body.append(trigger, panel);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    function show(next) {
      view = next;
      render();
    }
    function removePast() {
      if (confirm("Remove all saved matches from before today?")) update((list2) => withoutPast(list2, todayISO()));
    }
    function removeAll() {
      if (confirm("Clear all saved matches?")) update(() => []);
    }
    function matchBrowserButton() {
      const on = matchBrowser2.isOn();
      const title = on ? "Match browser is on: Head-to-Head links open in the second tab (click to turn off)" : "Match browser: open Head-to-Head links in a second tab beside this one";
      const click = () => {
        matchBrowser2.toggle();
        render();
      };
      return button("⇆", click, { class: on ? "fd-mb-on" : "", title });
    }
    function header(list2, today) {
      const inSettings = view === "settings";
      const hasPast = list2.some((m) => isPastMatch(m, today));
      return el(
        "div",
        { class: "fd-panel-header" },
        el("span", {}, inSettings ? "⚙️ Settings" : `📋 Watchlist (${list2.length})`),
        el(
          "div",
          {},
          inSettings ? button("📋", () => show("list"), { title: "Back to watchlist" }) : button("⚙️", () => show("settings"), { title: "Settings (odds, leagues, backup)" }),
          matchBrowser2 ? matchBrowserButton() : null,
          button("🧹", removePast, { title: "Remove matches from before today", disabled: !hasPast }),
          button("🗑️", removeAll, { title: "Clear all", disabled: list2.length === 0 }),
          button("✕", close, { title: "Close" })
        )
      );
    }
    function matches(list2, today) {
      if (!list2.length) return el("div", { class: "fd-empty" }, "No matches saved.", el("br"), "Click the ☆ on any row to add one.");
      const picked = selectedOdds();
      const hiding = isHiding();
      return sortMatches(list2).map(
        (m) => matchItem(m, {
          today,
          picked: picked[m.id],
          hiding,
          onPick: (label) => onPick(m.id, label),
          onNames: () => {
            toggleNames(m.id);
            onNames();
          },
          onRemove: () => update((all) => all.filter((x) => x.id !== m.id))
        })
      );
    }
    function render(list2 = loadWatchlist()) {
      const today = todayISO();
      const content = view === "settings" ? [settings3()] : [strip(), matches(list2, today)].flat();
      redraw(panel, view, header(list2, today), el("div", { class: "fd-panel-body" }, content));
    }
    return {
      render,
      renderIfOpen: (list2) => {
        if (isOpen()) render(list2);
      },
      // The count on the 📋 button.
      setCount: (n2) => {
        badge.textContent = String(n2);
        badge.hidden = n2 === 0;
      },
      isOpen,
      showList: () => show("list")
    };
  }

  // src/domain/watchlist/star.js
  function starButton(onClick) {
    const click = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    };
    return button("", click, { class: "fd-save-btn" });
  }
  function fillStar(star, saved) {
    const label = saved ? "Remove from watchlist" : "Add to watchlist";
    star.classList.toggle("saved", saved);
    star.setAttribute("aria-pressed", String(saved));
    star.setAttribute("aria-label", label);
    star.title = label;
  }

  // src/domain/watchlist/styles.js
  var STAR_CSS = `
    .fd-save-btn {
        cursor: pointer; background: transparent; border: none; font-size: 18px;
        color: ${COLOR.green}; margin-left: 8px; padding: 0 4px; line-height: 1;
        transition: transform 0.1s, color 0.2s; vertical-align: middle;
    }
    /* Star drawn with CSS so it adds no text to the cell (keeps FBref's CSV export clean). */
    .fd-save-btn::before { content: '☆'; }
    .fd-save-btn.saved::before { content: '★'; }
    .fd-save-btn:hover { transform: scale(1.3); color: ${COLOR.gold}; }
    .fd-save-btn.saved { color: ${COLOR.gold}; }
`;
  var WATCHLIST_CSS = `${STAR_CSS}
    .fd-saved-row td, .fd-saved-row th { background-color: #fff9c4 !important; }

    #fd-watchlist-trigger {
        position: fixed; bottom: 20px; right: 20px; z-index: ${LAYER.watchlistButton};
        background: ${COLOR.green}; color: #fff; border: none; border-radius: 50%;
        width: 60px; height: 60px; font-size: 24px; cursor: pointer;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3); display: flex;
        align-items: center; justify-content: center;
    }
    #fd-watchlist-trigger:hover { background: ${COLOR.panelGreen}; }
    #fd-watchlist-trigger .fd-badge {
        position: absolute; top: -2px; right: -2px; min-width: 20px; height: 20px;
        padding: 0 5px; box-sizing: border-box; border-radius: 10px;
        background: ${COLOR.gold}; color: ${COLOR.green}; font: bold 11px/20px sans-serif; text-align: center;
    }
    #fd-watchlist-trigger .fd-badge[hidden] { display: none; }

    #fd-saved-list-panel {
        position: fixed; bottom: 90px; right: 20px; width: 360px; max-height: 60vh;
        background: #fff; border: 2px solid ${COLOR.green}; border-radius: 8px;
        box-shadow: 0 8px 16px rgba(0,0,0,0.2); z-index: ${LAYER.watchlist};
        display: none; flex-direction: column; font-family: sans-serif;
        font-size: 13px; overflow: hidden;
    }
    #fd-saved-list-panel.open { display: flex; }

    .fd-panel-header {
        background: ${COLOR.green}; color: #fff; padding: 12px 15px; font-weight: bold;
        display: flex; justify-content: space-between; align-items: center;
    }
    .fd-panel-header button {
        background: transparent; border: none; color: #fff; cursor: pointer; font-size: 16px;
    }
    .fd-panel-header button:disabled { opacity: 0.35; cursor: default; }
    .fd-panel-body { overflow-y: auto; flex: 1; background: ${COLOR.boxGrey}; }

    .fd-watch-item {
        padding: 10px 15px; border-bottom: 1px solid ${COLOR.rowLine}; display: flex;
        justify-content: space-between; align-items: flex-start; gap: 10px; background: #fff;
    }
    .fd-match-info { flex: 1; line-height: 1.4; }
    .fd-match-title { color: ${COLOR.text}; font-size: 13px; font-weight: bold; }
    .fd-power { margin-left: 4px; cursor: help; }
    a.fd-match-title { text-decoration: none; }
    a.fd-match-title:hover { text-decoration: underline; }
    .fd-match-meta { color: ${COLOR.quiet}; font-size: 11px; margin-top: 2px; }
    .fd-match-meta a { color: inherit; }

    .fd-remove-btn {
        background: #fff; color: ${COLOR.red}; border: 1px solid ${COLOR.red}; border-radius: 4px;
        padding: 2px 6px; cursor: pointer; font-size: 11px; font-weight: bold;
    }
    .fd-remove-btn:hover { background: ${COLOR.red}; color: #fff; }

    .fd-empty { text-align: center; color: ${COLOR.quiet}; padding: 30px 15px; font-style: italic; }
    /* Settings view, and the small buttons */
    .fd-small-btn { font: inherit; font-size: 11px; font-weight: bold; padding: 0 8px; border-radius: 4px; cursor: pointer;
        border: 1px solid ${COLOR.panelGreen}; background: #fff; color: ${COLOR.panelGreen}; height: 24px; line-height: 22px; box-sizing: border-box; margin: 0; }
    .fd-small-btn.fd-solid { ${buttonColours().solid} }
    .fd-small-btn:disabled { opacity: .45; cursor: default; }
    .fd-settings { padding: 10px 15px; background: #fff; }
    .fd-settings h4 { margin: 12px 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: ${COLOR.quiet}; }
    .fd-settings h4:first-child { margin-top: 0; }
    .fd-settings label { display: flex; align-items: center; gap: 6px; font-size: 12px; margin: 3px 0; color: ${COLOR.text}; cursor: pointer; }
    /* One compact height for keys, dropdowns and buttons; !important so a host page's select/input styles can't win. */
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select, #fd-saved-list-panel .fd-small-btn {
        height: 24px !important; min-height: 0 !important; line-height: 22px !important; margin: 0 !important;
        box-sizing: border-box !important; font-size: 12px !important; vertical-align: middle; }
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select {
        font-family: inherit; padding: 0 6px !important; border: 1px solid ${COLOR.line}; border-radius: 4px; background: #fff; color: ${COLOR.text}; }
    #fd-saved-list-panel .fd-settings input[type="password"] { min-width: 0 !important; }
    #fd-saved-list-panel .fd-settings select { width: auto !important; min-width: 0 !important; max-width: 170px !important; padding-right: 2px !important; }
    #fd-saved-list-panel .fd-small-btn { padding: 0 8px !important; font-size: 11px !important; }
    #fd-saved-list-panel input[type="checkbox"] { width: 14px !important; height: 14px !important; min-width: 0 !important;
        min-height: 0 !important; padding: 0 !important; margin: 0 !important; flex: none; }
    .fd-settings .fd-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 3px 0; }
    .fd-settings .fd-label { width: 72px; font-size: 12px; color: ${COLOR.text}; }
    .fd-settings .fd-row.fd-apart { margin-top: 10px; }
    .fd-settings .fd-row.fd-above { margin-bottom: 6px; }
    .fd-settings .fd-row.fd-books { margin-top: 8px; }
    .fd-settings .fd-key { flex: 1; }
    .fd-settings .fd-file { display: none; }
    .fd-settings .fd-hint { color: ${COLOR.quiet}; font-size: 11px; margin: 2px 0 0; }
    .fd-settings .fd-hint.fd-intro { margin: 0 0 6px; }
    .fd-settings .fd-row > .fd-hint { margin: 0; }
    .fd-err { color: ${COLOR.red}; font-size: 11px; cursor: help; }
    .fd-settings label.fd-master { font-weight: bold; margin-bottom: 6px; }
    .fd-settings .fd-ok { color: ${COLOR.panelGreen}; font-size: 11px; margin: 4px 0 0; }
`;

  // src/domain/form/form-store.js
  function saveLinks(key, rec) {
    if (!key || !rec.home || !rec.away) return;
    write("teamLinks", { ...read("teamLinks"), [key]: { ...rec, at: Date.now() } });
  }
  var linksFor = (key) => key && read("teamLinks")[key] || null;
  var keptTeam = (id) => read("teamForm")[id] || null;
  var keepTeam = (id, rec) => write("teamForm", { ...read("teamForm"), [id]: rec });
  var requests = () => read("fbrefRequests");
  var lastRequest = () => Number(requests().lastAt) || 0;
  var pausedUntil = () => Math.max(0, Number(requests().pausedUntil) || 0);
  var noteRequest = () => write("fbrefRequests", { ...requests(), lastAt: Date.now() });
  var pauseUntil = (time) => write("fbrefRequests", { ...requests(), pausedUntil: time });

  // src/domain/form/form.js
  var FORM_GAMES = 5;
  var AFTER_KICKOFF = 3 * HOUR;
  var RECHECK = 6 * HOUR;
  var GAP3 = 3e3;
  var TIMEOUT = 2e4;
  var PAUSE = HOUR;
  function isFresh(rec, now = Date.now()) {
    if (!rec || !rec.at) return false;
    const done = rec.next ? rec.next + AFTER_KICKOFF : 0;
    if (done > rec.at) return now < done;
    return now - rec.at < RECHECK;
  }
  var FormError = class extends Error {
    /** @param {'paused'|'refused'|'failed'} kind */
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  };
  var chain = Promise.resolve();
  function queued2(ready, fn) {
    const turn = async () => {
      const wait = ready() ? 0 : lastRequest() + GAP3 - Date.now();
      if (wait > 0) await sleep(Math.min(wait, GAP3));
      const got = ready();
      if (got) return got;
      if (pausedUntil() > Date.now()) throw new FormError("paused", "FBref asked us to slow down; trying again later.");
      noteRequest();
      return fn();
    };
    const run = chain.then(() => inTurn("fbref-tools:team-pages", turn));
    chain = run.catch(() => {
    });
    return run;
  }
  async function fetchPage(path) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT);
    try {
      const res = await fetch(path, { credentials: "same-origin", signal: stop.signal });
      return { status: res.status, ok: res.ok, html: await res.text() };
    } catch (err) {
      throw new FormError("failed", "Could not reach FBref.");
    } finally {
      clearTimeout(timer);
    }
  }
  async function readTeamPage(path) {
    const { html, ...res } = await fetchPage(path);
    if (res.status === 403 || res.status === 429 || res.status === 503 || isChallenge(html)) {
      pauseUntil(Date.now() + PAUSE);
      throw new FormError("refused", "FBref refused the request (too many requests or a browser check). Paused for an hour.");
    }
    if (!res.ok) throw new FormError("failed", `FBref answered ${res.status}.`);
    const results = readTeamGames(new DOMParser().parseFromString(html, "text/html"));
    if (!results) throw new FormError("failed", "No Scores & Fixtures table on the team page.");
    return results;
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
        const results = await readTeamPage(team.path);
        const rec = { at: Date.now(), path: team.path, ...results };
        keepTeam(team.id, rec);
        return { rec, kept: false };
      });
    } catch (err) {
      if (kept && kept.games) return { rec: kept, kept: true, stale: err };
      throw err;
    }
  }
  var linksOfPage = () => linksFor(keyFromHref(location.pathname));

  // src/domain/form/form-score.js
  var VALUE = { W: 1, D: 0.5, L: 0 };
  var WEIGHTS = [0.12, 0.16, 0.2, 0.24, 0.28];
  var GOOD = 0.6;
  var POOR = 0.4;
  function formScore(results) {
    const last = results.slice(-WEIGHTS.length);
    if (last.length < WEIGHTS.length) return null;
    const score = last.reduce((sum, result, i) => sum + VALUE[result] * WEIGHTS[i], 0);
    return Math.round(score * 100) / 100;
  }
  function scoreLevel(score) {
    if (score >= GOOD) return "good";
    return score < POOR ? "poor" : "average";
  }

  // src/domain/form/form-ui/box.js
  var FORM_CSS = `
#fd-form{flex:1 1 380px;min-width:300px}
#fd-form .fd-form-h{display:flex;justify-content:space-between;gap:12px;font-weight:bold;margin-bottom:6px}
#fd-form .fd-form-h a.fd-form-fixtures{font:normal 11px/1.6 ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.quiet};text-decoration:none}
#fd-form .fd-form-h a.fd-form-fixtures:hover{color:${COLOR.green};text-decoration:underline}
#fd-form .fd-form-h .fd-eye{margin:-3px 0 0 auto}
#fd-form .fd-form-row{display:flex;align-items:center;gap:10px;padding:4px 0;border-top:1px solid ${COLOR.rowLine}}
#fd-form .fd-form-team{min-width:190px;max-width:260px}
#fd-form .fd-form-team a{font-weight:bold;text-decoration:none}
#fd-form .fd-form-side{color:${COLOR.quiet};font-size:11px;margin-left:4px}
#fd-form .fd-form-chips{display:flex;gap:4px}
#fd-form .fd-form-g{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-form .fd-fm{display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:4px;color:#fff;font-weight:bold;cursor:default}
#fd-form .fd-fm-w{background:${COLOR.win}}#fd-form .fd-fm-d{background:#8a8f98}#fd-form .fd-fm-l{background:${COLOR.red}}
#fd-form .fd-form-v{font-size:10px;color:${COLOR.quiet};line-height:1}
#fd-form .fd-form-sum{color:${COLOR.quiet};font-size:12px}
#fd-form .fd-form-score{font-size:16px;font-weight:bold;color:${COLOR.quiet};cursor:default}
#fd-form .fd-form-score.fd-good{color:${COLOR.win}}#fd-form .fd-form-score.fd-poor{color:${COLOR.red}}
#fd-form .fd-form-note{color:${COLOR.quiet};font-size:12px;margin:2px 0}
#fd-form .fd-form-err{color:${COLOR.red};font-size:12px}
`;
  var VENUE = { H: "Home", A: "Away", N: "Neutral" };
  function chip(g) {
    const where = VENUE[g.venue] ? `${VENUE[g.venue]} v ` : "v ";
    const title = `${localDate(g.date)} · ${g.comp}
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
  function scoreCell(games) {
    const score = formScore(games.map((g) => g.result));
    if (score === null) return "";
    const level = scoreLevel(score);
    const title = `Form score: ${level}
Last ${FORM_GAMES} results as one number, newer ones count more: 0 = all lost, 0.50 = average, 1 = all won.
It does not look at how strong the opponents were.`;
    return el("span", { class: `fd-form-score fd-${level}`, title }, score.toFixed(2));
  }
  function fill(row3, team, side, result) {
    const games = result.rec.games.slice(-FORM_GAMES);
    row3.replaceChildren(
      teamCell(team, side),
      games.length ? el("span", { class: "fd-form-chips" }, games.map(chip)) : el("span", { class: "fd-form-note" }, "No results this season yet."),
      scoreCell(games),
      result.stale ? el("span", { class: "fd-form-err", title: result.stale.message }, "(older copy)") : ""
    );
  }
  function failed(row3, team, side, err) {
    const msg = err instanceof FormError ? err.message : "Could not read the team page.";
    row3.replaceChildren(teamCell(team, side), el("span", { class: "fd-form-err" }, msg));
  }
  function formPart(links, more) {
    const part = el("div", { id: "fd-form" }, el("div", { class: "fd-form-h" }, "Recent form", more));
    if (!links) {
      const how = "Open this page from the day’s matches (its Head-to-Head link) to see each team’s recent form.";
      part.append(el("p", { class: "fd-form-note" }, how));
      return part;
    }
    const sides = [
      [links.home, "home"],
      [links.away, "away"]
    ];
    for (const [team, side] of sides) {
      const row3 = el("div", { class: "fd-form-row" }, teamCell(team, side), el("span", { class: "fd-form-note" }, "Loading…"));
      part.append(row3);
      formOf(team).then(
        (result) => fill(row3, team, side, result),
        (err) => failed(row3, team, side, err)
      );
    }
    return part;
  }

  // src/domain/form/form-ui/capture.js
  function saveGame(e, idOf) {
    const link = matchupLinkAt(e.target);
    const game = link && gameOfMatchupLink(link);
    if (!game) return;
    const { key, row: row3, home, away, utc, compId } = game;
    try {
      saveLinks(key, { home, away, utc, compId, date: getPageDate(), matchId: idOf(row3) });
    } catch (err) {
      console.warn("[FBref Tools] Could not save team links:", err);
    }
  }
  function captureFormLinks({ idOf }) {
    const onActivate = (e) => saveGame(e, idOf);
    document.addEventListener("mousedown", onActivate, true);
    document.addEventListener("click", onActivate, true);
  }

  // src/domain/xg/xgaura.js
  var XG_ORIGIN = "https://www.xgaura.com";
  var WAT = HOUR;
  var ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
  var addDays2 = (date, n2) => ymd(Date.parse(date + "T12:00:00Z") + n2 * DAY2);
  var xgDateOf = (utc) => ymd(utc + WAT);
  function dayUrl(date, now = Date.now()) {
    const today = xgDateOf(now);
    const named2 = { [addDays2(today, -1)]: "yesterday", [today]: "today", [addDays2(today, 1)]: "tomorrow" }[date];
    return `${XG_ORIGIN}/${named2 ? `${named2}-predictions` : `predictions/${date}`}?all=1`;
  }
  var MONTHS2 = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function titleDate(title) {
    const m = String(title || "").match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})\b/);
    const mi = m ? MONTHS2.indexOf(m[2].toLowerCase()) : -1;
    return mi < 0 ? null : `${m[3]}-${String(mi + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  var num = (s) => {
    const n2 = Number.parseFloat(String(s || "").replace(/[^\d.+-]/g, ""));
    return Number.isNaN(n2) ? null : n2;
  };
  function restOf(doc) {
    const more = doc.querySelector(".more-wrap[data-src]");
    const src = more ? more.getAttribute("data-src") : "";
    return /^\/(?!\/)/.test(src) ? XG_ORIGIN + src : null;
  }
  var textIn = (node, sel) => clean((node && node.querySelector(sel) || {}).textContent);
  var readPick = (pk) => pk && {
    label: textIn(pk, "b"),
    prob: num(textIn(pk, "em")),
    odds: num(textIn(pk, "u")),
    ev: textIn(pk, "i").replace(/^EV\s*/, ""),
    verdict: textIn(pk, "small")
  };
  function readDay(doc) {
    const games = /* @__PURE__ */ new Map();
    doc.querySelectorAll("a.fm-fx[data-id]").forEach((a) => {
      const q = (sel) => a.querySelector(sel);
      const all = (sel) => [...a.querySelectorAll(sel)].map((b) => clean(b.textContent));
      const names = all(".fm-fx-m .fm-fx-r b");
      const xg = all(".xgr-xg b").map(Number.parseFloat);
      if (names.length < 2 || xg.length < 2 || xg.some(Number.isNaN)) return;
      const ts = q("time[data-ts]");
      const sec = ts ? Number(ts.getAttribute("data-ts")) : Number.NaN;
      const id = a.getAttribute("data-id");
      const sc = all(".fm-fx-m .fm-fx-r em.sc").map(num);
      const gl = all(".xgr-gl b").map(num);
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
        p: all(".xgr-1x2 b").map(num),
        o25: gl[0] ?? null,
        btts: gl[1] ?? null,
        pick: readPick(q(".xgr-pk")),
        league: textIn(lg, "a, b"),
        country: textIn(lg, "small"),
        status: ts ? "" : textIn(a, ".fm-fx-t"),
        score: sc.length === 2 && sc.every((n2) => n2 !== null) ? sc : null,
        note: textIn(a, ".fm-fx-m .xt")
      });
    });
    return { date: titleDate(doc.title), games: [...games.values()], next: restOf(doc) };
  }

  // src/domain/xg/xg-store.js
  var xgSettings = () => read("xgSettings");
  function saveXgSettings(patch) {
    write("xgSettings", { ...xgSettings(), ...patch });
  }
  var keptDay = (date) => read("xgDays")[date];
  var keepDay = (date, rec) => write("xgDays", { ...read("xgDays"), [date]: rec });

  // src/domain/xg/xg.js
  var MAX_PARTS = 4;
  var xgDiff = (x) => Math.round((x.home - x.away) * 100) / 100;
  var fmtDiff = (d) => (d > 0 ? "+" : d < 0 ? "−" : "") + Math.abs(d).toFixed(2);
  var FRESH_OPEN = 30 * MINUTE;
  var FRESH_DONE = DAY2;
  var GAP4 = 1500;
  var dayOf = (info, pageDate) => info && info.utc ? xgDateOf(info.utc) : pageDate;
  function datesFor(infos, pageDate) {
    const set = new Set(infos.map((i) => dayOf(i, pageDate)));
    if (!set.size) set.add(pageDate);
    return [...set].sort(ascending);
  }
  function isFresh2(rec, date, now = Date.now()) {
    if (!rec) return false;
    if (rec.next && rec.from !== dayUrl(date, now)) return false;
    return now - rec.at < (date < xgDateOf(now) ? FRESH_DONE : FRESH_OPEN);
  }
  var readPage = async (url) => readDay(new DOMParser().parseFromString(await getText(url, { gapMs: GAP4 }), "text/html"));
  async function firstPart(date) {
    const kept = keptDay(date);
    if (isFresh2(kept, date)) return kept;
    try {
      const from = dayUrl(date);
      const list2 = await readPage(from);
      if (list2.date && list2.date !== date) throw new Error(`xGaura sent the list for ${list2.date} instead of ${date}`);
      const rec = { at: Date.now(), games: list2.games, next: list2.next, from };
      keepDay(date, rec);
      return rec;
    } catch (err) {
      if (kept) return { ...kept, next: null };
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
  function inFBrefOrder(game, swapped) {
    const turned = (list2) => swapped ? [...list2].reverse() : list2;
    const [home, away] = turned([game.xh, game.xa]);
    const [homeName, awayName] = turned([game.h, game.a]);
    return {
      home,
      away,
      names: { home: homeName, away: awayName },
      p: turned(game.p || []),
      score: game.score && turned(game.score),
      game,
      swapped
    };
  }
  function xgFor(info, pageDate, games) {
    const fixture = { utc: info.utc, date: pageDate, home: withAliases(info.homeNames), away: withAliases(info.awayNames) };
    const candidates = games.map((g) => ({ utc: g.t, near: g.t || Date.parse(g.day + "T12:00:00Z"), home: [g.h], away: [g.a], game: g }));
    const hit = findSameMatch(fixture, candidates, { oneTeam: true });
    return hit ? inFBrefOrder(hit.candidate.game, hit.swapped) : null;
  }
  function keptXgKickOff(info) {
    const date = info.utc ? xgDateOf(info.utc) : info.date;
    const list2 = keptDay(date);
    const found = list2 && xgFor(
      info,
      date,
      list2.games.map((g) => ({ ...g, day: date }))
    );
    return found && found.game.t || null;
  }

  // src/domain/xg/xg-ui/columns.js
  var ALL = [
    { label: "HxG", tip: "Home team’s expected goals (xGaura model)" },
    { label: "AxG", tip: "Away team’s expected goals (xGaura model)" },
    { label: "xGdiff", tip: "xGdiff = HxG − AxG: positive = home team better, negative = away team better" }
  ];
  var shown2 = () => ({ full: ALL, basic: ALL.slice(0, 2), diff: ALL.slice(2), off: [] })[xgSettings().show];
  var sourceOf = ({ game: g, swapped }) => `xGaura: ${g.h} v ${g.a} · xG ${g.xh.toFixed(2)}–${g.xa.toFixed(2)}${swapped ? " (listed the other way round)" : ""}`;
  var gameTitle = (x) => `${sourceOf(x)}
${XG_ORIGIN}${x.game.path}`;
  function diffContent(x, info) {
    const d = xgDiff(x);
    const [sign, who] = [
      ["away", `advantage ${info.awayNames[0]} (away)`],
      ["level", "level"],
      ["home", `advantage ${info.homeNames[0]} (home)`]
    ][Math.sign(d) + 1];
    const sum = `xGdiff = HxG − AxG = ${x.home.toFixed(2)} − ${x.away.toFixed(2)} = ${fmtDiff(d)}`;
    return { v: fmtDiff(d), sign, title: `${sum} · ${who}
${sourceOf(x)}` };
  }
  function createXgColumns({ infoOf: infoOf2, pageDate }) {
    let games = null;
    let short = false;
    let loading2 = null;
    let infosAtLoad = [];
    const paired = /* @__PURE__ */ new Map();
    function place(row3, heading2, columns) {
      const onNew = (cell, { label }) => cell.setAttribute("data-col", label);
      const cells3 = extraCells(row3, { cls: "fd-xg-col", columns, heading: heading2, onNew });
      row3.append(...cells3);
      return cells3;
    }
    function pairing(info) {
      if (!paired.has(info.id)) paired.set(info.id, xgFor(info, pageDate, games));
      return paired.get(info.id);
    }
    function content(label, x, info) {
      if (!info) return { v: "", title: "" };
      const shows = valueOf(label, x, info);
      return x && isHidden(info.id) ? { ...shows, title: "The team names are hidden (👁 shows them)" } : shows;
    }
    function valueOf(label, x, info) {
      if (!x) {
        const partly = "Not found: part of xGaura’s list could not be read. Reload the page to try again.";
        return { v: "", title: short ? partly : "Not on xGaura’s list" };
      }
      return label === "xGdiff" ? diffContent(x, info) : { v: (label === "HxG" ? x.home : x.away).toFixed(2), title: gameTitle(x) };
    }
    function fill2(c, { v, title, sign }) {
      c.setAttribute("data-v", v);
      c.title = title;
      if (sign) c.setAttribute("data-sign", sign);
      else c.removeAttribute("data-sign");
    }
    function render() {
      const cols = shown2();
      if (!cols.length || !games || !games.length) {
        document.querySelectorAll(".fd-xg-col").forEach((c) => c.remove());
        return;
      }
      scheduleTables().forEach((t) => {
        t.querySelectorAll("thead tr").forEach((tr) => place(tr, true, cols));
        t.querySelectorAll("tbody tr").forEach((tr) => {
          const cells3 = place(tr, false, cols);
          const info = infoOf2(tr);
          const x = info ? pairing(info) : null;
          cells3.forEach((c, i) => fill2(c, content(cols[i].label, x, info)));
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

  // src/domain/xg/xg-ui/h2h-card.js
  var XG_CARD_CSS = `
#fd-xg{flex:1 1 360px;min-width:300px;padding:2px 0 2px 14px;border-left:1px solid ${COLOR.rowLine}}
#fd-xg .fd-xg-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:4px}
#fd-xg .fd-xg-h{font-weight:bold}
/* The star takes no room (its width and the gap are taken back) and stands to the left of the odds: they stay where they are without it. */
#fd-xg .fd-save-btn{position:relative;left:-34px;align-self:flex-end;box-sizing:border-box;width:30px;margin:0 -40px 0 auto;padding:0 0 3px;font-size:24px}
#fd-xg .fd-xg-odds{display:flex;align-items:flex-end;gap:6px}
#fd-xg .fd-xg-odds .fd-xg-c b{background:#fff;border:1px solid ${COLOR.line};min-width:34px}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b{cursor:pointer}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b:hover{border-color:${COLOR.panelGreen}}
#fd-xg .fd-xg-odds .fd-xg-c.fd-picked b{background:${COLOR.panelGreen};border-color:${COLOR.panelGreen};color:#fff;font-weight:bold}
#fd-xg .fd-xg-odds > small{font-size:10px;color:${COLOR.quiet};padding-bottom:5px}
#fd-xg .fd-xg-nodds{font-size:11px;color:${COLOR.quiet};max-width:220px;text-align:right}
#fd-xg .fd-xg-lg{color:${COLOR.quiet};font-size:12px;margin-bottom:6px}
#fd-xg .fd-xg-grid{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#fd-xg .fd-xg-teams{display:grid;grid-template-columns:auto auto;column-gap:8px;row-gap:2px;font-size:13px}
#fd-xg .fd-xg-teams .fd-xg-n{font-weight:600}
#fd-xg .fd-xg-teams .fd-xg-v{text-align:right;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-sc{font-weight:bold}
#fd-xg .fd-xg-cells{display:flex;gap:4px;align-items:flex-end}
#fd-xg .fd-xg-c{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-xg .fd-xg-c small{font-size:10px;color:${COLOR.quiet}}
#fd-xg .fd-xg-c b{display:inline-block;min-width:30px;padding:4px 2px;text-align:center;border-radius:5px;background:#e6e3fb;color:${COLOR.text};font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-goals .fd-xg-c b{background:#d6e2ec}
#fd-xg .fd-xg-c.fd-top b{outline:2px solid #7c6ff7}
#fd-xg .fd-xg-diff{font-size:12px;color:${COLOR.quiet}}
#fd-xg .fd-xg-diff b[data-sign="home"]{color:${COLOR.panelGreen}}#fd-xg .fd-xg-diff b[data-sign="away"]{color:${COLOR.awayBetter}}
#fd-xg .fd-xg-pick{border-left:3px solid #7c6ff7;border-radius:5px;background:#f6f5fe;padding:4px 8px;font-size:12px;line-height:1.35}
#fd-xg .fd-xg-pick small{display:block;color:${COLOR.quiet};text-transform:uppercase;letter-spacing:.04em;font-size:10px}
#fd-xg .fd-xg-pick .fd-ev-up{color:${COLOR.panelGreen}}#fd-xg .fd-xg-pick .fd-ev-dn{color:${COLOR.red}}
#fd-xg .fd-xg-foot{margin-top:6px;font-size:12px}
#fd-xg .fd-xg-note{color:${COLOR.quiet};font-size:12px}
`;
  var pct = (n2) => n2 === null || n2 === void 0 ? "–" : `${n2}`;
  function kickOffPart(match, xgaura) {
    const odds = keptKickOff(match);
    const [first, ...rest] = kickOffTimes([
      { source: "odds site", utc: odds && odds.utc },
      { source: "FBref", utc: match.utc },
      { source: "xGaura", utc: xgaura }
    ]);
    if (!first) return "";
    const others = rest.map((t) => `${t.sources.join(", ")}: ${localClock(t.utc)}`).join(", ");
    const age = first.sources.includes("odds site") ? `, fetched ${ago(odds.at)} ago (↻ on the day’s matches page gets the latest)` : "";
    return el(
      "span",
      { title: `Kick-off according to ${first.sources.join(", ")}${age}` },
      localClock(first.utc) + (others ? ` (${others})` : "")
    );
  }
  function cells2(labels, values, cls, top2 = -1) {
    return el(
      "span",
      { class: `fd-xg-cells ${cls}` },
      labels.map(
        (l, i) => el("span", { class: `fd-xg-c${i === top2 ? " fd-top" : ""}` }, el("small", {}, l), el("b", {}, pct(values[i])))
      )
    );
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
      return v ? v.toFixed(2) : null;
    });
    const matchId = match.matchId || null;
    const picked = matchId ? selectedOdds()[matchId] : null;
    const at = o.at ? ` · fetched ${localStamp(o.at)}` : "";
    return el(
      "span",
      { class: "fd-xg-odds", title: `${o.source} · ${o.league}${at}` },
      el(
        "span",
        { class: "fd-xg-cells" },
        OUTCOMES.map((c, i) => {
          const can = !!matchId && vals[i] !== null;
          return el(
            "span",
            {
              class: `fd-xg-c${can ? " fd-pickable" : ""}${can && picked === c.label ? " fd-picked" : ""}`,
              on: {
                click: () => {
                  if (!can) return;
                  toggleSelectedOdd(matchId, c.label);
                  refreshOdds(match);
                }
              }
            },
            el("small", {}, c.label),
            el("b", {}, pct(vals[i]))
          );
        })
      ),
      el("small", {}, o.source || "avg"),
      matchId ? "" : el("small", { title: NO_PICK }, " (not selectable)")
    );
  }
  var NO_PICK = "Open this page from the day’s matches (its Head-to-Head link) to select an odd; then it counts as a pick everywhere.";
  function refreshOdds(match) {
    const old = document.querySelector("#fd-xg .fd-xg-top > .fd-xg-odds, #fd-xg .fd-xg-top > .fd-xg-nodds");
    if (old && match) old.replaceWith(oddsRow(match) || "");
  }
  var top = (title, match, star) => el("div", { class: "fd-xg-top" }, el("div", { class: "fd-xg-h" }, title), star, match ? oddsRow(match) : "");
  function teamsPart(match, { home, away, names, score }) {
    const line2 = (name, listed, xg, i) => [
      el("span", { class: "fd-xg-n", title: `xGaura: ${listed}` }, name),
      el("span", { class: "fd-xg-v" }, xg.toFixed(2), score ? el("span", { class: "fd-xg-sc" }, `  ${score[i]}`) : "")
    ];
    return el("span", { class: "fd-xg-teams" }, line2(match.home, names.home, home, 0), line2(match.away, names.away, away, 1));
  }
  function pickPart(pk) {
    if (!pk || !pk.label) return "";
    const ev = pk.ev ? el("span", { class: /^[-−]/.test(pk.ev) ? "fd-ev-dn" : "fd-ev-up" }, ` EV ${pk.ev}`) : "";
    return el(
      "span",
      { class: "fd-xg-pick" },
      el("small", {}, pk.verdict || "Model pick"),
      el("b", {}, pk.label),
      el("br"),
      pk.prob !== null ? `${pk.prob}%` : "",
      pk.odds !== null ? ` @${pk.odds.toFixed(2)}` : "",
      ev
    );
  }
  function card(box2, match, x, star) {
    const { game: g, p } = x;
    const d = xgDiff(x);
    const fav = p.length === 3 ? p.indexOf(Math.max(...p)) : -1;
    const when = g.status || kickOffPart(match, g.t);
    box2.replaceChildren(
      top(`xG ${match.home} vs ${match.away}`, match, star),
      el(
        "div",
        { class: "fd-xg-lg" },
        [g.country, g.league].filter(Boolean).join(" · ") + (when ? " · " : ""),
        when,
        x.swapped ? " · listed the other way round on xGaura" : ""
      ),
      el(
        "div",
        { class: "fd-xg-grid" },
        teamsPart(match, x),
        cells2(["1", "X", "2"], p, "fd-xg-1x2", fav),
        cells2(["O2.5", "BTTS"], [g.o25, g.btts], "fd-xg-goals"),
        pickPart(g.pick)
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
  async function showXgCard(wrap, match, star = null) {
    if (xgSettings().show === "off") return;
    const box2 = el("div", { id: "fd-xg" });
    wrap.append(box2);
    onChange("selectedOdds", (remote) => {
      if (remote) refreshOdds(match);
    });
    const note = (text3) => box2.replaceChildren(
      top(match ? `xG ${match.home} vs ${match.away}` : "xG (xGaura)", match, star),
      el("p", { class: "fd-xg-note" }, text3)
    );
    if (!match) {
      note("No upcoming game found for this pair. Open the page from the day’s matches to see xGaura’s numbers.");
      return;
    }
    note("Loading…");
    const utc = match.utc || (keptKickOff(match) || {}).utc || null;
    const date = utc ? xgDateOf(utc) : match.date;
    const info = { utc, homeNames: match.homeNames, awayNames: match.awayNames };
    try {
      const { games, short } = await loadDay(date, [info]);
      const x = xgFor(info, date, games);
      if (x) card(box2, match, x, star);
      else if (short) note("Not found: part of xGaura’s list could not be read. Reload the page to try again.");
      else note("This game is not on xGaura’s list.");
    } catch (err) {
      note(`Could not read xGaura’s list: ${err.message}`);
    }
  }

  // src/domain/xg/xg-ui/settings-section.js
  var CHOICES = [
    ["full", "HxG · AxG · xGdiff"],
    ["basic", "HxG · AxG"],
    ["diff", "xGdiff"],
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

  // src/domain/xg/xg-ui/styles.js
  var XG_COLUMNS_CSS = `
    /* Values are drawn from data attributes, so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-xg-col, td.fd-xg-col { min-width: 2.6em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-xg-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-xg-col::after { content: attr(data-label); }
    td.fd-xg-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; color: #4a3fb5; }
    td.fd-xg-col::after { content: attr(data-v); }
    td.fd-xg-col[data-sign="home"] { color: ${COLOR.panelGreen}; font-weight: 600; }
    td.fd-xg-col[data-sign="away"] { color: ${COLOR.awayBetter}; font-weight: 600; }
`;

  // src/astro/panel/styles.js
  function injectAstroStyles(t) {
    const A = "#fd-astro";
    const g = panelGreens(t.dark);
    const button2 = buttonColours(g);
    addStyles(
      "fa-style",
      `${paperPanel(A, t)}
        ${A} { position: relative; }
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
        ${A} .fa-kick-off { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0 0 14px; padding: 8px 10px; border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-kick-off label { margin: 0; cursor: pointer; }
        ${A} .fa-fix { border-top: 1px solid ${t.border}; padding-top: 12px; }
        ${A} .fa-fix-title { font-size: 12px; color: ${t.muted}; margin-bottom: 6px; }
        ${A} .fa-fix-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
        ${A} .fa-fix-row label { display: flex; flex-direction: column; gap: 2px; font-size: 11px; color: ${t.muted}; margin: 0; }
        ${A} .fa-fix-row input { width: 140px; padding: 6px 8px; font: inherit; font-size: 13px; color: ${t.text}; background: ${t.bg};
               border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-btn { padding: 6px 12px; font: inherit; font-size: 12px; font-weight: bold; border-radius: 4px; cursor: pointer;
               border: 1px solid ${g.fill}; ${button2.soft} }
        ${A} .fa-btn.fa-solid { ${button2.solid} }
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
    `
    );
  }

  // src/astro/zodiac.js
  var SIGNS2 = [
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
      name: SIGNS2[index],
      glyph: SIGN_GLYPHS[index],
      deg,
      min,
      text: `${deg}°${String(min).padStart(2, "0")}′ ${SIGNS2[index]}`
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
      return { ...x, sig, key: `${[x.a, x.b].sort(ascending).join("|")}|${x.type}|${x.applying ? "A" : "S"}` };
    }).filter(Boolean);
  }
  function mergeAspects(charts) {
    const table2 = [];
    for (const { label, chart, rows } of charts) {
      for (const x of significatorAspects(chart, rows)) {
        let row3 = table2.find((r) => r.key === x.key);
        if (!row3) {
          row3 = { key: x.key, sig: x.sig, text: x.text, orbs: {} };
          table2.push(row3);
        }
        row3.orbs[label] = formatOrb(x.orb);
      }
    }
    table2.sort((p, q) => SIG_SORT.indexOf(p.sig) - SIG_SORT.indexOf(q.sig) || ascending(p.text, q.text));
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
    return `${SIGNS2[i]} ${d}°${String(m).padStart(2, "0")}′`;
  }
  var pct2 = (s) => `${Math.round(s * 100)}%`;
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
        planets: placed.filter((x) => x.at.house === house).map((x) => ({ name: x.p.name, text: `${x.p.name} (${pct2(x.at.strength)}${x.at.sandhi ? ", sandhi" : ""})` })),
        ruler: {
          name,
          retro,
          station,
          house: r ? r.at.house : null,
          strength: r ? r.at.strength : null,
          text: r ? `${name}${mark}, ${ordinal(r.at.house)} (${pct2(r.at.strength)})` : name
        }
      };
    });
    return { frame, rows };
  }

  // src/astro/panel/board.js
  var num2 = (x, d = 4) => typeof x === "number" && Number.isFinite(x) ? x.toFixed(d) : "—";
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
  var n = (text3) => ({ text: text3, cls: "fa-num" });
  var significators = (rows, planets) => table(
    ["House", "Designate", "Planets", "Ruler"],
    rows.map((r) => [n(String(r.house)), r.designate, planets(r).join("; ") || "—", rulerCell(r)])
  );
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
  var backButton = (back) => button("← Back", back, { class: "fa-btn" });
  function positionsBox(charts) {
    const angle = (name, lon, chart) => [
      name,
      n(`${num2(lon)}°`),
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
          el("div", { class: "fa-box-sub" }, `${label}: Julian day ${num2(chart.jd, 6)}`),
          table(
            ["Point", "Longitude", "Sign", "Latitude", "Speed (°/day)", "House"],
            [
              ...chart.planets.map((p) => [
                p.name,
                n(`${num2(p.lon)}°`),
                `${p.sign.glyph} ${p.sign.text}${p.retro ? " ℞" : ""}`,
                n(`${num2(p.lat)}°`),
                n(num2(p.speed)),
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
  var kickOffText = (according) => according ? `kick-off according to ${according}` : "kick-off";
  function showWholeSignBoard(page, { game, utc, according, lat, lon, back, sripati }) {
    const names = teamNames(game);
    page.replaceChildren(
      el("h3", { class: "fd-title" }, `🔭 Astro — ${names.teamA} v ${names.teamB}`, game.women ? womenBadge() : null),
      el(
        "p",
        { class: "fa-muted" },
        `T = ${utcStamp(utc)} (${kickOffText(according)}) · T60 = ${utcClock(utc + HOUR)} · ${lat.toFixed(4)}, ${lon.toFixed(4)} · whole-sign houses · @swisseph/browser ${SWE_VERSION}`,
        el("span", { class: "fa-eph" })
      ),
      el("div", { class: "fa-status" }, "Loading the Swiss Ephemeris…"),
      actions(backButton(back))
    );
    const status = page.querySelector(".fa-status");
    const times = [
      ["T", "Inception", utc],
      ["T60", "Inception + 60 minutes", utc + HOUR]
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
                significators(c.rows, (r) => r.planets),
                `${utcClock(c.utc)} · Ascendant ${signOf(c.chart.asc).glyph} ${signOf(c.chart.asc).text}`
              )
            ),
            aspectsBox(mergeAspects(charts))
          ),
          positionsBox(charts)
        );
        page.querySelector(".fa-actions").replaceWith(
          actions(
            backButton(back),
            button("Sripati →", () => sripati(charts), { class: "fa-btn fa-solid fa-next" })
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
  function showSripatiBoard(page, { game, charts, according, back }) {
    const names = teamNames(game);
    const sr = charts.map((c) => ({ ...c, ...sripatiTable(c.chart, names) }));
    page.replaceChildren(
      el("h3", { class: "fd-title" }, `🔭 Astro — Sripati — ${names.teamA} v ${names.teamB}`, game.women ? womenBadge() : null),
      el(
        "p",
        { class: "fa-muted" },
        `T = ${utcStamp(charts[0].utc)} (${kickOffText(according)}) · T60 = ${utcClock(charts[1].utc)} · Sripati houses, rebuilt from the Ascendant and MC · a planet under 5% strength is at the sandhi (house junction) and gives no effect`
      ),
      el(
        "div",
        { class: "fa-board" },
        ...sr.map(
          (c) => box(
            `Sripati Table of Significators — ${c.label} (${c.desc})`,
            significators(c.rows, (r) => r.planets.map((p) => p.text)),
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
      actions(backButton(back))
    );
  }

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
    })).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon)).sort((a, b) => Number(b.stadium) - Number(a.stadium));
  }

  // src/adapters/sources/wikidata.js
  var SPARQL = "https://query.wikidata.org/sparql";
  var API3 = "https://www.wikidata.org/w/api.php";
  var HEADERS2 = { "Api-User-Agent": "FBref-Tools-userscript/1 (personal use)" };
  var GAP5 = 300;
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
    const json = await getJSON(`${SPARQL}?format=json&query=${encodeURIComponent(teamQuery(squadId))}`, { headers: HEADERS2, gapMs: GAP5 });
    return parseTeam(json);
  }
  async function searchVenue(name) {
    const s = await getJSON(
      `${API3}?action=wbsearchentities&format=json&origin=*&type=item&limit=7&language=en&uselang=en&search=${encodeURIComponent(name)}`,
      { headers: HEADERS2, gapMs: GAP5 }
    );
    const ids = (s && s.search || []).map((x) => x.id).filter(Boolean);
    if (!ids.length) return [];
    const e = await getJSON(
      `${API3}?action=wbgetentities&format=json&origin=*&props=claims|labels|aliases|descriptions&ids=${ids.join("|")}`,
      { headers: HEADERS2, gapMs: GAP5 }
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

  // src/astro/place-store.js
  var vkey = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  var geoSettings = () => read("placeSettings");
  var saveGeoSettings = (patch) => write("placeSettings", { ...geoSettings(), ...patch });
  var manualPlaces = () => read("venueFixes");
  var fixFor = (venue) => manualPlaces()[vkey(venue)];
  function setManualPlace(venue, place) {
    const all = manualPlaces();
    if (place) all[vkey(venue)] = { ...place, at: Date.now() };
    else delete all[vkey(venue)];
    write("venueFixes", all);
    const cache = read("venues");
    Object.keys(cache).filter((k) => k.startsWith(vkey(venue) + "|")).forEach((k) => delete cache[k]);
    write("venues", cache);
  }
  function keep(item, key, found) {
    const all = read(item);
    all[key] = { ...found, at: Date.now() };
    write(item, all);
  }
  var keptTeam2 = (squadId) => read("venueTeams")[squadId];
  var keepTeam2 = (squadId, team) => keep("venueTeams", squadId, { team });
  var placeKey = (venue, squadId) => `${vkey(venue)}|${squadId || ""}`;
  var keptPlace = (key) => read("venues")[key];
  var keepPlace = (key, place) => keep("venues", key, place);

  // src/astro/geo.js
  var TEAM_TTL = 90 * DAY2;
  var MISS_TTL = 7 * DAY2;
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
  function parseCoordinates(text3) {
    const s = String(text3 || "").replace(/\s+/g, " ").trim();
    const m = s.match(/(-?\d{1,2}(?:\.\d+)?)(?: ?, ?| )(-?\d{1,3}(?:\.\d+)?)/) || s.match(/[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/) || s.match(/@(-?[\d.]+),(-?[\d.]+)/);
    if (!m) return null;
    const lat = +m[1], lon = +m[2];
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }
  function readCoordinates(latText, lonText) {
    const [lat, lon] = [latText, lonText].map((text3) => text3.trim() ? Number(text3.replace(",", ".")) : Number.NaN);
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }
  var teamPromises = /* @__PURE__ */ new Map();
  function teamFor(squadId) {
    if (!squadId) return Promise.resolve(null);
    const hit = keptTeam2(squadId);
    if (hit && Date.now() - hit.at < (hit.team ? TEAM_TTL : MISS_TTL)) return Promise.resolve(hit.team);
    if (!teamPromises.has(squadId)) {
      teamPromises.set(
        squadId,
        teamByFbrefId(squadId).then((team) => {
          keepTeam2(squadId, team);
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
  var cachedTeam = (squadId) => (keptTeam2(squadId) || { team: null }).team;
  async function resolvePlace(row3) {
    const k = placeKey(row3.venue, row3.homeSquad);
    const fix = fixFor(row3.venue);
    if (fix) return { level: "high", lat: fix.lat, lon: fix.lon, label: fix.label || row3.venue, source: "manual", note: "Your fix" };
    if (!row3.venue) return { level: "none", note: "FBref gives no venue for this match." };
    const forDate = (base) => base.source === "ground" ? groundAnswer(cachedTeam(row3.homeSquad), row3.venue, row3.date) || { level: "none", note: "Home ground not known." } : base;
    const hit = keptPlace(k);
    const fresh2 = hit && (hit.level !== "none" || Date.now() - hit.at < MISS_TTL) && (hit.source !== "ground" || cachedTeam(row3.homeSquad));
    if (fresh2) return forDate(hit);
    if (!rowPromises.has(k)) {
      rowPromises.set(
        k,
        lookUp(row3).then((res) => {
          if (!res.failed) keepPlace(k, res.source === "ground" ? { source: "ground", level: "medium" } : res);
          return res;
        }).finally(() => rowPromises.delete(k))
      );
    }
    return forDate(await rowPromises.get(k));
  }
  function named(places, venue) {
    const [best] = places.map((p) => ({ p, s: bestName(p.names, venue) })).sort((a, b) => b.s - a.s);
    return best && best.s >= NAME_OK ? best.p : null;
  }
  var sure = ({ lat, lon, label, qid: qid2 }, of = "") => ({
    level: "high",
    lat,
    lon,
    label,
    qid: qid2,
    source: "wikidata",
    note: `Wikidata: ${label}${of}`
  });
  async function onOpenStreetMap(venue) {
    const [p] = await searchPlace(venue);
    if (!p) return null;
    return {
      level: p.stadium ? "medium" : "low",
      lat: p.lat,
      lon: p.lon,
      label: p.name.split(",")[0],
      source: "osm",
      note: `OpenStreetMap search for "${venue}": ${p.name}${p.stadium ? "" : " (not marked as a stadium)"}. ${OSM_CREDIT}`
    };
  }
  async function lookUp({ venue, homeSquad, date }) {
    const errors = [];
    const tryTo = async (what, ask2) => {
      try {
        return await ask2();
      } catch (e) {
        errors.push(`${what}: ${e.message}`);
        return null;
      }
    };
    const team = await tryTo("Wikidata team", () => teamFor(homeSquad));
    const home = team && named(team.grounds, venue);
    if (home) return sure(home, `, home ground of ${team.name}`);
    const found = await tryTo("Wikidata search", async () => named(await searchVenue(venue), venue));
    if (found) return sure(found);
    const ground = groundAnswer(team, venue, date);
    if (ground) return ground;
    const osm = geoSettings().osm && await tryTo("OpenStreetMap", () => onOpenStreetMap(venue));
    if (osm) return osm;
    if (errors.length) return { level: "none", failed: true, note: `Look-up failed (${errors.join("; ")}). Will retry next time.` };
    return { level: "none", note: `"${venue}" was not found. Click to enter it yourself.` };
  }

  // src/astro/panel/place-form.js
  var LEVEL = { high: "sure", medium: "likely", low: "uncertain", none: "not found" };
  var mapLink = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;
  function placeParts({ lat, lon, level, note }) {
    if (lat === void 0) return [el("span", { class: "fa-warn" }, "⚠️ " + note), " Enter the coordinates below."];
    return [
      el("strong", {}, `${lat.toFixed(4)}, ${lon.toFixed(4)}`),
      " ",
      el("span", { class: `fa-level fa-${level}` }, LEVEL[level]),
      " ",
      el("a", { href: mapLink(lat, lon), target: "_blank", rel: "noopener", title: "Check on the map" }, "map ↗"),
      el("div", { class: "fa-note" }, note)
    ];
  }
  function createPlaceForm(game, onContinue) {
    const venue = game.venue || `${game.home} home`;
    const found = el("dd", { class: "fa-place" }, "Looking up…");
    const lat = el("input", { type: "text", inputMode: "decimal", placeholder: "e.g. 53.5096", "aria-label": "Latitude" });
    const lon = el("input", { type: "text", inputMode: "decimal", placeholder: "e.g. -1.1139", "aria-label": "Longitude" });
    const message = el("span", { class: "fa-msg" });
    const coordinates = () => readCoordinates(lat.value, lon.value);
    const fill2 = (c) => {
      lat.value = c.lat;
      lon.value = c.lon;
    };
    const paste = (e) => {
      const c = parseCoordinates(e.clipboardData.getData("text"));
      if (!c) return;
      e.preventDefault();
      fill2(c);
    };
    [lat, lon].forEach((field) => field.addEventListener("paste", paste));
    function say(text3, kind = "") {
      message.className = kind ? `fa-msg fa-${kind}` : "fa-msg";
      message.textContent = text3;
    }
    function show(place) {
      if (place.lat !== void 0) fill2(place);
      found.replaceChildren(...placeParts(place));
    }
    function lookUp2() {
      found.textContent = "Looking up…";
      resolvePlace({ venue, homeSquad: game.homeSquad, date: game.date }).then(
        show,
        (err) => show({ level: "none", note: `Look-up failed: ${err.message}` })
      );
    }
    function save() {
      const c = coordinates();
      if (!c) return say("Enter a latitude (−90 to 90) and a longitude (−180 to 180).", "err");
      setManualPlace(venue, { ...c, label: game.venue || "" });
      say("Saved for this venue.", "ok");
      lookUp2();
    }
    function reset() {
      setManualPlace(venue, null);
      say("Your fix removed.");
      lookUp2();
    }
    const fields = el(
      "div",
      { class: "fa-fix" },
      el("div", { class: "fa-fix-title" }, "Location wrong? Enter it here (kept for this venue):"),
      el(
        "div",
        { class: "fa-fix-row" },
        el("label", {}, "Latitude", lat),
        el("label", {}, "Longitude", lon),
        button("Save", save, { class: "fa-btn fa-solid" }),
        button("Use looked-up", reset, { class: "fa-btn", title: "Forget your fix and look the venue up again" }),
        button("Continue →", onContinue, {
          class: "fa-btn fa-solid fa-next",
          title: "Calculate the positions for this kick-off and place"
        })
      ),
      message
    );
    return { found, fields, coordinates, say, lookUp: lookUp2 };
  }

  // src/astro/panel/panel.js
  var strong = (text3) => el("strong", {}, text3);
  var yourTime = (ms) => new Date(ms).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  function offsetOf({ utc, localTime }) {
    const offset = utc ? utcOffsetMinutes(utc, localTime) : null;
    if (offset === null) return "unknown (no kick-off time)";
    const title = `FBref: venue time ${localTime} = ${utcClock(utc)}`;
    return el("span", { title }, strong(formatOffset(offset)), " at the venue that day");
  }
  var aboutGame = (game) => [
    ["Game", strong(`${game.home} v ${game.away}`)],
    ["Competition", [game.comp, game.round !== game.comp && game.round].filter(Boolean).join(" · ") || "—"],
    ["Date", `${longDate(game.date)} (${game.date})`],
    ["Venue", game.venue || "—"],
    ["Local kick-off", game.localTime ? el("span", {}, strong(game.localTime), " venue time") : "not on FBref yet"],
    ["UTC offset", offsetOf(game)],
    ["Kick-off (UTC)", game.utc ? strong(utcStamp(game.utc)) : "—"],
    ["Your time", game.utc ? yourTime(game.utc) : "—"]
  ];
  function kickOffWarning(times, fromFbref, onChoose) {
    const option = (time, n2) => el(
      "label",
      { title: `${yourTime(time.utc)} · ${utcStamp(time.utc)}` },
      el("input", { type: "radio", name: "fa-kick-off", checked: n2 === 0, on: { change: () => onChoose(time) } }),
      strong(localClock(time.utc)),
      ` ${time.sources.join(", ")}`
    );
    const why = fromFbref ? "⚠️ Kick-off differs (your time)." : "⚠️ FBref has no kick-off time yet (your time).";
    return el(
      "div",
      { class: "fa-kick-off", role: "radiogroup" },
      el("span", { class: "fa-warn" }, why),
      " Calculate with:",
      times.map(option)
    );
  }
  function gamePages(game, times) {
    const [first, wholeSign, sripati] = [false, true, true].map((hidden) => el("div", { class: "fa-page", hidden }));
    const pages = [first, wholeSign, sripati];
    const show = (page) => pages.forEach((p) => p.hidden = p !== page);
    const doubtful = times.length > 1 || !game.utc && times.length > 0;
    let [kickOff] = times;
    const form = createPlaceForm(game, () => {
      if (!kickOff) return form.say("No kick-off time on FBref yet, so there is nothing to calculate.", "err");
      const place = form.coordinates();
      if (!place) return form.say("Enter a latitude and longitude first.", "err");
      const according = doubtful ? kickOff.sources.join(", ") : "";
      show(wholeSign);
      showWholeSignBoard(wholeSign, {
        game,
        utc: kickOff.utc,
        according,
        ...place,
        back: () => show(first),
        sripati: (charts) => {
          show(sripati);
          showSripatiBoard(sripati, { game, charts, according, back: () => show(wholeSign) });
        }
      });
    });
    first.append(
      el("h3", { class: "fd-title" }, "🔭 Astro — next game", game.women ? womenBadge() : null),
      el(
        "dl",
        { class: "fa-grid" },
        aboutGame(game).flatMap(([name, value]) => [el("dt", {}, name), el("dd", {}, value)]),
        el("dt", {}, "Location"),
        form.found
      ),
      doubtful ? kickOffWarning(times, !!game.utc, (time) => kickOff = time) : "",
      form.fields
    );
    return { pages, lookUp: form.lookUp };
  }
  var fbrefOnly = (game) => kickOffTimes([{ source: "FBref", utc: game.utc }]);
  function openAstroPanel(kickOffsOf2 = fbrefOnly) {
    if (document.getElementById("fd-astro")) return;
    const table2 = historyTable();
    if (!table2) {
      alert("⚠️ No match history table found on this page.");
      return;
    }
    injectAstroStyles(readTheme(table2));
    const panel = el("div", { id: "fd-astro" });
    const close = button("✕", () => panel.remove(), { class: "fa-close", title: "Close" });
    const anchor = document.getElementById("fd-dashboard") || table2;
    anchor.parentNode.insertBefore(panel, anchor);
    const game = nextGame(readUpcoming(table2), todayISO());
    if (!game) {
      panel.append(
        close,
        el("h3", { class: "fd-title" }, "🔭 Astro"),
        el("p", { class: "fa-muted" }, "No upcoming game on this page: every row in the history already has a score.")
      );
      return;
    }
    const { pages, lookUp: lookUp2 } = gamePages(game, kickOffsOf2(game));
    panel.append(close, ...pages);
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
          { class: "fd-hint" },
          fixes.length ? `Your fixed venues: ${fixes.length}` : "No fixed venues (enter coordinates in the Astro tab to fix one)."
        ),
        fixes.length ? button(
          "Clear",
          () => {
            if (confirm(`Remove your ${fixes.length} fixed venue(s)?`)) {
              fixes.forEach((v) => setManualPlace(v, null));
              rerender();
            }
          },
          { class: "fd-small-btn", title: fixes.join("\n") }
        ) : null
      )
    ];
  }

  // src/pages/backup.js
  var BACKED_UP = [
    "watchlist",
    "selectedOdds",
    "powerDates",
    "oddsSettings",
    "keptOdds",
    "xgSettings",
    "worldfootballSettings",
    "worldfootballLists",
    "teamNames",
    "placeSettings",
    "venueFixes"
  ];
  function exportData(version, { withKeys = true } = {}) {
    const data = Object.fromEntries(BACKED_UP.map((name) => [name, read(name)]));
    if (!withKeys) {
      delete data.oddsSettings.apiKey;
      delete data.oddsSettings.oddspapiKey;
    }
    return { app: "fbref-tools", schema: SCHEMA, version, exportedAt: (/* @__PURE__ */ new Date()).toISOString(), data };
  }
  var itemsIn = (data) => BACKED_UP.flatMap((name) => {
    const value = data[name];
    const good = fitting(name, value);
    const sameKind = !!value && typeof value === "object" && Array.isArray(value) === Array.isArray(good);
    return sameKind ? [[name, good]] : [];
  });
  function checkBackup(backup) {
    if (!backup || backup.app !== "fbref-tools" || !backup.data || typeof backup.data !== "object")
      throw new Error("This is not an FBref Tools backup file.");
    if (backup.schema > SCHEMA) throw new Error("This backup is from a newer version. Update the script first.");
    if (backup.schema !== SCHEMA) throw new Error("This backup was made before version 3.0.0 and can no longer be restored.");
    const items = Object.fromEntries(itemsIn(backup.data));
    const count2 = (name) => Object.keys(items[name] || {}).length;
    return {
      matches: count2("watchlist"),
      selectedOdds: count2("selectedOdds"),
      powerDates: count2("powerDates"),
      leagues: count2("keptOdds"),
      hasKeys: !!items.oddsSettings && !!(items.oddsSettings.apiKey || items.oddsSettings.oddspapiKey),
      exportedAt: typeof backup.exportedAt === "string" ? backup.exportedAt : ""
    };
  }
  function importData(backup) {
    checkBackup(backup);
    for (const [name, value] of itemsIn(backup.data)) {
      if (name === "keptOdds") addKeptOdds(value);
      else if (name === "oddsSettings") {
        const { apiKey, oddspapiKey } = read(name);
        write(name, { ...value, apiKey: value.apiKey || apiKey, oddspapiKey: value.oddspapiKey || oddspapiKey });
      } else write(name, value);
    }
  }

  // src/pages/backup-section.js
  var PURGE = "Purge everything FBref Tools has saved?\n\nDeleted: watchlist, selected odds, power dates, fetched odds (buying them again costs credits), worldfootball lists, team names and venues you corrected, and all settings.\nKept: your API keys.\n\nThis cannot be undone: Export a backup first if you may want something back. The page then reloads.";
  function backupSection({ version, onImported }) {
    const status = el(
      "p",
      { class: "fd-hint" },
      "Saves your watchlist, power dates, selected and fetched odds, and settings (including your API keys) to a file. To share your setup, use “Export without keys”."
    );
    function download(withKeys) {
      const json = JSON.stringify(exportData(version, { withKeys }), null, 2);
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const name = `fbref-tools-backup-${todayISO()}${withKeys ? "" : "-without-keys"}.json`;
      const a = el("a", { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1e3);
      status.className = "fd-ok";
      status.textContent = withKeys ? "Backup downloaded. It contains your API keys: keep it private." : "Backup downloaded, without your API keys.";
    }
    function purgeAll() {
      if (!confirm(PURGE)) return;
      try {
        purge();
        location.reload();
      } catch (err) {
        status.className = "fd-err";
        status.textContent = `⚠️ The purge stopped: ${err.message}. Your API keys are kept; try again.`;
      }
    }
    const file = el("input", {
      type: "file",
      accept: "application/json,.json",
      class: "fd-file",
      on: {
        change: async (e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = "";
          if (!f) return;
          try {
            const backup = JSON.parse(await f.text());
            const s = checkBackup(backup);
            const when = s.exportedAt ? ` from ${s.exportedAt.slice(0, 10)}` : "";
            const question = `Restore this backup${when}?

${s.matches} saved match(es), ${s.powerDates} power date(s), ${s.selectedOdds} selected odd(s), odds of ${s.leagues} league(s), settings${s.hasKeys ? " and API keys" : ""}.

This replaces what is saved now. Fetched odds are added to yours; the newer prices stay.`;
            if (!confirm(question)) return;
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
        button("Export", () => download(true), { class: "fd-small-btn" }),
        button("Export without keys", () => download(false), { class: "fd-small-btn" }),
        button("Import", () => file.click(), { class: "fd-small-btn" }),
        button("Purge", purgeAll, { class: "fd-small-btn", title: "Delete everything saved except your API keys" }),
        file
      ),
      status
    ];
  }

  // src/pages/settings-view.js
  function settingsView({ version, rerender, applyOdds, applyXg = () => {
  }, applyNames, back, onImported }) {
    return el(
      "div",
      { class: "fd-settings" },
      oddsSection({ rerender, applyOdds }),
      xgSection({ applyXg }),
      hiddenNamesSection({ apply: applyNames }),
      placesSection(rerender),
      backupSection({ version, onImported }),
      el("div", { class: "fd-row fd-apart" }, button("← Back to watchlist", back, { class: "fd-small-btn" }))
    );
  }

  // src/pages/daily-stars.js
  var LATE = 250;
  function markWomen(heading2) {
    if (heading2 && !heading2.querySelector(".fbt-women")) heading2.append(womenBadge());
  }
  function createStars({ pageDate, onToggle }) {
    const infoOfStar = /* @__PURE__ */ new WeakMap();
    const stars = () => (
      /** @type {HTMLButtonElement[]} */
      [...document.querySelectorAll(".fd-save-btn")]
    );
    const infoOf2 = (tr) => infoOfStar.get(tr.querySelector(".fd-save-btn")) || null;
    function addStar(row3, info) {
      const star = starButton(() => onToggle(info));
      infoOfStar.set(star, info);
      starCell(row3).appendChild(star);
    }
    function addMissing() {
      const fresh2 = [];
      scheduleTables().forEach((table2) => {
        const compId = compIdOf(table2);
        const league2 = Odds.leagueForComp(compId);
        const women = isWomenTable(table2, compId);
        if (women) markWomen(headingOf(table2));
        table2.querySelectorAll("tbody tr").forEach((row3) => {
          if (row3.querySelector(".fd-save-btn")) return;
          const read2 = readRow(row3, { pageDate, comp: compNameOf(table2), compId, women });
          if (!read2) return;
          const info = { ...matchOf(read2), leagueKey: league2 ? league2.key : null };
          addStar(row3, info);
          fresh2.push(info);
        });
      });
      return fresh2;
    }
    function show(savedIds) {
      stars().forEach((star) => {
        const info = infoOfStar.get(star);
        if (!info) return;
        const saved = savedIds.has(info.id);
        fillStar(star, saved);
        const row3 = star.closest("tr");
        if (row3) row3.classList.toggle("fd-saved-row", saved);
      });
    }
    const infos = () => stars().map((star) => infoOfStar.get(star)).filter(Boolean);
    return { addMissing, show, infoOf: infoOf2, infos };
  }
  function onLateTables(fn) {
    const isTablePart = (node) => node instanceof Element && (/^(TABLE|TBODY|TR)$/.test(node.tagName) || !!node.querySelector("table"));
    let scheduled = false;
    new MutationObserver((mutations) => {
      if (scheduled || !mutations.some((m) => [...m.addedNodes].some(isTablePart))) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        fn();
      }, LATE);
    }).observe(document.body, { childList: true, subtree: true });
  }

  // src/pages/daily-odds.js
  function createOddsBuying({ pageDate, onBusy, onChange: onChange2 }) {
    let busy = "";
    let errors = [];
    const past = () => isPastDate(pageDate);
    const pageKeys = () => oddsTargets(pageDate).map((t) => t.key);
    const fetchMissing = () => buy2(pageKeys());
    const refreshAll = () => buy2(pageKeys(), { force: true });
    const buyLeague = (key) => buy2([key]);
    const refreshLeague = (key) => buy2([key], { force: true });
    function showBusy(text3) {
      busy = text3;
      onBusy();
    }
    async function buy2(keys, { force = false } = {}) {
      if (busy || past() || !keys.length) return;
      errors = [];
      showBusy("Fetching odds…");
      try {
        const bought = await Odds.fetchOdds(pageDate, keys, {
          force,
          onProgress: (i, n2, name) => showBusy(`Fetching odds ${i}/${n2}: ${name}…`)
        });
        errors = bought.errors;
      } catch (err) {
        errors = [err.message];
      }
      busy = "";
      onChange2();
    }
    function fetchOnOpen() {
      const s = Odds.settings();
      if (s.enabled && s.autoFetch && (s.apiKey || s.oddspapiKey))
        fetchMissing().catch((err) => console.warn("[FBref Tools] Fetching odds:", err));
    }
    async function offerToEnable({ leagueKey }) {
      const offer = enableOffer(leagueKey, pageDate, past());
      if (!offer) return;
      const yes = await askEnableLeague({ ...offer, keptAgo: offer.keptAt === null ? null : ago(offer.keptAt) });
      if (!yes) return;
      acceptOffer(offer);
      if (offer.mustBuy) await buyLeague(leagueKey);
      else onChange2();
    }
    return { status: () => ({ busy, errors }), fetchMissing, refreshAll, buyLeague, refreshLeague, fetchOnOpen, offerToEnable };
  }

  // src/domain/past-meetings/history-merge.js
  var MIN_NAME = 0.6;
  var MIN_OVERLAP = 0.6;
  var dayNum = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY2);
  var near = (a, b) => Math.abs(dayNum(a) - dayNum(b)) <= 1;
  function parseScore(s) {
    const m = String(s || "").match(/(?<!\d)(\d+)\s*[–-]\s*(\d+)/);
    return m ? [+m[1], +m[2]] : null;
  }
  function compare(fb, wf, names) {
    let found = 0, disagree = 0;
    for (const f of fb) {
      const s = parseScore(f.score);
      const w = wf.matches.find(
        (m) => near(m.date, f.dateStr) && (names[m.home] === f.home && names[m.away] === f.away || names[m.home] === f.away && names[m.away] === f.home)
      );
      if (!w) continue;
      if (s && names[w.home] === f.home && w.hg === s[0] && w.ag === s[1]) found++;
      else disagree++;
    }
    return { names, found, disagree };
  }
  var olderMeetings = (fb, wf, names) => wf.matches.filter((m) => !fb.some((f) => near(f.dateStr, m.date))).map((m) => ({
    dateStr: m.date,
    home: names[m.home],
    away: names[m.away],
    score: `${m.hg}–${m.ag}`,
    venue: "",
    comp: m.comp || "",
    source: "wf"
  }));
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
    const straight = compare(inRange, wf, { [x.id]: A, [y.id]: B });
    const swapped = compare(inRange, wf, { [x.id]: B, [y.id]: A });
    const nameScore2 = (a, b) => Math.min(bestSimilarity(variants[0], a.name), bestSimilarity(variants[1], b.name));
    const [straightNames, swappedNames] = [nameScore2(x, y), nameScore2(y, x)];
    const best = (straight.found - swapped.found || straightNames - swappedNames) >= 0 ? straight : swapped;
    out.names = best.names;
    out.overlap = { checked: inRange.length, found: best.found, disagree: best.disagree };
    if (inRange.length && best.found / inRange.length < MIN_OVERLAP)
      out.reason = `Only ${best.found} of FBref's ${inRange.length} meetings since ${first} are in the worldfootball list.`;
    if (!inRange.length && Math.max(straightNames, swappedNames) < MIN_NAME)
      out.reason = `Team names don't match: worldfootball has ${x.name} and ${y.name}, FBref has ${A} and ${B}.`;
    if (out.reason) {
      const yours = accepted ? [accepted[x.id], accepted[y.id]] : [];
      if (!(yours.includes(A) && yours.includes(B))) return out;
      out.names = accepted;
      out.byHand = true;
    }
    out.added = olderMeetings(fb, wf, out.names);
    out.ok = true;
    return out;
  }

  // src/domain/past-meetings/worldfootball-store.js
  var KEEP_HISTORIES = 300;
  var DETOUR_TTL = 3 * HOUR;
  var wfPairKey = (a, b) => [a, b].sort(ascending).join("/");
  function saveDay(date, games) {
    if (!date || !games.length) return 0;
    const days = read("worldfootballDays");
    const byId = new Map((days[date] && days[date].games || []).map((g) => [g.id, g]));
    games.forEach((g) => byId.set(g.id, g));
    days[date] = { at: Date.now(), games: [...byId.values()] };
    write("worldfootballDays", days);
    return days[date].games.length;
  }
  var savedDays = () => read("worldfootballDays");
  var fixtureOf2 = (fx) => ({ utc: fx.utc, date: fx.date, women: fx.women, home: withAliases(fx.homeNames), away: withAliases(fx.awayNames) });
  var candidateOf = (g) => ({
    utc: g.tk ? g.t : null,
    near: g.t,
    home: [g.h, g.hs],
    away: [g.a, g.as],
    women: g.g ? g.g === "female" : void 0,
    game: g
  });
  function findGame(fx, games = null) {
    const list2 = games || Object.values(savedDays()).flatMap((d) => d.games || []);
    const hit = findSameMatch(fixtureOf2(fx), list2.map(candidateOf));
    return hit ? hit.candidate.game : null;
  }
  function namesInFBrefOrder(g, swapped) {
    const { home, away } = candidateOf(g);
    return swapped ? { home: away, away: home } : { home, away };
  }
  function candidateGames(fx, games) {
    const fixture = fixtureOf2(fx);
    const scored = games.map((g) => ({ g, sc: pairTeams(fixture, candidateOf(g)) }));
    let pick;
    if (fx.utc) pick = scored.filter((x) => x.g.t && Math.abs(x.g.t - fx.utc) <= 15 * MINUTE);
    if (!pick || !pick.length) pick = scored.filter((x) => x.sc.hi >= 0.5);
    return pick.sort((a, b) => b.sc.hi + b.sc.lo - a.sc.hi - a.sc.lo).slice(0, 8).map(({ g, sc }) => ({ ...g, names: namesInFBrefOrder(g, sc.swapped) }));
  }
  function saveWorldfootballDetour(p) {
    write("worldfootballDetour", { ...p, at: Date.now() });
  }
  function currentWorldfootballDetour() {
    const p = read("worldfootballDetour");
    return p && Date.now() - p.at < DETOUR_TTL ? p : null;
  }
  function endWorldfootballDetour() {
    write("worldfootballDetour", null);
  }
  function saveHistory(rec, fbrefPair = null) {
    if (!rec.teams) return null;
    const key = wfPairKey(rec.teams[0].id, rec.teams[1].id);
    const all = read("worldfootballLists");
    const old = all[key] || {};
    const pairs = new Set(old.fbrefPairs || []);
    if (fbrefPair) pairs.add(fbrefPair);
    all[key] = { teams: rec.teams, matches: rec.matches, url: rec.url, at: Date.now(), fbrefPairs: [...pairs] };
    if (old.accepted) all[key].accepted = old.accepted;
    Object.entries(all).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(KEEP_HISTORIES).forEach(([k]) => delete all[k]);
    write("worldfootballLists", all);
    return key;
  }
  function linkHistory(wfKey, fbrefPair) {
    const all = read("worldfootballLists");
    const rec = all[wfKey];
    if (!rec || (rec.fbrefPairs || []).includes(fbrefPair)) return;
    rec.fbrefPairs = [...rec.fbrefPairs || [], fbrefPair];
    write("worldfootballLists", all);
  }
  function acceptHistory(wfKey, fbrefPair, names) {
    const all = read("worldfootballLists");
    const rec = all[wfKey];
    if (!rec) return;
    rec.accepted = { ...rec.accepted || {} };
    if (names) rec.accepted[fbrefPair] = names;
    else delete rec.accepted[fbrefPair];
    rec.fbrefPairs = [.../* @__PURE__ */ new Set([...rec.fbrefPairs || [], fbrefPair])];
    write("worldfootballLists", all);
  }
  function discardHistory(wfKey) {
    const all = read("worldfootballLists");
    if (!all[wfKey]) return;
    delete all[wfKey];
    write("worldfootballLists", all);
  }
  function historyFor(fbrefPair, [teamA, teamB]) {
    const all = read("worldfootballLists");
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
  var worldfootballSettings = () => read("worldfootballSettings");
  function saveWorldfootballSettings(patch) {
    write("worldfootballSettings", { ...worldfootballSettings(), ...patch });
  }

  // src/domain/past-meetings/meeting.js
  function goalsOf(score) {
    const [h, a] = String(score || "").replace(/[–—]/g, "-").split("-").map((x) => Number.parseInt(x, 10));
    return Number.isInteger(h) && Number.isInteger(a) ? [h, a] : null;
  }
  function meeting({ dateStr, home, away, score, venue = "", comp = "", source = "fbref" }) {
    const m = dateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const day2 = Number.parseInt(m ? m[3] : dateStr.split(/[-/]/).pop().replace(/\D/g, ""), 10);
    if (Number.isNaN(day2)) return null;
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

  // src/domain/past-meetings/match-history.js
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
    const { include } = worldfootballSettings();
    return { pairKey: pairKey2, teams, fbref, older, include, meetings: include && older.length ? [...fbref, ...older] : fbref, saved };
  }
  function settleWorldfootballDetour({ pairKey: pairKey2, saved }) {
    if (!saved || !saved.ok) return;
    if (!saved.linked) linkHistory(saved.key, pairKey2);
    const detour = currentWorldfootballDetour();
    if (detour && detour.pairKey === pairKey2 && (saved.list.at || 0) >= detour.at) endWorldfootballDetour();
  }
  var CHANGED = "fbref-tools:wf-changed";
  var historyChanged = () => document.dispatchEvent(new Event(CHANGED));
  function onHistoryChange(fn) {
    document.addEventListener(CHANGED, fn);
    onChange("worldfootballSettings", () => fn());
    onChange("worldfootballLists", () => fn());
  }

  // src/domain/past-meetings/worldfootball.js
  var WORLDFOOTBALL = "https://www.worldfootball.net";
  var WORLDFOOTBALL_DAY_PAGES = /^\/matches-today(\/.*)?$/;
  var WORLDFOOTBALL_H2H_PAGES = /^\/match-report\/[^/]+\/[^/]+\/ma\d+\/[^/]+\/head-to-head\/?$/;
  var text2 = (root, sel) => {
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
      const d = text2(cur, ".day"), mo = text2(cur, ".month").replace(".", ""), y = text2(cur, ".year");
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
        comp = text2(n2, ":scope > a") || clean(n2.textContent);
        return;
      }
      const link = n2.querySelector(".match-result a[href]") || n2.querySelector(".match-more a[href]");
      const u = link && reportPath(link.getAttribute("href"));
      const h = text2(n2, ".team-name-home") || text2(n2, ".team-shortname-home");
      const a = text2(n2, ".team-name-away") || text2(n2, ".team-shortname-away");
      const t = Date.parse(n2.getAttribute("data-datetime") || "");
      if (!u || !h || !a) return;
      games.push({
        id: n2.getAttribute("data-match_id"),
        t: Number.isNaN(t) ? null : t,
        tk: !n2.querySelector(".match-time-unknown") && !Number.isNaN(t),
        h,
        a,
        hs: text2(n2, ".team-shortname-home"),
        as: text2(n2, ".team-shortname-away"),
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
      const score = text2(r, ".match-result a").match(/^(\d+):(\d+)$/);
      const home = side(r, "home"), away = side(r, "away");
      const date = isoFromDotted(text2(r, ".match-date"));
      if (!score || !home || !away || !date) return;
      const t = Date.parse(r.getAttribute("data-datetime") || "");
      rows.push({
        id,
        date,
        t: Number.isNaN(t) ? null : t,
        rec: r.hasAttribute("data-datetime_end"),
        home: home.id,
        away: away.id,
        hg: +score[1],
        ag: +score[2],
        comp: text2(r, ".season-name"),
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

  // src/domain/past-meetings/worldfootball-ui/review.js
  function worldfootballReview({ pairKey: pairKey2, saved }, onDecide) {
    const { list: list2, merge, key } = saved;
    const [x, y] = list2.teams;
    const nameOf = { [x.id]: x.name, [y.id]: y.name };
    let names = merge.names;
    const n2 = list2.matches.length;
    const done = () => {
      const p = currentWorldfootballDetour();
      if (p && p.pairKey === pairKey2) endWorldfootballDetour();
      onDecide();
    };
    const accept = () => {
      acceptHistory(key, pairKey2, names);
      saveWorldfootballSettings({ include: true });
      done();
    };
    const reject = () => {
      discardHistory(key);
      done();
    };
    const pairing = el("span", { class: "fd-review-pairs" });
    const drawPairing = () => {
      pairing.textContent = `${x.name} = ${names[x.id]} · ${y.name} = ${names[y.id]}`;
    };
    drawPairing();
    const swap = () => {
      names = { [x.id]: names[y.id], [y.id]: names[x.id] };
      drawPairing();
    };
    const rows = [...list2.matches].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).flatMap((m) => [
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
        button("⇄ swap", swap, { class: "fd-link", title: "Pair the teams the other way round" })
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
        button(`Accept ${n2} meeting${n2 === 1 ? "" : "s"}`, accept, {
          class: "fd-btn fd-primary",
          title: "Merge the list; meetings FBref also has stay as FBref's"
        }),
        button("Reject", reject, { class: "fd-btn fd-secondary", title: "Discard the saved list" })
      )
    );
  }

  // src/domain/past-meetings/worldfootball-ui/line.js
  var RETURN_HASH = "#fbref-tools-dd";
  function detourLink(label, href, detour, title) {
    return el(
      "a",
      {
        href,
        title,
        on: { click: () => saveWorldfootballDetour({ ...detour, fbrefUrl: location.pathname + location.search + RETURN_HASH }) }
      },
      label
    );
  }
  var detourOf = (pairKey2, next) => ({
    pairKey: pairKey2,
    teams: next ? [next.home, next.away] : [],
    homeNames: next ? next.homeNames : [],
    awayNames: next ? next.awayNames : [],
    date: next ? next.date : null,
    utc: next ? next.utc : null,
    women: next ? next.women : void 0
  });
  function checkText({ byHand, reason, overlap }) {
    if (byHand) return `Accepted by you. ${reason}`;
    if (!overlap.checked) return "No meetings in common to check; matched by team names.";
    const differ = overlap.disagree ? `; ${overlap.disagree} differ (FBref's kept)` : "";
    return `Checked: ${overlap.found} of FBref's ${overlap.checked} meetings in the same period match worldfootball${differ}.`;
  }
  function includeBox({ older, include }, title, onToggle) {
    const n2 = older.length;
    if (!n2) return el("span", { title }, "Worldfootball has no meetings FBref is missing.");
    const change = (e) => {
      saveWorldfootballSettings({ include: e.target.checked });
      onToggle();
    };
    const box2 = el("input", { type: "checkbox", checked: include, on: { change } });
    return el("label", { title }, box2, `Include ${n2} older match${n2 === 1 ? "" : "es"} from worldfootball`);
  }
  function acceptedByYou({ pairKey: pairKey2, saved }, title, onDecide) {
    const click = () => {
      acceptHistory(saved.key, pairKey2, null);
      onDecide();
    };
    const undo = button("undo", click, { class: "fd-link", title: "Review this list again" });
    return el("span", { title }, "accepted by you · ", undo);
  }
  function savedParts(history2, detour, { onToggle, onDecide }) {
    const { list: list2, merge } = history2.saved;
    const tip = checkText(merge);
    const refresh = detourLink(
      "refresh ↗",
      WORLDFOOTBALL + list2.url,
      { ...detour, wfMatchId: null },
      "Open the worldfootball head-to-head page again to update the list"
    );
    return [
      includeBox(history2, tip, onToggle),
      el("span", {}, `saved ${localDay(list2.at)} · `, refresh),
      merge.byHand ? acceptedByYou(history2, tip, onDecide) : null
    ].filter(Boolean);
  }
  function findPart(next, detour) {
    if (!next)
      return el(
        "span",
        {},
        "Older matches: open this game's head-to-head page on worldfootball.net, then come back. ",
        detourLink(
          "worldfootball today ↗",
          WORLDFOOTBALL + "/matches-today/",
          detour,
          "Find the game there and open its Head-to-Head tab"
        )
      );
    const game = findGame(next);
    if (game)
      return detourLink(
        "Older matches on worldfootball →",
        WORLDFOOTBALL + game.u + "head-to-head/",
        { ...detour, wfMatchId: game.id },
        `${game.h} – ${game.a} (${game.c}). The list is saved there; use "← Back to FBref" to return.`
      );
    return detourLink(
      `Find ${next.home} v ${next.away} on worldfootball (${dottedDate(next.date)}) →`,
      `${WORLDFOOTBALL}/matches-today/dn${next.date}/`,
      detour,
      "Opens that day's list on worldfootball.net; the script then points you to the game."
    );
  }
  function worldfootballLine(history2, { upcoming: upcoming2, onToggle, onDecide }) {
    const { pairKey: pairKey2, saved } = history2;
    const yesterday = addDays(todayISO(), -1);
    const next = upcoming2.find((u) => u.date >= yesterday) || null;
    const detour = detourOf(pairKey2, next);
    if (saved && saved.ok) return savedParts(history2, detour, { onToggle, onDecide });
    if (saved) return [worldfootballReview(history2, onDecide)];
    return [findPart(next, detour)];
  }

  // src/domain/past-meetings/worldfootball-ui/styles.js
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

  // src/domain/day-numbers/numbers.js
  function reduceToRoot(n2) {
    while (n2 > 9) {
      n2 = String(n2).split("").reduce((a, b) => a + Number.parseInt(b, 10), 0);
    }
    return n2;
  }
  function digitSum(day2) {
    const digits = String(day2).replace(/\D/g, "");
    if (digits.length === 0) return null;
    return digits.split("").reduce((a, b) => a + Number.parseInt(b, 10), 0);
  }
  function daysWithRoot(targetRoot) {
    const matches = [];
    for (let i = 1; i <= 31; i++) {
      const raw = digitSum(String(i));
      if (reduceToRoot(raw) === targetRoot) matches.push(i);
    }
    return matches;
  }
  var powerLabel = (monthIndex, dd) => `${String(monthIndex + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;

  // src/domain/day-numbers/analysis.js
  var exactNumbers = (meetings2, dd) => meetings2.filter((m) => m.day === dd);
  function familyNumbers(meetings2, dd) {
    const root = rootOf(dd);
    return meetings2.filter((m) => rootOf(m.day) === root);
  }
  var powerNumbers = (meetings2, dd, month) => meetings2.filter((m) => m.day === dd && m.month === month);
  var rootOf = (day2) => reduceToRoot(digitSum(day2));
  function dayNumber(dd) {
    const root = rootOf(dd);
    return { dd, sum: digitSum(dd), root, family: daysWithRoot(root) };
  }
  function readDay2(text3) {
    if (!/^\d{1,2}$/.test(text3)) return { error: "not a number" };
    const dd = Number.parseInt(text3, 10);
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
      const list2 = m.winner === team ? rec.wins : m.winner === "Draw" ? rec.draws : rec.losses;
      list2.push({ date: m.dateStr, opp: m.home === team ? m.away : m.home, score: m.score });
    }
    for (const list2 of [rec.wins, rec.draws, rec.losses]) list2.sort((a, b) => a.date.localeCompare(b.date));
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
  var LAST = 5;
  var lastMeetings = (meetings2) => [...meetings2].sort((a, b) => b.time - a.time).slice(0, LAST);
  var NEWEST = 7;
  var OLDEST = 3;
  var weightOf = (i, n2) => n2 === 1 ? NEWEST : NEWEST - (NEWEST - OLDEST) * i / (n2 - 1);
  function spatial(meetings2, teams) {
    const newestFirst = [...meetings2].sort((a, b) => b.time - a.time);
    const weights = newestFirst.map((_, i) => weightOf(i, newestFirst.length));
    const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
    const wonBy = (winner) => meetings2.filter((m) => m.winner === winner).length;
    const share = (winner) => Math.round(100 * sum(weights.filter((_, i) => newestFirst[i].winner === winner)) / sum(weights));
    return {
      count: meetings2.length,
      wins: teams.map(wonBy),
      draws: wonBy("Draw"),
      weighted: meetings2.length ? { wins: teams.map(share), draws: share("Draw") } : null
    };
  }

  // src/domain/day-numbers/texts.js
  var ERRORS = {
    "not a number": "⚠️ Please enter a day number (1–31).",
    "out of range": "⚠️ Day must be between 1 and 31."
  };
  var errorText = (error) => ERRORS[error];
  function sourceText({ fbref, meetings: meetings2 }) {
    const older = meetings2.length - fbref.length;
    return older > 0 ? ` (${fbref.length} FBref + ${older} worldfootball)` : "";
  }
  var badgeText = ({ sum, root }) => sum > 9 ? `[DD:${sum}→${root}]` : `[DD:${root}]`;
  function sumText({ dd, sum, root }) {
    const digits = String(dd).split("").join("+");
    return sum > 9 ? `${digits} = ${sum} → ${root}` : `${digits} = ${sum}`;
  }
  var recordsText = ({ mode, day: day2 }) => mode === "exact" ? `Records on exact day ${day2.dd} — ` : `Records with reduced DD sum ${day2.root} — `;
  var historyText = ({ mode, day: day2 }) => `📜 Chronological Match History (${mode === "exact" ? `exact DD ${day2.dd}` : `reduced DD sum ${day2.root}`})`;
  function adviceText({ mode, day: day2, verdict: verdict2 }, team) {
    if (!verdict2) return "";
    const when = mode === "exact" ? `on exact day ${day2.dd}` : "on days with this reduced DD sum";
    const rate = verdict2.rate === null ? "" : verdict2.rate.toFixed(1);
    return {
      edge: `${team} has a strong historical edge ${when} (${rate}% win rate).`,
      struggles: `${team} historically struggles ${when} (${rate}% loss rate).`,
      mixed: `${team} has mixed results ${when}.`
    }[verdict2.kind];
  }
  function powerText({ label, hits }, dd) {
    if (!hits.length) return `No matches on ${label} (current month + DD ${dd})`;
    const games = hits.map((m) => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`).join("\n");
    return `Power date ${label}:
${games}
Saved: matching watchlist entries get ⚡.`;
  }
  var SPATIAL_HINT = "Spatial Domination: who won these matches. Exact: the rows left by “Show Only Selected Rows”. Any: the last games on any ground.";
  var WEIGHTED_HINT = "Experimental: the same matches in percent, newer ones counting more (weights as in the Form score)";
  var rowsText = (count2) => `${count2} selected ${count2 === 1 ? "row" : "rows"}`;
  var lastText = (count2) => count2 === 1 ? "last game" : `last ${count2} games`;

  // src/domain/day-numbers/draw.js
  function shellHTML(history2) {
    const [teamA, teamB] = history2.teams;
    return `
        <h3 class="fd-title">📅 Day Numbers</h3>
        <p class="fd-help">
            <strong>Analyze Exact Date</strong> = only that exact day (5 → only DD 5).<br>
            <strong>Analyze Date</strong> = all days sharing the fully-reduced digit sum
            (5 → 5, 14, 23 | 1 → 1, 10, 19, 28 | 2 → 2, 11, 20, 29).<br>
            Sums reduce fully: <code>28 → 2+8 = 10 → 1</code>, <code>29 → 2+9 = 11 → 2</code>.<br>
            <strong>Click a team</strong> for its Win / Draw / Loss date details.
        </p>
        <p class="fd-parsed">
            Parsed <strong id="fd-count">${history2.meetings.length} matches</strong><span id="fd-count-src">${sourceText(history2)}</span>.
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
  }
  function spatialHTML({ exact, any }, teams) {
    const classes = ["fd-team-a", "fd-team-b", "fd-drawn"];
    const three = (texts, half = "") => texts.map((s, i) => `<strong class="${classes[i]} ${i ? "" : half}">${s}</strong>`).join("");
    const names = [esc(teams[0]), esc(teams[1]), "Draw"];
    const row3 = (name, games, { wins, draws, weighted }) => `
                <span class="fd-sp-row"><strong>${name}</strong> <span class="fd-muted">(${games})</span></span>
                ${three([...wins, draws])}
                ${three(
      [...weighted.wins, weighted.draws].map((n2) => `${n2}%`),
      "fd-sp-right"
    )}`;
    return `
            <div class="fd-sp">
                <span></span><span class="fd-sp-head">Count</span>
                <span class="fd-sp-head fd-sp-right" title="${WEIGHTED_HINT}">🧪 Weighted</span>
                <span></span>${three(names)}${three(names, "fd-sp-right")}
                ${exact ? row3("Spatial exact", rowsText(exact.count), exact) : ""}
                ${any ? row3("Spatial any", lastText(any.count), any) : ""}
            </div>`;
  }
  var errorHTML = (error) => `<span class="fd-error">${errorText(error)}</span>`;
  var powerHTML = ({ label, hits }) => `Power dates found <strong>${hits.length}</strong> <span class="fd-muted">(${label})</span>.`;
  function modeHTML({ mode, day: day2 }) {
    return mode === "exact" ? `→ exact day <strong>${day2.dd}</strong> <span class="fd-muted fd-tiny">(Only DD: ${day2.dd})</span>` : `→ ${sumText(day2)} → Checking records where reduced DD sum = <strong>${day2.root}</strong> <span class="fd-muted fd-tiny">(Matches DD: ${day2.family.join(", ")})</span>`;
  }
  var teamCard = (key, name, rec, color) => `
            <div class="fd-team-card" data-teamkey="${key}" style="--team:${color}">
                <span class="fd-team-name">${esc(name)}</span>
                <span class="fd-muted fd-tiny">(${rec.count} matches)</span>
                <span class="fd-click-hint">click for dates ▾</span><br>
                <span class="fd-wtext">${rec.wins.length} Wins</span> •
                <span class="fd-dtext">${rec.draws.length} Draws</span> •
                <span class="fd-ltext">${rec.losses.length} Losses</span>
            </div>`;
  function historyRow(m) {
    const cls = (team) => m.winner === "Draw" ? "fd-drawn" : m.winner === team ? "fd-won" : "fd-lost";
    const fromWf = m.source === "wf";
    const tip = fromWf ? `From worldfootball.net${m.comp ? " · " + m.comp : ""}` : m.venue || "";
    const venue = m.venue ? esc(m.venue) : fromWf ? '<span class="fd-src">WF</span>' : "—";
    return `
                <div class="fd-date">${esc(m.dateStr)}</div>
                <div class="fd-teams"><span class="${cls(m.home)}">${esc(m.home)}</span> <span class="fd-muted">vs</span> <span class="${cls(m.away)}">${esc(m.away)}</span></div>
                <div class="fd-score">${esc(m.score)}</div>
                <div class="fd-venue" title="${esc(tip)}">${venue}</div>`;
  }
  var historyCard = (result) => `
            <div class="fd-box">
                <div class="fd-box-title fd-caps">${historyText(result)}</div>
                <div class="fd-hist-scroll">
                    <div class="fd-hist">
                        <div class="fd-hhead">Date</div>
                        <div class="fd-hhead">Teams</div>
                        <div class="fd-hhead fd-score">Score</div>
                        <div class="fd-hhead">Venue</div>
                        ${result.meetings.map(historyRow).join("")}
                    </div>
                </div>
            </div>`;
  function resultsHTML(result, { input, teams, colors }) {
    if (!result.meetings.length)
      return `
                <div class="fd-mode">Input <strong>"${esc(input)}"</strong> ${modeHTML(result)}</div>
                <div class="fd-error">⚠️ No records found for this selection. Cannot quote a probability.</div>
            `;
    const advice = adviceText(result, teams[0]);
    return `
            <div class="fd-mode">Input <strong>"${esc(input)}"</strong> ${modeHTML(result)}</div>

            <div class="fd-inner">
                <div class="fd-label">${recordsText(result)}${result.meetings.length} total matches</div>
                <div class="fd-cards">
                    ${teamCard("A", teams[0], result.records[0], colors[0])}
                    ${teamCard("B", teams[1], result.records[1], colors[1])}
                </div>
                <div id="fd-team-details"></div>
                ${historyCard(result)}
            </div>

            ${advice ? `<div class="fd-advice">${esc(advice)}</div>` : ""}
        `;
  }
  var POWER_MARK = '<span class="fd-power-mark" role="img" aria-label="Power date" title="Power date: this month and this day"></span>';
  var column = (title, icon, cls, list2) => `
            <div class="fd-col fd-col-${cls}">
                <div class="fd-col-title">${icon} ${title} (${list2.length})</div>
                ${list2.length ? list2.map(
    (e) => `
                    <div class="fd-col-item">
                        <strong>${esc(e.date)}</strong>${e.power ? POWER_MARK : ""}<br>
                        <span class="fd-muted">vs ${esc(e.opp)}</span>
                        <span class="fd-col-score">${esc(e.score)}</span>
                    </div>`
  ).join("") : '<div class="fd-muted fd-tiny"><em>None</em></div>'}
            </div>`;
  function detailsHTML(key, name, rec, powerDates = []) {
    const marked = (list2) => list2.map((e) => ({ ...e, power: powerDates.includes(e.date) }));
    return `
            <div class="fd-box">
                <div class="fd-box-title">
                    📋 Date details for <span class="fd-team-${key === "A" ? "a" : "b"}">${esc(name)}</span>
                    <span class="fd-tiny">(click team again to collapse)</span>
                </div>
                <div class="fd-cols">
                    ${column("Win", "✅", "w", marked(rec.wins))}
                    ${column("Draw", "🤝", "d", marked(rec.draws))}
                    ${column("Loss", "❌", "l", marked(rec.losses))}
                </div>
            </div>`;
  }

  // src/domain/day-numbers/power-store.js
  var Power = {
    get: (key) => key && read("powerDates")[key] || null,
    set: (key, found) => write("powerDates", { ...read("powerDates"), [key]: found })
  };

  // src/domain/day-numbers/styles.js
  function injectStyles(t) {
    const D = "#fd-dashboard";
    const g = panelGreens(t.dark);
    const button2 = buttonColours(g);
    addStyles(
      "fd-style",
      `${paperPanel(D, t)}
        ${D} { line-height: 1.45; }

        /* Header + help text */
        ${D} .fd-title { margin-bottom: 6px; }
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
        ${D} .fd-primary { ${button2.solid} }
        ${D} .fd-primary:hover { background: ${g.fillHover}; border-color: ${g.fillHover}; }
        ${D} .fd-secondary { ${button2.soft} }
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
        ${D} .fd-power-mark::before { content: '←'; }
        ${D} .fd-power-mark { margin-left: 5px; color: ${t.loss}; font-size: 17px; font-weight: bold; line-height: 1; cursor: help; }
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
        ${D} #fd-spatial { margin-top: 10px; overflow-x: auto; }
        ${D} .fd-sp { display: grid; grid-template-columns: repeat(7, max-content); text-align: center; }
        ${D} .fd-sp > * { padding: 5px 12px; }
        ${D} .fd-sp > .fd-sp-row { padding-left: 0; text-align: left; }
        ${D} .fd-sp-row, ${D} .fd-sp-row ~ strong { border-top: 1px solid ${t.border}; }
        ${D} .fd-sp-head { grid-column: span 3; color: ${t.muted}; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
        ${D} .fd-sp > .fd-sp-right { border-left: 1px solid ${t.border}; }
        ${D} .fd-advice { background: ${t.bg}; padding: 10px; border: 1px solid ${t.border}; border-radius: 4px; font-size: 13px; }

        .fd-badge { display: inline-block; margin-left: 5px; padding: 0 4px; font-size: 10px; font-weight: bold;
                    line-height: 15px; vertical-align: 1px; white-space: nowrap; border-radius: 2px;
                    background: ${t.headBg}; color: ${t.text}; border: 1px solid ${t.border}; }
    `
    );
  }

  // src/domain/day-numbers/panel.js
  function addBadges(table2) {
    for (const { cell, dateStr } of historyDates(table2)) {
      const dd = dateStr.split(/[-/]/).pop();
      const sum = digitSum(dd);
      if (sum === null || cell.querySelector(".fd-badge")) continue;
      const root = reduceToRoot(sum);
      const badge = document.createElement("span");
      badge.className = "fd-badge";
      badge.innerText = badgeText({ sum, root });
      badge.title = `${dateStr} → DD: ${dd} → ${sum} → root ${root}`;
      cell.appendChild(badge);
    }
  }
  function savePower(pairKey2, { label, record }) {
    if (!pairKey2 || !record) return;
    try {
      Power.set(pairKey2, { url: location.pathname, powerDate: label, ...record, savedAt: Date.now() });
    } catch (err) {
      console.error("[FBref Tools] Could not save power date:", err);
    }
  }
  function createDashboard(history2, table2) {
    const dashboard = document.createElement("div");
    dashboard.id = "fd-dashboard";
    dashboard.innerHTML = shellHTML(history2);
    if (isWomenMatchup(table2)) dashboard.querySelector(".fd-title")?.append(womenBadge());
    table2.parentNode.insertBefore(dashboard, table2);
    return dashboard;
  }
  function openDayNumbers() {
    if (document.getElementById("fd-dashboard")) return;
    const table2 = historyTable();
    if (!table2) {
      alert("⚠️ No match history table found on this page.");
      return;
    }
    const theme = readTheme(table2);
    injectStyles(theme);
    addBadges(table2);
    let history2 = matchHistory(table2);
    const { teams } = history2;
    const dashboard = createDashboard(history2, table2);
    const part = (id) => dashboard.querySelector(id);
    const results = part("#fd-results-area");
    const spatialPart = el("div", { id: "fd-spatial", class: "fd-advice", title: SPATIAL_HINT });
    function showSpatial() {
      const count2 = (meetings2) => meetings2.length ? spatial(meetings2, teams) : null;
      const picked = selectedMatches(table2) || [];
      const lines = { exact: count2(picked.map(meeting).filter(Boolean)), any: count2(lastMeetings(history2.fbref)) };
      spatialPart.hidden = !lines.any;
      if (lines.any) spatialPart.innerHTML = spatialHTML(lines, teams);
    }
    const showResults = (html) => {
      results.innerHTML = html;
      results.append(spatialPart);
    };
    let mode = null;
    let result = null;
    let openTeam = null;
    let powerDates = [];
    function run(nextMode) {
      mode = nextMode;
      const input = (
        /** @type {HTMLInputElement} */
        part("#fd-input").value.trim()
      );
      const { dd, error } = readDay2(input);
      if (error) {
        results.classList.remove("fd-has-results");
        showResults(errorHTML(error));
        return;
      }
      findPower(dd);
      result = analyze(history2.meetings, teams, dd, mode);
      openTeam = null;
      results.classList.add("fd-has-results");
      showResults(resultsHTML(result, { input, teams, colors: [theme.teamA, theme.teamB] }));
    }
    function findPower(dd) {
      const power = powerDate(history2.meetings, dd, (/* @__PURE__ */ new Date()).getMonth());
      part("#fd-power").innerHTML = powerHTML(power);
      part("#fd-power").title = powerText(power, dd);
      savePower(history2.pairKey, power);
      powerDates = power.hits.map((m) => m.dateStr);
    }
    function toggleTeam(key) {
      openTeam = openTeam === key ? null : key;
      const n2 = key === "A" ? 0 : 1;
      part("#fd-team-details").innerHTML = openTeam ? detailsHTML(key, teams[n2], result.records[n2], powerDates) : "";
      results.querySelectorAll(".fd-team-card").forEach((c) => c.classList.toggle("fd-open", c.getAttribute("data-teamkey") === openTeam));
    }
    function reload() {
      history2 = matchHistory(table2);
      historyChanged();
      part("#fd-count").textContent = `${history2.meetings.length} matches`;
      part("#fd-count-src").textContent = sourceText(history2);
      if (mode !== null) run(mode);
    }
    function showWorldfootball() {
      settleWorldfootballDetour(history2);
      const onDecide = () => {
        reload();
        showWorldfootball();
      };
      part("#fd-wf").replaceChildren(...worldfootballLine(history2, { upcoming: readUpcoming(table2), onToggle: reload, onDecide }));
    }
    showWorldfootball();
    results.append(spatialPart);
    showSpatial();
    onSelection(table2, showSpatial);
    results.addEventListener("click", (e) => {
      const card2 = e.target instanceof Element && e.target.closest(".fd-team-card");
      if (card2) toggleTeam(card2.getAttribute("data-teamkey"));
    });
    part("#fd-analyze-exact-btn").addEventListener("click", () => run("exact"));
    part("#fd-analyze-btn").addEventListener("click", () => run("family"));
  }

  // src/pages/match-look.js
  function look(info) {
    const p = Power.get(info.h2hKey);
    return { power: p && { date: p.powerDate, count: p.count, url: p.url }, odds: oddsForInfo(info) };
  }

  // src/pages/daily.js
  var LOG2 = "[FBref Watchlist]";
  function runDaily({ version }) {
    const pageDate = getPageDate();
    if (!pageDate) return;
    addStyles("fd-daily-css", WATCHLIST_CSS + ODDS_CSS + XG_COLUMNS_CSS + HIDDEN_NAMES_CSS + MATCH_BROWSER_CSS);
    const stars = createStars({ pageDate, onToggle: toggle });
    const { infoOf: infoOf2 } = stars;
    captureFormLinks({ idOf: (tr) => (infoOf2(tr) || {}).id || null });
    const matchBrowser2 = isViewer() ? null : createMatchBrowser();
    const buying = createOddsBuying({ pageDate, onBusy: showBuying, onChange: applyOdds });
    const oddsColumns = createOddsColumns({ infoOf: infoOf2, onPick: (info, label) => pick(info.id, label) });
    const xgColumns = createXgColumns({ infoOf: infoOf2, pageDate });
    const hiddenRows = createHiddenRows({ infoOf: infoOf2, onToggle: showNames });
    const panel = createWatchlistPanel({
      update: (fn) => save(fn(loadWatchlist())),
      onPick: pick,
      onNames: showNames,
      matchBrowser: matchBrowser2,
      strip: () => oddsStrip({ pageDate, status: buying.status(), fetchMissing: buying.fetchMissing, refreshAll: buying.refreshAll }),
      settings: () => settingsView({
        version,
        rerender: () => panel.render(),
        applyOdds,
        applyXg: () => xgColumns.apply(),
        applyNames: showNames,
        back: () => panel.showList(),
        onImported: () => {
          applyOdds();
          showList();
        }
      })
    });
    function showList(list2 = loadWatchlist()) {
      stars.show(new Set(list2.map((m) => m.id)));
      panel.setCount(list2.length);
      panel.renderIfOpen(list2);
    }
    function showColumns() {
      oddsColumns.render();
      xgColumns.render();
      hiddenRows.render();
    }
    function showNames() {
      showColumns();
      panel.renderIfOpen();
    }
    function showHeadings() {
      renderHeadingRefresh({
        pageDate,
        busy: buying.status().busy,
        past: isPastDate(pageDate),
        refresh: buying.refreshLeague,
        buy: buying.buyLeague
      });
    }
    function showBuying() {
      showHeadings();
      panel.renderIfOpen();
    }
    function save(list2) {
      saveWatchlist(list2);
      showList(list2);
    }
    function updateSaved(infos) {
      const saved = loadWatchlist();
      const updated = updateMatches(saved, infos, look);
      if (updated) saveWatchlist(updated);
      showList(updated || saved);
    }
    function applyOdds() {
      showColumns();
      showHeadings();
      updateSaved(stars.infos());
    }
    function toggle(info) {
      const { list: list2, added } = toggleMatch(loadWatchlist(), info, look);
      save(list2);
      if (added) buying.offerToEnable(info).catch((err) => console.warn(`${LOG2} Enable a league:`, err));
    }
    function pick(id, label) {
      toggleSelectedOdd(id, label);
      showColumns();
      panel.renderIfOpen();
    }
    function addStars() {
      const fresh2 = stars.addMissing();
      if (!fresh2.length) return;
      console.log(`${LOG2} Added stars to ${fresh2.length} rows (page date ${pageDate}).`);
      applyOdds();
    }
    if (matchBrowser2) {
      matchBrowser2.start();
      matchBrowser2.onState(() => panel.renderIfOpen());
    }
    showList();
    addStars();
    xgColumns.load(stars.infos()).catch((err) => console.warn(`${LOG2} xGaura:`, err));
    buying.fetchOnOpen();
    onLateTables(addStars);
    onChange("watchlist", (remote) => remote && showList());
    onChange("selectedOdds", (remote) => {
      if (!remote) return;
      showColumns();
      panel.renderIfOpen();
    });
    onChange("hiddenNames", (remote) => remote && showNames());
    onChange("revealedNames", (remote) => remote && showNames());
    onChange("powerDates", () => updateSaved(stars.infos()));
  }

  // src/pages/tabs.js
  var tabs = [];
  function registerTab(tab) {
    if (!tabs.some((t) => t.id === tab.id)) tabs.push(tab);
  }
  var FLOAT_CSS = `
    .fd-float-tab { position: fixed !important; right: 30px !important; bottom: calc(100px + 50px * var(--nth)) !important;
        z-index: ${LAYER.overPage} !important; background: ${COLOR.green} !important; color: #fff !important; padding: 10px 15px !important;
        border-radius: 5px !important; font-weight: bold !important; text-decoration: none !important;
        box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important; }
`;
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
        own = makeSwitcher();
        own.setAttribute("data-fd-switcher", "1");
        spot.parent.insertBefore(own, spot.before);
      }
      for (const t of todo) {
        const wrap = document.createElement("div");
        wrap.id = t.wrapId;
        const a = makeLink(t);
        a.className = SWITCHER_LINK;
        wrap.appendChild(a);
        own.appendChild(wrap);
      }
      refreshTabs();
      new MutationObserver(refreshTabs).observe(document.body, { childList: true, subtree: true });
      return;
    }
    addStyles("fd-tabs-css", FLOAT_CSS);
    todo.forEach((t, i) => {
      const a = makeLink(t);
      a.className = "fd-float-tab";
      a.style.setProperty("--nth", String(i));
      document.body.appendChild(a);
    });
  }

  // src/pages/kick-offs.js
  function kickOffsOf(game) {
    const odds = keptKickOff(game);
    return kickOffTimes([
      // Its age is told: a match moved since then still has the old time.
      { source: odds ? `odds site (fetched ${ago(odds.at)} ago)` : "", utc: odds && odds.utc },
      { source: "FBref", utc: game.utc },
      { source: "xGaura", utc: keptXgKickOff({ ...game, utc: game.utc || odds && odds.utc }) }
    ]);
  }

  // src/domain/meetings-summary/average.js
  var AVERAGE_CSS = `
#fd-form .fd-h2h-avg{margin-top:10px}
#fd-form .fd-h2h-v{min-width:42px;font-variant-numeric:tabular-nums}
#fd-form .fd-h2h-new{margin-left:auto;padding-left:10px;border-left:3px solid ${COLOR.green};color:${COLOR.green};white-space:nowrap}
#fd-form .fd-h2h-new b{margin-right:6px}
#fd-form .fd-h2h-h .fd-h2h-newhead{color:${COLOR.green};font-weight:bold}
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
    const shown3 = games ? teams : older.extra.teams.map((t) => ({ name: t.name, goals: 0, avg: 0 }));
    const both = teams.reduce((s, t) => s + t.goals, 0);
    const more = (name) => older ? older.extra.teams.find((x) => x.name === name) : null;
    const allGames = older ? games + older.extra.games : games;
    const allBoth = older ? both + older.extra.teams.reduce((s, t) => s + t.goals, 0) : both;
    return el(
      "div",
      { class: "fd-h2h-avg" },
      head,
      inGameOrder(shown3, game).map(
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

  // src/domain/meetings-summary/scorebox.js
  var SCOREBOX_CSS = `
.fd-sb-line{position:relative}
.fd-sb-new{position:absolute;left:50%;margin-left:64px;white-space:nowrap;text-align:left;font-weight:bold;color:${COLOR.green};border-left:3px solid ${COLOR.green};padding-left:8px}
.fd-sb-note{font-size:12px;color:${COLOR.green};margin-top:4px}
`;
  function sideOf(name, teams) {
    const i = teams.indexOf(name);
    if (i >= 0) return i;
    return bestSimilarity([name], teams[0]) >= bestSimilarity([name], teams[1]) ? 0 : 1;
  }
  var meetings = (n2) => `${n2} meeting${n2 === 1 ? "" : "s"}`;
  var LABEL = { w: ["win", "wins"], d: ["draw", "draws"], l: ["loss", "losses"], goals: ["goal", "goals"] };
  var count = (n2, kind) => `${n2} ${LABEL[kind][n2 === 1 ? 0 : 1]}`;
  var figure = (text3, title) => el("span", { class: "fd-sb-new", title }, text3);
  function besideCounts(counts, extra, added) {
    for (const { line: line2, kind, n: fbref } of counts) {
      const n2 = fbref + extra[kind];
      line2.classList.add("fd-sb-line");
      line2.append(figure(count(n2, kind), `FBref: ${fbref} · with ${added} older meetings from worldfootball: ${n2}`));
    }
  }
  function besideNothing(box2, extra, added) {
    const title = `From ${meetings(added)} on worldfootball; FBref has none`;
    for (const kind of ["w", "d", "l", "goals"])
      box2.append(el("div", { class: "fd-sb-line fd-sb-own" }, " ", figure(count(extra[kind], kind), title)));
  }
  function renderScoreboxSide(totals) {
    document.querySelectorAll(".fd-sb-new, .fd-sb-own, .fd-sb-note").forEach((n2) => n2.remove());
    document.querySelectorAll(".fd-sb-line").forEach((n2) => n2.classList.remove("fd-sb-line"));
    if (!totals) return;
    const { boxes, meta } = readScorebox();
    if (!boxes.length) return;
    for (const { box: box2, name, counts } of boxes) {
      const extra = totals.extra.teams[sideOf(name, totals.teams)];
      if (counts.length) besideCounts(counts, extra, totals.added);
      else besideNothing(box2, extra, totals.added);
    }
    const own = boxes.some((b) => !b.counts.length);
    if (meta)
      meta.append(
        el(
          "div",
          { class: "fd-sb-note" },
          own ? `Green-bar figures: ${meetings(totals.added)} from worldfootball, FBref has none (saved ${localDay(totals.savedAt)}).` : `Green-bar figures: FBref's totals plus ${totals.added} older meeting${totals.added === 1 ? "" : "s"} from worldfootball (saved ${localDay(totals.savedAt)}).`
        )
      );
  }

  // src/domain/meetings-summary/tally.js
  function tally(entries2, names) {
    const t = names.map((name) => ({ name, w: 0, d: 0, l: 0, goals: 0 }));
    const by = new Map(t.map((x) => [x.name, x]));
    let games = 0;
    for (const e of entries2) {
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

  // src/domain/meetings-summary/summary.js
  function olderTotals({ teams, older, include, saved }) {
    if (!include || !older.length) return null;
    return { teams, extra: tally(older, teams), added: older.length, savedAt: saved.list.at };
  }
  function showSummary({ box: box2, table: table2, game }) {
    addStyles("fd-h2h-css", AVERAGE_CSS + SCOREBOX_CSS);
    let shown3 = null;
    const draw = () => {
      try {
        const history2 = matchHistory(table2);
        const older = olderTotals(history2);
        const next = averageBlock(history2.fbref, game, older);
        if (shown3 && shown3.isConnected) shown3.replaceWith(next);
        else box2.append(next);
        shown3 = next;
        renderScoreboxSide(older);
      } catch (err) {
        console.warn("[FBref Tools] Head-to-head average:", err);
      }
    };
    draw();
    onHistoryChange(draw);
  }

  // src/pages/matchup-names.js
  var HIDDEN = "fd-names-hidden";
  var SILENT = ".fd-fm, .fd-xg-n";
  var MUTE = ".fa-place .fa-note";
  function matchOf2(game, table2) {
    if (game) return { id: game.matchId || `${game.date}|${keyFromHref(location.pathname)}`, ...game };
    const [home, away] = matchHistory(table2).teams;
    const date = todayISO();
    return { id: `${date}|${keyFromHref(location.pathname)}`, date, home, away };
  }
  function swapsFor(match, shown3, table2) {
    const own = [
      [match.home, ...match.homeNames || []],
      [match.away, ...match.awayNames || []]
    ].map(withAliases);
    const { names, venues } = tellingTexts(table2);
    const { saved } = matchHistory(table2);
    const others = [...names, ...saved ? saved.list.teams.map((t) => t.name) : []];
    const codeFor = (name) => bestSimilarity(own[0], name) >= bestSimilarity(own[1], name) ? shown3.home : shown3.away;
    return [
      ...venues.map((venue) => [venue, "–"]),
      ...others.map((name) => [name, codeFor(name)]),
      ...own[0].map((name) => [name, shown3.home]),
      ...own[1].map((name) => [name, shown3.away])
    ];
  }
  function hideMatchupNames({ game, table: table2, eyeBefore }) {
    const match = matchOf2(game, table2);
    const title = document.title;
    let cover = null;
    let eye = null;
    function hide() {
      const swap = swapper(swapsFor(match, shownNames(match), table2));
      cover = createCover({ swap, silent: SILENT, mute: MUTE, muted: "The place found is hidden with the names." });
      cover.start();
      document.title = swap(title);
    }
    function show() {
      if (cover) cover.stop();
      cover = null;
      document.title = title;
    }
    function update() {
      addStyles("fd-hidden-names-css", `${HIDDEN_NAMES_CSS} .${HIDDEN} ${TEAM_PICTURES} { visibility: hidden !important; }`);
      const hidden = isHidden(match.id);
      document.documentElement.classList.toggle(HIDDEN, hidden);
      show();
      if (hidden) hide();
      if (eye) eye.remove();
      eye = isHiding() ? eyeButton(hidden, toggle) : null;
      if (eye) eyeBefore.before(eye);
    }
    function toggle() {
      toggleNames(match.id);
      update();
    }
    if (isHiding()) update();
    onChange("hiddenNames", (remote) => remote && update());
    onChange("revealedNames", (remote) => remote && isHiding() && update());
  }

  // src/pages/matchup-star.js
  function infoOf(game, table2) {
    const { matchId, date, home, away, women } = game;
    const row3 = readUpcoming(table2).find((u) => u.date === date);
    const url = location.origin + location.pathname;
    const record = { date, comp: matchId.split("|")[1] || "", home, away, time: row3 ? row3.localTime : "", score: "", notes: "", url };
    const league2 = Odds.leagueForComp(game.compId);
    return {
      ...game,
      id: matchId,
      record: women ? { ...record, women: true } : record,
      h2hKey: keyFromHref(location.pathname),
      leagueKey: league2 ? league2.key : null
    };
  }
  function matchupStar(game, table2) {
    if (!game || !game.matchId) return null;
    const show = () => fillStar(
      star,
      loadWatchlist().some((m) => m.id === game.matchId)
    );
    const star = starButton(() => {
      saveWatchlist(toggleMatch(loadWatchlist(), infoOf(game, table2), look).list);
      show();
    });
    show();
    onChange("watchlist", (remote) => remote && show());
    return star;
  }

  // src/pages/matchup-box.js
  var FRAME_CSS = `
#fd-h2h-boxes{position:relative;left:var(--fd-shift,0);display:flex;flex-wrap:wrap;gap:12px;border:1px solid ${COLOR.line};border-top:3px solid var(--fd-accent);border-radius:6px;${LIGHT_PAPER}color:${COLOR.text};padding:6px 12px 8px;margin:10px 0;font-size:13px;max-width:1180px}
`;
  function gameOfPage(links, table2) {
    const women = isWomenMatchup(table2);
    if (links && (links.utc || links.date)) {
      const side = (t) => [t.name, fullNameOfPath(t.path)].filter(Boolean);
      return {
        utc: links.utc,
        home: links.home.name,
        away: links.away.name,
        homeNames: side(links.home),
        awayNames: side(links.away),
        compId: links.compId || null,
        date: links.date || null,
        matchId: links.matchId || null,
        women
      };
    }
    const up = nextGame(readUpcoming(table2), todayISO());
    return up ? {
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
  function fixturesLink(game) {
    const date = game && game.date || todayISO();
    const href = FBREF + dayPath(date);
    return el(
      "a",
      {
        class: "fd-form-fixtures",
        href,
        title: `All matches on ${localDate(date)} · last ${FORM_GAMES} results, newest on the right, all competitions`,
        on: {
          click: (e) => {
            if (!isViewer() || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            const to = (
              /** @type {HTMLAnchorElement} */
              e.currentTarget.href
            );
            const goHere = () => location.assign(to);
            askMatchesPageToShow(to).then((shown3) => shown3 || goHere(), goHere);
          }
        }
      },
      "Other fixtures"
    );
  }
  function alignLeft(box2, area) {
    const to = area.getBoundingClientRect();
    if (to.width) box2.style.setProperty("--fd-shift", `${to.left - box2.getBoundingClientRect().left}px`);
  }
  function showMatchupBox() {
    if (document.getElementById("fd-h2h-boxes")) return;
    const table2 = historyTable();
    if (!table2) return;
    const links = linksOfPage();
    const game = gameOfPage(links, table2);
    addStyles("fd-form-css", FRAME_CSS + FORM_CSS + STAR_CSS + XG_CARD_CSS);
    const fixtures = fixturesLink(game);
    const form = formPart(links, fixtures);
    const box2 = el("div", { id: "fd-h2h-boxes" }, form);
    blockOf(table2).before(box2);
    alignLeft(box2, table2.parentElement);
    box2.style.setProperty("--fd-accent", readTheme(table2).accent);
    try {
      hideMatchupNames({ game, table: table2, eyeBefore: fixtures });
    } catch (err) {
      console.error("[FBref Tools] Hiding the team names failed:", err);
    }
    showXgCard(box2, game, matchupStar(game, table2)).catch((err) => console.warn("[FBref Tools] xGaura card:", err));
    showSummary({ box: form, table: table2, game });
  }

  // src/pages/matchup.js
  function registerTabs() {
    registerTab({ id: "fd-btn", wrapId: "fd-tab-wrap", label: "Analyze", panelId: "fd-dashboard", open: openDayNumbers });
    registerTab({
      id: "fd-astro-btn",
      wrapId: "fd-astro-wrap",
      label: "Astro",
      panelId: "fd-astro",
      open: () => openAstroPanel(kickOffsOf)
    });
  }
  function openIfReturning() {
    if (location.hash !== RETURN_HASH) return;
    history.replaceState(null, "", location.pathname + location.search);
    openDayNumbers();
    const dash = document.getElementById("fd-dashboard");
    if (dash) dash.scrollIntoView({ block: "start" });
    refreshTabs();
  }
  function runMatchup() {
    const start = () => {
      registerTabs();
      mountTabs();
      try {
        showMatchupBox();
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
  var BUTTON = buttonColours();
  var CSS = `
    #fd-wf-bar { position: fixed; left: 16px; bottom: 16px; z-index: ${LAYER.overPage}; max-width: min(560px, calc(100vw - 32px));
        background: #fff; color: ${COLOR.text}; border: 1px solid ${COLOR.greenLine}; border-left: 4px solid ${COLOR.panelGreen}; border-radius: 6px;
        box-shadow: 0 6px 18px rgba(0,0,0,.18); padding: 10px 34px 10px 12px; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    #fd-wf-bar b { color: ${COLOR.panelGreen}; }
    #fd-wf-bar .fd-wf-row { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 6px; }
    #fd-wf-bar .fd-wf-btn { display: inline-block; border: 0; font: inherit; cursor: pointer; padding: 4px 10px; border-radius: 4px; font-weight: 600; text-decoration: none;
        ${BUTTON.solid} }
    #fd-wf-bar .fd-wf-btn:hover { background: ${COLOR.panelGreenHover}; }
    #fd-wf-bar .fd-wf-btn.fd-wf-soft { ${BUTTON.soft} }
    #fd-wf-bar .fd-wf-x { position: absolute; top: 4px; right: 6px; border: 0; background: none; font-size: 16px; cursor: pointer; color: ${COLOR.quiet}; }
    #fd-wf-bar .fd-wf-warn { color: ${COLOR.red}; }
    #fd-wf-bar .fd-wf-picks { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; max-height: 40vh; overflow-y: auto; }
    #fd-wf-bar .fd-wf-pick { text-align: left; font: inherit; padding: 4px 8px; border: 1px solid ${COLOR.greenLine}; border-radius: 4px;
        background: ${COLOR.greenTint}; color: ${COLOR.text}; cursor: pointer; }
    #fd-wf-bar .fd-wf-pick:hover { border-color: ${COLOR.panelGreen}; background: ${COLOR.panelGreenSoft}; }
    #fd-wf-bar .fd-wf-pick small { color: ${COLOR.quiet}; }
    .fd-wf-target { outline: 3px solid ${COLOR.panelGreen} !important; outline-offset: 2px; border-radius: 3px; }
`;
  function bar(...children) {
    addStyles("fd-wf-style", CSS);
    const old = document.getElementById("fd-wf-bar");
    if (old) old.remove();
    const b = el(
      "div",
      { id: "fd-wf-bar", role: "status" },
      button("×", () => b.remove(), { class: "fd-wf-x", title: "Close" }),
      ...children
    );
    document.body.append(b);
    return b;
  }
  var backLink = (p) => el(
    "a",
    { class: "fd-wf-btn fd-wf-soft", href: "https://fbref.com" + p.fbrefUrl },
    `← Back to FBref${p.teams.length ? ` (${p.teams.join(" v ")})` : ""}`
  );
  var row2 = (...content) => el("div", { class: "fd-wf-row" }, ...content);
  var h2hPageOf = (game) => `${game.u}head-to-head/`;
  function runDay() {
    const { date, games } = readDayPage();
    if (!date || !games.length) {
      console.info(`${LOG3} No games read on this page.`);
      return;
    }
    const total = saveDay(date, games);
    console.info(`${LOG3} Saved ${games.length} games for ${date} (${total} that day).`);
    const detour = currentWorldfootballDetour();
    const lookingFor = detour && detour.teams.length === 2 && detour.date;
    if (!lookingFor) return showSaved(date, games, detour);
    const game = findGame(detour, games);
    if (game) showFound(game, detour);
    else askWhichGame(date, games, detour);
  }
  function showSaved(date, games, detour) {
    const saved = `saved ${games.length} games for ${dottedDate(date)}. FBref head-to-head pages can now link to them.`;
    bar(el("span", {}, el("b", {}, "FBref Tools: "), saved), detour ? row2(backLink(detour)) : null);
  }
  function showFound(game, detour) {
    saveWorldfootballDetour({ ...detour, wfMatchId: game.id });
    const onPage = document.querySelector(`div.match[data-match_id="${game.id}"]`);
    onPage?.classList.add("fd-wf-target");
    onPage?.scrollIntoView({ block: "center" });
    bar(
      el("div", {}, el("b", {}, "FBref Tools: "), `found ${game.h} – ${game.a}.`),
      row2(el("a", { class: "fd-wf-btn", href: h2hPageOf(game) }, "Open head-to-head →"), backLink(detour))
    );
  }
  function askWhichGame(date, games, detour) {
    const picks = candidateGames(detour, games);
    const near2 = [addDays(detour.date, -1), addDays(detour.date, 1)].filter((d) => d !== date);
    bar(
      el("div", { class: "fd-wf-warn" }, `Couldn't recognise ${detour.teams.join(" v ")} in the ${dottedDate(date)} list.`),
      picks.length ? pickList(picks, detour) : null,
      row2(
        near2.map((d) => el("a", { class: "fd-wf-btn fd-wf-soft", href: `/matches-today/dn${d}/` }, `Try ${dottedDate(d)}`)),
        backLink(detour)
      )
    );
  }
  function pickList(picks, detour) {
    const time = detour.utc && localClock(detour.utc);
    const kickOff = time ? ` (kick-off ${time})` : "";
    const pick = (game) => el(
      "button",
      { class: "fd-wf-pick", type: "button", on: { click: () => choose(game, detour) } },
      `${game.h} – ${game.a} `,
      el("small", {}, game.c)
    );
    return el(
      "div",
      {},
      el("div", {}, `Is it one of these${kickOff}? Your pick is remembered.`),
      el("div", { class: "fd-wf-picks" }, picks.map(pick))
    );
  }
  function choose(game, detour) {
    learnAlias(detour.teams[0], game.names.home);
    learnAlias(detour.teams[1], game.names.away);
    saveWorldfootballDetour({ ...detour, wfMatchId: game.id });
    location.href = h2hPageOf(game);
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
    const p = currentWorldfootballDetour();
    const sameGame = p && (p.wfMatchId && p.wfMatchId === h.matchId || p.teams.length === 2 && sameTeams(p.teams, h.teams));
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
      ...wayBack(p, sameGame, h)
    );
  }
  function wayBack(p, sameGame, h) {
    if (!p) return [el("div", {}, "They'll be used on the FBref head-to-head page for these teams.")];
    if (sameGame) return [row2(Object.assign(backLink(p), { className: "fd-wf-btn" }))];
    const use = () => {
      saveHistory(h, p.pairKey);
      location.href = backLink(p).href;
    };
    const [home, away] = p.teams;
    const question = home ? `Is this ${home} v ${away}, the game you came from?` : "Are these the two teams you came from?";
    return [el("div", {}, question), row2(button("Yes, use them there", use, { class: "fd-wf-btn" }), backLink(p))];
  }
  function runWorldfootball() {
    if (WORLDFOOTBALL_H2H_PAGES.test(location.pathname)) runH2H();
    else runDay();
  }

  // src/main.js
  var VERSION = "3.11.1";
  var WORLDFOOTBALL_PAGES = { test: (p) => WORLDFOOTBALL_DAY_PAGES.test(p) || WORLDFOOTBALL_H2H_PAGES.test(p) };
  var MODULES = [
    { name: "Daily Match Watchlist", host: "fbref.com", pages: DAILY_PAGES, run: () => runDaily({ version: VERSION }) },
    { name: "Day Numbers", host: "fbref.com", pages: MATCHUP_PAGES, run: () => runMatchup() },
    { name: "Worldfootball capture", host: "www.worldfootball.net", pages: WORLDFOOTBALL_PAGES, run: () => runWorldfootball() }
  ];
  console.info(`[FBref Tools] v${VERSION} loaded on ${location.pathname}`);
  try {
    try {
      startStorage(VERSION);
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
