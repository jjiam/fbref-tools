// Selected odds: one per match ("1", "X", "2", "1X", "12" or "X2"), keyed by match id.
import { KEYS, readMap, write } from '../../infrastructure/storage/index.js';
import { DAY } from '../../shared/index.js';

const KEEP_DAYS = 30;

export const PICKS_KEY = KEYS.picks;

export function picks() {
    return readMap(KEYS.picks);
}

// Selects `label` for the match, or deselects it if it was already selected.
export function togglePick(id, label) {
    const p = picks();
    if (p[id] === label) delete p[id];
    else p[id] = label;
    // Match ids start with their date: forget picks older than 30 days.
    const cutoff = new Date(Date.now() - KEEP_DAYS * DAY).toISOString().slice(0, 10);
    Object.keys(p).forEach(k => {
        const d = k.slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < cutoff) delete p[k];
    });
    write(KEYS.picks, p);
    return p;
}
