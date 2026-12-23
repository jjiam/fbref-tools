// HxG · AxG · xGdiff columns (xGaura model) after the odds columns on the day's matches page.
// ⚙️ xG decides which are shown: all three, HxG and AxG only, or none (then nothing is asked from xGaura).
// Values are drawn from data attributes, so FBref's cell text and CSV export stay unchanged.
import { scheduleTables } from '../../adapters/fbref/daily-page.js';
import { loadDays, xgFor, xgSettings, xgDiff, fmtDiff } from '../../services/xg.js';
import { XG_ORIGIN } from '../../sources/xgaura.js';

const ALL = [
    { label: 'HxG', tip: 'Home team’s expected goals (xGaura model)' },
    { label: 'AxG', tip: 'Away team’s expected goals (xGaura model)' },
    { label: 'xGdiff', tip: 'xGdiff = HxG − AxG: positive = home team better, negative = away team better' },
];
const shown = () => ({ full: ALL, basic: ALL.slice(0, 2), off: [] })[xgSettings().show];

// infoOf(tr) → the row's info (or null).
export function createXgColumns({ infoOf, pageDate }) {
    let games = null; // null until a list has been read
    let short = false; // part of a list could not be read
    let loading = null;
    let infosAtLoad = [];
    const paired = new Map(); // info.id → pairing (or null)

    // The row's cells for these columns, moved to the end so they always follow the odds columns.
    function place(tr, header, cols) {
        let cells = [...tr.querySelectorAll(':scope > .fd-xg-col')];
        const want = cols.map(c => c.label).join('|');
        if (cells.map(c => c.getAttribute('data-col')).join('|') !== want) {
            cells.forEach(c => c.remove());
            const tag = header || tr.classList.contains('thead') ? 'th' : 'td';
            cells = cols.map(({ label, tip }) => {
                const c = document.createElement(tag);
                c.className = 'fd-xg-col';
                c.setAttribute('data-col', label);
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

    function fill(c, label, x, info) {
        c.removeAttribute('data-sign');
        if (!info) {
            c.setAttribute('data-v', '');
            c.title = '';
            return;
        }
        if (!x) {
            c.setAttribute('data-v', '');
            c.title = short ? 'Not found: part of xGaura’s list could not be read. Reload the page to try again.' : 'Not on xGaura’s list';
            return;
        }
        const g = x.game;
        const source =
            `xGaura: ${g.h} v ${g.a} · xG ${g.xh.toFixed(2)}–${g.xa.toFixed(2)}` + (x.swapped ? ' (listed the other way round)' : '');
        if (label === 'xGdiff') {
            const d = xgDiff(x);
            const who = d > 0 ? `advantage ${info.homeNames[0]} (home)` : d < 0 ? `advantage ${info.awayNames[0]} (away)` : 'level';
            c.setAttribute('data-v', fmtDiff(d));
            c.setAttribute('data-sign', d > 0 ? 'home' : d < 0 ? 'away' : 'level');
            c.title = `xGdiff = HxG − AxG = ${x.home.toFixed(2)} − ${x.away.toFixed(2)} = ${fmtDiff(d)} · ${who}\n${source}`;
            return;
        }
        c.setAttribute('data-v', (label === 'HxG' ? x.home : x.away).toFixed(2));
        c.title = `${source}\n${XG_ORIGIN}${g.path}`;
    }

    function render() {
        const cols = shown();
        if (!cols.length || !games || !games.length) {
            document.querySelectorAll('.fd-xg-col').forEach(c => c.remove());
            return;
        }
        scheduleTables().forEach(t => {
            t.querySelectorAll('thead tr').forEach(tr => place(tr, true, cols));
            t.querySelectorAll('tbody tr').forEach(tr => {
                const cells = place(tr, false, cols);
                const info = infoOf(tr);
                const x = info ? pairing(info) : null;
                cells.forEach((c, i) => fill(c, cols[i].label, x, info));
            });
        });
    }

    // Reads the xGaura days these rows fall on, then fills the columns. Nothing is read while ⚙️ xG is Off.
    async function load(infos) {
        infosAtLoad = infos;
        if (xgSettings().show === 'off') {
            render();
            return null;
        }
        loading = loadDays(infos, pageDate);
        const res = await loading;
        if (res.errors.length) console.warn('[FBref Tools] xGaura:', res.errors.join('; '));
        games = res.games;
        short = res.short.length > 0;
        paired.clear();
        render();
        return res;
    }

    // After ⚙️ xG changes: redraw, reading the lists first if they were never read (the page opened with xG Off).
    function apply() {
        if (xgSettings().show !== 'off' && !games && !loading) return load(infosAtLoad);
        render();
        return null;
    }

    return { render, load, apply };
}
