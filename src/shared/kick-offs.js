// A game's kick-off according to several sites. Pure.
import { MINUTE } from './time.js';

// said: [{ source, utc (ms or null) }], the most trusted first → [{ utc, sources }]: each time once, in that order.
// The first one is the time to use. (The odds site comes first: a bookmaker loses money on a wrong kick-off.)
export function kickOffTimes(said) {
    const times = [];
    for (const { source, utc } of said) {
        if (!utc) continue;
        const same = times.find(t => Math.abs(t.utc - utc) < MINUTE);
        if (same) same.sources.push(source);
        else times.push({ utc, sources: [source] });
    }
    return times;
}
