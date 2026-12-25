// The ☆ on every fixture row of the daily page, and what was read from each row.
import { el } from '../infrastructure/dom/index.js';
import { Odds } from '../domain/odds/index.js';
import { matchOf } from '../domain/watchlist/index.js';
import { scheduleTables, compIdOf, compNameOf, readRow, starCell, isWomenTable, headingOf } from '../adapters/fbref/index.js';
import { womenBadge } from '../shared/index.js';

const LATE = 250; // ms: tables FBref adds together are handled together

// Puts the W badge on FBref's own heading of a women's competition (once).
function markWomen(heading) {
    if (heading && !heading.querySelector('.fbt-women')) heading.append(womenBadge());
}

// onToggle(info): a star was clicked.
export function createStars({ pageDate, onToggle }) {
    /** Star button → what we read from its row. @type {WeakMap<Element, any>} */
    const infoOfStar = new WeakMap();
    const stars = () => /** @type {HTMLButtonElement[]} */ ([...document.querySelectorAll('.fd-save-btn')]);
    const infoOf = tr => infoOfStar.get(tr.querySelector('.fd-save-btn')) || null;

    function addStar(row, info) {
        const star = el('button', {
            type: 'button',
            class: 'fd-save-btn',
            on: {
                click: e => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggle(info);
                },
            },
        });
        infoOfStar.set(star, info);
        starCell(row).appendChild(star);
    }

    // Adds a ☆ to every fixture row that doesn't have one yet → what was read from those rows.
    function addMissing() {
        const fresh = [];
        scheduleTables().forEach(table => {
            const compId = compIdOf(table);
            const league = Odds.leagueForComp(compId);
            const women = isWomenTable(table, compId);
            if (women) markWomen(headingOf(table));

            table.querySelectorAll('tbody tr').forEach(row => {
                if (row.querySelector('.fd-save-btn')) return;
                const read = readRow(row, { pageDate, comp: compNameOf(table), compId, women });
                if (!read) return;
                const info = { ...matchOf(read), leagueKey: league ? league.key : null };
                addStar(row, info);
                fresh.push(info);
            });
        });
        return fresh;
    }

    // Fills the stars, and highlights the rows, of the saved matches.
    function show(savedIds) {
        stars().forEach(star => {
            const info = infoOfStar.get(star);
            if (!info) return;
            const saved = savedIds.has(info.id);
            const label = saved ? 'Remove from watchlist' : 'Add to watchlist';
            star.classList.toggle('saved', saved);
            star.setAttribute('aria-pressed', String(saved));
            star.setAttribute('aria-label', label);
            star.title = label;
            const row = star.closest('tr');
            if (row) row.classList.toggle('fd-saved-row', saved);
        });
    }

    const infos = () =>
        stars()
            .map(star => infoOfStar.get(star))
            .filter(Boolean);

    return { addMissing, show, infoOf, infos };
}

// FBref can add tables and rows later: calls fn a moment after it did.
export function onLateTables(fn) {
    const isTablePart = node => node instanceof Element && (/^(TABLE|TBODY|TR)$/.test(node.tagName) || !!node.querySelector('table'));
    let scheduled = false;
    new MutationObserver(mutations => {
        if (scheduled || !mutations.some(m => [...m.addedNodes].some(isTablePart))) return;
        scheduled = true;
        setTimeout(() => {
            scheduled = false;
            fn();
        }, LATE);
    }).observe(document.body, { childList: true, subtree: true });
}
