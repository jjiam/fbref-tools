// Reading an FBref team page (/en/squads/<id>/<Name>-Stats): its "Scores & Fixtures" table (all competitions).
import { cellText } from '../../infrastructure/dom/index.js';
import { kickOffOf } from './kick-off.js';

const KEEP = 10; // played games kept per team (newest)

/**
 * @typedef {{ date: string, utc: number|null, comp: string, venue: string, result: string, gf: string, ga: string, opp: string }} FormGame
 */

// FBref answered with a browser check or a "too many requests" page instead of the team's page.
export const isChallenge = html => !html.includes('matchlogs_for') && /challenge-platform|cf-chl|Just a moment|rate limit/i.test(html);

// → { games: FormGame[] (oldest first, the last 10 played), next: kick-off (ms) of the first unplayed game or null }
// Returns null when the page has no Scores & Fixtures table.
export function readTeamGames(doc) {
    const table = doc.querySelector('table#matchlogs_for');
    if (!table) return null;
    /** @type {FormGame[]} */
    const games = [];
    let next = null;
    table.querySelectorAll('tbody tr').forEach(row => {
        const txt = stat => cellText(row.querySelector(`[data-stat="${stat}"]`));
        const date = (txt('date').match(/\d{4}-\d{2}-\d{2}/) || [])[0];
        if (!date) return; // spacer and header rows
        const utc = kickOffOf(row);
        const result = txt('result').charAt(0);
        if (!result || !'WDL'.includes(result)) {
            // Not played yet (or no result posted): the first one is the team's next game.
            if (next === null) next = utc || Date.parse(date + 'T12:00:00Z');
            return;
        }
        const oppCell = row.querySelector('[data-stat="opponent"]');
        const oppLink = oppCell && oppCell.querySelector('a');
        games.push({
            date,
            utc,
            comp: txt('comp'),
            venue: { Home: 'H', Away: 'A', Neutral: 'N' }[txt('venue')] || '',
            result,
            gf: txt('goals_for'),
            ga: txt('goals_against'),
            opp: cellText(oppLink || oppCell),
        });
    });
    return { games: games.slice(-KEEP), next };
}
