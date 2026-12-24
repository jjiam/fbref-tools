// The second tab of the match browser. It answers pings, loads the head-to-head link it is sent, and tells the
// matches page which page it now shows. The matches page opened it with #match-browser; the mark is kept in
// window.name so it survives the pages loaded after.
import { COLOR, LAYER } from '../../infrastructure/dom/index.js';
import { CHANNEL, TAG, TAB_NAME, isAllowedTarget, withTag } from '../match-browser.js';
import { DAILY_PAGES } from '../../adapters/fbref/index.js';

// The tab keeps its role in three ways, because a detour to another site (the worldfootball.net h2h list and back)
// drops the first two: the mark in the address, window.name (Firefox clears it on leaving the site), and a flag in
// this tab's sessionStorage, which stays with the tab through the detour.
const FLAG = 'fbref_match_browser_tab';
function flagged() {
    try {
        return sessionStorage.getItem(FLAG) === '1';
    } catch {
        return false;
    }
}

export function isViewer() {
    return location.hash === TAG || window.name === TAB_NAME || flagged();
}

// Is this the empty first page (the day's matches page opened with the mark)?
export function isPlaceholder() {
    return location.hash === TAG && DAILY_PAGES.test(location.pathname);
}

function showPlaceholder() {
    document.title = '⇆ Match browser';
    const box = document.createElement('div');
    box.id = 'fd-mb-placeholder';
    box.style.cssText =
        `position:fixed;inset:0;z-index:${LAYER.wholePage};background:#f4f7f5;display:flex;align-items:center;justify-content:center;` +
        `font:16px sans-serif;color:${COLOR.green};text-align:center;padding:2em`;
    box.textContent = '⇆ Match browser. Click a Head-to-Head link on the day’s matches page in the other tab and it opens here.';
    document.body.appendChild(box);
}

// "OTHER FIXTURES" on a head-to-head page shown in this tab: the day's matches belong on the other side, so ask the
// matches page to go to that day. Resolves false when nobody answers (then the link works as usual).
export function askMatchesPageToShow(url) {
    return new Promise(resolve => {
        if (typeof BroadcastChannel === 'undefined') return resolve(false);
        const ch = new BroadcastChannel(CHANNEL);
        const done = ok => {
            clearTimeout(timer);
            ch.close();
            resolve(ok);
        };
        const timer = setTimeout(() => done(false), 700);
        ch.onmessage = e => {
            if (e.data && e.data.from === 'opener' && e.data.type === 'dayack') done(true);
        };
        ch.postMessage({ from: 'viewer', type: 'day', url });
    });
}

export function startViewer() {
    if (!isViewer()) return false;
    window.name = TAB_NAME;
    try {
        sessionStorage.setItem(FLAG, '1');
    } catch {
        // storage blocked: the mark and the name still work between FBref pages
    }
    if (typeof BroadcastChannel === 'undefined') return false;
    const ch = new BroadcastChannel(CHANNEL);
    const send = m => ch.postMessage({ from: 'viewer', ...m });
    let loading = false; // leaving for a link the matches page sent: not "away"
    // Leaving FBref (the worldfootball detour): tell the matches page, which would otherwise think the tab is gone.
    window.addEventListener('pagehide', () => {
        if (!loading) send({ type: 'away' });
    });
    ch.onmessage = e => {
        const m = e.data || {};
        if (m.from !== 'opener') return;
        if (m.type === 'ping') {
            send({
                type: 'pong',
                n: m.n,
                visible: document.visibilityState === 'visible',
                w: window.innerWidth,
                ow: window.outerWidth,
                href: location.href,
            });
        } else if (m.type === 'go' && isAllowedTarget(m.url)) {
            send({ type: 'ack', n: m.n });
            loading = true;
            location.assign(withTag(m.url));
        } else if (m.type === 'close') {
            window.close();
        }
    };
    if (isPlaceholder()) showPlaceholder();
    send({ type: 'loaded', href: location.href });
    return true;
}
