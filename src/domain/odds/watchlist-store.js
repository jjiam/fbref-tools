// Saved watchlist matches. Always read fresh, so several open tabs don't overwrite each other.
import { read, write } from '../../infrastructure/storage/index.js';

// First copy of each id.
export function loadWatchlist() {
    const seen = new Set();
    return read('watchlist').filter(m => !seen.has(m.id) && seen.add(m.id));
}

export function saveWatchlist(list) {
    write('watchlist', list);
}
