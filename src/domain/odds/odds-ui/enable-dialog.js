// Popup when a game is starred in an exception league: "Enable <league>?" → Promise<boolean>.
import { el } from '../../../infrastructure/dom/index.js';
import { womenBadge } from '../../../shared/index.js';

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
            },
            el('h3', {}, `Enable ${league.name}?`, league.women ? womenBadge() : null),
            el('p', {}, `${league.name} is one of your exceptions, so its odds aren't fetched or shown.`),
            el('p', {}, what),
            womenOff ? el('p', {}, "This also turns on Include women's competitions.") : null,
            el('p', { class: 'fd-enable-note' }, 'The game stays in your watchlist either way.'),
            el(
                'div',
                { class: 'fd-enable-buttons' },
                el(
                    'button',
                    {
                        type: 'button',
                        class: 'fd-enable-no',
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
                on: { click: e => e.target === overlay && done(false) },
            },
            box,
        );
        document.addEventListener('keydown', onKey, true);
        document.body.append(overlay);
        yes.focus();
    });
}
