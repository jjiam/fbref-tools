// Head-to-head page: "Recent form" box above the history table — each team's last results
// (all competitions) from its FBref team page, using the links saved on the day's matches page.
import { el } from '../../core/dom.js';
import { FORM_GAMES, FormError, formOf, linksFor, pairKeyOfPage } from '../../services/form.js';
import { historyTable } from '../../fbref/matchup-page.js';

const CSS = `
#fd-form{border:1px solid #ccc;border-radius:6px;background:#fafafa;color:#222;padding:8px 12px;margin:10px 0;font-size:13px;max-width:760px}
#fd-form .fd-form-h{display:flex;justify-content:space-between;gap:12px;font-weight:bold;margin-bottom:6px}
#fd-form .fd-form-h small{font-weight:normal;color:#666}
#fd-form .fd-form-row{display:flex;align-items:center;gap:10px;padding:4px 0;border-top:1px solid #e6e6e6}
#fd-form .fd-form-team{min-width:190px;max-width:260px}
#fd-form .fd-form-team a{font-weight:bold;text-decoration:none}
#fd-form .fd-form-side{color:#666;font-size:11px;margin-left:4px}
#fd-form .fd-form-chips{display:flex;gap:4px}
#fd-form .fd-form-g{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-form .fd-fm{display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:4px;color:#fff;font-weight:bold;cursor:default}
#fd-form .fd-fm-w{background:#1e8a3c}#fd-form .fd-fm-d{background:#8a8f98}#fd-form .fd-fm-l{background:#c62828}
#fd-form .fd-form-v{font-size:10px;color:#777;line-height:1}
#fd-form .fd-form-sum{color:#444;font-size:12px}
#fd-form .fd-form-note{color:#666;font-size:12px;margin:2px 0}
#fd-form .fd-form-err{color:#b3261e;font-size:12px}
`;

const VENUE = { H: 'Home', A: 'Away', N: 'Neutral' };

const fmtDate = d => {
    const t = new Date(d + 'T12:00:00Z');
    return isNaN(t.getTime())
        ? d
        : t.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

function chip(g) {
    const where = VENUE[g.venue] ? `${VENUE[g.venue]} v ` : 'v ';
    const title = `${fmtDate(g.date)} · ${g.comp}\n${where}${g.opp} · ${g.gf}–${g.ga}`;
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

function fill(row, team, side, result) {
    const games = result.rec.games.slice(-FORM_GAMES);
    const count = r => games.filter(g => g.result === r).length;
    row.replaceChildren(
        teamCell(team, side),
        games.length
            ? el('span', { class: 'fd-form-chips' }, games.map(chip))
            : el('span', { class: 'fd-form-note' }, 'No results this season yet.'),
        games.length ? el('span', { class: 'fd-form-sum' }, `W${count('W')} D${count('D')} L${count('L')}`) : '',
        result.stale ? el('span', { class: 'fd-form-err', title: result.stale.message }, '(older copy)') : '',
    );
}

function failed(row, team, side, err) {
    const msg = err instanceof FormError ? err.message : 'Could not read the team page.';
    row.replaceChildren(teamCell(team, side), el('span', { class: 'fd-form-err' }, msg));
}

export function showForm() {
    if (document.getElementById('fd-form')) return;
    const table = historyTable();
    if (!table) return;
    const anchor = table.closest('.table_wrapper') || table;

    if (!document.getElementById('fd-form-css')) document.head.append(el('style', { id: 'fd-form-css' }, CSS));
    const box = el(
        'div',
        { id: 'fd-form' },
        el('div', { class: 'fd-form-h' }, 'Recent form', el('small', {}, `last ${FORM_GAMES}, newest on the right · all competitions`)),
    );
    anchor.parentNode.insertBefore(box, anchor);

    const links = linksFor(pairKeyOfPage());
    if (!links) {
        box.append(
            el(
                'p',
                { class: 'fd-form-note' },
                'Open this page from the day’s matches (its Head-to-Head link) to see each team’s recent form.',
            ),
        );
        return;
    }

    const sides = [
        [links.home, 'home'],
        [links.away, 'away'],
    ];
    for (const [team, side] of sides) {
        const row = el('div', { class: 'fd-form-row' }, teamCell(team, side), el('span', { class: 'fd-form-note' }, 'Loading…'));
        box.append(row);
        formOf(team).then(
            result => fill(row, team, side, result),
            err => failed(row, team, side, err),
        );
    }
}
