// Popup when a game is starred in an exception league: "Enable <league>?" → Promise<boolean>.
import { COLOR, FONT, LAYER, el } from '../../../infrastructure/dom/index.js';
import { womenBadge } from '../../../shared/index.js';

const BTN = `padding:6px 14px;border-radius:6px;font:bold 13px ${FONT};cursor:pointer;`;

/** @param {{ league: { name: string, women?: boolean }, keptAgo: string | null, cost: string, canFetch: boolean, womenOff: boolean }} o
 *  @returns {Promise<boolean>} */
export function askEnableLeague({ league, keptAgo, cost, canFetch, womenOff }) {
    return new Promise(resolve => {
        const done = yes => {
            document.removeEventListener('keydown', onKey, true);
            overlay.remove();
            resolve(yes);
        };
        const onKey = e => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                done(false);
            }
        };
        const what = keptAgo
            ? `Its odds are already kept (fetched ${keptAgo} ago) and will fill the table. No credits.`
            : canFetch
              ? cost === '1 req'
                  ? 'Its odds will be fetched: 1 OddsPapi request.'
                  : `Its odds will be fetched: ${cost === '1 cr' ? '1 credit' : cost} (free if it has no games).`
              : 'No odds are kept for it yet. Add its provider key in ⚙️ to fetch them.';
        const yes = el(
            'button',
            {
                type: 'button',
                class: 'fd-enable-yes',
                style: `${BTN}border:1px solid ${COLOR.panelGreen};background:${COLOR.panelGreen};color:#fff`,
                on: { click: () => done(true) },
            },
            'Enable',
        );
        const box = el(
            'div',
            {
                class: 'fd-enable-dialog',
                role: 'dialog',
                'aria-modal': 'true',
                style:
                    'max-width:380px;margin:18vh auto 0;padding:18px 20px;border-radius:10px;background:#fff;color:#1a1a1a;' +
                    `box-shadow:0 10px 40px rgba(0,0,0,.35);font:14px/1.45 ${FONT}`,
            },
            el('h3', { style: 'margin:0 0 8px;font-size:16px' }, `Enable ${league.name}?`, league.women ? womenBadge() : null),
            el('p', { style: 'margin:0 0 6px' }, `${league.name} is one of your exceptions, so its odds aren't fetched or shown.`),
            el('p', { style: 'margin:0 0 6px' }, what),
            womenOff ? el('p', { style: 'margin:0 0 6px' }, "This also turns on Include women's competitions.") : null,
            el('p', { style: `margin:0 0 14px;color:${COLOR.grey5};font-size:12px` }, 'The game stays in your watchlist either way.'),
            el(
                'div',
                { style: 'display:flex;gap:8px;justify-content:flex-end' },
                el(
                    'button',
                    {
                        type: 'button',
                        class: 'fd-enable-no',
                        style: `${BTN}border:1px solid ${COLOR.buttonLine};background:#fff;color:${COLOR.buttonText}`,
                        on: { click: () => done(false) },
                    },
                    'Not now',
                ),
                yes,
            ),
        );
        const overlay = el(
            'div',
            {
                class: 'fd-enable-overlay',
                style: `position:fixed;inset:0;z-index:${LAYER.overPage};background:rgba(0,0,0,.35)`,
                on: { click: e => e.target === overlay && done(false) },
            },
            box,
        );
        document.addEventListener('keydown', onKey, true);
        document.body.append(overlay);
        yes.focus();
    });
}
