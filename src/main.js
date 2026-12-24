// FBref Tools — entry point. Starts the module(s) for the current page.
// Each module is started on its own, so one failing can't stop another.
import { startStorage } from './infrastructure/storage/index.js';
import { startViewer, isPlaceholder } from './match-browser/index.js';
import { DAILY_PAGES, runDaily } from './pages/daily.js';
import { MATCHUP_PAGES, runMatchup } from './pages/matchup.js';
import { WORLDFOOTBALL_DAY_PAGES, WORLDFOOTBALL_H2H_PAGES, runWorldfootball } from './pages/worldfootball.js';

const VERSION = __VERSION__; // set by the build (package.json version)

const WORLDFOOTBALL_PAGES = { test: p => WORLDFOOTBALL_DAY_PAGES.test(p) || WORLDFOOTBALL_H2H_PAGES.test(p) };

const MODULES = [
    { name: 'Daily Match Watchlist', host: 'fbref.com', pages: DAILY_PAGES, run: () => runDaily({ version: VERSION }) },
    { name: 'DD Sum Predictor', host: 'fbref.com', pages: MATCHUP_PAGES, run: () => runMatchup() },
    { name: 'Worldfootball capture', host: 'www.worldfootball.net', pages: WORLDFOOTBALL_PAGES, run: () => runWorldfootball() },
];

console.info(`[FBref Tools] v${VERSION} loaded on ${location.pathname}`);
try {
    try {
        startStorage(VERSION);
    } catch (err) {
        console.warn('[FBref Tools] Could not record the storage version:', err);
    }

    const path = location.pathname;
    let started = 0;
    // The match browser's second tab answers the day's matches page; its empty first page runs nothing else.
    let placeholder = false;
    if (location.hostname === 'fbref.com') {
        try {
            placeholder = startViewer() && isPlaceholder();
        } catch (err) {
            console.error('[FBref Tools] Match browser tab failed to start:', err);
        }
    }
    for (const mod of MODULES) {
        if (placeholder || location.hostname !== mod.host || !mod.pages.test(path)) continue;
        try {
            mod.run();
            started++;
            console.info(`[FBref Tools] ${mod.name} started`);
        } catch (err) {
            console.error(`[FBref Tools] ${mod.name} failed to start:`, err);
        }
    }
    if (!started && !placeholder) console.info('[FBref Tools] No module runs on this page.');
} catch (err) {
    console.error('[FBref Tools] Script failed while loading:', err);
}
