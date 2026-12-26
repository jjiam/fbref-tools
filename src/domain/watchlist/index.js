// What other modules may import from domain/watchlist/ (re-exports only).
export { createWatchlistPanel } from './panel.js';
export { matchOf, toggleMatch, updateMatches } from './saved-matches.js';
export { fillStar, starButton } from './star.js';
export { STAR_CSS, WATCHLIST_CSS } from './styles.js';
export { loadWatchlist, saveWatchlist } from './watchlist-store.js';
