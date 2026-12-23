// The tabs this script adds above FBref's history table (Analyze, Astro, and whatever comes next).
// A feature registers a tab; mountTabs() puts them where they belong:
//   1. FBref's own tab switcher, when it is displayed (the tabs sit after "All Matches / <team> / Draws / <team>");
//   2. otherwise a replacement switcher, an exact copy of FBref's element holding only our tabs, drawn where FBref's
//      would be (FBref leaves its own out when a head-to-head has only a few games);
//   3. only when there is no table at all: floating buttons.
// The tab links keep their ids, so everything that looks for them keeps working.
import { SWITCHER, fbrefSwitcher, historyTable, switcherSpot } from '../adapters/fbref/matchup-page.js';

const tabs = []; // { id, wrapId, label, panelId, open }

// id: the link's id; wrapId: the id of the div around it; panelId: the panel it opens (marks the tab as current).
export function registerTab(tab) {
    if (!tabs.some(t => t.id === tab.id)) tabs.push(tab);
}

const FLOAT =
    'position: fixed !important; right: 30px !important; z-index: 2147483646 !important; background: #01371a !important; color: #fff !important; ' +
    'padding: 10px 15px !important; border-radius: 5px !important; font-weight: bold !important; text-decoration: none !important; ' +
    'box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important;';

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
        // Same element, classes and structure as FBref's. Its data-hide / data-show are left out on purpose:
        // those are what FBref's own code uses to show and hide its tables.
        let own = document.querySelector('[data-fd-switcher]');
        if (!own) {
            own = document.createElement('div');
            own.className = 'filter switcher';
            own.setAttribute('data-controls', SWITCHER.match(/"(.*)"/)[1]);
            own.setAttribute('data-fd-switcher', '1');
            spot.parent.insertBefore(own, spot.before);
        }
        for (const t of todo) {
            const wrap = document.createElement('div');
            wrap.id = t.wrapId;
            const a = makeLink(t);
            a.className = 'sr_preset';
            wrap.appendChild(a);
            own.appendChild(wrap);
        }
        refreshTabs();
        // Panels can be closed (Astro has a ✕): keep the current tab in step.
        new MutationObserver(refreshTabs).observe(document.body, { childList: true, subtree: true });
        return;
    }

    // Last resort: no table to attach to.
    todo.forEach((t, i) => {
        const a = makeLink(t);
        a.style.cssText = FLOAT + `bottom: ${100 + 50 * i}px !important;`;
        document.body.appendChild(a);
    });
}
