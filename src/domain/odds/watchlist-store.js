// Saved watchlist matches. Always read fresh, so several open tabs don't overwrite each other.
import { KEYS, readList, write } from '../../infrastructure/storage/storage.js';

export const WATCHLIST_KEY = KEYS.watchlist;

// Valid entries only, first copy of each id.
export function loadWatchlist() {
    const seen = new Set();
    return readList(KEYS.watchlist).filter(
        m => m && typeof m === 'object' && typeof m.id === 'string' && !seen.has(m.id) && seen.add(m.id),
    );
}

export function saveWatchlist(list) {
    write(KEYS.watchlist, list);
}
