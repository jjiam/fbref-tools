// What the matches page knows about the second tab, and what follows from it. Pure: every function takes the state and
// returns a new one (or an answer about it); the time (ms) and whether this page is on screen come in from outside.
import { MINUTE } from '../shared/index.js';
import { splitState } from './match-browser.js';

const STALE = 4000; // an older answer no longer counts
const OPENING = 8000; // a tab just opened gets this long before it is "not found"
const AWAY = 30 * MINUTE; // being on another site is remembered this long

// steps: the "open Split View" message is wanted; dismissed: "Continue without split" was chosen.
// settled: the second tab has answered or had a moment to; nothing is shown before.
// tab: its last answer { visible, w, at } or null. openedAt, leftAt, loadedAt: when the tab was opened, left FBref
// (worldfootball detour), and was last seen on an FBref page. notice: a line shown for a few seconds.
export const newSession = on => ({
    on,
    steps: on,
    dismissed: false,
    settled: false,
    wasSplit: false,
    tab: null,
    openedAt: 0,
    leftAt: 0,
    loadedAt: 0,
    notice: '',
});

// ── Questions ──
export const isPresent = (s, now) => !!s.tab && now - s.tab.at < STALE;
// On another site: it comes back with its own ← Back to FBref link.
export const isAway = (s, now) => !isPresent(s, now) && s.leftAt > s.loadedAt && now - s.leftAt < AWAY;
/** 'split' | 'hidden' | 'none' (match-browser.js) */
export const splitOf = (s, now, onScreen) => splitState(onScreen, isPresent(s, now) ? s.tab : null);
const isOpening = (s, now) => now - s.openedAt < OPENING;

// ── What the second tab said ──
export const answered = (s, { visible, w }, now) => ({ ...s, tab: { visible: !!visible, w, at: now } });
export const loaded = (s, now) => ({ ...s, loadedAt: now, tab: { ...(s.tab || { visible: false }), at: now } });
export const left = (s, now) => ({ ...s, leftAt: now });
// Nobody took the link: the tab is closed.
export const gone = s => ({ ...s, tab: null });

// Checked with every ping: an answer that is too old is forgotten, or `loaded` would bring back what it said.
export const forgetStale = (s, now) => (isPresent(s, now) ? s : gone(s));

// ── What happened here ──
export const opened = (s, now) => ({ ...s, openedAt: now, leftAt: 0 });
export const settle = s => ({ ...s, settled: true });
export const notify = (s, notice) => ({ ...s, notice });
// A link was sent to the second tab: outside a split the steps are shown, unless they were dismissed.
export const linkSent = (s, split) => (split !== 'split' && !s.dismissed ? { ...s, steps: true } : s);
export const dismissSteps = s => ({ ...s, dismissed: true, steps: false });
export const askForSteps = s => ({ ...s, dismissed: false, steps: true });
export const turnOn = s => ({ ...askForSteps(s), on: true, settled: true });
export const turnOff = s => ({ ...s, on: false, settled: false, tab: null });

// After every change: the steps have done their work in a split, and may come back once it has ended (with the next click).
export function noteSplit(s, split) {
    if (split === 'split') return { ...s, steps: false, wasSplit: true };
    return s.wasSplit ? { ...s, wasSplit: false, dismissed: false } : s;
}

// ── What to show ──
function tabText(s, now) {
    if (s.notice) return s.notice;
    if (isAway(s, now)) return 'second tab: away on another site (← Back to FBref returns it)';
    if (!isPresent(s, now)) return isOpening(s, now) ? 'second tab: opening…' : 'second tab: not found';
    return `second tab: ${s.tab.visible ? 'visible' : 'hidden'}${s.tab.w ? `, ${s.tab.w} px` : ''}`;
}

// → null (off), or { mode: 'prompt' (the steps) | 'chip' (one line), split, text, canOpen: offer to open the tab }
export function viewOf(s, now, onScreen) {
    if (!s.on) return null;
    const split = splitOf(s, now, onScreen);
    const text = tabText(s, now);
    if (s.steps && split !== 'split')
        return { mode: 'prompt', split, text, canOpen: split === 'none' && (isAway(s, now) || !isOpening(s, now)) };
    return { mode: 'chip', split, text, canOpen: split === 'none' };
}
