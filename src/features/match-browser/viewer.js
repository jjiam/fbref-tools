// The second tab of the match browser. It answers pings, loads the head-to-head link it is sent, and tells the
// matches page which page it now shows. The matches page opened it with #match-browser; the mark is kept in
// window.name so it survives the pages loaded after.
import { CHANNEL, TAG, TAB_NAME, isAllowedTarget, withTag } from '../../services/match-browser.js';

export function isViewer() {
    return location.hash === TAG || window.name === TAB_NAME;
}

// Is this the empty first page (the day's matches page opened with the mark)?
export function isPlaceholder() {
    return location.hash === TAG && /^\/en\/matches\/?(\d{4}-\d{2}-\d{2}\/?)?$/.test(location.pathname);
}

function showPlaceholder() {
    document.title = '⇆ Match browser';
    const box = document.createElement('div');
    box.id = 'fd-mb-placeholder';
    box.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;background:#f4f7f5;display:flex;align-items:center;justify-content:center;' +
        'font:16px sans-serif;color:#01371a;text-align:center;padding:2em';
    box.textContent = '⇆ Match browser. Click a Head-to-Head link on the day’s matches page in the other tab and it opens here.';
    document.body.appendChild(box);
}

export function startViewer() {
    if (!isViewer()) return false;
    window.name = TAB_NAME;
    if (typeof BroadcastChannel === 'undefined') return false;
    const ch = new BroadcastChannel(CHANNEL);
    const send = m => ch.postMessage({ from: 'viewer', ...m });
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
            location.assign(withTag(m.url));
        } else if (m.type === 'close') {
            window.close();
        }
    };
    if (isPlaceholder()) showPlaceholder();
    send({ type: 'loaded', href: location.href });
    return true;
}
