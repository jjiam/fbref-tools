// The day's matches page side of the match browser: a plain click on a Head-to-Head link is sent to the second tab,
// and the page watches whether the two tabs are side by side (Firefox's Split View).
//
// Why not ask Firefox: the split-view information is in the browser's extension API, which a userscript cannot call.
// What a page can see is whether it is on screen: a tab in the background reports "hidden", the two sides of a split
// both report "visible". So the second tab is pinged over the channel and the answer is compared.
import { el } from '../../infrastructure/dom/dom.js';
import { Power } from '../../shared/power.js';
import { CHANNEL, matchBrowser, splitState, withTag } from '../../services/match-browser.js';

const H2H = 'a[href*="/en/stathead/matchup/teams/"]';
const DAY_URL = /^https:\/\/fbref\.com\/en\/matches\/\d{4}-\d{2}-\d{2}$/;
const BEAT = 1500; // ping every 1.5 s while on
const ACK_WAIT = 700; // no answer to a link within this: the second tab is closed
const STALE = 4000; // an older answer no longer counts

export const MATCH_BROWSER_CSS = `
    #fd-saved-list-panel .fd-panel-header button.fd-mb-on { background: #d4af37; color: #01371a; border-radius: 4px; }
    tr.fd-mb-row td, tr.fd-mb-row th { box-shadow: inset 0 -2px 0 #1565c0; background-color: #e3f0ff !important; }
    /* Room for the split: the columns that matter least while games are opened beside the table. */
    body.fd-mb-compact table [data-stat="score"], body.fd-mb-compact table [data-stat="attendance"],
    body.fd-mb-compact table [data-stat="referee"], body.fd-mb-compact table [data-stat="gameweek"],
    body.fd-mb-compact table [data-stat="round"] { display: none !important; }
    #fd-mb { position: fixed; left: 20px; bottom: 20px; z-index: 99997; font: 13px sans-serif; color: #01371a;
        background: #fff; border: 2px solid #01371a; border-radius: 8px; box-shadow: 0 6px 14px rgba(0,0,0,.25);
        max-width: 340px; padding: 10px 12px; }
    #fd-mb .fd-mb-h { font-weight: bold; margin-bottom: 4px; }
    #fd-mb .fd-mb-diag { color: #666; font-size: 11px; margin-top: 4px; }
    #fd-mb .fd-mb-btns { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
    #fd-mb button { cursor: pointer; border: 1px solid #01371a; background: #fff; color: #01371a; border-radius: 4px; padding: 3px 8px; font-size: 12px; }
    #fd-mb button.fd-mb-main { background: #01371a; color: #fff; }
    #fd-mb[data-mode="chip"] { padding: 5px 10px; border-radius: 16px; display: flex; gap: 8px; align-items: center; }
    #fd-mb[data-mode="chip"] .fd-mb-h { margin: 0; }
    #fd-mb[data-mode="chip"] .fd-mb-diag { margin: 0; }
    #fd-mb[hidden] { display: none !important; }
`;

export function createMatchBrowser() {
    const ch = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
    let on = matchBrowser.isOn();
    let other = null; // last answer from the second tab: { visible, w, ow, at }
    let promptOpen = on; // the "open Split View" message
    let dismissed = false; // "Continue without split" was chosen
    let wasSplit = false;
    let beat = 0;
    let n = 0;
    const waiting = new Map(); // n → timer waiting for the second tab's ack
    let box = null;
    let sig = ''; // what is drawn now: the box is only rebuilt when it changes (so a click is not lost to a redraw)
    let settled = false; // nothing is drawn until the second tab has answered or had a moment to
    let openedAt = 0;
    let awayAt = 0; // the second tab left FBref (worldfootball trip) at this time
    let loadedAt = 0; // and was last seen on an FBref page at this time
    let notice = ''; // a line shown for a few seconds
    /** @type {(s: string) => void} */
    let onState = () => {};

    const present = () => !!other && Date.now() - other.at < STALE;
    const state = () => splitState(document.visibilityState === 'visible', present() ? other : null);
    const send = m => ch && ch.postMessage({ from: 'opener', ...m });

    // ── the second tab ──
    function openTab(url) {
        openedAt = Date.now();
        awayAt = 0;
        try {
            GM_openInTab(withTag(url || `${location.origin}/en/matches/`), { active: false, insert: true });
        } catch (err) {
            console.warn('[FBref Tools] Could not open the match browser tab:', err);
        }
    }

    // ── highlight the row shown on the other side ──
    function highlight(href) {
        const key = Power.keyFromHref(href);
        document.querySelectorAll('tr.fd-mb-row').forEach(r => r.classList.remove('fd-mb-row'));
        if (!key) return;
        for (const a of document.querySelectorAll(H2H)) {
            if (Power.keyFromHref(a.getAttribute('href')) !== key) continue;
            const row = a.closest('tr');
            if (row) row.classList.add('fd-mb-row');
            return;
        }
    }

    // ── messages from the second tab ──
    if (ch)
        ch.onmessage = e => {
            const m = e.data || {};
            if (m.from !== 'viewer') return;
            if (m.type === 'pong') {
                other = { visible: !!m.visible, w: m.w, ow: m.ow, at: Date.now() };
                update();
            } else if (m.type === 'ack') {
                clearTimeout(waiting.get(m.n));
                waiting.delete(m.n);
            } else if (m.type === 'day' && DAY_URL.test(m.url)) {
                // "OTHER FIXTURES" in the second tab: show that day here
                send({ type: 'dayack' });
                if (location.href.split('#')[0] !== m.url) location.assign(m.url);
            } else if (m.type === 'away') {
                awayAt = Date.now();
                update();
            } else if (m.type === 'loaded') {
                loadedAt = Date.now();
                other = { ...(other || { visible: false }), at: Date.now() };
                highlight(m.href);
                update();
            }
        };

    // ── the click ──
    function onClick(e) {
        if (!on) return;
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        const a = e.target instanceof Element ? e.target.closest(H2H) : null;
        if (!a) return;
        e.preventDefault();
        go(/** @type {HTMLAnchorElement} */ (a).href);
        highlight(a.getAttribute('href'));
    }

    // The second tab is on another site (worldfootball.net) and comes back with its own ← Back to FBref link.
    const away = () => !present() && awayAt > loadedAt && Date.now() - awayAt < 30 * 60 * 1000;

    function go(url) {
        if (away()) {
            // Not a new tab: it would end up as a second viewer when the first one comes back.
            notice = 'The second tab is on another site: use ← Back to FBref there first.';
            setTimeout(() => {
                notice = '';
                update();
            }, 5000);
            update();
            return;
        }
        n++;
        const mine = n;
        if (state() !== 'split' && !dismissed) promptOpen = true;
        send({ type: 'go', url, n: mine });
        waiting.set(
            mine,
            setTimeout(() => {
                waiting.delete(mine);
                other = null; // nobody answered: the tab is closed
                openTab(url);
                update();
            }, ACK_WAIT),
        );
        update();
    }

    // ── the message and the chip ──
    function diag() {
        if (notice) return notice;
        if (away()) return 'second tab: away on another site (← Back to FBref returns it)';
        if (!present()) return Date.now() - openedAt < 8000 ? 'second tab: opening…' : 'second tab: not found';
        const w = other.w ? `, ${other.w} px` : '';
        return `second tab: ${other.visible ? 'visible' : 'hidden'}${w}`;
    }

    function update() {
        const s = state();
        if (s === 'split') {
            promptOpen = false;
            wasSplit = true;
        } else if (wasSplit) {
            wasSplit = false;
            dismissed = false; // the split ended: the steps come back with the next click
        }
        onState(s);
        if (settled) draw(s);
    }

    function draw(s) {
        if (!on) {
            if (box) box.hidden = true;
            sig = '';
            return;
        }
        const next = [s, promptOpen, diag()].join('|');
        if (box && !box.hidden && next === sig) return;
        sig = next;
        if (!box) {
            box = el('div', { id: 'fd-mb' });
            document.body.appendChild(box);
        }
        box.hidden = false;
        const show = (...nodes) => box.replaceChildren(...nodes.filter(Boolean));
        const off = el('button', { type: 'button', title: 'Turn the match browser off', on: { click: () => set(false) } }, 'Turn off');
        if (promptOpen && s !== 'split') {
            box.dataset.mode = 'prompt';
            show(
                el('div', { class: 'fd-mb-h' }, '⇆ Match browser: open Split View'),
                el(
                    'div',
                    {},
                    'In the tab bar, hold Alt and click the “⇆ Match browser” tab (or right-click it → Open in Split View). ' +
                        'This message goes away when the two sides are on screen.',
                ),
                el('div', { class: 'fd-mb-diag' }, diag()),
                el(
                    'div',
                    { class: 'fd-mb-btns' },
                    s === 'none' && (away() || Date.now() - openedAt >= 8000)
                        ? el('button', { type: 'button', class: 'fd-mb-main', on: { click: () => openTab() } }, 'Open the tab again')
                        : null,
                    el(
                        'button',
                        {
                            type: 'button',
                            on: {
                                click: () => {
                                    dismissed = true;
                                    promptOpen = false;
                                    draw(state());
                                },
                            },
                        },
                        'Continue without split',
                    ),
                    off,
                ),
            );
        } else {
            box.dataset.mode = 'chip';
            show(
                el('span', { class: 'fd-mb-h' }, `⇆ Match browser · ${s === 'split' ? 'split' : 'not split'}`),
                el('span', { class: 'fd-mb-diag' }, diag()),
                s === 'none' ? el('button', { type: 'button', on: { click: () => openTab() } }, 'Open tab') : null,
                s === 'split'
                    ? null
                    : el(
                          'button',
                          {
                              type: 'button',
                              on: {
                                  click: () => {
                                      dismissed = false;
                                      promptOpen = true;
                                      draw(state());
                                  },
                              },
                          },
                          'Steps',
                      ),
                el('button', { type: 'button', title: 'Turn the match browser off', on: { click: () => set(false) } }, '✕'),
            );
        }
    }

    // ── on / off ──
    function ping() {
        send({ type: 'ping', n: ++n });
        if (other && !present()) other = null;
        update();
    }

    function startBeat() {
        if (beat) return;
        document.addEventListener('click', onClick, false);
        beat = setInterval(ping, BEAT);
        setTimeout(() => {
            settled = true;
            update();
        }, 800);
        ping();
    }

    function set(next) {
        on = next;
        document.body.classList.toggle('fd-mb-compact', on);
        matchBrowser.setOn(next);
        if (next) {
            dismissed = false;
            promptOpen = true;
            settled = true;
            if (!present()) openTab(); // from a click on the button, so the browser allows it
            startBeat();
        } else {
            send({ type: 'close' });
            clearInterval(beat);
            beat = 0;
            document.removeEventListener('click', onClick, false);
            for (const t of waiting.values()) clearTimeout(t);
            waiting.clear();
            other = null;
            settled = false;
            sig = '';
            if (box) box.hidden = true;
            document.querySelectorAll('tr.fd-mb-row').forEach(r => r.classList.remove('fd-mb-row'));
        }
        update();
    }

    return {
        isOn: () => on,
        toggle: () => set(!on),
        // the page just opened: carry on if it was left on
        start() {
            document.body.classList.toggle('fd-mb-compact', on);
            if (on) startBeat();
        },
        // for the panel button
        onState: fn => {
            onState = fn;
        },
        state,
    };
}
