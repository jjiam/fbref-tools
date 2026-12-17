// Head-to-head page: xGaura's view of the game, beside Recent form — xG, xGdiff, 1 · X · 2, over 2.5, both teams
// to score and the model pick, as xGaura lists them. Read from xGaura's day list (the one the day's matches page
// reads for its xG columns), so usually nothing new is asked. Hidden while ⚙️ xG is Off.
import { el } from '../../core/dom.js';
import { loadDay, xgFor, xgSettings, xgDiff, fmtDiff } from '../../services/xg.js';
import { XG_ORIGIN, xgDateOf } from '../../sources/xgaura.js';

export const XG_CARD_CSS = `
#fd-xg{flex:1 1 360px;min-width:300px;padding:2px 0 2px 14px;border-left:1px solid #ddd}
#fd-xg .fd-xg-h{font-weight:bold;margin-bottom:4px}
#fd-xg .fd-xg-lg{color:#666;font-size:12px;margin-bottom:6px}
#fd-xg .fd-xg-grid{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#fd-xg .fd-xg-teams{display:grid;grid-template-columns:auto auto;column-gap:8px;row-gap:2px;font-size:13px}
#fd-xg .fd-xg-teams .fd-xg-n{font-weight:600}
#fd-xg .fd-xg-teams .fd-xg-v{text-align:right;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-sc{font-weight:bold}
#fd-xg .fd-xg-cells{display:flex;gap:4px;align-items:flex-end}
#fd-xg .fd-xg-c{display:flex;flex-direction:column;align-items:center;gap:1px}
#fd-xg .fd-xg-c small{font-size:10px;color:#777}
#fd-xg .fd-xg-c b{display:inline-block;min-width:30px;padding:4px 2px;text-align:center;border-radius:5px;background:#e6e3fb;color:#222;font-variant-numeric:tabular-nums}
#fd-xg .fd-xg-goals .fd-xg-c b{background:#d6e2ec}
#fd-xg .fd-xg-c.fd-top b{outline:2px solid #7c6ff7}
#fd-xg .fd-xg-diff{font-size:12px;color:#444}
#fd-xg .fd-xg-diff b[data-sign="home"]{color:#1e6b3a}#fd-xg .fd-xg-diff b[data-sign="away"]{color:#a8431a}
#fd-xg .fd-xg-pick{border-left:3px solid #7c6ff7;border-radius:5px;background:#f6f5fe;padding:4px 8px;font-size:12px;line-height:1.35}
#fd-xg .fd-xg-pick small{display:block;color:#666;text-transform:uppercase;letter-spacing:.04em;font-size:10px}
#fd-xg .fd-xg-pick .fd-ev-up{color:#1e6b3a}#fd-xg .fd-xg-pick .fd-ev-dn{color:#b3261e}
#fd-xg .fd-xg-foot{margin-top:6px;font-size:12px}
#fd-xg .fd-xg-note{color:#666;font-size:12px}
`;

const pct = n => (n === null || n === undefined ? '–' : `${n}`);
const kickoff = utc => (utc ? new Date(utc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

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

function card(box, match, x) {
    const { g, p, score } = view(x);
    const d = xgDiff(x);
    const top = p.length === 3 ? p.indexOf(Math.max(...p)) : -1;
    const when = g.status || kickoff(g.t || match.utc);
    const pk = g.pick;
    box.replaceChildren(
        el('div', { class: 'fd-xg-h' }, `xG ${match.home} vs ${match.away}`),
        el(
            'div',
            { class: 'fd-xg-lg' },
            [g.country, g.league].filter(Boolean).join(' · ') + (when ? ` · ${when}` : ''),
            x.swapped ? ' · listed the other way round on xGaura' : '',
        ),
        el(
            'div',
            { class: 'fd-xg-grid' },
            el(
                'span',
                { class: 'fd-xg-teams' },
                el('span', { class: 'fd-xg-n', title: `xGaura: ${x.swapped ? g.a : g.h}` }, match.home),
                el('span', { class: 'fd-xg-v' }, x.home.toFixed(2), score ? el('span', { class: 'fd-xg-sc' }, `  ${score[0]}`) : ''),
                el('span', { class: 'fd-xg-n', title: `xGaura: ${x.swapped ? g.h : g.a}` }, match.away),
                el('span', { class: 'fd-xg-v' }, x.away.toFixed(2), score ? el('span', { class: 'fd-xg-sc' }, `  ${score[1]}`) : ''),
            ),
            cells(['1', 'X', '2'], p, 'fd-xg-1x2', top),
            cells(['O2.5', 'BTTS'], [g.o25, g.btts], 'fd-xg-goals'),
            pk && pk.label
                ? el(
                      'span',
                      { class: 'fd-xg-pick' },
                      el('small', {}, pk.verdict || 'Model pick'),
                      el('b', {}, pk.label),
                      el('br'),
                      pk.prob !== null ? `${pk.prob}%` : '',
                      pk.odds !== null ? ` @${pk.odds.toFixed(2)}` : '',
                      pk.ev
                          ? el('span', { class: pk.ev.startsWith('-') || pk.ev.startsWith('−') ? 'fd-ev-dn' : 'fd-ev-up' }, ` EV ${pk.ev}`)
                          : '',
                  )
                : '',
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
export function showXgCard(wrap, match) {
    if (xgSettings().show === 'off') return null;
    const box = el('div', { id: 'fd-xg' });
    wrap.append(box);
    const note = text => box.replaceChildren(el('div', { class: 'fd-xg-h' }, 'xG (xGaura)'), el('p', { class: 'fd-xg-note' }, text));
    if (!match || !match.utc) {
        note('No upcoming game found for this pair. Open the page from the day’s matches to see xGaura’s numbers.');
        return null;
    }
    note('Loading…');
    const date = xgDateOf(match.utc);
    return loadDay(date).then(
        games => {
            const x = xgFor(
                { utc: match.utc, homeNames: match.homeNames, awayNames: match.awayNames },
                date,
                games.map(g => ({ ...g, day: date })),
            );
            if (x) card(box, match, x);
            else note('This game is not on xGaura’s list.');
        },
        err => note(`Could not read xGaura’s list: ${err.message}`),
    );
}
