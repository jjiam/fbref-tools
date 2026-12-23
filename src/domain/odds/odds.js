// Odds from The Odds API (the-odds-api.com) and, for competitions it doesn't cover, OddsPapi (oddspapi.io).
// Leagues with games are read from the FBref daily page itself (free).
// Odds are bought per league: 1 request (markets × 1 credit for up to 10 bookmakers; free when the league has no games)
// returns all its upcoming games, which are kept until played and reused on every daily page.
// Nothing is fetched again by itself: ↻ on a competition heading or "Refresh all" re-buys.
// OddsPapi: 1 request (of 250 a month on the free plan) buys up to 5 leagues from one bookmaker; every call
// counts, even an empty one. See docs/oddspapi.md.
import { KEYS, readObj, write } from '../../infrastructure/storage/index.js';
import { inTurn } from '../../infrastructure/http/index.js';
import { LEAGUES, leagueForComp as anyLeagueForComp, leagueByKey } from './odds-leagues.js';
import { summarize, singleBook, dutch, round2 } from './odds-summary.js';
import { bestSimilarity, norm } from '../../shared/index.js';

const API = 'https://api.the-odds-api.com';
const OP_API = 'https://api.oddspapi.io';
const OP_BATCH = 5; // tournaments per OddsPapi request
const OP_GAP = 1100; // ms between OddsPapi odds requests (its limit: 1 s)
const PLAYED_AFTER = 7 * 24 * 3600e3; // a game's odds are kept 7 days after kick-off (results, the ledger)
const MATCH_MIN = 0.6; // minimum team-name similarity (0–1)
// Same kick-off (±5 min): one team clear (≥ 0.9) is enough if the other scores ≥ 0.4 or shares a word with
// FBref's name ("K Beerschot VA" ~ "Beerschot Wilrijk", "Jeugd KAA Gent B" ~ "Gent II"). As for worldfootball.
const NAME_CLEAR = 0.9;
const NAME_WEAK = 0.4;
const SAME_KICKOFF = 5 * 60e3;
const words = n => norm(n).filter(w => w.length >= 3);
const sharesWord = (names, other) => {
    const o = new Set(words(other));
    return names.some(n => words(n).some(w => o.has(w)));
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

// The two bookmakers, the same on both providers so prices are uniform: the chosen one is the default, the other
// the fallback for games the default doesn't price.
const BOOKS = ['1xbet', 'marathonbet'];
const BOOK_NAMES = { '1xbet': '1xBet', marathonbet: 'Marathonbet' };
const TOA_KEY = { '1xbet': 'onexbet', marathonbet: 'marathonbet' }; // The Odds API keys
const bookOrder = () => {
    const def = BOOKS.includes(settings().book) ? settings().book : '1xbet';
    return [def, ...BOOKS.filter(b => b !== def)];
};

// ── Settings ──
function settings() {
    const saved = readObj(KEYS.oddsSettings, {});
    return {
        enabled: true,
        autoFetch: false,
        apiKey: '',
        // Bookmaker for both providers: '1xbet' or 'marathonbet' (the other is the fallback).
        book: '1xbet',
        // Exceptions: leagues never fetched, whatever the switches say.
        disabled: [],
        // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
        // Off: leagues are bought one at a time with the Odds button on their headings.
        allLeagues: true,
        // Women's competitions (e.g. the Women's Champions League) are fetched too, unless switched off.
        includeWomen: true,
        // OddsPapi key (kept in Violentmonkey only).
        oddspapiKey: '',
        ...saved,
        // 2.13.0 kept one choice per provider; 2.13.1 has one for both (Marathonbet only if it was chosen first).
        ...(saved.book ? {} : { book: saved.bookmaker === 'marathonbet' ? 'marathonbet' : '1xbet' }),
    };
}
// Keys of earlier versions, no longer used: region (≤ 2.12), per-provider bookmakers (2.13.0).
const OLD_KEYS = ['region', 'bookmaker', 'bookmakerFallback', 'oddspapiBookmaker', 'oddspapiFallback', 'books213'];
function saveSettings(patch) {
    const next = { ...settings(), ...patch };
    OLD_KEYS.forEach(k => delete next[k]);
    write(KEYS.oddsSettings, next);
    return next;
}
const leagues = () => LEAGUES.slice().sort((a, b) => a.name.localeCompare(b.name));
// A league can be bought when its provider's key is set.
const hasKey = l => !!l && !!(l.provider === 'oddspapi' ? settings().oddspapiKey : settings().apiKey);
// The league for an FBref competition, if its provider's key is set (no key: as if not covered).
const leagueForComp = compId => {
    const l = anyLeagueForComp(compId);
    return hasKey(l) ? l : null;
};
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
const opCredits = () => readObj(KEYS.oddspapiCredits, null);
const isOp = key => (leagueByKey(key) || {}).provider === 'oddspapi';
// What buying these leagues costs: The Odds API credits and OddsPapi requests.
function costOf(keys) {
    const op = keys.filter(isOp).length;
    return { credits: (keys.length - op) * costPerLeague(), requests: Math.ceil(op / OP_BATCH) };
}
// "1 cr", "1 req", "2 cr + 1 req"
function costText({ credits: cr, requests: rq }) {
    return rq ? (cr ? `${cr} cr + ${rq} req` : `${rq} req`) : `${cr} cr`;
}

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
const fatal = err => /HTTP 401|HTTP 429|INVALID_KEY|OUT_OF_USAGE|No API key|REQUEST_LIMIT_EXCEEDED|No OddsPapi key/i.test(err.message);

// ── OddsPapi ──
function opGet(path, params = {}) {
    const key = settings().oddspapiKey;
    if (!key) return Promise.reject(new Error('No OddsPapi key set'));
    const qs = new URLSearchParams({ ...params, apiKey: key }).toString();
    return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: 'GET',
            url: `${OP_API}${path}?${qs}`,
            headers: { Accept: 'application/json' },
            timeout: 30000,
            onload: r => {
                let j = null;
                try {
                    j = JSON.parse(r.responseText);
                } catch (e) {
                    /* checked below */
                }
                if (r.status >= 200 && r.status < 300 && j) return resolve(j);
                const e = j && j.error;
                reject(new Error(`HTTP ${r.status}${e ? ` — ${e.code || ''}${e.message ? ` ${e.message}` : ''}` : ''}`));
            },
            onerror: () => reject(new Error('Network error')),
            ontimeout: () => reject(new Error('Request timed out')),
        });
    });
}

// Requests used / allowed this month and the bookmakers the key can use. /v4/account doesn't count against the
// quota. Its numbers are in subscriptions[] (the current one).
async function checkOddspapi() {
    const a = (await opGet('/v4/account')) || {};
    const subs = Array.isArray(a.subscriptions) ? a.subscriptions : [];
    const sub = subs.find(x => x && x.subscription_id === a.current_subscription_id) || subs[0] || a;
    const limit = Number(sub.request_limit);
    const used = Number(sub.request_count);
    if (!Number.isFinite(limit) || !Number.isFinite(used)) throw new Error('No request counts in the account answer');
    const books = sub.bookmakers && typeof sub.bookmakers === 'object' ? Object.keys(sub.bookmakers) : [];
    write(KEYS.oddspapiCredits, { limit, used, at: Date.now(), books });
    return opCredits();
}

// One OddsPapi fixture → the stored form (as summarize() gives for The Odds API), or one without odds (no
// h2h) when that bookmaker doesn't price all of 1·X·2. Full-time result is market 101: 101 = 1, 102 = X, 103 = 2.
function summarizeOp(fx, slug) {
    const book = fx.bookmakerOdds && fx.bookmakerOdds[slug];
    const outcomes = book && book.markets && book.markets['101'] && book.markets['101'].outcomes;
    const priceOf = id => {
        const o = outcomes && outcomes[id];
        const p = o && (o.players && o.players['0'] && o.players['0'].price ? o.players['0'].price : o.price);
        return p > 1 ? Number(p) : null;
    };
    const h = priceOf('101'),
        d = priceOf('102'),
        a = priceOf('103');
    const start = fx.startTime ? new Date(fx.startTime).toISOString().replace(/\.\d{3}Z$/, 'Z') : '';
    const base = { id: fx.fixtureId, home: fx.participant1Name || '', away: fx.participant2Name || '', start, books: 0 };
    return h && d && a ? singleBook(base, { h, d, a }, BOOK_NAMES[slug] || slug) : base;
}

const opList = fixtures =>
    (Array.isArray(fixtures) ? fixtures : Object.values(fixtures || {})).filter(f => f.statusId === 0 || f.statusId === undefined);

// Buys OddsPapi leagues, up to OP_BATCH per request, from the chosen bookmaker. Leagues with games it doesn't
// price are asked again from the fallback bookmaker (1 more request per batch, only when needed).
// save(key, { at, events }): called as soon as a league is complete, so a page closed meanwhile loses nothing paid for.
async function fetchOddspapi(keys, onStep, errors, save) {
    const [slug, fallback] = bookOrder();
    const saveAll = (some, byLeague) => some.forEach(l => save(l.key, { at: Date.now(), events: byLeague.get(l.key).filter(e => e.h2h) }));
    for (let i = 0; i < keys.length; i += OP_BATCH) {
        const batch = keys
            .slice(i, i + OP_BATCH)
            .map(leagueByKey)
            .filter(Boolean);
        onStep(batch.map(l => l.name).join(', '));
        try {
            const list = opList(
                await opGet('/v4/odds-by-tournaments', { tournamentIds: batch.map(l => l.tid).join(','), bookmaker: slug, verbosity: 3 }),
            );
            const byLeague = new Map(
                batch.map(l => [l.key, list.filter(f => Number(f.tournamentId) === l.tid).map(f => summarizeOp(f, slug))]),
            );
            const gaps = batch.filter(l => byLeague.get(l.key).some(e => !e.h2h));
            saveAll(
                batch.filter(l => !gaps.includes(l)),
                byLeague,
            );
            if (fallback && gaps.length) {
                await sleep(OP_GAP);
                try {
                    const more = opList(
                        await opGet('/v4/odds-by-tournaments', {
                            tournamentIds: gaps.map(l => l.tid).join(','),
                            bookmaker: fallback,
                            verbosity: 3,
                        }),
                    );
                    const byId = new Map(more.map(f => [String(f.fixtureId), summarizeOp(f, fallback)]));
                    for (const l of gaps)
                        byLeague.set(
                            l.key,
                            byLeague.get(l.key).map(e => (e.h2h ? e : byId.get(String(e.id)) || e)),
                        );
                } catch (err) {
                    errors.push(`OddsPapi fallback ${fallback}: ${err.message}`);
                }
            }
            saveAll(gaps, byLeague);
        } catch (err) {
            errors.push(`OddsPapi (${batch.map(l => l.name).join(', ')}): ${err.message}`);
            if (fatal(err)) break;
        }
        if (i + OP_BATCH < keys.length) await sleep(OP_GAP);
    }
    if (keys.length) await checkOddspapi().catch(() => {});
}

// The page date as a local day, widened by 3 h each side for kick-offs near midnight.
function dayWindow(date) {
    const [y, m, d] = date.split('-').map(Number);
    const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
    return {
        from: iso(new Date(y, m - 1, d).getTime() - 3 * 3600e3),
        to: iso(new Date(y, m - 1, d + 1).getTime() + 3 * 3600e3),
    };
}

// ── Kept odds: per league, all its upcoming games (and its games of the last 7 days) ──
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
        // Odds kept before 2.13.0 were averages over a region's bookmakers, with no source named: not used any more.
        const events = (lg.events || []).filter(e => e.source).filter(notPlayed(now));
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

// Adds a league just bought for a page date to the kept odds.
function keepLeague(key, { at, events }, date) {
    const kept = store();
    const old = kept[key] || { events: [], dates: [] };
    kept[key] = { at, events: mergeEvents(old.events, events), dates: [...new Set([...old.dates, date])] };
    write(KEYS.oddsLeagues, kept);
}

// Buys the given leagues for a page date: one request each, skipping leagues already held unless forced.
// Tabs take turns, and what another tab bought while this one waited is not bought again.
/** @param {string} date @param {string[]} keys
 *  @param {{ force?: boolean, onProgress?: (i: number, n: number, name: string) => void }} [opts] */
async function fetchOdds(date, keys, { force = false, onProgress = undefined } = {}) {
    const mk = markets();
    if (!mk.length) throw new Error('Select at least one market in ⚙️ settings');
    const asked = Date.now();
    return inTurn('fbref-tools:odds', () =>
        buy(date, keys, { mk, onProgress, needed: k => !boughtSince(k, asked) && (force || !isHeld(k, date)) }),
    );
}
const boughtSince = (key, time) => {
    const lg = league(key);
    return !!lg && lg.at > time;
};

async function buy(date, keys, { mk, onProgress, needed }) {
    const all = [...new Set(keys)].filter(needed);
    const opKeys = all.filter(isOp);
    const todo = all.filter(k => !isOp(k));
    const steps = todo.length + Math.ceil(opKeys.length / OP_BATCH);
    let step = 0;
    const errors = [];
    let fetched = 0;
    const save = (key, bought) => {
        keepLeague(key, bought, date);
        fetched++;
    };
    await fetchOddspapi(opKeys, name => onProgress && onProgress(++step, steps, name), errors, save);
    for (let i = 0; i < todo.length; i++) {
        const key = todo[i];
        const lg = leagueByKey(key);
        if (onProgress) onProgress(++step, steps, lg ? lg.name : key);
        try {
            // No date window: the whole league's upcoming games for the same price.
            // Named bookmakers instead of a region: up to 10 cost the same as one region.
            const order = bookOrder().map(b => TOA_KEY[b]);
            const names = Object.fromEntries(BOOKS.map(b => [TOA_KEY[b], BOOK_NAMES[b]]));
            const events = await get(`/v4/sports/${key}/odds`, {
                bookmakers: order.join(','),
                markets: mk.join(','),
                oddsFormat: 'decimal',
                dateFormat: 'iso',
            });
            save(key, { at: Date.now(), events: (events || []).map(e => summarize(e, order, names)).filter(e => e.h2h) });
        } catch (err) {
            errors.push(`${lg ? lg.name : key}: ${err.message}`);
            if (fatal(err)) break;
        }
        await sleep(250);
    }
    return { fetched, skipped: keys.length - all.length, errors };
}

// A league fetched again: games still to come take the new prices; games already kicked off keep the
// prices they had before kick-off (a bookmaker drops them, or prices them live), and stay kept.
function mergeEvents(old, fresh, now = Date.now()) {
    const started = e => e.start && Date.parse(e.start) <= now;
    const keep = old.filter(started);
    const ids = new Set(keep.map(e => e.id));
    return [...keep, ...fresh.filter(e => !ids.has(e.id) && !(started(e) && keep.some(k => k.home === e.home && k.away === e.away)))];
}

// Odds for one FBref fixture, from FBref's home/away point of view. utc: FBref's kick-off (ms), if known.
// The best-matching game among events: { score, ev, swapped } or null. Both teams match (≥ 0.6), or at the same
// kick-off (±5 min) one team matches clearly (≥ 0.9) and the other loosely (≥ 0.4) or shares a word.
function bestEvent(events, homeNames, awayNames, utc) {
    let top = null;
    for (const ev of events || []) {
        const sameKickoff = !!utc && !!ev.start && Math.abs(Date.parse(ev.start) - utc) <= SAME_KICKOFF;
        for (const swapped of [false, true]) {
            const h = swapped ? ev.away : ev.home;
            const a = swapped ? ev.home : ev.away;
            const sh = bestSimilarity(homeNames, h);
            const sa = bestSimilarity(awayNames, a);
            const lo = Math.min(sh, sa);
            const hi = Math.max(sh, sa);
            const weak = sh <= sa ? sharesWord(homeNames, h) : sharesWord(awayNames, a);
            const ok = lo >= MATCH_MIN || (sameKickoff && hi >= NAME_CLEAR && (lo >= NAME_WEAK || weak));
            if (!ok) continue;
            const score = lo + hi / 100 - (swapped ? 0.01 : 0) + (sameKickoff ? 0.001 : 0);
            if (!top || score > top.score) top = { score, ev, swapped };
        }
    }
    return top;
}

// A kept game as shown: 1X2 and double chance turned to FBref's home/away order.
function oddsOf(ev, swapped, leagueKey, at) {
    const h2h = ev.h2h && (swapped ? { home: ev.h2h.away, draw: ev.h2h.draw, away: ev.h2h.home } : ev.h2h);
    const lgInfo = leagueByKey(leagueKey);
    // Odds saved before double chance existed: work it out from the average 1X2 prices.
    let dc = ev.dc || null;
    if (!dc && ev.h2h && ev.h2h.home && ev.h2h.draw && ev.h2h.away) {
        const v = (x, y) => ({ avg: round2(dutch(x.avg, y.avg)), best: null, n: 0 });
        dc = { homeDraw: v(ev.h2h.home, ev.h2h.draw), homeAway: v(ev.h2h.home, ev.h2h.away), drawAway: v(ev.h2h.draw, ev.h2h.away) };
    }
    if (dc && swapped) dc = { homeDraw: dc.drawAway, homeAway: dc.homeAway, drawAway: dc.homeDraw };
    return { league: lgInfo ? lgInfo.name : leagueKey, leagueKey, books: ev.books, source: ev.source || null, h2h, dc, at };
}

function matchFixture(date, leagueKey, homeNames, awayNames, utc = null) {
    const day = oddsFor(date);
    const lg = day && day[leagueKey];
    if (!lg) return null;
    // Only that day's games: the same teams may meet again weeks later (two-legged ties).
    const top = bestEvent(lg.events, homeNames, awayNames, utc);
    return top ? oddsOf(top.ev, top.swapped, leagueKey, lg.at) : null;
}

// Kept odds for a game wherever they are: every kept league, games kicking off within 5 minutes of utc.
// For pages without a league or date at hand (the head-to-head page). Nothing is bought.
function findKept(homeNames, awayNames, utc) {
    if (!utc) return null;
    let best = null;
    for (const [key, lg] of Object.entries(store())) {
        const near = lg.events.filter(e => e.start && Math.abs(Date.parse(e.start) - utc) <= SAME_KICKOFF);
        const top = near.length ? bestEvent(near, homeNames, awayNames, utc) : null;
        if (top && (!best || top.score > best.top.score)) best = { top, key, at: lg.at };
    }
    return best ? oddsOf(best.top.ev, best.top.swapped, best.key, best.at) : null;
}

export const Odds = {
    settings,
    findKept,
    mergeEvents,
    saveSettings,
    leagues,
    leagueForComp,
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
    matchFixture,
};
