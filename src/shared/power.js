// Matchup pages where a power date was found (kept 7 days). Shared by both pages:
// the DD panel saves them, the watchlist marks matching entries with ⚡.
// A power date = current month + the day (DD) typed into the DD panel.
// Pages are keyed by their two team IDs, sorted, so either team order matches.
import { KEYS, readMap, write } from '../infrastructure/storage/storage.js';

const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const Power = {
    KEY: KEYS.power,

    pairKey(a, b) {
        return a && b ? [a, b].sort().join('/') : null;
    },

    keyFromHref(href) {
        const m = String(href || '').match(/\/en\/stathead\/matchup\/teams\/([A-Za-z0-9]{8})\/([A-Za-z0-9]{8})/);
        return m ? Power.pairKey(m[1], m[2]) : null;
    },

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
