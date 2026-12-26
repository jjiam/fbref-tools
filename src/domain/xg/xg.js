// xG from xGaura.com for the day's matches page: the day lists FBref's games fall on (xGaura's days run on
// UTC+1, so a late kick-off can be on the next day's list), kept for a while, and each FBref row paired
// with its xGaura game.
import { getText } from '../../infrastructure/http/index.js';
import { dayUrl, readDay, xgDateOf } from './xgaura.js';
import { keptDay, keepDay } from './xg-store.js';
import { ascending, withAliases, findSameMatch, DAY, MINUTE } from '../../shared/index.js';

const MAX_PARTS = 4; // further parts of one day's list, at most

// xGdiff = HxG − AxG: positive = home team better, negative = away team better.
export const xgDiff = x => Math.round((x.home - x.away) * 100) / 100;
export const fmtDiff = d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d).toFixed(2);
const FRESH_OPEN = 30 * MINUTE; // today or later: read the list again after 30 minutes
const FRESH_DONE = DAY; // a day that is over: once a day is plenty
const GAP = 1500; // between requests to xGaura

// The xGaura day an FBref row falls on (from its kick-off; the page's date without one).
const dayOf = (info, pageDate) => (info && info.utc ? xgDateOf(info.utc) : pageDate);

// The xGaura days to read for these FBref rows.
function datesFor(infos, pageDate) {
    const set = new Set(infos.map(i => dayOf(i, pageDate)));
    if (!set.size) set.add(pageDate);
    return [...set].sort(ascending);
}

function isFresh(rec, date, now = Date.now()) {
    if (!rec) return false;
    // The rest of a named page ("today") belongs to another day once the date has changed.
    if (rec.next && rec.from !== dayUrl(date, now)) return false;
    return now - rec.at < (date < xgDateOf(now) ? FRESH_DONE : FRESH_OPEN);
}

const readPage = async url => readDay(new DOMParser().parseFromString(await getText(url, { gapMs: GAP }), 'text/html'));

// The first part of a day's list: kept while fresh, else read from xGaura (the older kept one if that fails).
async function firstPart(date) {
    const kept = keptDay(date);
    if (isFresh(kept, date)) return kept;
    try {
        const from = dayUrl(date);
        const list = await readPage(from);
        if (list.date && list.date !== date) throw new Error(`xGaura sent the list for ${list.date} instead of ${date}`);
        const rec = { at: Date.now(), games: list.games, next: list.next, from };
        keepDay(date, rec);
        return rec;
    } catch (err) {
        if (kept) return { ...kept, next: null };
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

// A game on xGaura in FBref's home/away order. The rest of the script uses this and need not turn anything round.
//   home, away: xG; names: the teams as xGaura calls them; p: chances 1 · X · 2; score, or null
//   game: as xGaura lists it; swapped: that is the other way round
function inFBrefOrder(game, swapped) {
    const turned = list => (swapped ? [...list].reverse() : list);
    const [home, away] = turned([game.xh, game.xa]);
    const [homeName, awayName] = turned([game.h, game.a]);
    return {
        home,
        away,
        names: { home: homeName, away: awayName },
        p: turned(game.p || []),
        score: game.score && turned(game.score),
        game,
        swapped,
    };
}

// An FBref row ({ utc, homeNames, awayNames }) → its game (inFBrefOrder) or null.
// One clearly matching team at the same kick-off is enough here (shared/same-match.js). Finished and live games have no
// time on xGaura: those are found by names within the day.
export function xgFor(info, pageDate, games) {
    const fixture = { utc: info.utc, date: pageDate, home: withAliases(info.homeNames), away: withAliases(info.awayNames) };
    const candidates = games.map(g => ({ utc: g.t, near: g.t || Date.parse(g.day + 'T12:00:00Z'), home: [g.h], away: [g.a], game: g }));
    const hit = findSameMatch(fixture, candidates, { oneTeam: true });
    return hit ? inFBrefOrder(hit.candidate.game, hit.swapped) : null;
}

// The kick-off of a game according to the xGaura list kept for its day (ms), or null. Nothing is asked from xGaura.
// info: { date, homeNames, awayNames, utc: when it is played, as far as known }
export function keptXgKickOff(info) {
    const date = info.utc ? xgDateOf(info.utc) : info.date;
    const list = keptDay(date);
    const found =
        list &&
        xgFor(
            info,
            date,
            list.games.map(g => ({ ...g, day: date })),
        );
    return (found && found.game.t) || null;
}
