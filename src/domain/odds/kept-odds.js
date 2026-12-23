// Kept odds: per league, all its upcoming games and its games of the last 7 days.
//   { "<league key>": { at, events: [{ id, home, away, start, source, books, h2h, dc }], dates: ["YYYY-MM-DD"] } }
// Reading never writes; only keepLeague does.
import { KEYS, readObj, write } from '../../infrastructure/storage/index.js';
import { DAY, HOUR } from '../../shared/index.js';

const PLAYED_AFTER = 7 * DAY; // a game's odds are kept 7 days after kick-off (results, the ledger)

// The page date as a local day, widened by 3 h each side for kick-offs near midnight.
function dayWindow(date) {
    const [y, m, d] = date.split('-').map(Number);
    const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
    return {
        from: iso(new Date(y, m - 1, d).getTime() - 3 * HOUR),
        to: iso(new Date(y, m - 1, d + 1).getTime() + 3 * HOUR),
    };
}

const inWindow = (ev, { from, to }) => ev.start >= from && ev.start <= to;
const notPlayed = now => ev => !ev.start || Date.parse(ev.start) > now - PLAYED_AFTER;

// The store with played games (and past asked-for dates) dropped.
export function keptOdds(now = Date.now()) {
    const raw = readObj(KEYS.oddsLeagues, {});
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
export const league = key => keptOdds()[key] || null;

// A league is held for a page date when its kept games include that date, or it was already bought
// for that date (so a league the bookmakers don't price that day isn't bought again and again).
export function isHeld(key, date) {
    const lg = league(key);
    if (!lg) return false;
    const win = dayWindow(date);
    return lg.dates.includes(date) || lg.events.some(e => inWindow(e, win));
}

// Kept odds for a page date: { "<league key>": { at, events of that day } } (leagues held for it only).
export function oddsFor(date) {
    const all = keptOdds();
    const win = dayWindow(date);
    const out = {};
    for (const [key, lg] of Object.entries(all)) {
        const events = lg.events.filter(e => inWindow(e, win));
        if (events.length || lg.dates.includes(date)) out[key] = { at: lg.at, events };
    }
    return Object.keys(out).length ? out : null;
}

// Adds a league just bought for a page date to the kept odds.
export function keepLeague(key, { at, events }, date) {
    const kept = keptOdds();
    const old = kept[key] || { events: [], dates: [] };
    kept[key] = { at, events: mergeEvents(old.events, events), dates: [...new Set([...old.dates, date])] };
    write(KEYS.oddsLeagues, kept);
}

// A league fetched again: games still to come take the new prices; games already kicked off keep the
// prices they had before kick-off (a bookmaker drops them, or prices them live), and stay kept.
export function mergeEvents(old, fresh, now = Date.now()) {
    const started = e => e.start && Date.parse(e.start) <= now;
    const keep = old.filter(started);
    const ids = new Set(keep.map(e => e.id));
    return [...keep, ...fresh.filter(e => !ids.has(e.id) && !(started(e) && keep.some(k => k.home === e.home && k.away === e.away)))];
}
