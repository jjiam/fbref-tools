// Match browser (R42): the day's matches page sends a clicked Head-to-Head link to a second tab over a
// BroadcastChannel (both are fbref.com), so the two can sit side by side in Firefox's Split View.
// Nothing is requested from any site here; the messages never leave the browser.
import { KEYS, readMap, write } from '../infrastructure/storage/index.js';
import { FBREF, MATCHUP_PAGES } from '../adapters/fbref/index.js';

export const CHANNEL = 'fbref-tools-match-browser';
export const TAG = '#match-browser'; // marks the second tab (also kept in window.name once it has loaded)
export const TAB_NAME = 'fbref-match-browser';

export const matchBrowser = {
    isOn: () => readMap(KEYS.matchBrowser).on === true,
    setOn: on => write(KEYS.matchBrowser, { on: !!on }),
};

// Only head-to-head pages on fbref.com are loaded in the second tab.
export function isAllowedTarget(href) {
    try {
        const u = new URL(href, FBREF);
        return u.origin === FBREF && MATCHUP_PAGES.test(u.pathname);
    } catch {
        return false;
    }
}

// The address the second tab is opened with: the page plus the mark.
export function withTag(href) {
    const u = new URL(href, FBREF);
    u.hash = TAG;
    return u.href;
}

// 'split': both sides are on screen; 'hidden': the other tab is open but in the background;
// 'none': it has not answered.
export function splitState(selfVisible, other) {
    if (!other) return 'none';
    return selfVisible && other.visible ? 'split' : 'hidden';
}
