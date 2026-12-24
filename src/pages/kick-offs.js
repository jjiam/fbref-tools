// What other sites say about a game's kick-off, from what is saved already: nothing is requested or bought for it.
import { keptXgKickOff } from '../domain/form/index.js';
import { keptKickOff } from '../domain/odds/index.js';

// game: a fixture of the head-to-head page → [{ source, utc }]
export const otherKickOffs = game =>
    [
        { source: 'xGaura', utc: keptXgKickOff(game) },
        { source: 'odds site', utc: keptKickOff(game) },
    ].filter(k => k.utc);
