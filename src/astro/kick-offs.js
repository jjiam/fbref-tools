// When the sites disagree about a kick-off: which times there are to choose from. Pure.
import { MINUTE } from '../shared/index.js';

// fbref: FBref's kick-off (ms); others: [{ source, utc }], what other sites say.
// → [{ utc, sources }], FBref's time first, then the others by time; null when nobody disagrees.
export function kickOffChoices(fbref, others) {
    const choices = [{ utc: fbref, sources: ['FBref'] }];
    for (const { source, utc } of [...others].sort((a, b) => a.utc - b.utc)) {
        const same = choices.find(c => Math.abs(c.utc - utc) < MINUTE);
        if (same) same.sources.push(source);
        else choices.push({ utc, sources: [source] });
    }
    return choices.length > 1 ? choices : null;
}
