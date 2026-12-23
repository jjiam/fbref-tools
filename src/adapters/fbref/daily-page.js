// Reading FBref daily fixtures pages (/en/matches/YYYY-MM-DD).
// Everything that depends on FBref's markup for these pages lives here.
import { clean, cellText } from '../../infrastructure/dom/dom.js';
import { MONTHS, isoFromParts, todayISO, addDays } from '../../infrastructure/dom/dates.js';
import { Power } from '../../shared/power.js';
import { squadIdOf, fullNameOf } from './team-links.js';
import { isWomenTable, womenBadge } from './women.js';

const LOG = '[FBref Watchlist]';

// Results that mean "no game to bet on".
const UNPLAYABLE = /postponed|cancel|abandon|suspend|awarded/i;

function dateFromHref(a) {
    const m = a && a.getAttribute('href') && a.getAttribute('href').match(/\/en\/matches\/(\d{4}-\d{2}-\d{2})\/?$/);
    return m ? m[1] : null;
}

// Returns the YYYY-MM-DD this page lists, or null if this isn't a daily fixtures page
// (e.g. an individual match report under /en/matches/<id>/...).
export function getPageDate() {
    const path = location.pathname;
    const direct = path.match(/^\/en\/matches\/(\d{4}-\d{2}-\d{2})\/?$/);
    if (direct) return direct[1];
    if (!/^\/en\/matches\/?$/.test(path)) return null;

    // Today's page has no date in the URL, so read it from the page.
    const h1 = document.querySelector('h1');
    const hm = h1 && h1.textContent.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
    if (hm) {
        const mi = MONTHS.indexOf(hm[1].toLowerCase());
        if (mi >= 0) return isoFromParts(hm[3], mi + 1, Number(hm[2]));
    }
    const prev = dateFromHref(document.querySelector('.prevnext a.prev'));
    if (prev) return addDays(prev, 1);
    const next = dateFromHref(document.querySelector('.prevnext a.next'));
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

// One fixture row → what the watchlist needs, or null for rows that aren't fixtures.
//   h2hKey     which matchup page the row leads to (for ⚡ power dates)
//   compId     FBref competition ID (for odds)
//   homeNames / awayNames   short name + full name (for odds name matching)
//   id / legacyId           watchlist ids (current and the v4 form)
//   record     what is saved in the watchlist
export function readRow(row, { pageDate, comp, legacyComp, compId, women = false }) {
    const homeCell = row.querySelector('[data-stat="home_team"]');
    const awayCell = row.querySelector('[data-stat="away_team"]');
    if (!homeCell || !awayCell) return null;

    const home = teamName(homeCell);
    const away = teamName(awayCell);
    if (!home || !away) return null;

    const timeCell = row.querySelector('[data-stat="start_time"]');
    const reportLink = row.querySelector('[data-stat="match_report"] a[href]');

    // Which matchup page this row leads to: its head-to-head link, else its two team IDs.
    const h2hLink = row.querySelector('a[href*="/en/stathead/matchup/teams/"]');
    const h2hKey = (h2hLink && Power.keyFromHref(h2hLink.getAttribute('href'))) || Power.pairKey(squadIdOf(homeCell), squadIdOf(awayCell));

    // Kick-off as a UTC moment (FBref's data-venue-epoch, seconds), for matching odds games by time.
    const epoch = timeCell && Number((timeCell.querySelector('[data-venue-epoch]') || {}).getAttribute?.('data-venue-epoch'));
    return {
        h2hKey,
        compId,
        utc: epoch ? epoch * 1000 : null,
        homeNames: [home, fullNameOf(homeCell)],
        awayNames: [away, fullNameOf(awayCell)],
        id: `${pageDate}|${comp}|${home}|${away}`,
        // The ID v4 would have built, so earlier saves are still recognised.
        legacyId: `${pageDate}|${legacyComp}|${homeCell.textContent.trim()}|${awayCell.textContent.trim()}`,
        record: {
            date: pageDate,
            comp,
            home,
            away,
            time: timeCell ? cellText(timeCell.querySelector('.venuetime') || timeCell) : '',
            score: cellText(row.querySelector('[data-stat="score"]')),
            notes: cellText(row.querySelector('[data-stat="notes"]')),
            url: reportLink ? reportLink.href : '',
            // Shown as "(Women)" + W; not part of the id, so saved entries keep matching.
            ...(women ? { women: true } : {}),
        },
    };
}

// Puts the W badge on FBref's own heading of a women's competition (once).
export function markWomenHeading(table) {
    const wrap = document.getElementById(`all_${table.id}`) || table.closest('.table_wrapper');
    const h2 = wrap && wrap.querySelector('.section_heading h2');
    if (h2 && !h2.querySelector('.fbt-women')) h2.append(womenBadge());
}

// Where the ☆ goes in a row: the notes cell (else match report, else the last cell).
export const starCell = row =>
    row.querySelector('[data-stat="notes"]') || row.querySelector('[data-stat="match_report"]') || row.lastElementChild;
