// FBref side of the worldfootball.net trip: how older meetings get here, and the line that says so.
//
//   1. worldfootball "matches today" (any day): the script saves the day's games.
//   2. FBref head-to-head page: this line finds the upcoming game in those lists and links to
//      its worldfootball head-to-head page (or to the right day list if it isn't saved yet).
//   3. worldfootball head-to-head page: the script saves every meeting and offers "← Back to FBref".
//   4. Back here: the meetings FBref doesn't have join the match history.
// The line is drawn inside the DD panel.
import { el, todayISO, addDays, dottedDate } from '../../../infrastructure/dom/index.js';
import { findGame, setPending, saveWfSettings, acceptHistory } from '../wf-store.js';
import { WF_ORIGIN } from '../worldfootball.js';
import { worldfootballReview } from './review.js';

export const RETURN_HASH = '#fbref-tools-dd';

const shortDate = ms => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });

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

// What a trip has to remember of the page: its pair of teams and the next fixture, if any.
const tripOf = (pairKey, next) => ({
    pairKey,
    teams: next ? [next.home, next.away] : [],
    homeNames: next ? next.homeNames : [],
    awayNames: next ? next.awayNames : [],
    date: next ? next.date : null,
    utc: next ? next.utc : null,
    women: next ? next.women : undefined,
});

// How the saved list was checked, for the hover text. merge: mergeHistory().
export function checkText({ byHand, reason, overlap }) {
    if (byHand) return `Accepted by you. ${reason}`;
    if (!overlap.checked) return 'No meetings in common to check; matched by team names.';
    const differ = overlap.disagree ? `; ${overlap.disagree} differ (FBref's kept)` : '';
    return `Checked: ${overlap.found} of FBref's ${overlap.checked} meetings in the same period match worldfootball${differ}.`;
}

function includeBox({ older, include }, title, onToggle) {
    const n = older.length;
    if (!n) return el('span', { title }, 'Worldfootball has no meetings FBref is missing.');
    const change = e => {
        saveWfSettings({ include: e.target.checked });
        onToggle();
    };
    const box = el('input', { type: 'checkbox', checked: include, on: { change } });
    return el('label', { title }, box, `Include ${n} older match${n === 1 ? '' : 'es'} from worldfootball`);
}

function acceptedByYou({ pairKey, saved }, title, onDecide) {
    const click = () => {
        acceptHistory(saved.key, pairKey, null);
        onDecide();
    };
    const undo = el('button', { type: 'button', class: 'fd-link', title: 'Review this list again', on: { click } }, 'undo');
    return el('span', { title }, 'accepted by you · ', undo);
}

// A saved list that checks out.
function savedParts(history, trip, { onToggle, onDecide }) {
    const { list, merge } = history.saved;
    const tip = checkText(merge);
    const refresh = tripLink(
        'refresh ↗',
        WF_ORIGIN + list.url,
        { ...trip, wfMatchId: null },
        'Open the worldfootball head-to-head page again to update the list',
    );
    return [
        includeBox(history, tip, onToggle),
        el('span', {}, `saved ${shortDate(list.at)} · `, refresh),
        merge.byHand ? acceptedByYou(history, tip, onDecide) : null,
    ].filter(Boolean);
}

// Nothing saved yet: the link to the game's head-to-head page if we know it, else to its day list.
function findPart(next, trip) {
    if (!next)
        return el(
            'span',
            {},
            "Older matches: open this game's head-to-head page on worldfootball.net, then come back. ",
            tripLink('worldfootball today ↗', WF_ORIGIN + '/matches-today/', trip, 'Find the game there and open its Head-to-Head tab'),
        );
    const game = findGame(next);
    if (game)
        return tripLink(
            'Older matches on worldfootball →',
            WF_ORIGIN + game.u + 'head-to-head/',
            { ...trip, wfMatchId: game.id },
            `${game.h} – ${game.a} (${game.c}). The list is saved there; use "← Back to FBref" to return.`,
        );
    return tripLink(
        `Find ${next.home} v ${next.away} on worldfootball (${dottedDate(next.date)}) →`,
        `${WF_ORIGIN}/matches-today/dn${next.date}/`,
        trip,
        "Opens that day's list on worldfootball.net; the script then points you to the game.",
    );
}

// The line under "Parsed … matches": toggle for saved meetings and/or the link to worldfootball. Drawing only.
// history: matchHistory(). onToggle: after older meetings were switched on or off.
// onDecide: after a saved list was accepted, rejected, or an acceptance was taken back.
export function worldfootballLine(history, { upcoming, onToggle, onDecide }) {
    const { pairKey, saved } = history;
    // The next fixture (one left unplayed long ago, e.g. postponed, is skipped).
    const yesterday = addDays(todayISO(), -1);
    const next = upcoming.find(u => u.date >= yesterday) || null;
    const trip = tripOf(pairKey, next);

    if (saved && saved.ok) return savedParts(history, trip, { onToggle, onDecide });
    if (saved && saved.merge.names) return [worldfootballReview(history, onDecide)];
    const unreadable = () =>
        el('span', { class: 'fd-warn', title: saved.merge.reason }, "⚠️ Saved worldfootball list can't be read, not used.");
    return [...(saved ? [unreadable()] : []), findPart(next, trip)];
}
