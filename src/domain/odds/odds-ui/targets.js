// Which leagues on this daily page have odds coverage, games left, and are enabled.
import { Odds } from '../odds.js';
import { pageCompetitions } from '../../../adapters/fbref/index.js';
import { todayISO } from '../../../infrastructure/dom/index.js';

// Competitions on the page, each with its odds league (or null when not covered).
export const pageLeagues = () => pageCompetitions().map(p => ({ ...p, league: Odds.leagueForComp(p.compId) }));

// Leagues that Fetch odds / Refresh all cover: covered by The Odds API, with unplayed games, not an exception,
// and either "All leagues on the page" is on or the league is already held (bought with its heading button).
export function oddsTargets(pageDate) {
    const all = Odds.settings().allLeagues;
    const byKey = new Map();
    pageLeagues().forEach(p => {
        if (!p.league || !p.games || Odds.isException(p.league.key)) return;
        if (!all && !(pageDate && Odds.isHeld(p.league.key, pageDate))) return;
        const t = byKey.get(p.league.key) || { key: p.league.key, name: p.league.name, games: 0 };
        t.games += p.games;
        byKey.set(p.league.key, t);
    });
    return [...byKey.values()];
}

export const isPastDate = date => date < todayISO();

let warned = false;

// Kept odds for a row's fixture (its league, matched by team names), if any; none for an exception league (they come
// back when it is enabled again).
export function oddsForInfo(info) {
    if (!info || !info.leagueKey || !Odds.settings().enabled || Odds.isException(info.leagueKey)) return null;
    try {
        return Odds.matchFixture(info.record.date, info.leagueKey, info);
    } catch (err) {
        // One bad row must not stop the page; one report is enough, as every row is looked up on every redraw.
        if (!warned) console.warn('[FBref Tools] Could not look up kept odds:', err);
        warned = true;
        return null;
    }
}
