// Head-to-head page: a box above the history table with "Recent form" — each team's last results
// (all competitions) from its FBref team page, using the links saved on the day's matches page — and,
// beside it, xGaura's card for the game (domain/xg/xg-ui/h2h-card.js).
import { COLOR, LIGHT_PAPER, addStyles, el, readTheme } from '../../../infrastructure/dom/index.js';
import { FORM_GAMES, FormError, formOf, pairKeyOfPage } from '../form.js';
import { formScore, scoreLevel } from '../form-score.js';
import { linksFor } from '../form-store.js';
import {
    historyTable,
    readUpcoming,
    nextGame,
    isWomenMatchup,
    FBREF,
    blockOf,
    dayPath,
    fullNameOfPath,
} from '../../../adapters/fbref/index.js';
import { showXgCard, XG_CARD_CSS } from '../../xg/index.js';
import { isViewer, askMatchesPageToShow } from '../../../match-browser/index.js';

const CSS = `
#fd-h2h-boxes{position:relative;left:var(--fd-shift,0);display:flex;flex-wrap:wrap;gap:12px;border:1px solid ${COLOR.line};border-top:3px solid var(--fd-accent);border-radius:6px;${LIGHT_PAPER}color:${COLOR.text};padding:6px 12px 8px;margin:10px 0;font-size:13px;max-width:1180px}
#fd-form{flex:1 1 380px;min-width:300px}
#fd-form .fd-form-h{display:flex;justify-content:space-between;gap:12px;font-weight:bold;margin-bottom:6px}
#fd-form .fd-form-h a.fd-form-fixtures{font:normal 11px/1.6 ui-monospace,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;color:${COLOR.quiet};text-decoration:none}
#fd-form .fd-form-h a.fd-form-fixtures:hover{color:${COLOR.green};text-decoration:underline}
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

// The game this page is about: the one opened from the day's matches (saved links), else the page's next fixture.
function gameOfPage(links, table) {
    const women = isWomenMatchup(table);
    if (links && (links.utc || links.date)) {
        const side = t => [t.name, fullNameOfPath(t.path)].filter(Boolean);
        return {
            utc: links.utc,
            home: links.home.name,
            away: links.away.name,
            homeNames: side(links.home),
            awayNames: side(links.away),
            compId: links.compId || null,
            date: links.date || null,
            matchId: links.matchId || null,
            women,
        };
    }
    const today = new Date().toISOString().slice(0, 10);
    const up = nextGame(readUpcoming(table), today);
    return up
        ? {
              utc: up.utc,
              home: up.home,
              away: up.away,
              homeNames: up.homeNames,
              awayNames: up.awayNames,
              compId: up.compId,
              date: up.date,
              women,
          }
        : null;
}

const fmtDate = d => {
    const t = new Date(d + 'T12:00:00Z');
    return Number.isNaN(t.getTime())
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

// OTHER FIXTURES: the day's matches page for the game's date (FBref's own date for it, as on the page it was opened from).
function fixturesLink(game) {
    const date = (game && game.date) || new Date().toISOString().slice(0, 10);
    const href = FBREF + dayPath(date);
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
                    const goHere = () => location.assign(to);
                    askMatchesPageToShow(to).then(shown => shown || goHere(), goHere);
                },
            },
        },
        'Other fixtures',
    );
}

// Moves the box, at its own size, to the left edge of the table's area, where the Day Numbers and Astro panels start.
function alignLeft(box, area) {
    const to = area.getBoundingClientRect();
    if (to.width) box.style.setProperty('--fd-shift', `${to.left - box.getBoundingClientRect().left}px`);
}

// Draws the box → { box, table, game } for what else goes in it (pages/matchup.js), or null.
export function showForm() {
    if (document.getElementById('fd-form')) return null;
    const table = historyTable();
    if (!table) return null;
    const anchor = blockOf(table);

    addStyles('fd-form-css', CSS + XG_CARD_CSS);
    const box = el('div', { id: 'fd-form' }, el('div', { class: 'fd-form-h' }, 'Recent form'));
    const wrap = el('div', { id: 'fd-h2h-boxes' }, box);
    anchor.parentNode.insertBefore(wrap, anchor);
    alignLeft(wrap, table.parentElement);
    wrap.style.setProperty('--fd-accent', readTheme(table).accent); // the line on top, as on the Day Numbers panel

    const links = linksFor(pairKeyOfPage());
    const game = gameOfPage(links, table);
    box.firstChild.append(fixturesLink(game));
    const shown = { box, table, game };
    showXgCard(wrap, game).catch(err => console.warn('[FBref Tools] xGaura card:', err));
    if (!links) {
        box.append(
            el(
                'p',
                { class: 'fd-form-note' },
                'Open this page from the day’s matches (its Head-to-Head link) to see each team’s recent form.',
            ),
        );
        return shown;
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
    return shown;
}
