// FBref side of the worldfootball.net trip: how older meetings get here, and the line that says so.
//
//   1. worldfootball "matches today" (any day): the script saves the day's games.
//   2. FBref head-to-head page: this line finds the upcoming game in those lists and links to
//      its worldfootball head-to-head page (or to the right day list if it isn't saved yet).
//   3. worldfootball head-to-head page: the script saves every meeting and offers "← Back to FBref".
//   4. Back here: the meetings FBref doesn't have join the match history.
// The line is drawn inside the DD panel.
import { el, todayISO, addDays, dottedDate } from '../../../infrastructure/dom/index.js';
import { findGame, linkHistory, setPending, getPending, clearPending, saveWfSettings, acceptHistory } from '../wf-store.js';
import { WF_ORIGIN } from '../worldfootball.js';
import { worldfootballReview } from './review.js';

export const RETURN_HASH = '#fbref-tools-dd';

const shortDate = ms => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });

// The saved list is good: link it to this page, and end the trip that fetched it.
function settle({ pairKey, saved }) {
    if (!saved.linked) linkHistory(saved.key, pairKey);
    const p = getPending();
    if (p && p.pairKey === pairKey && (saved.list.at || 0) >= p.at) clearPending();
}

// Link that remembers where to come back to before leaving for worldfootball.
function tripLink(label, href, pending, title) {
    return el(
        'a',
        {
            href,
            title,
            on: { click: () => setPending({ ...pending, fbrefUrl: location.pathname + location.search + RETURN_HASH }) },
        },
        label,
    );
}

// The line under "Parsed … matches": toggle for saved meetings and/or the link to worldfootball.
// history: matchHistory(). onToggle: after older meetings were switched on or off.
// onDecide: after a saved list was accepted, rejected, or an acceptance was taken back.
export function worldfootballLine(history, { upcoming, onToggle, onDecide }) {
    const { pairKey, saved, older, include } = history;
    const parts = [];
    // The next fixture (one left unplayed long ago, e.g. postponed, is skipped).
    const yesterday = addDays(todayISO(), -1);
    const next = upcoming.find(u => u.date >= yesterday) || null;
    const pending = {
        pairKey,
        teams: next ? [next.home, next.away] : [],
        homeNames: next ? next.homeNames : [],
        awayNames: next ? next.awayNames : [],
        date: next ? next.date : null,
        utc: next ? next.utc : null,
    };

    if (saved && saved.ok) {
        settle(history);
        const n = older.length;
        const m = saved.merge;
        const checkTip = m.byHand
            ? `Accepted by you. ${m.reason}`
            : m.overlap.checked
              ? `Checked: ${m.overlap.found} of FBref's ${m.overlap.checked} meetings in the same period match worldfootball` +
                (m.overlap.disagree ? `; ${m.overlap.disagree} differ (FBref's kept)` : '') +
                '.'
              : 'No meetings in common to check; matched by team names.';
        if (n) {
            const box = el('input', {
                type: 'checkbox',
                checked: include,
                on: {
                    change: e => {
                        saveWfSettings({ include: e.target.checked });
                        onToggle();
                    },
                },
            });
            parts.push(el('label', { title: checkTip }, box, `Include ${n} older match${n === 1 ? '' : 'es'} from worldfootball`));
        } else {
            parts.push(el('span', { title: checkTip }, 'Worldfootball has no meetings FBref is missing.'));
        }
        parts.push(
            el(
                'span',
                {},
                `saved ${shortDate(saved.list.at)} · `,
                tripLink(
                    'refresh ↗',
                    WF_ORIGIN + saved.list.url,
                    { ...pending, wfMatchId: null },
                    'Open the worldfootball head-to-head page again to update the list',
                ),
            ),
        );
        if (m.byHand) {
            const undo = () => {
                acceptHistory(saved.key, pairKey, null);
                onDecide();
            };
            parts.push(
                el(
                    'span',
                    { title: checkTip },
                    'accepted by you · ',
                    el('button', { type: 'button', class: 'fd-link', title: 'Review this list again', on: { click: undo } }, 'undo'),
                ),
            );
        }
        return parts;
    }

    if (saved && !saved.ok) {
        if (saved.merge.names) return [worldfootballReview(history, onDecide)];
        parts.push(el('span', { class: 'fd-warn', title: saved.merge.reason }, "⚠️ Saved worldfootball list can't be read, not used."));
    }

    // Not saved yet: link to the game's head-to-head page if we know it, else to its day list.
    if (!next) {
        parts.push(
            el(
                'span',
                {},
                "Older matches: open this game's head-to-head page on worldfootball.net, then come back. ",
                tripLink(
                    'worldfootball today ↗',
                    WF_ORIGIN + '/matches-today/',
                    pending,
                    'Find the game there and open its Head-to-Head tab',
                ),
            ),
        );
        return parts;
    }
    const game = findGame({ date: next.date, utc: next.utc, homeNames: next.homeNames, awayNames: next.awayNames });
    if (game) {
        parts.push(
            tripLink(
                'Older matches on worldfootball →',
                WF_ORIGIN + game.u + 'head-to-head/',
                { ...pending, wfMatchId: game.id },
                `${game.h} – ${game.a} (${game.c}). The list is saved there; use "← Back to FBref" to return.`,
            ),
        );
    } else {
        parts.push(
            tripLink(
                `Find ${next.home} v ${next.away} on worldfootball (${dottedDate(next.date)}) →`,
                `${WF_ORIGIN}/matches-today/dn${next.date}/`,
                pending,
                "Opens that day's list on worldfootball.net; the script then points you to the game.",
            ),
        );
    }
    return parts;
}
