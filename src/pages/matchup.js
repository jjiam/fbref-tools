// Head-to-head page (/en/stathead/matchup/teams/<id>/<id>/...): adds the "Analyze" and "Astro" tabs
// and the recent-form box.
import { registerTab, mountTabs, refreshTabs } from './tabs.js';
import { openDDPanel } from '../domain/power-dates/panel.js';
import { RETURN_HASH } from '../domain/power-dates/wf-history.js';
import { openAstroPanel } from '../features/astro/panel.js';
import { showForm } from '../domain/form/form-ui/box.js';

export { MATCHUP_PAGES } from '../adapters/fbref/matchup-page.js';

// Analyze and Astro are tabs (see tabs.js): in FBref's tab row, or in a replacement switcher when FBref has none.
function registerTabs() {
    registerTab({ id: 'fd-btn', wrapId: 'fd-tab-wrap', label: 'Analyze', panelId: 'fd-dashboard', open: openDDPanel });
    registerTab({ id: 'fd-astro-btn', wrapId: 'fd-astro-wrap', label: 'Astro', panelId: 'fd-astro', open: openAstroPanel });
}

// Back from worldfootball.net ("← Back to FBref"): open the panel straight away.
function openIfReturning() {
    if (location.hash !== RETURN_HASH) return;
    history.replaceState(null, '', location.pathname + location.search);
    openDDPanel();
    const dash = document.getElementById('fd-dashboard');
    if (dash) dash.scrollIntoView({ block: 'start' });
    refreshTabs();
}

export function runMatchup() {
    const start = () => {
        registerTabs();
        mountTabs();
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
