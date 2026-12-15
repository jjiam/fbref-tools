// Odds from The Odds API (the-odds-api.com).
// Leagues with games are read from the FBref daily page itself (free).
// Odds are bought per league: 1 request (markets × 1 region credits; free when the league has no games)
// returns all its upcoming games, which are kept until played and reused on every daily page.
// Nothing is fetched again by itself: ↻ on a competition heading or "Refresh all" re-buys.
import { KEYS, readObj, write } from '../core/storage.js';
import { LEAGUES, leagueForComp, leagueByKey } from './odds-leagues.js';
import { summarize, dutch, round2 } from './odds-summary.js';
import { bestSimilarity } from './team-match.js';

const API = 'https://api.the-odds-api.com';
const PLAYED_AFTER = 3 * 3600e3; // a game's odds are dropped 3 h after kick-off
const MATCH_MIN = 0.6; // minimum team-name similarity (0–1)

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Settings ──
function settings() {
    return {
        enabled: true,
        autoFetch: false,
        apiKey: '',
        region: 'uk',
        // Exceptions: leagues never fetched, whatever the switches say.
        disabled: [],
        // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
        // Off: leagues are bought one at a time with the Odds button on their headings.
        allLeagues: true,
        // Women's competitions (e.g. the Women's Champions League) are fetched too, unless switched off.
        includeWomen: true,
        ...readObj(KEYS.oddsSettings, {}),
    };
}
function saveSettings(patch) {
    const next = { ...settings(), ...patch };
    write(KEYS.oddsSettings, next);
    return next;
}
const leagues = () => LEAGUES.slice().sort((a, b) => a.name.localeCompare(b.name));
// Exceptions always apply; women's leagues are exceptions too while "Include women's competitions" is off.
const isTicked = key => !settings().disabled.includes(key);
const isException = key => {
    const l = leagueByKey(key);
    return !isTicked(key) || !!(l && l.women && !settings().includeWomen);
};
const isEnabled = key => !isException(key);
function setEnabled(key, on) {
    const off = new Set(settings().disabled);
    if (on) off.delete(key);
    else off.add(key);
    saveSettings({ disabled: [...off] });
}
const setAll = on => saveSettings({ disabled: on ? [] : LEAGUES.map(l => l.key) });
function markets() {
    // Only the 1X2 (h2h) market is requested; double chance is calculated from it.
    return settings().enabled ? ['h2h'] : [];
}
const costPerLeague = () => markets().length;
const credits = () => readObj(KEYS.oddsCredits, null);

// ── API ──
function parseHeaders(raw) {
    const h = {};
    String(raw || '')
        .split(/\r?\n/)
        .forEach(line => {
            const i = line.indexOf(':');
            if (i > 0) h[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
        });
    return h;
}

function get(path, params = {}) {
    const key = settings().apiKey;
    if (!key) return Promise.reject(new Error('No API key set'));
    const qs = new URLSearchParams(params).toString();
    return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: 'GET',
            url: `${API}${path}${qs ? '?' + qs : ''}`,
            headers: { 'x-api-key': key, Accept: 'application/json' },
            timeout: 20000,
            onload: r => {
                const h = parseHeaders(r.responseHeaders);
                if (h['x-requests-remaining'] !== undefined) {
                    write(KEYS.oddsCredits, {
                        remaining: Number(h['x-requests-remaining']),
                        used: Number(h['x-requests-used']),
                        at: Date.now(),
                    });
                }
                if (r.status >= 200 && r.status < 300) {
                    try {
                        resolve(JSON.parse(r.responseText));
                    } catch (e) {
                        reject(new Error('Unreadable response'));
                    }
                    return;
                }
                let msg = `HTTP ${r.status}`;
                try {
                    const j = JSON.parse(r.responseText);
                    if (j && j.message) msg += ` — ${j.message}`;
                } catch (e) {
                    /* status only */
                }
                reject(new Error(msg));
            },
            onerror: () => reject(new Error('Network error')),
            ontimeout: () => reject(new Error('Request timed out')),
        });
    });
}
const fatal = err => /HTTP 401|HTTP 429|INVALID_KEY|OUT_OF_USAGE|No API key/i.test(err.message);

// The page date as a local day, widened by 3 h each side for kick-offs near midnight.
function dayWindow(date) {
    const [y, m, d] = date.split('-').map(Number);
    const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
    return {
        from: iso(new Date(y, m - 1, d).getTime() - 3 * 3600e3),
        to: iso(new Date(y, m - 1, d + 1).getTime() + 3 * 3600e3),
    };
}

// ── Kept odds: per league, all its upcoming games ──
const inWindow = (ev, { from, to }) => ev.start >= from && ev.start <= to;
const notPlayed = now => ev => !ev.start || Date.parse(ev.start) > now - PLAYED_AFTER;

// Odds saved per date before 2.9.0 are merged into the per-league store once.
function migrateDateCache(kept) {
    const old = readObj(KEYS.oddsCache, null);
    if (!old || !Object.keys(old).length) return kept;
    for (const [date, leaguesOfDay] of Object.entries(old)) {
        for (const [key, lg] of Object.entries(leaguesOfDay || {})) {
            const cur = kept[key] || { at: 0, events: [], dates: [] };
            const byId = new Map(cur.events.map(e => [e.id || `${e.home}|${e.away}|${e.start}`, e]));
            (lg.events || []).forEach(e => byId.set(e.id || `${e.home}|${e.away}|${e.start}`, e));
            kept[key] = { at: Math.max(cur.at, lg.at || 0), events: [...byId.values()], dates: [...new Set([...cur.dates, date])] };
        }
    }
    write(KEYS.oddsLeagues, kept);
    write(KEYS.oddsCache, {});
    return kept;
}

// The store with played games (and past asked-for dates) dropped.
function store(now = Date.now()) {
    const raw = migrateDateCache({ ...readObj(KEYS.oddsLeagues, {}) });
    const today = new Date(now - PLAYED_AFTER).toISOString().slice(0, 10);
    const out = {};
    for (const [key, lg] of Object.entries(raw)) {
        if (!lg) continue;
        const events = (lg.events || []).filter(notPlayed(now));
        const dates = (lg.dates || []).filter(d => d >= today);
        if (events.length || dates.length) out[key] = { at: lg.at || 0, events, dates };
    }
    return out;
}
const league = key => store()[key] || null;

// A league is held for a page date when its kept games include that date, or it was already bought
// for that date (so a league the bookmakers don't price that day isn't bought again and again).
function isHeld(key, date) {
    const lg = league(key);
    if (!lg) return false;
    const win = dayWindow(date);
    return lg.dates.includes(date) || lg.events.some(e => inWindow(e, win));
}

// Kept odds for a page date: { "<league key>": { at, events of that day } } (leagues held for it only).
function oddsFor(date) {
    const all = store();
    const win = dayWindow(date);
    const out = {};
    for (const [key, lg] of Object.entries(all)) {
        const events = lg.events.filter(e => inWindow(e, win));
        if (events.length || lg.dates.includes(date)) out[key] = { at: lg.at, events };
    }
    return Object.keys(out).length ? out : null;
}

// Buys the given leagues for a page date: one request each, skipping leagues already held unless forced.
/** @param {string} date @param {string[]} keys
 *  @param {{ force?: boolean, onProgress?: (i: number, n: number, name: string) => void }} [opts] */
async function fetchOdds(date, keys, { force = false, onProgress = undefined } = {}) {
    const mk = markets();
    if (!mk.length) throw new Error('Select at least one market in ⚙️ settings');
    const s = settings();
    const todo = [...new Set(keys)].filter(k => force || !isHeld(k, date));
    const results = {};
    const errors = [];
    for (let i = 0; i < todo.length; i++) {
        const key = todo[i];
        const lg = leagueByKey(key);
        if (onProgress) onProgress(i + 1, todo.length, lg ? lg.name : key);
        try {
            // No date window: the whole league's upcoming games for the same price.
            const events = await get(`/v4/sports/${key}/odds`, {
                regions: s.region,
                markets: mk.join(','),
                oddsFormat: 'decimal',
                dateFormat: 'iso',
            });
            results[key] = { at: Date.now(), events: (events || []).map(summarize) };
        } catch (err) {
            errors.push(`${lg ? lg.name : key}: ${err.message}`);
            if (fatal(err)) break;
        }
        await sleep(250);
    }
    const kept = store();
    for (const [key, r] of Object.entries(results)) {
        const dates = new Set([...((kept[key] && kept[key].dates) || []), date]);
        kept[key] = { at: r.at, events: r.events, dates: [...dates] };
    }
    write(KEYS.oddsLeagues, kept);
    return { fetched: Object.keys(results).length, skipped: keys.length - todo.length, errors };
}

// Odds for one FBref fixture, from FBref's home/away point of view.
function matchFixture(date, leagueKey, homeNames, awayNames) {
    const day = oddsFor(date);
    const lg = day && day[leagueKey];
    if (!lg) return null;
    // Only that day's games: the same teams may meet again weeks later (two-legged ties).
    let top = null;
    for (const ev of lg.events || []) {
        const straight = Math.min(bestSimilarity(homeNames, ev.home), bestSimilarity(awayNames, ev.away));
        const swapped = Math.min(bestSimilarity(homeNames, ev.away), bestSimilarity(awayNames, ev.home)) - 0.01;
        const score = Math.max(straight, swapped);
        if (score >= MATCH_MIN && (!top || score > top.score)) top = { score, ev, swapped: swapped > straight };
    }
    if (!top) return null;
    const { ev, swapped } = top;
    const h2h = ev.h2h && (swapped ? { home: ev.h2h.away, draw: ev.h2h.draw, away: ev.h2h.home } : ev.h2h);
    const lgInfo = leagueByKey(leagueKey);
    // Odds saved before double chance existed: work it out from the average 1X2 prices.
    let dc = ev.dc || null;
    if (!dc && ev.h2h && ev.h2h.home && ev.h2h.draw && ev.h2h.away) {
        const v = (x, y) => ({ avg: round2(dutch(x.avg, y.avg)), best: null, n: 0 });
        dc = { homeDraw: v(ev.h2h.home, ev.h2h.draw), homeAway: v(ev.h2h.home, ev.h2h.away), drawAway: v(ev.h2h.draw, ev.h2h.away) };
    }
    if (dc && swapped) dc = { homeDraw: dc.drawAway, homeAway: dc.homeAway, drawAway: dc.homeDraw };
    return { league: lgInfo ? lgInfo.name : leagueKey, books: ev.books, h2h, dc, at: lg.at };
}

export const Odds = {
    settings,
    saveSettings,
    leagues,
    leagueForComp,
    leagueByKey,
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
    matchFixture,
};
