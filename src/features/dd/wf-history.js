// FBref side of the worldfootball.net trip: older meetings for the DD panel, and the link line.
//
//   1. worldfootball "matches today" (any day): the script saves the day's games.
//   2. FBref head-to-head page: the DD panel finds the upcoming game in those lists and links to
//      its worldfootball head-to-head page (or to the right day list if it isn't saved yet).
//   3. worldfootball head-to-head page: the script saves every meeting and offers "← Back to FBref".
//   4. Back here: the meetings FBref doesn't have are added to the DD analysis.
import { el } from '../../core/dom.js';
import { Power } from '../../services/power.js';
import { mergeHistory } from '../../services/history-merge.js';
import { historyEntry } from '../../fbref/matchup-page.js';
import {
    findGame,
    historyFor,
    linkHistory,
    setPending,
    getPending,
    clearPending,
    wfSettings,
    saveWfSettings,
} from '../../services/wf-store.js';
import { WF_ORIGIN } from '../../sources/worldfootball.js';
import { todayISO, addDays, dottedDate } from '../../core/dates.js';

export const RETURN_HASH = '#fbref-tools-dd';

const shortDate = ms => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });

// The saved worldfootball meetings for this page, checked against FBref's own.
// { found, ok, include, added: [history entries], merge, saved }
export function olderMatches(fbData, teams) {
    const pairKey = Power.keyFromHref(location.pathname);
    const hit = pairKey ? historyFor(pairKey, teams) : null;
    if (!hit) return { found: false, added: [], include: false, pairKey };

    const merge = mergeHistory(fbData, hit.rec, teams);
    if (merge.ok) {
        if (!hit.linked) linkHistory(hit.key, pairKey);
        const p = getPending();
        if (p && p.pairKey === pairKey && (hit.rec.at || 0) >= p.at) clearPending(); // trip finished
    }
    const added = merge.ok ? merge.added.map(historyEntry).filter(Boolean) : [];
    return { found: true, ok: merge.ok, merge, added, include: wfSettings().include, saved: hit.rec, pairKey };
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
export function wfLine(wf, { upcoming, onToggle }) {
    const parts = [];
    // The next fixture (one left unplayed long ago, e.g. postponed, is skipped).
    const yesterday = addDays(todayISO(), -1);
    const next = upcoming.find(u => u.date >= yesterday) || null;
    const pending = {
        pairKey: wf.pairKey,
        teams: next ? [next.home, next.away] : [],
        homeNames: next ? next.homeNames : [],
        awayNames: next ? next.awayNames : [],
        date: next ? next.date : null,
        utc: next ? next.utc : null,
    };

    if (wf.found && wf.ok) {
        const n = wf.added.length;
        const m = wf.merge;
        const checkTip = m.overlap.checked
            ? `Checked: ${m.overlap.found} of FBref's ${m.overlap.checked} meetings in the same period match worldfootball` +
              (m.overlap.disagree ? `; ${m.overlap.disagree} differ (FBref's kept)` : '') +
              '.'
            : 'No meetings in common to check; matched by team names.';
        if (n) {
            const box = el('input', {
                type: 'checkbox',
                checked: wf.include,
                on: {
                    change: e => {
                        saveWfSettings({ include: e.target.checked });
                        onToggle(e.target.checked);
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
                `saved ${shortDate(wf.saved.at)} · `,
                tripLink(
                    'refresh ↗',
                    WF_ORIGIN + wf.saved.url,
                    { ...pending, wfMatchId: null },
                    'Open the worldfootball head-to-head page again to update the list',
                ),
            ),
        );
        return parts;
    }

    if (wf.found && !wf.ok) {
        parts.push(
            el('span', { class: 'fd-warn', title: wf.merge.reason }, "⚠️ Saved worldfootball list doesn't match this page, not used."),
        );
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
