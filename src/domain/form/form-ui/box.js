// Head-to-head page: a box above the history table with "Recent form" — each team's last results
// (all competitions) from its FBref team page, using the links saved on the day's matches page — and,
// beside it, xGaura's card for the game (features/xg/h2h-card.js).
import { el } from '../../../infrastructure/dom/dom.js';
import { FORM_GAMES, FormError, formOf, linksFor, pairKeyOfPage } from '../form.js';
import { historyTable, readUpcoming, nextGame } from '../../../adapters/fbref/matchup-page.js';
import { showXgCard, XG_CARD_CSS } from '../xg-ui/h2h-card.js';
import { h2hBlock } from './h2h-avg.js';
import { olderTotals, renderScoreboxSide, listenOlder, OLDER_CSS } from './older-side.js';
import { isViewer, askMatchesPageToShow } from '../../../features/match-browser/viewer.js';

const CSS = `
#fd-h2h-boxes{display:flex;flex-wrap:wrap;gap:12px;border:1px solid #ccc;border-radius:6px;background:#fafafa;color:#222;padding:8px 12px;margin:10px 0;font-size:13px;max-width:1180px}
#fd-form{flex:1 1 380px;min-width:300px}
#fd-form .fd-form-h{display:flex;justify-content:space-between;gap:12px;font-weight:bold;margin-bottom:6px}
#fd-form .fd-form-h a.fd-form-fixtures{font:normal 11px/1.6 ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:#666;text-decoration:none}
#fd-form .fd-form-h a.fd-form-fixtures:hover{color:#01371a;text-decoration:underline}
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
#fd-form .fd-h2h-avg{margin-top:10px}
#fd-form .fd-h2h-v{min-width:42px;font-variant-numeric:tabular-nums}
`;

const VENUE = { H: 'Home', A: 'Away', N: 'Neutral' };

// "/en/squads/69d84c29/Braga-Stats" → "Braga".
const nameOfPath = path => decodeURIComponent((String(path).match(/\/([^/]+)-Stats$/) || [])[1] || '').replace(/-/g, ' ');

// The game this page is about: the one opened from the day's matches (saved links), else the page's next fixture.
function gameOfPage(links, table) {
    if (links && links.utc) {
        const side = t => [t.name, nameOfPath(t.path)].filter(Boolean);
        return {
            utc: links.utc,
            home: links.home.name,
            away: links.away.name,
            homeNames: side(links.home),
            awayNames: side(links.away),
            compId: links.compId || null,
            date: links.date || null,
            pickId: links.pickId || null,
        };
    }
    const today = new Date().toISOString().slice(0, 10);
    const up = nextGame(readUpcoming(table), today);
    return up && up.utc
        ? { utc: up.utc, home: up.home, away: up.away, homeNames: up.homeNames, awayNames: up.awayNames, compId: up.compId, date: up.date }
        : null;
}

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

// OTHER FIXTURES: the day's matches page for the game's date (FBref's own date for it, as on the page it was opened from).
function fixturesLink(game) {
    const date = (game && game.date) || new Date().toISOString().slice(0, 10);
    const href = `https://fbref.com/en/matches/${date}`;
    return el(
        'a',
        {
            class: 'fd-form-fixtures',
            href,
            title: `All matches on ${fmtDate(date)} · last ${FORM_GAMES} results, newest on the right, all competitions`,
            on: {
                click: e => {
                    // In the match browser's second tab the day's matches belong on the other side.
                    if (!isViewer() || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    const to = /** @type {HTMLAnchorElement} */ (e.currentTarget).href;
                    askMatchesPageToShow(to).then(ok => {
                        if (!ok) location.assign(to);
                    });
                },
            },
        },
        'Other fixtures',
    );
}

export function showForm() {
    if (document.getElementById('fd-form')) return;
    const table = historyTable();
    if (!table) return;
    const anchor = table.closest('.table_wrapper') || table;

    if (!document.getElementById('fd-form-css')) document.head.append(el('style', { id: 'fd-form-css' }, CSS + XG_CARD_CSS + OLDER_CSS));
    const box = el('div', { id: 'fd-form' }, el('div', { class: 'fd-form-h' }, 'Recent form'));
    const wrap = el('div', { id: 'fd-h2h-boxes' }, box);
    anchor.parentNode.insertBefore(wrap, anchor);

    const links = linksFor(pairKeyOfPage());
    const game = gameOfPage(links, table);
    box.firstChild.append(fixturesLink(game));
    // Goals per game in past meetings (FBref's table), under the form rows.
    // The older meetings from worldfootball (when saved) are counted beside FBref's own, here and in its scorebox.
    let avg = null;
    const addAverages = () => {
        const draw = () => {
            try {
                const older = olderTotals(table);
                const next = h2hBlock(table, game, older);
                if (avg && avg.isConnected) avg.replaceWith(next);
                else box.append(next);
                avg = next;
                renderScoreboxSide(older);
            } catch (err) {
                console.warn('[FBref Tools] Head-to-head average:', err);
            }
        };
        draw();
        listenOlder(draw);
    };
    try {
        const xg = showXgCard(wrap, game);
        if (xg) xg.catch(err => console.warn('[FBref Tools] xGaura card:', err));
    } catch (err) {
        console.warn('[FBref Tools] xGaura card:', err);
    }
    if (!links) {
        box.append(
            el(
                'p',
                { class: 'fd-form-note' },
                'Open this page from the day’s matches (its Head-to-Head link) to see each team’s recent form.',
            ),
        );
        addAverages();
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
    addAverages();
}
