// Head-to-head page: xGaura's view of the game, beside Recent form — xG, xGdiff, 1 · X · 2, over 2.5, both teams
// to score and the model pick, as xGaura lists them — and, at the top, the game's odds as already fetched for the
// day's matches page (1xBet, Marathonbet where 1xBet has none; nothing is bought here). Read from xGaura's day list (the one the day's matches page
// reads for its xG columns), so usually nothing new is asked. Hidden while ⚙️ xG is Off.
import { COLOR, el } from '../../../infrastructure/dom/index.js';
import { loadDay, xgFor, xgDiff, fmtDiff } from '../xg.js';
import { xgSettings } from '../xg-store.js';
import { XG_ORIGIN, xgDateOf } from '../xgaura.js';
import { Odds, OUTCOMES, ago, keptKickOff, selectedOdds, toggleSelectedOdd } from '../../odds/index.js';
import { onChange } from '../../../infrastructure/storage/index.js';
import { kickOffTimes } from '../../../shared/index.js';

// Its colours --fd-… come from the box it is in (domain/form/form-ui/box.js).
export const XG_CARD_CSS = `
#fd-xg{flex:1 1 360px;min-width:300px;padding:2px 0 2px 14px;border-left:1px solid var(--fd-line)}
#fd-xg .fd-xg-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:4px}
#fd-xg .fd-xg-h{font-weight:bold}
#fd-xg .fd-xg-odds{display:flex;align-items:flex-end;gap:6px}
#fd-xg .fd-xg-odds .fd-xg-c b{background:#fff;border:1px solid ${COLOR.line};min-width:34px}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b{cursor:pointer}
#fd-xg .fd-xg-odds .fd-xg-c.fd-pickable b:hover{border-color:${COLOR.panelGreen}}
#fd-xg .fd-xg-odds .fd-xg-c.fd-picked b{background:${COLOR.panelGreen};border-color:${COLOR.panelGreen};color:#fff;font-weight:bold}
#fd-xg .fd-xg-odds > small{font-size:10px;color:var(--fd-quiet);padding-bottom:5px}
#fd-xg .fd-xg-nodds{font-size:11px;color:var(--fd-quiet);max-width:220px;text-align:right}
#fd-xg .fd-xg-lg{color:var(--fd-quiet);font-size:12px;margin-bottom:6px}
#fd-xg .fd-xg-grid{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#fd-xg .fd-xg-teams{display:grid;grid-template-columns:auto auto;column-gap:8px;row-gap:2px;font-size:13px}
#fd-xg .fd-xg-teams .fd-xg-n{font-weight:600}
#fd-xg .fd-xg-teams .fd-xg-v{text-align:right;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-sc{font-weight:bold}
#fd-xg .fd-xg-cells{display:flex;gap:4px;align-items:flex-end}
#fd-xg .fd-xg-c{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-xg .fd-xg-c small{font-size:10px;color:var(--fd-quiet)}
#fd-xg .fd-xg-c b{display:inline-block;min-width:30px;padding:4px 2px;text-align:center;border-radius:5px;background:#e6e3fb;color:${COLOR.text};font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-goals .fd-xg-c b{background:#d6e2ec}
#fd-xg .fd-xg-c.fd-top b{outline:2px solid #7c6ff7}
#fd-xg .fd-xg-diff{font-size:12px;color:var(--fd-quiet)}
#fd-xg .fd-xg-diff b[data-sign="home"]{color:var(--fd-home-better)}#fd-xg .fd-xg-diff b[data-sign="away"]{color:var(--fd-away-better)}
#fd-xg .fd-xg-pick{border-left:3px solid #7c6ff7;border-radius:5px;background:#f6f5fe;color:${COLOR.text};padding:4px 8px;font-size:12px;line-height:1.35}
#fd-xg .fd-xg-pick small{display:block;color:${COLOR.quiet};text-transform:uppercase;letter-spacing:.04em;font-size:10px}
#fd-xg .fd-xg-pick .fd-ev-up{color:${COLOR.panelGreen}}#fd-xg .fd-xg-pick .fd-ev-dn{color:${COLOR.red}}
#fd-xg .fd-xg-foot{margin-top:6px;font-size:12px}
#fd-xg .fd-xg-note{color:var(--fd-quiet);font-size:12px}
`;

const pct = n => (n === null || n === undefined ? '–' : `${n}`);
const kickoff = utc => (utc ? new Date(utc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

// The kick-off to go by, and beside it what other sites say when they differ: "14:00 (FBref: 13:45)".
function kickOffPart(match, xgaura) {
    const odds = keptKickOff(match);
    const [first, ...rest] = kickOffTimes([
        { source: 'odds site', utc: odds && odds.utc },
        { source: 'FBref', utc: match.utc },
        { source: 'xGaura', utc: xgaura },
    ]);
    if (!first) return '';
    const others = rest.map(t => `${t.sources.join(', ')}: ${kickoff(t.utc)}`).join(', ');
    const age = first.sources.includes('odds site') ? `, fetched ${ago(odds.at)} ago (↻ on the day’s matches page gets the latest)` : '';
    return el(
        'span',
        { title: `Kick-off according to ${first.sources.join(', ')}${age}` },
        kickoff(first.utc) + (others ? ` (${others})` : ''),
    );
}

function cells(labels, values, cls, top = -1) {
    return el(
        'span',
        { class: `fd-xg-cells ${cls}` },
        labels.map((l, i) =>
            el('span', { class: `fd-xg-c${i === top ? ' fd-top' : ''}` }, el('small', {}, l), el('b', {}, pct(values[i]))),
        ),
    );
}

// The game on xGaura, turned to FBref's home/away order.
function view(x) {
    const g = x.game;
    const flip = arr => (x.swapped && arr && arr.length === 3 ? [arr[2], arr[1], arr[0]] : arr || []);
    const score = g.score ? (x.swapped ? [g.score[1], g.score[0]] : g.score) : null;
    return { g, p: flip(g.p), score };
}

// The game's odds as kept from the day's matches page (same prices as its odds columns), found by kick-off and
// team names in every kept league. Nothing is bought; no key is needed to show what is kept.
function oddsRow(match) {
    if (!Odds.settings().enabled) return '';
    let o = null;
    try {
        o = Odds.findKept(match);
    } catch (err) {
        console.warn('[FBref Tools] Kept odds:', err);
    }
    if (!o) return el('span', { class: 'fd-xg-nodds' }, 'No odds kept for this game: fetch them on the day’s matches page.');
    const vals = OUTCOMES.map(c => {
        const v = c.get(o);
        return v ? v.toFixed(2) : null;
    });
    const matchId = match.matchId || null;
    const picked = matchId ? selectedOdds()[matchId] : null;
    const at = o.at ? ` · fetched ${new Date(o.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}` : '';
    return el(
        'span',
        { class: 'fd-xg-odds', title: `${o.source} · ${o.league}${at}` },
        el(
            'span',
            { class: 'fd-xg-cells' },
            OUTCOMES.map((c, i) => {
                const can = !!matchId && vals[i] !== null;
                return el(
                    'span',
                    {
                        class: `fd-xg-c${can ? ' fd-pickable' : ''}${can && picked === c.label ? ' fd-picked' : ''}`,
                        on: {
                            click: () => {
                                if (!can) return;
                                toggleSelectedOdd(matchId, c.label); // the same pick as on the day's matches and in the watchlist
                                refreshOdds(match);
                            },
                        },
                    },
                    el('small', {}, c.label),
                    el('b', {}, pct(vals[i])),
                );
            }),
        ),
        el('small', {}, o.source || 'avg'),
        matchId ? '' : el('small', { title: NO_PICK }, ' (not selectable)'),
    );
}

const NO_PICK = 'Open this page from the day’s matches (its Head-to-Head link) to select an odd; then it counts as a pick everywhere.';

// Draws the odds again (after a pick here or in another tab).
function refreshOdds(match) {
    const old = document.querySelector('#fd-xg .fd-xg-top > .fd-xg-odds, #fd-xg .fd-xg-top > .fd-xg-nodds');
    if (old && match) old.replaceWith(oddsRow(match) || '');
}

const top = (title, match) => el('div', { class: 'fd-xg-top' }, el('div', { class: 'fd-xg-h' }, title), match ? oddsRow(match) : '');

// Both teams with their xG, and the score once there is one.
function teamsPart(match, x, score) {
    const { game: g, swapped } = x;
    const [home, away] = swapped ? [g.a, g.h] : [g.h, g.a];
    const line = (name, listed, xg, i) => [
        el('span', { class: 'fd-xg-n', title: `xGaura: ${listed}` }, name),
        el('span', { class: 'fd-xg-v' }, xg.toFixed(2), score ? el('span', { class: 'fd-xg-sc' }, `  ${score[i]}`) : ''),
    ];
    return el('span', { class: 'fd-xg-teams' }, line(match.home, home, x.home, 0), line(match.away, away, x.away, 1));
}

// xGaura's own pick for the game, if it has one.
function pickPart(pk) {
    if (!pk || !pk.label) return '';
    const ev = pk.ev ? el('span', { class: /^[-−]/.test(pk.ev) ? 'fd-ev-dn' : 'fd-ev-up' }, ` EV ${pk.ev}`) : '';
    return el(
        'span',
        { class: 'fd-xg-pick' },
        el('small', {}, pk.verdict || 'Model pick'),
        el('b', {}, pk.label),
        el('br'),
        pk.prob !== null ? `${pk.prob}%` : '',
        pk.odds !== null ? ` @${pk.odds.toFixed(2)}` : '',
        ev,
    );
}

function card(box, match, x) {
    const { g, p, score } = view(x);
    const d = xgDiff(x);
    const fav = p.length === 3 ? p.indexOf(Math.max(...p)) : -1;
    const when = g.status || kickOffPart(match, g.t);
    box.replaceChildren(
        top(`xG ${match.home} vs ${match.away}`, match),
        el(
            'div',
            { class: 'fd-xg-lg' },
            [g.country, g.league].filter(Boolean).join(' · ') + (when ? ' · ' : ''),
            when,
            x.swapped ? ' · listed the other way round on xGaura' : '',
        ),
        el(
            'div',
            { class: 'fd-xg-grid' },
            teamsPart(match, x, score),
            cells(['1', 'X', '2'], p, 'fd-xg-1x2', fav),
            cells(['O2.5', 'BTTS'], [g.o25, g.btts], 'fd-xg-goals'),
            pickPart(g.pick),
        ),
        el(
            'div',
            { class: 'fd-xg-diff' },
            'xGdiff ',
            el('b', { 'data-sign': d > 0 ? 'home' : d < 0 ? 'away' : 'level' }, fmtDiff(d)),
            d ? ` · advantage ${d > 0 ? match.home : match.away}` : ' · level',
            g.note ? ` · ${g.note}` : '',
        ),
        el('div', { class: 'fd-xg-foot' }, el('a', { href: XG_ORIGIN + g.path, target: '_blank', rel: 'noopener' }, 'Open on xGaura ↗')),
    );
}

// match: { utc, home, away, homeNames, awayNames } — the game this head-to-head page is about.
export async function showXgCard(wrap, match) {
    if (xgSettings().show === 'off') return;
    const box = el('div', { id: 'fd-xg' });
    wrap.append(box);
    // an odd picked in another tab or the watchlist
    onChange('selectedOdds', remote => {
        if (remote) refreshOdds(match);
    });
    const note = text =>
        box.replaceChildren(
            top(match ? `xG ${match.home} vs ${match.away}` : 'xG (xGaura)', match),
            el('p', { class: 'fd-xg-note' }, text),
        );
    if (!match) {
        note('No upcoming game found for this pair. Open the page from the day’s matches to see xGaura’s numbers.');
        return;
    }
    note('Loading…');
    // Without a kick-off on FBref: the odds site's, else by names within the day.
    const utc = match.utc || (keptKickOff(match) || {}).utc || null;
    const date = utc ? xgDateOf(utc) : match.date;
    const info = { utc, homeNames: match.homeNames, awayNames: match.awayNames };
    try {
        const { games, short } = await loadDay(date, [info]);
        const x = xgFor(info, date, games);
        if (x) card(box, match, x);
        else if (short) note('Not found: part of xGaura’s list could not be read. Reload the page to try again.');
        else note('This game is not on xGaura’s list.');
    } catch (err) {
        note(`Could not read xGaura’s list: ${err.message}`);
    }
}
