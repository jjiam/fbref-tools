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
    return { league: lgInfo ? lgInfo.name : leagueKey, leagueKey, books: ev.books, source: ev.source || null, h2h, dc, at };
}

// Odds for one FBref fixture, from FBref's home/away point of view: looked for among its league's games of that day.
// (Only that day's: the same teams may meet again weeks later, in two-legged ties.) Within one league, one clearly
// matching team at the same kick-off is enough (shared/same-match.js).
// game: { homeNames, awayNames, utc }
export function matchFixture(date, leagueKey, game) {
    const day = oddsFor(date);
    const lg = day && day[leagueKey];
    if (!lg) return null;
    const hit = findSameMatch(fixtureOf(game), candidatesOf(lg.events, leagueKey), { anyTime: true, oneTeam: true });
    return hit ? oddsOf(hit.candidate.ev, hit.swapped, leagueKey, lg.at) : null;
}

// Kept odds for a game, among those kicking off within 5 minutes of it: first in its own league, when that is known, by
// the same rule as above; else in every kept league, where both teams must fit, as another country may have a club of the
// same name. For pages without a day's list at hand (the head-to-head page). Nothing is bought.
// game: { homeNames, awayNames, utc, women, compId (FBref competition ID, if known) }
export function findKept(game) {
    if (!game.utc) return null;
    const kept = keptOdds();
    const near = Object.entries(kept)
        .flatMap(([key, lg]) => candidatesOf(lg.events, key))
        .filter(c => c.utc && Math.abs(c.utc - game.utc) <= SAME_KICKOFF);
    const own = leagueForComp(game.compId);
    const inOwn = own ? near.filter(c => c.leagueKey === own.key) : [];
    const hit = findSameMatch(fixtureOf(game), inOwn, { oneTeam: true }) || findSameMatch(fixtureOf(game), near);
    if (!hit) return null;
    const { ev, leagueKey } = hit.candidate;
    return oddsOf(ev, hit.swapped, leagueKey, kept[leagueKey].at);
}
