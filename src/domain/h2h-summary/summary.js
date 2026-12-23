// Head-to-head page: what the past meetings add up to — the average under the form rows and the figures beside FBref's
// scorebox. Both follow "Include older matches from worldfootball".
import { matchHistory, onHistoryChange } from '../history/index.js';
import { averageBlock, AVERAGE_CSS } from './average.js';
import { renderScoreboxSide, SCOREBOX_CSS } from './scorebox.js';
import { tally } from './tally.js';

// The older meetings counted, or null (none saved, not valid, switched off, or nothing FBref lacks).
// → { teams: [A, B], extra: tally of the older meetings, added, savedAt }
function olderTotals({ teams, older, include, saved }) {
    if (!include || !older.length) return null;
    return { teams, extra: tally(older, teams), added: older.length, savedAt: saved.list.at };
}

// Adds the average to `box` and the figures to the scorebox, and keeps both up to date.
// table: FBref's history table; game: the game this page is about (or null).
export function showSummary({ box, table, game }) {
    if (!document.getElementById('fd-h2h-css')) {
        const style = document.createElement('style');
        style.id = 'fd-h2h-css';
        style.textContent = AVERAGE_CSS + SCOREBOX_CSS;
        document.head.append(style);
    }
    let shown = null;
    const draw = () => {
        try {
            const history = matchHistory(table);
            const older = olderTotals(history);
            const next = averageBlock(history.fbref, game, older);
            if (shown && shown.isConnected) shown.replaceWith(next);
            else box.append(next);
            shown = next;
            renderScoreboxSide(older);
        } catch (err) {
            console.warn('[FBref Tools] Head-to-head average:', err);
        }
    };
    draw();
    onHistoryChange(draw);
}
