// Reading FBref daily fixtures pages (/en/matches/YYYY-MM-DD).
// Everything that depends on FBref's markup for these pages lives here.
import { clean, cellText, MONTHS, isoFromParts, todayISO, addDays } from '../../infrastructure/dom/index.js';
import { pairKey } from '../../shared/index.js';
import { DAILY_PAGES, dateOfDayPath, keyFromHref, matchupLinks } from './addresses.js';
import { kickOffOf } from './kick-off.js';
import { squadIdOf, fullNameOf, teamOf } from './team-links.js';
import { isWomenTable } from './women.js';

const LOG = '[FBref Watchlist]';

// Results that mean "no game to bet on".
const UNPLAYABLE = /postponed|cancel|abandon|suspend|awarded/i;

// Returns the YYYY-MM-DD this page lists, or null if this isn't a daily fixtures page
// (e.g. an individual match report under /en/matches/<id>/...).
export function getPageDate() {
    const path = location.pathname;
    if (!DAILY_PAGES.test(path)) return null;
    const direct = dateOfDayPath(path);
    if (direct) return direct;

    // Today's page has no date in the URL, so read it from the page.
    const h1 = document.querySelector('h1');
    const hm = h1 && h1.textContent.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
    if (hm) {
        const mi = MONTHS.indexOf(hm[1].toLowerCase());
        if (mi >= 0) return isoFromParts(hm[3], mi + 1, Number(hm[2]));
    }
    const dayOf = sel => dateOfDayPath(document.querySelector(sel)?.getAttribute('href'));
    const prev = dayOf('.prevnext a.prev');
    if (prev) return addDays(prev, 1);
    const next = dayOf('.prevnext a.next');
    if (next) return addDays(next, -1);

    console.warn(`${LOG} Could not read the page date; using your local date.`);
    return todayISO();
}

// All fixtures tables on the page.
export const scheduleTables = () => [...document.querySelectorAll('table.stats_table')];

// FBref competition ID from a table id like "sched_2026-2027_9" → "9" (null if not a fixtures table).
export function compIdOf(table) {
    const m = (table.id || '').match(/^sched_.+_(\d+)$/);
    return m ? m[1] : null;
}

// Competition name and the older caption-based name (used by v4 ids) for a table.
export function compNames(table) {
    const caption = table.querySelector('caption');
    const rawCaption = caption ? caption.textContent.trim() : '';
    // Name from the caption's link, so FBref's flag text ("eng", "es"…) isn't included.
    const capLink = caption && caption.querySelector('a');
    const comp = clean(capLink ? capLink.textContent : rawCaption.replace(/\s*Table$/i, '')) || 'Unknown Competition';
    const legacyComp = caption ? rawCaption.replace(' Table', '') : 'Unknown Competition';
    return { comp, legacyComp };
}

// Competitions on the page, with the number of games still to play.
export function pageCompetitions() {
    const out = [];
    scheduleTables().forEach(t => {
        const compId = compIdOf(t);
        if (!compId) return;
        const cap = t.querySelector('caption a') || t.querySelector('caption');
        const name = clean(cap ? cap.textContent.replace(/\s*Table$/, '') : t.id);
        let games = 0;
        t.querySelectorAll('tbody tr').forEach(r => {
            if (!r.querySelector('[data-stat="home_team"]')) return;
            const score = cellText(r.querySelector('[data-stat="score"]'));
            const notes = cellText(r.querySelector('[data-stat="notes"]'));
            if (!score && !UNPLAYABLE.test(notes)) games++;
        });
        out.push({ compId, name, games, women: isWomenTable(t, compId) });
    });
    return out;
}

// Use the team link's text so country codes / flags beside the name are left out.
const teamName = cell => cellText(cell.querySelector('a') || cell);

// One fixture row, as it is on the page, or null for rows that aren't fixtures. about: { pageDate, comp, legacyComp,
// compId, women } of its table; they come back with the row.
//   home, away              short names; homeNames / awayNames: short name + full name (for matching with other sites)
//   cellTexts               the whole text of both team cells, country codes included
//   utc, time               kick-off as a moment (ms), and as shown
//   score, notes, url       as shown; url: the match report link, or what FBref shows in its place
//   h2hKey                  which head-to-head page the row leads to
export function readRow(row, about) {
    const homeCell = row.querySelector('[data-stat="home_team"]');
    const awayCell = row.querySelector('[data-stat="away_team"]');
    if (!homeCell || !awayCell) return null;

    const home = teamName(homeCell);
    const away = teamName(awayCell);
    if (!home || !away) return null;

    const timeCell = row.querySelector('[data-stat="start_time"]');
    const reportLink = row.querySelector('[data-stat="match_report"] a[href]');
    const h2hLink = matchupLinks(row)[0];
    return {
        ...about,
        home,
        away,
        homeNames: [home, fullNameOf(homeCell)],
        awayNames: [away, fullNameOf(awayCell)],
        cellTexts: [homeCell.textContent.trim(), awayCell.textContent.trim()],
        utc: kickOffOf(timeCell),
        time: timeCell ? cellText(timeCell.querySelector('.venuetime') || timeCell) : '',
        score: cellText(row.querySelector('[data-stat="score"]')),
        notes: cellText(row.querySelector('[data-stat="notes"]')),
        url: reportLink ? reportLink.href : '',
        // Its head-to-head link, else its two team IDs.
        h2hKey: (h2hLink && keyFromHref(h2hLink.getAttribute('href'))) || pairKey(squadIdOf(homeCell), squadIdOf(awayCell)),
    };
}

// The game a head-to-head link on the page belongs to → { key, row, home, away (team links), utc, compId } or null.
export function gameOfMatchupLink(link) {
    const row = link.closest('tr');
    if (!row) return null;
    const home = teamOf(row.querySelector('[data-stat="home_team"]'));
    const away = teamOf(row.querySelector('[data-stat="away_team"]'));
    const key = keyFromHref(link.getAttribute('href'));
    if (!home || !away || !key) return null;
    const table = row.closest('table');
    return { key, row, home, away, utc: kickOffOf(row), compId: table ? compIdOf(table) : null };
}

// Is there a game without a score in this table?
export const hasUnplayed = table =>
    [...table.querySelectorAll('tbody tr')].some(
        r => r.querySelector('[data-stat="home_team"]') && !r.querySelector('[data-stat="score"]')?.textContent.trim(),
    );

// FBref's own heading above a competition's table, or null.
export function headingOf(table) {
    const wrap = document.getElementById(`all_${table.id}`) || table.closest('.table_wrapper');
    return wrap && wrap.querySelector('.section_heading h2');
}

// A row inside the table that repeats its column names.
export const isHeaderRow = tr => tr.classList.contains('thead');

// The columns that matter least when there is little room, as CSS selectors.
export const SPARE_COLUMNS = ['score', 'attendance', 'referee', 'gameweek', 'round'].map(name => `[data-stat="${name}"]`);

// Where the ☆ goes in a row: the notes cell (else match report, else the last cell).
export const starCell = row =>
    row.querySelector('[data-stat="notes"]') || row.querySelector('[data-stat="match_report"]') || row.lastElementChild;
