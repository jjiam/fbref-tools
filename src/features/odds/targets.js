// Which leagues on this daily page have odds coverage, games left, and are enabled.
import { Odds } from '../../services/odds.js';
import { pageCompetitions } from '../../fbref/daily-page.js';
import { todayISO } from '../../core/dates.js';

// Competitions on the page, each with its odds league (or null when not covered).
export const pageLeagues = () => pageCompetitions().map(p => ({ ...p, league: Odds.leagueForComp(p.compId) }));

// Leagues to request: covered by The Odds API, enabled, with unplayed games.
export function oddsTargets() {
    const byKey = new Map();
    pageLeagues().forEach(p => {
        if (!p.league || !p.games || !Odds.isEnabled(p.league.key)) return;
        const t = byKey.get(p.league.key) || { key: p.league.key, name: p.league.name, games: 0 };
        t.games += p.games;
        byKey.set(p.league.key, t);
    });
    return [...byKey.values()];
}

export const isPastDate = date => date < todayISO();

// Odds fetched for one row's fixture (its league, matched by team names), if any.
export function oddsForInfo(info) {
    if (!info || !info.leagueKey || !Odds.settings().enabled) return null;
    try {
        return Odds.matchFixture(info.record.date, info.leagueKey, info.homeNames, info.awayNames);
    } catch (err) {
        return null;
    }
}
