// Kept odds: per league, all its upcoming games and its games of the last 7 days.
//   { "<league key>": { at, events: [{ id, home, away, start, source, h2h, dc }], dates: ["YYYY-MM-DD"] } }
// Reading never writes; only keepLeague and addKeptOdds do.
import { read, write } from '../../infrastructure/storage/index.js';
import { DAY, HOUR } from '../../shared/index.js';

const PLAYED_AFTER = 7 * DAY; // a game's odds are kept 7 days after kick-off (results, the ledger)

// The moments a page date can cover. FBref files a game under the date at its venue, so this must not depend on the
// visitor's time zone: from early games in New Zealand (the evening before, in UTC) to late ones on the American west
// coast (the next morning).
function dayWindow(date) {
    const midnight = Date.parse(`${date}T00:00:00Z`);
    const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
    return { from: iso(midnight - 4 * HOUR), to: iso(midnight + DAY + 8 * HOUR) };
}

const inWindow = (ev, { from, to }) => ev.start >= from && ev.start <= to;
const notPlayed = now => ev => !ev.start || Date.parse(ev.start) > now - PLAYED_AFTER;

// Without played games, and past asked-for dates.
function current(leagues, now = Date.now()) {
    const today = new Date(now - PLAYED_AFTER).toISOString().slice(0, 10);
    const out = {};
    for (const [key, lg] of Object.entries(leagues)) {
        const events = lg.events.filter(notPlayed(now));
        const dates = lg.dates.filter(d => d >= today);
        if (events.length || dates.length) out[key] = { at: lg.at, events, dates };
    }
    return out;
}
export const keptOdds = () => current(read('keptOdds'));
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
    write('keptOdds', kept);
}

// Adds the odds of a backup. A league that is here too keeps its newer prices, and the games and dates only the other has.
export function addKeptOdds(leagues) {
    const kept = keptOdds();
    for (const [key, theirs] of Object.entries(current(leagues))) {
        const ours = kept[key];
        if (!ours) {
            kept[key] = theirs;
            continue;
        }
        const [newer, older] = ours.at >= theirs.at ? [ours, theirs] : [theirs, ours];
        const known = new Set(newer.events.map(e => e.id));
        kept[key] = {
            at: newer.at,
            events: [...newer.events, ...older.events.filter(e => !known.has(e.id))],
            dates: [...new Set([...newer.dates, ...older.dates])],
        };
    }
    write('keptOdds', kept);
}

// A league fetched again: games still to come take the new prices; games already kicked off keep the
// prices they had before kick-off (a bookmaker drops them, or prices them live), and stay kept.
export function mergeEvents(old, fresh, now = Date.now()) {
    const started = e => e.start && Date.parse(e.start) <= now;
    const keep = old.filter(started);
    const ids = new Set(keep.map(e => e.id));
    return [...keep, ...fresh.filter(e => !ids.has(e.id) && !(started(e) && keep.some(k => k.home === e.home && k.away === e.away)))];
}
