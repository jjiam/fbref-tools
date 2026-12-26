// Reading FBref head-to-head pages (/en/stathead/matchup/teams/<id>/<id>/...).
import { cellText } from '../../infrastructure/dom/index.js';
import { COMP_LINK, compIdOfHref } from './addresses.js';
import { kickOffOf } from './kick-off.js';
import { scoreboxTeamNames } from './scorebox.js';
import { squadIdOf, fullNameOf } from './team-links.js';
import { isWomenMatchup } from './women.js';

// The match history table.
export const historyTable = () => document.querySelector('table.stats_table') || document.querySelector('table');

// The outermost element of a table with its heading: what goes above the table goes before this.
export const blockOf = table => table.closest('.table_wrapper') || table;

// FBref's own tab switcher ("All Matches / <team> / Draws / <team>") above the history table.
// FBref leaves it out when there are only a few games. Returns the element only when it is displayed.
const SWITCHED = '#switcher_games_history';
const SWITCHER = `.filter.switcher[data-controls="${SWITCHED}"]`;
export function fbrefSwitcher() {
    const el = document.querySelector(SWITCHER);
    return el && el.getClientRects().length > 0 ? el : null;
}

// A copy of that element, with the same classes and structure. Its data-hide / data-show are left out on purpose:
// those are what FBref's own code uses to show and hide its tables. Links in it take the class SWITCHER_LINK.
export const SWITCHER_LINK = 'sr_preset';
export function makeSwitcher() {
    const own = document.createElement('div');
    own.className = 'filter switcher';
    own.setAttribute('data-controls', SWITCHED);
    return own;
}

// Where a switcher belongs: right before the tables. FBref's own sits before #switcher_games_history; small pages have no
// wrapper, so it goes before the history table's container. Returns { parent, before } or null when there is no table.
export function switcherSpot(table) {
    const before =
        document.getElementById('switcher_games_history') ||
        document.getElementById('div_games_history_all') ||
        (table && table.closest('.table_container'));
    return before && before.parentElement ? { parent: before.parentElement, before } : null;
}

const cells = row => ({
    dateCell: row.querySelector('td[data-stat="date"]') || row.querySelector('th[data-stat="date"]') || row.querySelector('td'),
    scoreCell: row.querySelector('td[data-stat="score"]'),
    homeCell: row.querySelector('td[data-stat="home_team"]') || row.querySelector('td[data-stat="home"]'),
    awayCell: row.querySelector('td[data-stat="away_team"]') || row.querySelector('td[data-stat="away"]'),
});

// The two team names when no meeting has been played yet: from the fixtures still to play, else the scorebox, else the
// page's heading ("Braga vs. FK Egnatia Historical Head-to-Head"). [] when none of them has two names.
function namesWithoutMeetings(table) {
    const two = list => {
        const names = [...new Set(list.map(s => s.trim()).filter(Boolean))];
        return names.length === 2 ? names : null;
    };
    const fixtures = [...table.querySelectorAll('tbody tr')].map(cells).filter(c => c.dateCell && c.homeCell && c.awayCell);
    const [teams, rest] = cellText(document.querySelector('h1')).split(/ (?:Historical|Head-to-Head)/i);
    return (
        two(fixtures.flatMap(c => [c.homeCell.textContent, c.awayCell.textContent])) ||
        two(scoreboxTeamNames()) ||
        two(rest === undefined ? [] : teams.split(/ vs\.? /i)) ||
        []
    );
}

// Every text on the page that tells who plays: the teams' names (short and full) and the grounds.
export function tellingTexts(table) {
    const rows = [...table.querySelectorAll('tbody tr')].map(row => ({ venue: row.querySelector('[data-stat="venue"]'), ...cells(row) }));
    const teamCells = rows.flatMap(({ homeCell, awayCell }) => [homeCell, awayCell]).filter(Boolean);
    const [teams, rest] = cellText(document.querySelector('h1')).split(/ (?:Historical|Head-to-Head)/i);
    const inHeading = rest === undefined ? [] : teams.split(/ vs\.? /i);
    const names = [...teamCells.flatMap(cell => [cellText(cell), fullNameOf(cell)]), ...scoreboxTeamNames(), ...inHeading];
    const tidy = texts => [...new Set(texts.map(text => text.trim()).filter(Boolean))];
    return { names: tidy(names), venues: tidy(rows.map(({ venue }) => cellText(venue))) };
}

// The rows of the history table that hold a played match (rows without a score are skipped).
const playedRows = table =>
    [...table.querySelectorAll('tbody tr')]
        .map(row => ({ row, ...cells(row) }))
        .filter(c => c.dateCell && c.scoreCell && c.homeCell && c.awayCell && /[–-]/.test(c.scoreCell.textContent));
const dateText = cell => (cell.textContent.match(/\d{4}[-/]\d{1,2}[-/]\d{1,2}/) || [cell.textContent.trim()])[0];

const matchOfRow = ({ row, dateCell, scoreCell, homeCell, awayCell }) => {
    const venueCell = row.querySelector('[data-stat="venue"]');
    return {
        dateStr: dateText(dateCell),
        score: scoreCell.textContent.trim(),
        home: homeCell.textContent.trim(),
        away: awayCell.textContent.trim(),
        venue: venueCell ? venueCell.textContent.trim() : '',
    };
};

// Played matches in the history table: { matches: [{ dateStr, score, home, away, venue }], teams }, as text.
// teams: in the order they first appear.
export function readHistory(table) {
    const matches = playedRows(table).map(matchOfRow);
    const teams = [...new Set(matches.flatMap(m => [m.home, m.away]))];
    const t = teams.length ? teams : namesWithoutMeetings(table);
    return { matches, teams: [t[0] || 'Home Team', t[1] || 'Away Team'] };
}

// FBref's "Show Only Selected Rows": a click on a row gives it the class rowSum, the button gives the table the class isolate
// and hides the other rows; "Show All Rows", or closing the small window, takes isolate away.
// → the played matches in the rows left, as in readHistory; null when all rows are shown.
export const selectedMatches = table =>
    table.classList.contains('isolate')
        ? playedRows(table)
              .filter(({ row }) => row.classList.contains('rowSum'))
              .map(matchOfRow)
        : null;

// Calls onChange when that button is used.
export function onSelection(table, onChange) {
    new MutationObserver(onChange).observe(table, { attributes: true, attributeFilter: ['class'] });
}

// The date cells of those rows, for marks beside a date: [{ cell, dateStr }].
export const historyDates = table => playedRows(table).map(({ dateCell }) => ({ cell: dateCell, dateStr: dateText(dateCell) }));

// Fixtures still to be played (no score yet), soonest first.
// Each: { date, utc (ms or null), localTime ("19:45" at the venue), home, away, homeNames, awayNames,
//         homeSquad, awaySquad, comp, compId (FBref competition ID, for kept odds), round, day, venue, women }
export function readUpcoming(table) {
    const out = [];
    const women = isWomenMatchup(table);
    const txt = (row, stat) => {
        const c = row.querySelector(`[data-stat="${stat}"]`);
        return c ? c.textContent.trim() : '';
    };
    table.querySelectorAll('tbody tr').forEach(row => {
        const { dateCell, scoreCell, homeCell, awayCell } = cells(row);
        if (!dateCell || !homeCell || !awayCell) return;
        const date = (dateCell.textContent.match(/\d{4}-\d{2}-\d{2}/) || [])[0];
        const home = homeCell.textContent.trim(),
            away = awayCell.textContent.trim();
        if (!date || !home || !away || (scoreCell && /\d/.test(scoreCell.textContent))) return;
        const vt = row.querySelector('.venuetime[data-venue-epoch]');
        out.push({
            date,
            utc: kickOffOf(row),
            localTime: vt ? vt.getAttribute('data-venue-time') || '' : '',
            home,
            away,
            homeNames: [home, fullNameOf(homeCell)].filter(Boolean),
            awayNames: [away, fullNameOf(awayCell)].filter(Boolean),
            homeSquad: squadIdOf(homeCell),
            awaySquad: squadIdOf(awayCell),
            comp: txt(row, 'comp'),
            compId: compIdOfHref(row.querySelector(`[data-stat="comp"] ${COMP_LINK}`)?.getAttribute('href')),
            round: txt(row, 'round'),
            day: txt(row, 'dayofweek'),
            venue: txt(row, 'venue'),
            women,
        });
    });
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// The next game: the earliest unplayed fixture from today on. FBref lists the latest first, so with
// two unplayed rows the next game is the lower one; with one, it is that one.
// A fixture left unplayed in the past (e.g. postponed) is only used when nothing is ahead.
export function nextGame(upcoming, today) {
    return upcoming.find(u => u.date >= today) || upcoming[upcoming.length - 1] || null;
}
