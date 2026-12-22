// Reading FBref head-to-head pages (/en/stathead/matchup/teams/<id>/<id>/...).
import { getDDDigitSum, reduceToRoot } from '../features/dd/dd-math.js';
import { squadIdOf, fullNameOf } from './team-links.js';

export const MATCHUP_PAGES = /^\/en\/stathead\/matchup\/teams\/[A-Za-z0-9]{8}\/[A-Za-z0-9]{8}(\/|$)/;

// The match history table.
export const historyTable = () => document.querySelector('table.stats_table') || document.querySelector('table');

// FBref's own tab switcher ("All Matches / <team> / Draws / <team>") above the history table.
// FBref leaves it out when there are only a few games. Returns the element only when it is displayed.
export const SWITCHER = '.filter.switcher[data-controls="#switcher_games_history"]';
export function fbrefSwitcher() {
    const el = document.querySelector(SWITCHER);
    return el && el.getClientRects().length > 0 ? el : null;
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

// One history entry, as the DD panel uses it. Returns null when the date has no day number.
// { dateCell, dateStr, recordDD, ddNum, ddSum, ddRoot, score, home, away, winner, dateObj, venue, source }
// The parsing is unchanged from DD v15.6.
export function historyEntry({
    dateStr,
    score: scoreText,
    home: homeName,
    away: awayName,
    venue = '',
    dateCell = null,
    source = 'fbref',
    comp = '',
    utc = null,
    localTime = '',
    homeSquad = null,
}) {
    const dateMatch = dateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const recordDD = dateMatch ? dateMatch[3] : dateStr.split(/[-/]/).pop();
    const recordRawSum = getDDDigitSum(recordDD);
    if (recordRawSum === null) return null;

    let parsedDate = new Date(dateStr);
    if (dateMatch) {
        parsedDate = new Date(parseInt(dateMatch[1]), parseInt(dateMatch[2]) - 1, parseInt(dateMatch[3]));
    } else {
        const fallback = new Date(dateStr);
        if (!isNaN(fallback.getTime())) parsedDate = fallback;
    }

    const scores = scoreText
        .replace('–', '-')
        .split('-')
        .map(s => parseInt(s.trim(), 10));
    let winner = 'Draw';
    if (scores[0] > scores[1]) winner = homeName;
    else if (scores[1] > scores[0]) winner = awayName;

    return {
        dateCell,
        dateStr,
        recordDD,
        ddNum: parseInt(recordDD, 10),
        ddSum: recordRawSum,
        ddRoot: reduceToRoot(recordRawSum),
        score: scoreText,
        home: homeName,
        away: awayName,
        winner,
        dateObj: parsedDate,
        venue,
        source,
        comp,
        utc,
        localTime,
        homeSquad,
    };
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
    const heading = document.querySelector('h1');
    const m = heading && heading.textContent.match(/^\s*(.+?)\s+vs\.?\s+(.+?)\s+(?:Historical|Head-to-Head)/i);
    return (
        two(fixtures.flatMap(c => [c.homeCell.textContent, c.awayCell.textContent])) ||
        two([...document.querySelectorAll('#sb_h2h .scorebox_team strong a')].map(a => a.textContent)) ||
        two(m ? [m[1], m[2]] : []) ||
        []
    );
}

// Played matches in the history table (rows without a score are skipped).
// Returns { matches, teams }: teams in the order they first appear.
export function readHistory(table) {
    const out = [];
    const teams = new Set();
    table.querySelectorAll('tbody tr').forEach(row => {
        const { dateCell, scoreCell, homeCell, awayCell } = cells(row);
        if (!dateCell || !scoreCell || !homeCell || !awayCell) return;

        const dateStr = dateCell.textContent.trim();
        const scoreText = scoreCell.textContent.trim();
        const homeName = homeCell.textContent.trim();
        const awayName = awayCell.textContent.trim();

        if (!scoreText.includes('–') && !scoreText.includes('-')) return;

        teams.add(homeName);
        teams.add(awayName);

        const venueCell = row.querySelector('[data-stat="venue"]');
        const vt = row.querySelector('.venuetime[data-venue-epoch]');
        const epoch = vt ? Number(vt.getAttribute('data-venue-epoch')) : NaN;
        const entry = historyEntry({
            dateStr,
            score: scoreText,
            home: homeName,
            away: awayName,
            dateCell,
            venue: venueCell ? venueCell.textContent.trim() : '',
            utc: epoch > 0 ? epoch * 1000 : null,
            localTime: vt ? vt.getAttribute('data-venue-time') || '' : '',
            homeSquad: squadIdOf(homeCell),
        });
        if (entry) out.push(entry);
    });
    const t = teams.size ? [...teams] : namesWithoutMeetings(table);
    return { matches: out, teams: [t[0] || 'Home Team', t[1] || 'Away Team'] };
}

// Fixtures still to be played (no score yet), soonest first.
// Each: { date, utc (ms or null), localTime ("19:45" at the venue), home, away, homeNames, awayNames,
//         homeSquad, awaySquad, comp, compId (FBref competition ID, for kept odds), round, day, venue }
export function readUpcoming(table) {
    const out = [];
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
        const epoch = vt ? Number(vt.getAttribute('data-venue-epoch')) : NaN;
        out.push({
            date,
            utc: epoch > 0 ? epoch * 1000 : null,
            localTime: vt ? vt.getAttribute('data-venue-time') || '' : '',
            home,
            away,
            homeNames: [home, fullNameOf(homeCell)].filter(Boolean),
            awayNames: [away, fullNameOf(awayCell)].filter(Boolean),
            homeSquad: squadIdOf(homeCell),
            awaySquad: squadIdOf(awayCell),
            comp: txt(row, 'comp'),
            compId:
                ((row.querySelector('[data-stat="comp"] a[href*="/en/comps/"]') || {}).getAttribute?.('href') || '').match(
                    /\/en\/comps\/(\d+)\//,
                )?.[1] || null,
            round: txt(row, 'round'),
            day: txt(row, 'dayofweek'),
            venue: txt(row, 'venue'),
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
