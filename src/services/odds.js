// Odds from The Odds API (the-odds-api.com).
// Leagues with games are read from the FBref daily page itself (free).
// Odds are requested only for those leagues that are enabled: 1 request per league,
// costing (markets × 1 region) credits. Results are kept per date.
import { KEYS, readObj, write } from '../core/storage.js';
import { LEAGUES, leagueForComp, leagueByKey } from './odds-leagues.js';
import { summarize, dutch, round2 } from './odds-summary.js';
import { bestSimilarity } from './team-match.js';

const API = 'https://api.the-odds-api.com';
const KEEP_DATES = 4; // odds kept for the last 4 dates
const MATCH_MIN = 0.6; // minimum team-name similarity (0–1)

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ── Settings ──
function settings() {
    return {
        enabled: true,
        autoFetch: false,
        apiKey: '',
        region: 'uk',
        disabled: [],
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
// "All available leagues" (on by default) overrides the individual ticks.
const isTicked = key => !settings().disabled.includes(key);
const isEnabled = key => {
    const s = settings();
    const l = leagueByKey(key);
    if (l && l.women && !s.includeWomen) return false;
    return s.allLeagues || isTicked(key);
};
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

const oddsFor = date => readObj(KEYS.oddsCache, {})[date] || null;

// One request per league key; skips leagues already fetched for this date unless forced.
/** @param {string} date @param {string[]} keys
 *  @param {{ force?: boolean, onProgress?: (i: number, n: number, name: string) => void }} [opts] */
async function fetchOdds(date, keys, { force = false, onProgress = undefined } = {}) {
    const mk = markets();
    if (!mk.length) throw new Error('Select at least one market in ⚙️ settings');
    const s = settings();
    const have = oddsFor(date) || {};
    const todo = [...new Set(keys)].filter(k => force || !have[k]);
    const { from, to } = dayWindow(date);
    const results = {};
    const errors = [];
    for (let i = 0; i < todo.length; i++) {
        const key = todo[i];
        const lg = leagueByKey(key);
        if (onProgress) onProgress(i + 1, todo.length, lg ? lg.name : key);
        try {
            const events = await get(`/v4/sports/${key}/odds`, {
                regions: s.region,
                markets: mk.join(','),
                oddsFormat: 'decimal',
                dateFormat: 'iso',
                commenceTimeFrom: from,
                commenceTimeTo: to,
            });
            results[key] = { at: Date.now(), events: (events || []).map(summarize) };
        } catch (err) {
            errors.push(`${lg ? lg.name : key}: ${err.message}`);
            if (fatal(err)) break;
        }
        await sleep(250);
    }
    const map = readObj(KEYS.oddsCache, {});
    map[date] = { ...(map[date] || {}), ...results };
    Object.keys(map)
        .sort()
        .reverse()
        .slice(KEEP_DATES)
        .forEach(d => delete map[d]);
    write(KEYS.oddsCache, map);
    return { fetched: Object.keys(results).length, skipped: keys.length - todo.length, errors };
}

// Odds for one FBref fixture, from FBref's home/away point of view.
function matchFixture(date, leagueKey, homeNames, awayNames) {
    const day = oddsFor(date);
    const lg = day && day[leagueKey];
    if (!lg) return null;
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
    const league = leagueByKey(leagueKey);
    // Odds saved before double chance existed: work it out from the average 1X2 prices.
    let dc = ev.dc || null;
    if (!dc && ev.h2h && ev.h2h.home && ev.h2h.draw && ev.h2h.away) {
        const v = (x, y) => ({ avg: round2(dutch(x.avg, y.avg)), best: null, n: 0 });
        dc = { homeDraw: v(ev.h2h.home, ev.h2h.draw), homeAway: v(ev.h2h.home, ev.h2h.away), drawAway: v(ev.h2h.draw, ev.h2h.away) };
    }
    if (dc && swapped) dc = { homeDraw: dc.drawAway, homeAway: dc.homeAway, drawAway: dc.homeDraw };
    return { league: league ? league.name : leagueKey, books: ev.books, h2h, dc, at: lg.at };
}

export const Odds = {
    settings,
    saveSettings,
    leagues,
    leagueForComp,
    isEnabled,
    isTicked,
    setEnabled,
    setAll,
    markets,
    costPerLeague,
    credits,
    fetchOdds,
    oddsFor,
    matchFixture,
};
