// Odds columns 1 · X · 2 · 1X · 12 · X2 added after FBref's last column.
// Values are drawn from data attributes, so FBref's cell text and CSV export stay unchanged.
import { Odds } from '../../services/odds.js';
import { picks } from '../../services/picks.js';
import { scheduleTables, compIdOf } from '../../adapters/fbref/daily-page.js';
import { OUTCOMES } from './format.js';
import { oddsForInfo } from './targets.js';

// infoOf(tr) → the row's info (or null); onPick(info, label) selects/deselects an odd.
export function createOddsColumns({ infoOf, onPick }) {
    // Adds the six cells to a row once; header rows get header cells, other rows get td.
    function ensureCells(tr, header) {
        const cells = tr.querySelectorAll(':scope > .fd-odds-col');
        if (cells.length === OUTCOMES.length) return cells;
        cells.forEach(c => c.remove());
        const tag = header || tr.classList.contains('thead') ? 'th' : 'td';
        OUTCOMES.forEach(({ label, tip }, i) => {
            const c = document.createElement(tag);
            c.className = 'fd-odds-col';
            if (!header && tag === 'td') {
                c.addEventListener('click', () => {
                    const info = infoOf(tr);
                    if (info && c.getAttribute('data-v')) onPick(info, label);
                });
            }
            if (header) {
                c.setAttribute('scope', 'col');
                c.setAttribute('data-label', label);
                c.title = tip + (i >= 3 ? ' — calculated from the 1X2 prices' : '');
                // Keep FBref's column sorting away from these headers.
                c.addEventListener(
                    'click',
                    e => {
                        e.stopPropagation();
                        e.preventDefault();
                    },
                    true,
                );
            }
            tr.appendChild(c);
        });
        return tr.querySelectorAll(':scope > .fd-odds-col');
    }

    // Adds, fills or removes the columns to match the settings and the odds fetched.
    function render() {
        const on = Odds.settings().enabled;
        const pk = picks();
        scheduleTables().forEach(t => {
            const compId = compIdOf(t);
            const lg = compId && Odds.leagueForComp(compId);
            if (!on || !lg || !Odds.isEnabled(lg.key)) {
                t.querySelectorAll('.fd-odds-col').forEach(c => c.remove());
                return;
            }
            t.querySelectorAll('thead tr').forEach(tr => ensureCells(tr, true));
            t.querySelectorAll('tbody tr').forEach(tr => {
                const cells = ensureCells(tr, false);
                const info = infoOf(tr);
                const odds = info ? oddsForInfo(info) : null;
                cells.forEach((c, i) => {
                    const v = odds ? OUTCOMES[i].get(odds) : null;
                    const has = !!(v && v.avg);
                    c.setAttribute('data-v', has ? v.avg.toFixed(2) : '');
                    c.classList.toggle('fd-pickable', !!info && has);
                    c.classList.toggle('fd-picked', !!info && has && pk[info.id] === OUTCOMES[i].label);
                    c.title = !info
                        ? ''
                        : has
                          ? `${OUTCOMES[i].label} · ${odds.source ? odds.source : `average of ${v.n || odds.books} bookmaker(s)`}` +
                            (v.best && !odds.source ? ` · best ${v.best.price.toFixed(2)} (${v.best.book})` : '') +
                            ' · click to select'
                          : odds
                            ? 'No price'
                            : 'No odds yet — use "Fetch odds" in the 📋 watchlist';
                });
            });
        });
    }

    return { render };
}
