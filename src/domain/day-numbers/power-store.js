// Head-to-head pages where power numbers were found. The Day Numbers panel saves them; the watchlist marks the matching entries
// with ⚡. Pages are keyed by their two team IDs (shared/pair-key.js).
import { read, write } from '../../infrastructure/storage/index.js';

export const Power = {
    get: key => (key && read('powerDates')[key]) || null,
    set: (key, found) => write('powerDates', { ...read('powerDates'), [key]: found }),
};
