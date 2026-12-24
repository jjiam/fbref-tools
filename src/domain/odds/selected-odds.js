// Selected odds: one per match ("1", "X", "2", "1X", "12" or "X2"), keyed by match id.
import { read, write } from '../../infrastructure/storage/index.js';

export const selectedOdds = () => read('selectedOdds');

// Selects `label` for the match, or deselects it if it was already selected.
export function toggleSelectedOdd(id, label) {
    const p = selectedOdds();
    if (p[id] === label) delete p[id];
    else p[id] = label;
    write('selectedOdds', p);
    return p;
}
