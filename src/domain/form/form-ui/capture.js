// Day's matches page: when a Head-to-Head link is opened (any button, Ctrl/middle-click, keyboard),
// both teams' links from that row are saved for the recent-form box on the head-to-head page.
// Nothing is requested from FBref here.
import { saveLinks } from '../form-store.js';
import { gameOfMatchupLink, getPageDate, matchupLinkAt } from '../../../adapters/fbref/index.js';

function saveGame(e, idOf) {
    const link = matchupLinkAt(e.target);
    const game = link && gameOfMatchupLink(link);
    if (!game) return;
    const { key, row, home, away, utc, compId } = game;
    try {
        // compId and date: to find the odds kept for this game (xGaura card on the head-to-head page).
        saveLinks(key, { home, away, utc, compId, date: getPageDate(), matchId: idOf(row) });
    } catch (err) {
        console.warn('[FBref Tools] Could not save team links:', err);
    }
}

// idOf(row) → the id the watchlist and the odds columns use for that game, so an odd picked on the head-to-head page
// is the same pick as one picked on the day's matches or in the watchlist.
/** @param {{ idOf: (row: Element) => string | null }} opts */
export function captureFormLinks({ idOf }) {
    const onActivate = e => saveGame(e, idOf);
    document.addEventListener('mousedown', onActivate, true); // also right-click → "Open in new tab"
    document.addEventListener('click', onActivate, true); // keyboard and plain clicks
}
