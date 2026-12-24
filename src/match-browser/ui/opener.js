// The day's matches page side of the match browser: a plain click on a Head-to-Head link is sent to the second tab,
// and the page watches whether the two tabs are side by side (Firefox's Split View).
//
// Why not ask Firefox: the split-view information is in the browser's extension API, which a userscript cannot call.
// What a page can see is whether it is on screen: a tab in the background reports "hidden", the two sides of a split
// both report "visible". So the second tab is pinged over the channel and the answer is compared.
//
// This file handles clicks, messages and timers; what they mean is in session.js, the box in status-box.js.
import { FBREF, dateOfDayPath, dayPath, keyFromHref, matchupLinkAt, matchupLinks } from '../../adapters/fbref/index.js';
import { CHANNEL, matchBrowser, withTag } from '../match-browser.js';
import * as session from '../session.js';
import { createStatusBox } from './status-box.js';

const BEAT = 1500; // ping every 1.5 s while on
const ACK_WAIT = 700; // no answer to a link within this: the second tab is closed
const SETTLE = 800; // the page just opened: the second tab gets a moment to answer before anything is shown
const NOTICE = 5000;

const isDayUrl = url => typeof url === 'string' && url.startsWith(`${FBREF}/`) && !!dateOfDayPath(url.slice(FBREF.length));
const isPlainClick = e => !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
const onScreen = () => document.visibilityState === 'visible';

const unmarkRow = () => document.querySelectorAll('tr.fd-mb-row').forEach(r => r.classList.remove('fd-mb-row'));
// Marks the row of the game shown on the other side.
function markRow(href) {
    unmarkRow();
    const key = keyFromHref(href);
    const link = key && matchupLinks().find(a => keyFromHref(a.getAttribute('href')) === key);
    link?.closest('tr')?.classList.add('fd-mb-row');
}

function openInTab(url) {
    try {
        GM_openInTab(withTag(url || location.origin + dayPath()), { active: false, insert: true });
    } catch (err) {
        console.warn('[FBref Tools] Could not open the match browser tab:', err);
    }
}

export function createMatchBrowser() {
    let now = session.newSession(matchBrowser.isOn());
    /** @type {(split: string) => void} */
    let onState = () => {};
    const split = () => session.splitOf(now, Date.now(), onScreen());
    const show = createStatusBox({
        openTab: () => openTab(),
        dismiss: () => redraw(session.dismissSteps(now)),
        steps: () => redraw(session.askForSteps(now)),
        off: () => turn(false),
    });

    function redraw(next) {
        now = next;
        show(session.viewOf(now, Date.now(), onScreen()));
    }
    // Every change that may start or end a split goes through here.
    function change(next) {
        now = next;
        const s = split();
        now = session.noteSplit(now, s);
        onState(s);
        if (now.settled) redraw(now);
    }

    // ── The second tab ──
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    const send = message => channel && channel.postMessage({ from: 'opener', ...message });
    let count = 0; // numbers the messages, so an answer can be told from an older one
    const waiting = new Map(); // number of a link sent → timer waiting for its ack

    const heard = {
        pong: m => change(session.answered(now, m, Date.now())),
        ack({ n }) {
            clearTimeout(waiting.get(n));
            waiting.delete(n);
        },
        // "OTHER FIXTURES" in the second tab: show that day here.
        day({ url }) {
            if (!isDayUrl(url)) return;
            send({ type: 'dayack' });
            if (location.href.split('#')[0] !== url) location.assign(url);
        },
        away: () => change(session.left(now, Date.now())),
        loaded({ href }) {
            markRow(href);
            change(session.loaded(now, Date.now()));
        },
    };
    if (channel)
        channel.onmessage = e => {
            const m = e.data || {};
            if (m.from === 'viewer' && Object.hasOwn(heard, m.type)) heard[m.type](m);
        };

    function openTab(url) {
        now = session.opened(now, Date.now());
        openInTab(url);
    }

    // ── A click on a Head-to-Head link ──
    function onClick(e) {
        const link = isPlainClick(e) && matchupLinkAt(e.target);
        if (!link) return;
        e.preventDefault();
        // Away: not a new tab, it would end up as a second viewer when the first one comes back.
        if (session.isAway(now, Date.now())) sayAway();
        else sendLink(link.href);
        markRow(link.getAttribute('href'));
    }
    function sayAway() {
        change(session.notify(now, 'The second tab is on another site: use ← Back to FBref there first.'));
        setTimeout(() => change(session.notify(now, '')), NOTICE);
    }
    function sendLink(url) {
        const n = ++count;
        const noAnswer = () => {
            waiting.delete(n);
            now = session.gone(now);
            openTab(url);
            change(now);
        };
        send({ type: 'go', url, n });
        waiting.set(n, setTimeout(noAnswer, ACK_WAIT));
        change(session.linkSent(now, split()));
    }

    // ── On and off ──
    let beat = 0;
    function ping() {
        send({ type: 'ping', n: ++count });
        change(session.forgetStale(now, Date.now()));
    }
    function startBeat() {
        if (beat) return;
        document.addEventListener('click', onClick, false);
        beat = setInterval(ping, BEAT);
        setTimeout(() => change(session.settle(now)), SETTLE);
        ping();
    }
    function stopBeat() {
        clearInterval(beat);
        beat = 0;
        document.removeEventListener('click', onClick, false);
        for (const timer of waiting.values()) clearTimeout(timer);
        waiting.clear();
    }
    const makeRoom = () => document.body.classList.toggle('fd-mb-compact', now.on);

    function turn(on) {
        matchBrowser.setOn(on);
        if (on) {
            const found = session.isPresent(now, Date.now());
            now = session.turnOn(now);
            makeRoom();
            if (!found) openTab(); // from a click on the button, so the browser allows it
            startBeat();
            change(now);
        } else {
            send({ type: 'close' });
            stopBeat();
            unmarkRow();
            redraw(session.turnOff(now));
            makeRoom();
            change(now);
        }
    }

    return {
        isOn: () => now.on,
        toggle: () => turn(!now.on),
        // the page just opened: carry on if it was left on
        start() {
            makeRoom();
            if (now.on) startBeat();
        },
        // for the panel button
        onState: fn => {
            onState = fn;
        },
        state: split,
    };
}
