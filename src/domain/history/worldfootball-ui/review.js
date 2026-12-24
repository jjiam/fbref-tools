// A saved worldfootball list that fails the check is shown for you to accept (merge) or reject (discard).
import { el } from '../../../infrastructure/dom/index.js';
import {
    acceptHistory,
    discardHistory,
    saveWorldfootballSettings,
    currentWorldfootballDetour,
    endWorldfootballDetour,
} from '../worldfootball-store.js';

// history: matchHistory() whose saved list is not ok and has merge.names (the suggested pairing of the teams).
export function worldfootballReview({ pairKey, saved }, onDecide) {
    const { list, merge, key } = saved;
    const [x, y] = list.teams;
    const nameOf = { [x.id]: x.name, [y.id]: y.name };
    let names = merge.names;
    const n = list.matches.length;

    const done = () => {
        const p = currentWorldfootballDetour();
        if (p && p.pairKey === pairKey) endWorldfootballDetour(); // detour finished
        onDecide();
    };
    const accept = () => {
        acceptHistory(key, pairKey, names);
        saveWorldfootballSettings({ include: true });
        done();
    };
    const reject = () => {
        discardHistory(key);
        done();
    };
    const button = (cls, label, title, click) => el('button', { type: 'button', class: `fd-btn ${cls}`, title, on: { click } }, label);

    // Which worldfootball team is which FBref team: a wrong pairing would turn wins into losses.
    const pairing = el('span', { class: 'fd-review-pairs' });
    const drawPairing = () => {
        pairing.textContent = `${x.name} = ${names[x.id]} · ${y.name} = ${names[y.id]}`;
    };
    drawPairing();
    const swap = () => {
        names = { [x.id]: names[y.id], [y.id]: names[x.id] };
        drawPairing();
    };

    const rows = [...list.matches]
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .flatMap(m => [
            el('div', { class: 'fd-date' }, m.date),
            el('div', { class: 'fd-teams' }, `${nameOf[m.home]} vs ${nameOf[m.away]}`),
            el('div', { class: 'fd-score' }, `${m.hg}–${m.ag}`),
            el('div', { class: 'fd-venue', title: m.comp || '' }, m.comp || '—'),
        ]);

    return el(
        'div',
        { class: 'fd-review' },
        el('div', { class: 'fd-warn' }, "⚠️ The saved worldfootball list doesn't match this page. Is it the right one?"),
        el('div', { class: 'fd-review-why' }, merge.reason),
        el(
            'div',
            { class: 'fd-review-line' },
            el('span', {}, 'Teams (worldfootball = FBref): '),
            pairing,
            el('button', { type: 'button', class: 'fd-link', title: 'Pair the teams the other way round', on: { click: swap } }, '⇄ swap'),
        ),
        el(
            'div',
            { class: 'fd-hist-scroll' },
            el(
                'div',
                { class: 'fd-hist' },
                ...['Date', 'Teams', 'Score', 'Competition'].map((h, i) =>
                    el('div', { class: `fd-hhead${i === 2 ? ' fd-score' : ''}` }, h),
                ),
                ...rows,
            ),
        ),
        el(
            'div',
            { class: 'fd-review-line' },
            button(
                'fd-primary',
                `Accept ${n} meeting${n === 1 ? '' : 's'}`,
                "Merge the list; meetings FBref also has stay as FBref's",
                accept,
            ),
            button('fd-secondary', 'Reject', 'Discard the saved list', reject),
        ),
    );
}
