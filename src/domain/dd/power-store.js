// Head-to-head pages where power numbers were found (kept 7 days). The DD panel saves them; the watchlist marks the
// matching entries with ⚡. Pages are keyed by their two team IDs (shared/pair-key.js).
import { KEYS, readMap, write } from '../../infrastructure/storage/index.js';
import { DAY } from '../../shared/index.js';

const TTL_MS = 7 * DAY;

export const Power = {
    KEY: KEYS.power,

    // All unexpired entries.
    all() {
        const v = readMap(KEYS.power);
        const now = Date.now();
        const out = {};
        for (const [k, r] of Object.entries(v)) {
            if (r && typeof r === 'object' && now - (r.savedAt || 0) < TTL_MS) out[k] = r;
        }
        return out;
    },

    get(key) {
        return key ? Power.all()[key] || null : null;
    },

    set(key, rec) {
        const map = Power.all(); // also drops expired entries
        map[key] = rec;
        write(KEYS.power, map);
    },
};
