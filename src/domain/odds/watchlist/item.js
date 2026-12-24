// One saved match in the watchlist.
import { el } from '../../../infrastructure/dom/index.js';
import { dayPath } from '../../../adapters/fbref/index.js';
import { womenLabel } from '../../../shared/index.js';
import { oddsBoxes } from '../odds-ui/format.js';
import { resultText } from './saved-matches.js';

function joinWithDots(parts) {
    const out = [];
    parts.filter(Boolean).forEach((p, i) => {
        if (i) out.push(' • ');
        out.push(p);
    });
    return out;
}

function powerMark({ date, count }) {
    const title = `Power date ${date}: ${count} match${count === 1 ? '' : 'es'} on that day in the head-to-head`;
    return el('span', { class: 'fd-power', title }, '⚡');
}

// picked: label of the selected odd, if any; onPick(label): an odd was clicked; onRemove(): ✕ was clicked.
export function matchItem(m, { today, picked, onPick, onRemove }) {
    const title = `${m.home || '?'} vs ${m.away || '?'}`;
    const day = m.date ? el('a', { href: dayPath(m.date) }, m.date) : null;
    const comp = m.women ? el('span', {}, ...womenLabel(m.comp)) : m.comp;
    const result = resultText(m, today);
    return el(
        'div',
        { class: 'fd-watch-item' },
        el(
            'div',
            { class: 'fd-match-info' },
            m.url ? el('a', { class: 'fd-match-title', href: m.url }, title) : el('span', { class: 'fd-match-title' }, title),
            m.power ? powerMark(m.power) : null,
            el('div', { class: 'fd-match-meta' }, joinWithDots([day, m.time, comp])),
            result ? el('div', { class: 'fd-match-meta' }, result) : null,
            m.odds ? oddsBoxes(m.odds, picked, onPick) : null,
        ),
        el('button', { type: 'button', class: 'fd-remove-btn', title: 'Remove', on: { click: onRemove } }, '✕'),
    );
}
