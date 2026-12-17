// Head-to-head page (/en/stathead/matchup/teams/<id>/<id>/...): adds the "Analyze" and "Astro" tabs
// and the recent-form box.
import { historyTable, tabRow } from '../fbref/matchup-page.js';
import { openDDPanel } from '../features/dd/panel.js';
import { RETURN_HASH } from '../features/dd/wf-history.js';
import { openAstroPanel } from '../features/astro/panel.js';
import { showForm } from '../features/form/box.js';

export { MATCHUP_PAGES } from '../fbref/matchup-page.js';

// "Analyze" sits in FBref's tab row; pages without one get a floating button. Unchanged from DD v15.6.
function createButton() {
    if (document.getElementById('fd-btn')) return;

    const a = document.createElement('a');
    a.id = 'fd-btn';
    a.href = 'javascript:void(0)';
    a.textContent = 'Analyze';

    const wrap = document.createElement('div');
    wrap.id = 'fd-tab-wrap';
    wrap.appendChild(a);

    const filter = tabRow(historyTable());
    if (filter) {
        // sits inline with "All Matches / Jamaica / Draws / USA" tabs
        filter.appendChild(wrap);
    } else {
        // fallback: floating button on pages without a tab row
        a.style.cssText = `
            position: fixed !important;
            bottom: 100px !important;
            right: 30px !important;
            z-index: 2147483646 !important;
            background: #01371a !important;
            color: #fff !important;
            padding: 10px 15px !important;
            border-radius: 5px !important;
            font-weight: bold !important;
            text-decoration: none !important;
            box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important;
        `;
        document.body.appendChild(a);
    }

    a.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation(); // don't let FBref's tab switcher react
        const dash = document.getElementById('fd-dashboard');
        if (dash) {
            dash.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
            openDDPanel();
        }
    });
}

// "Astro" tab right after "Analyze" (or a floating button above it on pages without a tab row).
function createAstroTab() {
    if (document.getElementById('fd-astro-btn')) return;
    const a = document.createElement('a');
    a.id = 'fd-astro-btn';
    a.href = 'javascript:void(0)';
    a.textContent = 'Astro';
    const analyze = document.getElementById('fd-tab-wrap');
    if (analyze && analyze.parentElement && analyze.parentElement.classList.contains('filter')) {
        const wrap = document.createElement('div');
        wrap.id = 'fd-astro-wrap';
        wrap.appendChild(a);
        analyze.after(wrap);
    } else {
        a.style.cssText = `
            position: fixed !important; bottom: 150px !important; right: 30px !important; z-index: 2147483646 !important;
            background: #01371a !important; color: #fff !important; padding: 10px 15px !important; border-radius: 5px !important;
            font-weight: bold !important; text-decoration: none !important; box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important;
        `;
        document.body.appendChild(a);
    }
    a.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation(); // don't let FBref's tab switcher react
        const panel = document.getElementById('fd-astro');
        if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else openAstroPanel();
    });
}

// Back from worldfootball.net ("← Back to FBref"): open the panel straight away.
function openIfReturning() {
    if (location.hash !== RETURN_HASH) return;
    history.replaceState(null, '', location.pathname + location.search);
    openDDPanel();
    const dash = document.getElementById('fd-dashboard');
    if (dash) dash.scrollIntoView({ block: 'start' });
}

export function runMatchup() {
    const start = () => {
        createButton();
        createAstroTab();
        try {
            showForm();
        } catch (err) {
            console.error('[FBref Tools] Recent form failed:', err);
        }
        openIfReturning();
    };
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        start();
    } else {
        window.addEventListener('load', start);
    }
}
