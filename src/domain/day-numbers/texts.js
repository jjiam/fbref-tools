// What the Day Numbers panel says about a day number and its analysis: words only, no markup.

const ERRORS = {
    'not a number': '⚠️ Please enter a day number (1–31).',
    'out of range': '⚠️ Day must be between 1 and 31.',
};
export const errorText = error => ERRORS[error];

// " (16 FBref + 36 worldfootball)", or nothing when all meetings are FBref's.
export function sourceText({ fbref, meetings }) {
    const older = meetings.length - fbref.length;
    return older > 0 ? ` (${fbref.length} FBref + ${older} worldfootball)` : '';
}

// The badge beside a date: digit sum → fully reduced, or one number when they are the same. The 29th: "[DD:11→2]".
export const badgeText = ({ sum, root }) => (sum > 9 ? `[DD:${sum}→${root}]` : `[DD:${root}]`);

// "2+8 = 10 → 1"; "5 = 5"
export function sumText({ dd, sum, root }) {
    const digits = String(dd).split('').join('+');
    return sum > 9 ? `${digits} = ${sum} → ${root}` : `${digits} = ${sum}`;
}

export const recordsText = ({ mode, day }) =>
    mode === 'exact' ? `Records on exact day ${day.dd} — ` : `Records with reduced DD sum ${day.root} — `;

export const historyText = ({ mode, day }) =>
    `📜 Chronological Match History (${mode === 'exact' ? `exact DD ${day.dd}` : `reduced DD sum ${day.root}`})`;

// The line at the bottom, about the first team; '' without meetings.
export function adviceText({ mode, day, verdict }, team) {
    if (!verdict) return '';
    const when = mode === 'exact' ? `on exact day ${day.dd}` : 'on days with this reduced DD sum';
    const rate = verdict.rate === null ? '' : verdict.rate.toFixed(1);
    return {
        edge: `${team} has a strong historical edge ${when} (${rate}% win rate).`,
        struggles: `${team} historically struggles ${when} (${rate}% loss rate).`,
        mixed: `${team} has mixed results ${when}.`,
    }[verdict.kind];
}

// The hover text of "Power dates found".
export function powerText({ label, hits }, dd) {
    if (!hits.length) return `No matches on ${label} (current month + DD ${dd})`;
    const games = hits.map(m => `${m.dateStr}  ${m.home} ${m.score} ${m.away}`).join('\n');
    return `Power date ${label}:\n${games}\nSaved: matching watchlist entries get ⚡.`;
}

// Spatial Domination.
export const SPATIAL_HINT =
    'Spatial Domination: who won these matches. Exact: the rows left by “Show Only Selected Rows”. Any: the last games on any ground.';
export const WEIGHTED_HINT = 'Experimental: the same matches in percent, newer ones counting more (weights as in the Form score)';
export const rowsText = count => `${count} selected ${count === 1 ? 'row' : 'rows'}`;
export const lastText = count => (count === 1 ? 'last game' : `last ${count} games`);
