// HxG · AxG columns (xGaura model) after the odds columns on the day's matches page.
// Values are drawn from data attributes, so FBref's cell text and CSV export stay unchanged.
import { scheduleTables } from '../../fbref/daily-page.js';
import { datesFor, loadDays, xgFor } from '../../services/xg.js';
import { XG_ORIGIN } from '../../sources/xgaura.js';

const COLS = [
    { label: 'HxG', tip: 'Home team’s expected goals (xGaura model)' },
    { label: 'AxG', tip: 'Away team’s expected goals (xGaura model)' },
];

// infoOf(tr) → the row's info (or null).
export function createXgColumns({ infoOf, pageDate }) {
    let games = null; // null until a list has been read
    const paired = new Map(); // info.id → pairing (or null)

    // The two cells of a row, moved to the end so they always follow the odds columns.
    function place(tr, header) {
        let cells = [...tr.querySelectorAll(':scope > .fd-xg-col')];
        if (cells.length !== COLS.length) {
            cells.forEach(c => c.remove());
            const tag = header || tr.classList.contains('thead') ? 'th' : 'td';
            cells = COLS.map(({ label, tip }) => {
                const c = document.createElement(tag);
                c.className = 'fd-xg-col';
                if (header) {
                    c.setAttribute('scope', 'col');
                    c.setAttribute('data-label', label);
                    c.title = tip;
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
                return c;
            });
        }
        cells.forEach(c => tr.appendChild(c));
        return cells;
    }

    function pairing(info) {
        if (!paired.has(info.id)) paired.set(info.id, xgFor(info, pageDate, games));
        return paired.get(info.id);
    }

    function render() {
        if (!games || !games.length) return;
        scheduleTables().forEach(t => {
            t.querySelectorAll('thead tr').forEach(tr => place(tr, true));
            t.querySelectorAll('tbody tr').forEach(tr => {
                const cells = place(tr, false);
                const info = infoOf(tr);
                const x = info ? pairing(info) : null;
                cells.forEach((c, i) => {
                    c.setAttribute('data-v', x ? (i ? x.away : x.home).toFixed(2) : '');
                    c.title = !info
                        ? ''
                        : x
                          ? `xGaura: ${x.game.h} v ${x.game.a} · xG ${x.game.xh.toFixed(2)}–${x.game.xa.toFixed(2)}` +
                            (x.swapped ? ' (listed the other way round)' : '') +
                            `\n${XG_ORIGIN}${x.game.path}`
                          : 'Not on xGaura’s list';
                });
            });
        });
    }

    // Reads the xGaura days these rows fall on, then fills the columns.
    async function load(infos) {
        const dates = datesFor(infos, pageDate);
        const res = await loadDays(dates);
        if (res.errors.length) console.warn('[FBref Tools] xGaura:', res.errors.join('; '));
        games = res.games;
        paired.clear();
        render();
        return res;
    }

    return { render, load };
}
