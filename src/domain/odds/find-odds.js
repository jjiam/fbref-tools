// The kept odds of one FBref fixture. Nothing is bought here.
import { withAliases, findSameMatch, SAME_KICKOFF } from '../../shared/index.js';
import { leagueByKey, leagueForComp } from './odds-leagues.js';
import { keptOdds, oddsFor } from './kept-odds.js';

const fixtureOf = ({ homeNames, awayNames, utc, women }) => ({ utc, women, home: withAliases(homeNames), away: withAliases(awayNames) });
const candidatesOf = (events, leagueKey) =>
    (events || []).map(ev => ({
        utc: ev.start ? Date.parse(ev.start) : null,
        home: [ev.home],
        away: [ev.away],
        women: !!(leagueByKey(leagueKey) || {}).women,
        ev,
        leagueKey,
    }));

// A kept game as shown: 1X2 and double chance turned to FBref's home/away order.
function oddsOf(ev, swapped, leagueKey, at) {
    const h2h = ev.h2h && (swapped ? { home: ev.h2h.away, draw: ev.h2h.draw, away: ev.h2h.home } : ev.h2h);
    const lgInfo = leagueByKey(leagueKey);
    let dc = ev.dc || null;
    if (dc && swapped) dc = { homeDraw: dc.drawAway, homeAway: dc.homeAway, drawAway: dc.homeDraw };
    return { league: lgInfo ? lgInfo.name : leagueKey, leagueKey, source: ev.source, h2h, dc, at };
}

// ── Finding the game ── → { ev (as kept), swapped, leagueKey, at } or null

// Among its league's games of that day. (Only that day's: the same teams may meet again weeks later, in two-legged ties.)
// Within one league, one clearly matching team at the same kick-off is enough (shared/same-match.js).
function onDay(date, leagueKey, game) {
    const day = oddsFor(date);
    const lg = day && day[leagueKey];
    if (!lg) return null;
    const hit = findSameMatch(fixtureOf(game), candidatesOf(lg.events, leagueKey), { anyTime: true, oneTeam: true });
    return hit && { ev: hit.candidate.ev, swapped: hit.swapped, leagueKey, at: lg.at };
}

// Wherever it is kept, for the head-to-head page:
//   1. League and date known: the same lookup as on the matches page, so both pages show the same odds.
//   2. League known: among all its kept games (kick-offs up to 3 hours apart when both teams fit).
//   3. Else every kept league: both teams must fit and the kick-off be the same (±5 minutes), as another country may
//      have a club of the same name.
function anywhere(game) {
    const own = leagueForComp(game.compId);
    const asOnMatchesPage = own && game.date && onDay(game.date, own.key, game);
    if (asOnMatchesPage) return asOnMatchesPage;
    if (!game.utc) return null;

    const kept = keptOdds();
    const all = Object.entries(kept).flatMap(([key, lg]) => candidatesOf(lg.events, key));
    const inOwn = own ? all.filter(c => c.leagueKey === own.key) : [];
    const sameTime = all.filter(c => c.utc && Math.abs(c.utc - game.utc) <= SAME_KICKOFF);
    const hit = findSameMatch(fixtureOf(game), inOwn, { oneTeam: true }) || findSameMatch(fixtureOf(game), sameTime);
    if (!hit) return null;
    const { ev, leagueKey } = hit.candidate;
    return { ev, swapped: hit.swapped, leagueKey, at: kept[leagueKey].at };
}

// ── What is asked about it ── Nothing is bought here.
// game: { homeNames, awayNames, utc, women, and if known: compId (FBref competition ID), date (FBref's, YYYY-MM-DD) }
const shown = found => found && oddsOf(found.ev, found.swapped, found.leagueKey, found.at);

// Its odds from FBref's home/away point of view: on the matches page, and on the head-to-head page.
export const matchFixture = (date, leagueKey, game) => shown(onDay(date, leagueKey, game));
export const findKept = game => shown(anywhere(game));

// Its kick-off according to the odds site (ms), or null.
export function keptKickOff(game) {
    const found = anywhere(game);
    return (found && Date.parse(found.ev.start)) || null;
}
