// Head-to-head page (/en/stathead/matchup/teams/<id>/<id>/...): adds the "Analyze" and "Astro" tabs
// and the recent-form box.
import { registerTab, mountTabs, refreshTabs } from './tabs.js';
import { openDayNumbers } from '../domain/day-numbers/index.js';
import { RETURN_HASH } from '../domain/past-meetings/index.js';
import { showSummary } from '../domain/meetings-summary/index.js';
import { openAstroPanel } from '../astro/index.js';
import { showForm } from '../domain/form/index.js';
import { kickOffsOf } from './kick-offs.js';

export { MATCHUP_PAGES } from '../adapters/fbref/index.js';

// Analyze and Astro are tabs (see tabs.js): in FBref's tab row, or in a replacement switcher when FBref has none.
function registerTabs() {
    registerTab({ id: 'fd-btn', wrapId: 'fd-tab-wrap', label: 'Analyze', panelId: 'fd-dashboard', open: openDayNumbers });
    registerTab({
        id: 'fd-astro-btn',
        wrapId: 'fd-astro-wrap',
        label: 'Astro',
        panelId: 'fd-astro',
        open: () => openAstroPanel(kickOffsOf),
    });
}

// Back from worldfootball.net ("← Back to FBref"): open the panel straight away.
function openIfReturning() {
    if (location.hash !== RETURN_HASH) return;
    history.replaceState(null, '', location.pathname + location.search);
    openDayNumbers();
    const dash = document.getElementById('fd-dashboard');
    if (dash) dash.scrollIntoView({ block: 'start' });
    refreshTabs();
}

export function runMatchup() {
    const start = () => {
        registerTabs();
        mountTabs();
        try {
            const form = showForm();
            if (form) showSummary(form);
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
