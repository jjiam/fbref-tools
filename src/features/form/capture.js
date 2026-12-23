// Day's matches page: when a Head-to-Head link is opened (any button, Ctrl/middle-click, keyboard),
// both teams' links from that row are saved for the recent-form box on the head-to-head page.
// Nothing is requested from FBref here.
import { cellText } from '../../infrastructure/dom/dom.js';
import { Power } from '../../shared/power.js';
import { saveLinks } from '../../services/form.js';
import { squadIdOf } from '../../adapters/fbref/team-links.js';
import { compIdOf, getPageDate } from '../../adapters/fbref/daily-page.js';

const H2H = 'a[href*="/en/stathead/matchup/teams/"]';

function teamOf(cell) {
    const link = cell && cell.querySelector('a[href*="/en/squads/"]');
    const id = squadIdOf(cell);
    if (!link || !id) return null;
    return { id, name: cellText(link), path: new URL(link.getAttribute('href'), location.origin).pathname };
}

// idOf(row) → the id the watchlist and the odds columns use for that game, so an odd picked on the head-to-head page
// is the same pick as one picked on the day's matches or in the watchlist.
/** @type {(row: Element) => string | null} */
let idOf = () => null;

function onActivate(e) {
    const a = e.target instanceof Element ? e.target.closest(H2H) : null;
    const row = a && a.closest('tr');
    if (!row) return;
    const home = teamOf(row.querySelector('[data-stat="home_team"]'));
    const away = teamOf(row.querySelector('[data-stat="away_team"]'));
    const key = Power.keyFromHref(a.getAttribute('href'));
    if (!home || !away || !key) return;
    const vt = row.querySelector('[data-venue-epoch]');
    const epoch = vt ? Number(vt.getAttribute('data-venue-epoch')) : NaN;
    try {
        const table = row.closest('table');
        // compId and date: to find the odds kept for this game (xGaura card on the head-to-head page).
        saveLinks(key, {
            home,
            away,
            utc: epoch > 0 ? epoch * 1000 : null,
            compId: table ? compIdOf(table) : null,
            date: getPageDate(),
            pickId: idOf(row),
        });
    } catch (err) {
        console.warn('[FBref Tools] Could not save team links:', err);
    }
}

export function captureFormLinks(opts = {}) {
    if (opts.idOf) idOf = opts.idOf;
    document.addEventListener('mousedown', onActivate, true); // also right-click → "Open in new tab"
    document.addEventListener('click', onActivate, true); // keyboard and plain clicks
}
