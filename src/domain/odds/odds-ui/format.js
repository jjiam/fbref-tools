// Showing odds: the six outcomes, pills for watchlist entries, and hover text.
import { el } from '../../../infrastructure/dom/index.js';

// The six outcomes, in column order.
export const OUTCOMES = [
    { label: '1', get: o => o.h2h && o.h2h.home, tip: 'Home win' },
    { label: 'X', get: o => o.h2h && o.h2h.draw, tip: 'Draw' },
    { label: '2', get: o => o.h2h && o.h2h.away, tip: 'Away win' },
    { label: '1X', get: o => o.dc && o.dc.homeDraw, tip: 'Home or draw (double chance)' },
    { label: '12', get: o => o.dc && o.dc.homeAway, tip: 'Home or away (double chance)' },
    { label: 'X2', get: o => o.dc && o.dc.drawAway, tip: 'Draw or away (double chance)' },
];

const fmt = o => (o && o.avg ? o.avg.toFixed(2) : '–');

// Hover text: bookmaker, league and when they were fetched. (Matches starred before 2.13.0 keep an average over several
// bookmakers, without a source: those show the count and the best prices.)
function oddsTitle(o) {
    if (!o) return '';
    const top = (label, x) => (x && x.best ? `${label} ${x.best.price.toFixed(2)} (${x.best.book})` : null);
    const lines = [o.source ? `${o.source} · ${o.league}` : `Average of ${o.books} bookmaker${o.books === 1 ? '' : 's'} · ${o.league}`];
    // One bookmaker: its prices are the ones shown, so no "best" list.
    const b = (
        o.source
            ? []
            : [
                  o.h2h && top('1', o.h2h.home),
                  o.h2h && top('X', o.h2h.draw),
                  o.h2h && top('2', o.h2h.away),
                  o.dc && top('1X', o.dc.homeDraw),
                  o.dc && top('12', o.dc.homeAway),
                  o.dc && top('X2', o.dc.drawAway),
              ]
    ).filter(Boolean);
    if (o.dc) lines.push('Double chance = splitting a stake across both results at these 1X2 prices');
    if (b.length) lines.push('Best: ' + b.join(', '));
    if (o.at) lines.push('Fetched ' + new Date(o.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }));
    return lines.join('\n');
}

// Odds as one row of boxes: 1 · X · 2 · 1X · 12 · X2. `picked` is the selected label; onPick(label) toggles.
export function oddsBoxes(o, picked, onPick) {
    const box = (k, v, dc) => {
        const has = !!(v && v.avg);
        return el(
            'span',
            {
                class: 'fd-pill' + (dc ? ' fd-pill-dc' : '') + (has ? ' fd-pickable' : '') + (picked === k ? ' fd-picked' : ''),
                on: {
                    click: e => {
                        e.stopPropagation();
                        if (has) onPick(k);
                    },
                },
            },
            el('span', { class: 'fd-pill-k' }, k),
            el('span', { class: 'fd-pill-v' }, fmt(v)),
        );
    };
    const cells = [];
    if (o.h2h) cells.push(box('1', o.h2h.home), box('X', o.h2h.draw), box('2', o.h2h.away));
    if (o.dc) cells.push(box('1X', o.dc.homeDraw, true), box('12', o.dc.homeAway, true), box('X2', o.dc.drawAway, true));
    return cells.length ? el('div', { class: 'fd-odds-grid', title: oddsTitle(o) }, cells) : null;
}
