// A starred game in an exception league: what enabling the league would do. Other leagues need nothing here: their odds
// come by the page rule ("All leagues on the page" / Fetch odds), not by stars.
import { leagueByKey } from './odds-leagues.js';
import { settings, saveSettings, setEnabled, isException, hasKey } from './odds-settings.js';
import { isHeld, league as keptLeague } from './kept-odds.js';
import { costOf, costText } from './buy-odds.js';

// key: league key or null; past: the page's date is over, so nothing can be bought for it.
// → null when there is nothing to offer, else
//   { league, keptAt: when its kept odds were fetched or null, cost: "1 cr", canFetch, womenOff: it also needs
//     "Include women's competitions" switched on, mustBuy: no odds are held, and they can be bought }
export function enableOffer(key, pageDate, past) {
    const s = settings();
    const league = key && leagueByKey(key);
    if (!league || !s.enabled || !isException(key)) return null;
    const held = isHeld(key, pageDate);
    const canFetch = hasKey(league) && !past;
    return {
        league,
        keptAt: held ? keptLeague(key).at : null,
        cost: costText(costOf([key])),
        canFetch,
        womenOff: !!league.women && !s.includeWomen,
        mustBuy: !held && canFetch,
    };
}

// Takes the league off the exceptions.
export function acceptOffer({ league, womenOff }) {
    setEnabled(league.key, true);
    if (womenOff) saveSettings({ includeWomen: true });
}
