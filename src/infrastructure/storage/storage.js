// The one place that knows about Violentmonkey storage.
// Every key the script uses is listed here, with a schema version and backup (export/import).

const SCHEMA_VERSION = 1;

export const KEYS = {
    watchlist: 'fbref_watchlist_registry', // array of saved matches
    power: 'fbref_power_dates', // { "<teamId>/<teamId>": { url, powerDate, count, dates, savedAt } }
    oddsSettings: 'fbref_odds_settings', // { enabled, autoFetch, apiKey, book ('1xbet' | 'marathonbet', both providers), disabled (exceptions), allLeagues (all on the page), includeWomen, oddspapiKey }
    oddsCache: 'fbref_odds_cache', // before 2.9.0: { "YYYY-MM-DD": { "<league key>": { at, events } } } (no longer read)
    oddspapiCredits: 'fbref_oddspapi_credits', // { limit, used, at, books: [bookmaker slugs] } from OddsPapi's /v4/account
    oddsLeagues: 'fbref_odds_leagues', // { "<league key>": { at, events, dates: ["YYYY-MM-DD" asked for] } }
    oddsCredits: 'fbref_odds_credits', // { remaining, used, at }
    picks: 'fbref_odds_picks', // { "<match id>": "1" | "X" | "2" | "1X" | "12" | "X2" }
    meta: 'fbref_tools_meta', // { schema, version, updatedAt }
    wfDays: 'fbref_wf_days', // { "YYYY-MM-DD": { at, games: [...] } } worldfootball day lists
    wfHistory: 'fbref_wf_history', // { "<wf id>/<wf id>": { teams, matches, at, url, fbrefPairs, accepted } }
    wfPending: 'fbref_wf_pending', // { fbrefUrl, pairKey, teams, date, utc, wfMatchId, at } trip in progress
    wfSettings: 'fbref_wf_settings', // { include }
    teamAliases: 'fbref_team_aliases', // { "<fbref name, lower case>": ["<worldfootball name>", ...] }
    geoTeams: 'fbref_geo_teams', // { "<squad id>": { at, team: { qid, name, grounds } } } from Wikidata
    geoVenues: 'fbref_geo_venues', // { "<venue>|<squad id>": { level, lat, lon, label, source, note, at } }
    geoManual: 'fbref_geo_manual', // { "<venue>": { lat, lon, label, at } } your fixes
    geoSettings: 'fbref_geo_settings', // { osm }
    formLinks: 'fbref_form_links', // { "<squad id>/<squad id>": { at, utc, compId, date, home: {id, name, path}, away: {id, name, path} } } from the day's matches
    formTeams: 'fbref_form_teams', // { "<squad id>": { at, path, games: [...], next } } read from FBref team pages
    formState: 'fbref_form_state', // { lastAt, pausedUntil } spacing and pause for FBref team pages
    xgSettings: 'fbref_xg_settings', // { show: 'full' (HxG, AxG, xGdiff) | 'basic' (HxG, AxG) | 'off' }
    matchBrowser: 'fbref_match_browser', // { on } the match browser (second tab beside the day's matches)
    xgDays: 'fbref_xg_days', // { "YYYY-MM-DD": { at, games: [{ id, path, h, a, xh, xa, t }], next, from } } xGaura lists (7 days)
};

// Keys included in a backup. The odds cache and credits are left out: they are refetched.
const BACKUP_KEYS = [
    'watchlist',
    'power',
    'oddsSettings',
    'picks',
    'wfHistory',
    'wfSettings',
    'teamAliases',
    'geoManual',
    'geoSettings',
    'xgSettings',
];

// Reads a stored value. Older versions stored JSON strings; those are parsed.
// Returns `fallback` when the value is missing, unreadable, or not an object/array.
export function readObj(key, fallback) {
    let v = GM_getValue(key, fallback);
    if (typeof v === 'string') {
        try {
            v = JSON.parse(v);
        } catch (e) {
            v = fallback;
        }
    }
    return v && typeof v === 'object' ? v : fallback;
}

// A stored plain object (never an array); {} if missing or the wrong shape.
export function readMap(key) {
    const v = readObj(key, {});
    return v && !Array.isArray(v) ? v : {};
}

// A stored array; [] if missing or the wrong shape.
export function readList(key) {
    const v = readObj(key, []);
    return Array.isArray(v) ? v : [];
}

export function write(key, value) {
    GM_setValue(key, value);
}

// Calls fn(newValue, remote) when the key changes (remote = changed in another tab).
export function onChange(key, fn) {
    if (typeof GM_addValueChangeListener !== 'function') return;
    GM_addValueChangeListener(key, (name, oldValue, newValue, remote) => fn(newValue, remote));
}

// Records the schema version. Future storage changes add migration steps here.
export function ensureSchema(version) {
    const meta = readMap(KEYS.meta);
    if (meta.schema === SCHEMA_VERSION && meta.version === version) return;
    // (schema 1 is the first versioned layout: nothing to migrate yet)
    write(KEYS.meta, { schema: SCHEMA_VERSION, version, updatedAt: Date.now() });
}

// ── Backup ──
export function exportData(version) {
    const data = {};
    for (const name of BACKUP_KEYS) data[name] = GM_getValue(KEYS[name], null);
    return { app: 'fbref-tools', schema: SCHEMA_VERSION, version, exportedAt: new Date().toISOString(), data };
}

// Checks a backup and returns a short summary, or throws with a readable reason.
export function checkBackup(backup) {
    if (!backup || backup.app !== 'fbref-tools' || typeof backup.data !== 'object') {
        throw new Error('This is not an FBref Tools backup file.');
    }
    if (backup.schema > SCHEMA_VERSION) {
        throw new Error(`This backup is from a newer version (schema ${backup.schema}). Update the script first.`);
    }
    const d = backup.data;
    const parse = v =>
        typeof v === 'string'
            ? (() => {
                  try {
                      return JSON.parse(v);
                  } catch (e) {
                      return null;
                  }
              })()
            : v;
    const list = parse(d.watchlist);
    return {
        matches: Array.isArray(list) ? list.length : 0,
        powerDates: parse(d.power) && typeof parse(d.power) === 'object' ? Object.keys(parse(d.power)).length : 0,
        picks: parse(d.picks) && typeof parse(d.picks) === 'object' ? Object.keys(parse(d.picks)).length : 0,
        histories: parse(d.wfHistory) && typeof parse(d.wfHistory) === 'object' ? Object.keys(parse(d.wfHistory)).length : 0,
        hasSettings: !!d.oddsSettings,
        exportedAt: backup.exportedAt || '',
    };
}

export function importData(backup) {
    checkBackup(backup);
    for (const name of BACKUP_KEYS) {
        if (backup.data[name] !== undefined && backup.data[name] !== null) write(KEYS[name], backup.data[name]);
    }
}

// ── Purge ──
// Deletes everything saved, also what older versions left behind, except the API keys — and, while it lasts, the pause
// FBref asked for: forgetting that could get the visitor blocked.
export function purge(now = Date.now()) {
    const { apiKey, oddspapiKey } = readMap(KEYS.oddsSettings);
    const { pausedUntil } = readMap(KEYS.formState);
    const kept = {};
    if (apiKey || oddspapiKey) kept[KEYS.oddsSettings] = { apiKey: apiKey || '', oddspapiKey: oddspapiKey || '' };
    if (pausedUntil > now) kept[KEYS.formState] = { pausedUntil };
    // First what stays, so stopping halfway can't lose it.
    for (const [key, value] of Object.entries(kept)) write(key, value);
    for (const key of GM_listValues()) if (!(key in kept)) GM_deleteValue(key);
}
