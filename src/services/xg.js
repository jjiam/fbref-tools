// xG from xGaura.com for the day's matches page: the day lists FBref's games fall on (xGaura's days run on
// UTC+1, so a late kick-off can be on the next day's list), kept for a while, and each FBref row paired
// with its xGaura game.
import { KEYS, readMap, write } from '../core/storage.js';
import { getText } from '../core/http.js';
import { dayUrl, readDay, xgDateOf } from '../sources/xgaura.js';
import { findGame, withAliases } from './wf-store.js';
import { bestSimilarity } from './team-match.js';

const KEEP_DAYS = 7;
const DAY_V = 2; // kept lists from before 2.17.0 lack the probabilities, pick and score: read again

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

// The xGaura days to read for these FBref rows (from their kick-offs; the page's date for rows without one).
export function datesFor(infos, pageDate) {
    const set = new Set();
    infos.forEach(i => set.add(i && i.utc ? xgDateOf(i.utc) : pageDate));
    if (!set.size) set.add(pageDate);
    return [...set].sort();
}

function isFresh(rec, date, now = Date.now()) {
    if (!rec || !rec.at || rec.v !== DAY_V || !Array.isArray(rec.games)) return false;
    return now - rec.at < (date < xgDateOf(now) ? FRESH_DONE : FRESH_OPEN);
}

function keepDay(date, games) {
    const all = readMap(KEYS.xgDays);
    all[date] = { v: DAY_V, at: Date.now(), games };
    Object.keys(all)
        .sort()
        .reverse()
        .slice(KEEP_DAYS)
        .forEach(d => delete all[d]);
    write(KEYS.xgDays, all);
}

// One day's games: kept ones while fresh, else read from xGaura (older kept ones if that fails).
export async function loadDay(date) {
    const kept = readMap(KEYS.xgDays)[date];
    if (isFresh(kept, date)) return kept.games;
    try {
        const html = await getText(dayUrl(date), { gapMs: GAP });
        const read = readDay(new DOMParser().parseFromString(html, 'text/html'));
        if (read.date && read.date !== date) throw new Error(`xGaura sent the list for ${read.date} instead of ${date}`);
        keepDay(date, read.games);
        return read.games;
    } catch (err) {
        if (kept && Array.isArray(kept.games)) return kept.games;
        throw err;
    }
}

// Several days → { games (each with its xGaura day as `day`), errors }.
export async function loadDays(dates) {
    const games = [],
        errors = [];
    for (const date of dates) {
        try {
            (await loadDay(date)).forEach(g => games.push({ ...g, day: date }));
        } catch (err) {
            errors.push(`${date}: ${err.message}`);
        }
    }
    return { games, errors };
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
