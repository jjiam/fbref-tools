// xG from xGaura.com for the day's matches page: the day lists FBref's games fall on (xGaura's days run on
// UTC+1, so a late kick-off can be on the next day's list), kept for a while, and each FBref row paired
// with its xGaura game.
import { KEYS, readMap, write } from '../../infrastructure/storage/storage.js';
import { getText } from '../../infrastructure/http/http.js';
import { dayUrl, readDay, xgDateOf } from './xgaura.js';
import { findGame, withAliases } from '../history/wf-store.js';
import { bestSimilarity } from '../../shared/team-match.js';

const KEEP_DAYS = 7;
const DAY_V = 3; // kept lists from before 2.26.0 may be short without saying so: read again
const MAX_PARTS = 4; // further parts of one day's list, at most

// Which xG columns the day's matches page shows: 'full' = HxG, AxG, xGdiff; 'basic' = HxG, AxG; 'off' = none
// (and nothing is asked from xGaura).
export const XG_SHOW = ['full', 'basic', 'off'];
export function xgSettings() {
    const s = readMap(KEYS.xgSettings);
    return { show: XG_SHOW.includes(s.show) ? s.show : 'full' };
}
export function saveXgSettings(patch) {
    write(KEYS.xgSettings, { ...xgSettings(), ...patch });
}

// xGdiff = HxG − AxG: positive = home team better, negative = away team better.
export const xgDiff = x => Math.round((x.home - x.away) * 100) / 100;
export const fmtDiff = d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toFixed(2);
const FRESH_OPEN = 30 * 60e3; // today or later: read the list again after 30 minutes
const FRESH_DONE = 24 * 3600e3; // a day that is over: once a day is plenty
const GAP = 1500; // between requests to xGaura

// The xGaura day an FBref row falls on (from its kick-off; the page's date without one).
const dayOf = (info, pageDate) => (info && info.utc ? xgDateOf(info.utc) : pageDate);

// The xGaura days to read for these FBref rows.
function datesFor(infos, pageDate) {
    const set = new Set(infos.map(i => dayOf(i, pageDate)));
    if (!set.size) set.add(pageDate);
    return [...set].sort();
}

function isFresh(rec, date, now = Date.now()) {
    if (!rec || !rec.at || rec.v !== DAY_V || !Array.isArray(rec.games)) return false;
    // The rest of a named page ("today") belongs to another day once the date has changed.
    if (rec.next && rec.from !== dayUrl(date, now)) return false;
    return now - rec.at < (date < xgDateOf(now) ? FRESH_DONE : FRESH_OPEN);
}

function keepDay(date, rec) {
    const all = readMap(KEYS.xgDays);
    all[date] = rec;
    Object.keys(all)
        .sort()
        .reverse()
        .slice(KEEP_DAYS)
        .forEach(d => delete all[d]);
    write(KEYS.xgDays, all);
}

const readPage = async url => readDay(new DOMParser().parseFromString(await getText(url, { gapMs: GAP }), 'text/html'));

// The first part of a day's list: kept while fresh, else read from xGaura (the older kept one if that fails).
async function firstPart(date) {
    const kept = readMap(KEYS.xgDays)[date];
    if (isFresh(kept, date)) return kept;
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

// One day's games for these FBref rows. xGaura may leave games out until "Show all" is clicked: the rest is asked for
// only when one of the rows is not in what we have, and is then kept with the list.
// → { games (each with its xGaura day as `day`), short: why the rest could not be read, or '' }
export async function loadDay(date, infos, pageDate = date) {
    let rec = await firstPart(date);
    const withDay = () => rec.games.map(g => ({ ...g, day: date }));
    const missing = () => {
        const games = withDay();
        return infos.some(i => i && dayOf(i, pageDate) === date && !xgFor(i, pageDate, games));
    };
    for (let n = 0; rec.next && n < MAX_PARTS && missing(); n++) {
        try {
            const part = await readPage(rec.next);
            if (!part.games.length) throw new Error('no games in the rest of the list');
            const byId = new Map([...rec.games, ...part.games].map(g => [g.id, g]));
            rec = { ...rec, games: [...byId.values()], next: part.next === rec.next ? null : part.next };
            keepDay(date, rec);
        } catch (err) {
            // What we have is used; the rest is asked for again the next time a page needs it.
            console.warn('[FBref Tools] xGaura, rest of the list:', err);
            return { games: withDay(), short: err.message };
        }
    }
    return { games: withDay(), short: '' };
}

// Every day these FBref rows fall on → { games, short: [days whose list is not whole], errors }.
export async function loadDays(infos, pageDate) {
    const games = [],
        short = [],
        errors = [];
    for (const date of datesFor(infos, pageDate)) {
        try {
            const day = await loadDay(date, infos, pageDate);
            games.push(...day.games);
            if (day.short) short.push(date);
        } catch (err) {
            errors.push(`${date}: ${err.message}`);
        }
    }
    return { games, short, errors };
}

const SAME_KICKOFF = 5 * 60e3;
const CLEAR = 0.9;

// Last resort: the only game at the same kick-off (±5 min) where one of the two teams clearly matches.
// A team plays once a day, so that is the game even when the other name has nothing in common
// ("Red Star" = "Crvena Zvezda", "AGF" = "Aarhus").
function byOneTeam(info, H, A, list) {
    if (!info.utc) return null;
    const hits = list.filter(
        g =>
            g.tk &&
            Math.abs(g.t - info.utc) <= SAME_KICKOFF &&
            Math.max(bestSimilarity(H, g.h), bestSimilarity(A, g.a), bestSimilarity(H, g.a), bestSimilarity(A, g.h)) >= CLEAR,
    );
    return hits.length === 1 ? hits[0] : null;
}

// An FBref row ({ utc, homeNames, awayNames }) → { home, away, game, swapped } or null.
// Same rules as the worldfootball pairing: both teams match within 3 hours of the kick-off, or at the same
// kick-off one clearly and one loosely; finished and live games (no time on xGaura) by names within the day.
// Failing those, the one game at the same kick-off where one team clearly matches.
export function xgFor(info, pageDate, games) {
    const list = games.map(g => ({ ...g, t: g.t || Date.parse(g.day + 'T12:00:00Z'), tk: !!g.t }));
    const H = withAliases(info.homeNames),
        A = withAliases(info.awayNames);
    const g =
        findGame({ date: pageDate, utc: info.utc, homeNames: info.homeNames, awayNames: info.awayNames }, list) ||
        byOneTeam(info, H, A, list);
    if (!g) return null;
    const swapped = bestSimilarity(H, g.a) + bestSimilarity(A, g.h) > bestSimilarity(H, g.h) + bestSimilarity(A, g.a);
    return swapped ? { home: g.xa, away: g.xh, game: g, swapped } : { home: g.xh, away: g.xa, game: g, swapped };
}
