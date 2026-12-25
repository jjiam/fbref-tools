// The tabs this script adds above FBref's history table (Analyze, Astro, and whatever comes next).
// A feature registers a tab; mountTabs() puts them where they belong:
//   1. FBref's own tab switcher, when it is displayed (the tabs sit after "All Matches / <team> / Draws / <team>");
//   2. otherwise a replacement switcher, an exact copy of FBref's element holding only our tabs, drawn where FBref's
//      would be (FBref leaves its own out when a head-to-head has only a few games);
//   3. only when there is no table at all: floating buttons.
// The tab links keep their ids, so everything that looks for them keeps working.
import { COLOR, LAYER, addStyles } from '../infrastructure/dom/index.js';
import { fbrefSwitcher, historyTable, switcherSpot, SWITCHER_LINK, makeSwitcher } from '../adapters/fbref/index.js';

const tabs = []; // { id, wrapId, label, panelId, open }

// id: the link's id; wrapId: the id of the div around it; panelId: the panel it opens (marks the tab as current).
export function registerTab(tab) {
    if (!tabs.some(t => t.id === tab.id)) tabs.push(tab);
}

// The floating buttons, one above the other (--nth: 0, 1, …). Links on FBref's page: its styles must not win.
const FLOAT_CSS = `
    .fd-float-tab { position: fixed !important; right: 30px !important; bottom: calc(100px + 50px * var(--nth)) !important;
        z-index: ${LAYER.overPage} !important; background: ${COLOR.green} !important; color: #fff !important; padding: 10px 15px !important;
        border-radius: 5px !important; font-weight: bold !important; text-decoration: none !important;
        box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important; }
`;

function makeLink(tab) {
    const a = document.createElement('a');
    a.id = tab.id;
    a.href = 'javascript:void(0)';
    a.textContent = tab.label;
    a.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation(); // don't let FBref's tab switcher react
        const panel = tab.panelId && document.getElementById(tab.panelId);
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else tab.open();
        refreshTabs();
    });
    return a;
}

const wrapOf = tab => document.getElementById(tab.wrapId);

// In a replacement switcher the tab whose panel is open is marked current, as FBref marks its own.
export function refreshTabs() {
    const own = document.querySelector('[data-fd-switcher]');
    if (!own) return;
    for (const t of tabs) {
        const w = wrapOf(t);
        if (w) w.classList.toggle('current', !!(t.panelId && document.getElementById(t.panelId)));
    }
}

export function mountTabs() {
    const todo = tabs.filter(t => !document.getElementById(t.id));
    if (!todo.length) return;
    const table = historyTable();
    const original = fbrefSwitcher();

    if (original) {
        for (const t of todo) {
            const wrap = document.createElement('div');
            wrap.id = t.wrapId;
            wrap.appendChild(makeLink(t));
            original.appendChild(wrap);
        }
        return;
    }

    const spot = switcherSpot(table);
    if (spot) {
        let own = document.querySelector('[data-fd-switcher]');
        if (!own) {
            own = makeSwitcher();
            own.setAttribute('data-fd-switcher', '1');
            spot.parent.insertBefore(own, spot.before);
        }
        for (const t of todo) {
            const wrap = document.createElement('div');
            wrap.id = t.wrapId;
            const a = makeLink(t);
            a.className = SWITCHER_LINK;
            wrap.appendChild(a);
            own.appendChild(wrap);
        }
        refreshTabs();
        // Panels can be closed (Astro has a ✕): keep the current tab in step.
        new MutationObserver(refreshTabs).observe(document.body, { childList: true, subtree: true });
        return;
    }

    // Last resort: no table to attach to.
    addStyles('fd-tabs-css', FLOAT_CSS);
    todo.forEach((t, i) => {
        const a = makeLink(t);
        a.className = 'fd-float-tab';
        a.style.setProperty('--nth', String(i));
        document.body.appendChild(a);
    });
}
