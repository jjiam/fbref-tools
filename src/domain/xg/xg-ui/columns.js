// HxG · AxG · xGdiff columns (xGaura model) after the odds columns on the day's matches page.
// ⚙️ xG decides which are shown: all three, HxG and AxG only, or none (then nothing is asked from xGaura).
// Values are drawn from data attributes, so FBref's cell text and CSV export stay unchanged.
import { scheduleTables, isHeaderRow } from '../../../adapters/fbref/index.js';
import { loadDays, xgFor, xgDiff, fmtDiff } from '../xg.js';
import { xgSettings } from '../xg-store.js';
import { XG_ORIGIN } from '../xgaura.js';

const ALL = [
    { label: 'HxG', tip: 'Home team’s expected goals (xGaura model)' },
    { label: 'AxG', tip: 'Away team’s expected goals (xGaura model)' },
    { label: 'xGdiff', tip: 'xGdiff = HxG − AxG: positive = home team better, negative = away team better' },
];
const shown = () => ({ full: ALL, basic: ALL.slice(0, 2), off: [] })[xgSettings().show];

const sourceOf = ({ game: g, swapped }) =>
    `xGaura: ${g.h} v ${g.a} · xG ${g.xh.toFixed(2)}–${g.xa.toFixed(2)}${swapped ? ' (listed the other way round)' : ''}`;
const gameTitle = x => `${sourceOf(x)}\n${XG_ORIGIN}${x.game.path}`;

function diffContent(x, info) {
    const d = xgDiff(x);
    const [sign, who] = [
        ['away', `advantage ${info.awayNames[0]} (away)`],
        ['level', 'level'],
        ['home', `advantage ${info.homeNames[0]} (home)`],
    ][Math.sign(d) + 1];
    const sum = `xGdiff = HxG − AxG = ${x.home.toFixed(2)} − ${x.away.toFixed(2)} = ${fmtDiff(d)}`;
    return { v: fmtDiff(d), sign, title: `${sum} · ${who}\n${sourceOf(x)}` };
}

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
            const tag = header || isHeaderRow(tr) ? 'th' : 'td';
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

    // What a cell shows: { v, title, sign? }. x: the row's game on xGaura, if any.
    function content(label, x, info) {
        if (!info) return { v: '', title: '' };
        if (!x) {
            const partly = 'Not found: part of xGaura’s list could not be read. Reload the page to try again.';
            return { v: '', title: short ? partly : 'Not on xGaura’s list' };
        }
        return label === 'xGdiff' ? diffContent(x, info) : { v: (label === 'HxG' ? x.home : x.away).toFixed(2), title: gameTitle(x) };
    }

    /** @param {any} c @param {{ v: string, title: string, sign?: string }} shows */
    function fill(c, { v, title, sign }) {
        c.setAttribute('data-v', v);
        c.title = title;
        if (sign) c.setAttribute('data-sign', sign);
        else c.removeAttribute('data-sign');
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
                cells.forEach((c, i) => fill(c, content(cols[i].label, x, info)));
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
