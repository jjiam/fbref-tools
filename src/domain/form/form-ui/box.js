// "Recent form" on head-to-head pages: each team's last results (all competitions) from its FBref team page, and the Form
// score. The box around it, with xG and the head-to-head average, is pages/matchup-box.js.
import { COLOR, el, localDate } from '../../../infrastructure/dom/index.js';
import { FORM_GAMES, FormError, formOf } from '../form.js';
import { formScore, scoreLevel } from '../form-score.js';

export const FORM_CSS = `
#fd-form{flex:1 1 380px;min-width:300px}
#fd-form .fd-form-h{display:flex;justify-content:space-between;gap:12px;font-weight:bold;margin-bottom:6px}
#fd-form .fd-form-h a.fd-form-fixtures{font:normal 11px/1.6 ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.quiet};text-decoration:none}
#fd-form .fd-form-h a.fd-form-fixtures:hover{color:${COLOR.green};text-decoration:underline}
#fd-form .fd-form-h .fd-eye{margin:-3px 0 0 auto}
#fd-form .fd-form-row{display:flex;align-items:center;gap:10px;padding:4px 0;border-top:1px solid ${COLOR.rowLine}}
#fd-form .fd-form-team{min-width:190px;max-width:260px}
#fd-form .fd-form-team a{font-weight:bold;text-decoration:none}
#fd-form .fd-form-side{color:${COLOR.quiet};font-size:11px;margin-left:4px}
#fd-form .fd-form-chips{display:flex;gap:4px}
#fd-form .fd-form-g{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-form .fd-fm{display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:4px;color:#fff;font-weight:bold;cursor:default}
#fd-form .fd-fm-w{background:${COLOR.win}}#fd-form .fd-fm-d{background:#8a8f98}#fd-form .fd-fm-l{background:${COLOR.red}}
#fd-form .fd-form-v{font-size:10px;color:${COLOR.quiet};line-height:1}
#fd-form .fd-form-sum{color:${COLOR.quiet};font-size:12px}
#fd-form .fd-form-score{font-size:16px;font-weight:bold;color:${COLOR.quiet};cursor:default}
#fd-form .fd-form-score.fd-good{color:${COLOR.win}}#fd-form .fd-form-score.fd-poor{color:${COLOR.red}}
#fd-form .fd-form-note{color:${COLOR.quiet};font-size:12px;margin:2px 0}
#fd-form .fd-form-err{color:${COLOR.red};font-size:12px}
`;

const VENUE = { H: 'Home', A: 'Away', N: 'Neutral' };

function chip(g) {
    const where = VENUE[g.venue] ? `${VENUE[g.venue]} v ` : 'v ';
    const title = `${localDate(g.date)} · ${g.comp}\n${where}${g.opp} · ${g.gf}–${g.ga}`;
    return el(
        'span',
        { class: 'fd-form-g' },
        el('span', { class: `fd-fm fd-fm-${g.result.toLowerCase()}`, title }, g.result),
        el('span', { class: 'fd-form-v' }, g.venue || '·'),
    );
}

function teamCell(team, side) {
    return el(
        'span',
        { class: 'fd-form-team' },
        el('a', { href: team.path, title: 'FBref team page' }, team.name),
        el('span', { class: 'fd-form-side' }, side),
    );
}

// The Form score as a coloured number; nothing with fewer than 5 results.
function scoreCell(games) {
    const score = formScore(games.map(g => g.result));
    if (score === null) return '';
    const level = scoreLevel(score);
    const title =
        `Form score: ${level}\nLast ${FORM_GAMES} results as one number, newer ones count more: ` +
        '0 = all lost, 0.50 = average, 1 = all won.\nIt does not look at how strong the opponents were.';
    return el('span', { class: `fd-form-score fd-${level}`, title }, score.toFixed(2));
}

function fill(row, team, side, result) {
    const games = result.rec.games.slice(-FORM_GAMES);
    row.replaceChildren(
        teamCell(team, side),
        games.length
            ? el('span', { class: 'fd-form-chips' }, games.map(chip))
            : el('span', { class: 'fd-form-note' }, 'No results this season yet.'),
        scoreCell(games),
        result.stale ? el('span', { class: 'fd-form-err', title: result.stale.message }, '(older copy)') : '',
    );
}

function failed(row, team, side, err) {
    const msg = err instanceof FormError ? err.message : 'Could not read the team page.';
    row.replaceChildren(teamCell(team, side), el('span', { class: 'fd-form-err' }, msg));
}

// The "Recent form" part of the box on head-to-head pages, filled in when the team pages have been read.
// links: both teams' links (linksOfPage()), or null. more: what stands at the right of its heading.
export function formPart(links, more) {
    const part = el('div', { id: 'fd-form' }, el('div', { class: 'fd-form-h' }, 'Recent form', more));
    if (!links) {
        const how = 'Open this page from the day’s matches (its Head-to-Head link) to see each team’s recent form.';
        part.append(el('p', { class: 'fd-form-note' }, how));
        return part;
    }
    const sides = [
        [links.home, 'home'],
        [links.away, 'away'],
    ];
    for (const [team, side] of sides) {
        const row = el('div', { class: 'fd-form-row' }, teamCell(team, side), el('span', { class: 'fd-form-note' }, 'Loading…'));
        part.append(row);
        formOf(team).then(
            result => fill(row, team, side, result),
            err => failed(row, team, side, err),
        );
    }
    return part;
}
