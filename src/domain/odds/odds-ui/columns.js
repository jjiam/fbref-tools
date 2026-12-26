// Odds columns 1 · X · 2 · 1X · 12 · X2 added after FBref's last column.
// Values are drawn from data attributes, so FBref's cell text and CSV export stay unchanged.
import { Odds } from '../odds.js';
import { selectedOdds } from '../selected-odds.js';
import { compIdOf, extraCells, scheduleTables } from '../../../adapters/fbref/index.js';
import { OUTCOMES } from './format.js';
import { oddsForInfo } from './targets.js';

const COLUMNS = OUTCOMES.map(({ label, tip }, i) => ({ label, tip: tip + (i >= 3 ? ' — calculated from the 1X2 prices' : '') }));

// infoOf(tr) → the row's info (or null); onPick(info, label) selects/deselects an odd.
export function createOddsColumns({ infoOf, onPick }) {
    // The row's six cells. A click on a price selects it.
    function place(row, heading) {
        const onNew = (cell, { label }) => {
            if (cell.tagName !== 'TD') return;
            cell.addEventListener('click', () => {
                const info = infoOf(row);
                if (info && cell.getAttribute('data-v')) onPick(info, label);
            });
        };
        return extraCells(row, { cls: 'fd-odds-col', columns: COLUMNS, heading, onNew });
    }

    // Adds, fills or removes the columns to match the settings and the odds fetched.
    function render() {
        const on = Odds.settings().enabled;
        const pk = selectedOdds();
        scheduleTables().forEach(t => {
            const compId = compIdOf(t);
            const lg = compId && Odds.leagueForComp(compId);
            if (!on || !lg || Odds.isException(lg.key)) {
                t.querySelectorAll('.fd-odds-col').forEach(c => c.remove());
                return;
            }
            t.querySelectorAll('thead tr').forEach(tr => place(tr, true));
            t.querySelectorAll('tbody tr').forEach(tr => {
                const cells = place(tr, false);
                const info = infoOf(tr);
                const odds = info ? oddsForInfo(info) : null;
                cells.forEach((c, i) => {
                    const v = odds ? OUTCOMES[i].get(odds) : null;
                    const has = !!v;
                    c.setAttribute('data-v', has ? v.toFixed(2) : '');
                    c.classList.toggle('fd-pickable', !!info && has);
                    c.classList.toggle('fd-picked', !!info && has && pk[info.id] === OUTCOMES[i].label);
                    c.title = !info
                        ? ''
                        : has
                          ? `${OUTCOMES[i].label} · ${odds.source} · click to select`
                          : odds
                            ? 'No price'
                            : 'No odds yet — use "Fetch odds" in the 📋 watchlist';
                });
            });
        });
    }

    return { render };
}
