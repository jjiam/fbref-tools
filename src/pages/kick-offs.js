// What the sites say about a game's kick-off, from what is saved already: nothing is requested or bought for it.
import { kickOffTimes } from '../shared/index.js';
import { keptXgKickOff } from '../domain/form/index.js';
import { ago, keptKickOff } from '../domain/odds/index.js';

// game: a fixture of the head-to-head page → [{ utc, sources }], the time to use first (shared/kick-offs.js)
export function kickOffsOf(game) {
    const odds = keptKickOff(game);
    return kickOffTimes([
        // Its age is told: a match moved since then still has the old time.
        { source: odds ? `odds site (fetched ${ago(odds.at)} ago)` : '', utc: odds && odds.utc },
        { source: 'FBref', utc: game.utc },
        { source: 'xGaura', utc: keptXgKickOff({ ...game, utc: game.utc || (odds && odds.utc) }) },
    ]);
}
