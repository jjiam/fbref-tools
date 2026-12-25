// The match history of the two teams on a head-to-head page: FBref's own meetings, plus the older ones saved from
// worldfootball.net once they check out against FBref's. Every feature that needs past meetings asks here, so all of
// them count the same meetings. Collecting only: what the meetings mean is up to the feature.
import { readHistory, keyFromHref } from '../../adapters/fbref/index.js';
import { onChange } from '../../infrastructure/storage/index.js';
import { withAliases } from '../../shared/index.js';
import { mergeHistory } from './history-merge.js';
import {
    endWorldfootballDetour,
    currentWorldfootballDetour,
    historyFor,
    linkHistory,
    worldfootballSettings,
} from './worldfootball-store.js';
import { meeting } from './meeting.js';

// FBref's part is read from the table once.
const tables = new WeakMap();
function fbrefPart(table) {
    if (!tables.has(table)) {
        const { matches, teams } = readHistory(table);
        tables.set(table, { teams, fbref: matches.map(meeting).filter(Boolean) });
    }
    return tables.get(table);
}

// The saved worldfootball list for this pair, checked. `saved` is null when there is none.
function savedPart(fbref, teams, pairKey) {
    const hit = pairKey ? historyFor(pairKey, teams) : null;
    if (!hit) return { older: [], saved: null };
    const merge = mergeHistory(fbref, hit.rec, teams, {
        variants: teams.map(t => withAliases([t])),
        accepted: (hit.rec.accepted || {})[pairKey] || null,
    });
    const older = merge.ok ? merge.added.map(meeting).filter(Boolean) : [];
    return { older, saved: { ok: merge.ok, merge, list: hit.rec, key: hit.key, linked: hit.linked } };
}

// → { pairKey      the page's pair of teams
//     teams        [A, B], in the order they first appear in FBref's table
//     fbref        FBref's meetings
//     older        the saved worldfootball meetings FBref doesn't have ([] unless the list checks out)
//     include      "Include older matches" is on
//     meetings     what to count: fbref, with older when included
//     saved        null, or { ok, merge, list, key, linked }: the saved list and how the check went }
export function matchHistory(table) {
    const pairKey = keyFromHref(location.pathname);
    const { teams, fbref } = fbrefPart(table);
    const { older, saved } = savedPart(fbref, teams, pairKey);
    const { include } = worldfootballSettings();
    return { pairKey, teams, fbref, older, include, meetings: include && older.length ? [...fbref, ...older] : fbref, saved };
}

// Call this when a page's history is shown: a saved list that checks out is linked to the page, and the detour to
// worldfootball that fetched it is over. history: matchHistory().
export function settleWorldfootballDetour({ pairKey, saved }) {
    if (!saved || !saved.ok) return;
    if (!saved.linked) linkHistory(saved.key, pairKey);
    const detour = currentWorldfootballDetour();
    if (detour && detour.pairKey === pairKey && (saved.list.at || 0) >= detour.at) endWorldfootballDetour();
}

// ── Changes ──
// The history of this page changed (older meetings included or not, a list accepted or thrown away).
const CHANGED = 'fbref-tools:wf-changed';
export const historyChanged = () => document.dispatchEvent(new Event(CHANGED));

// Calls fn after a change here or in another tab.
export function onHistoryChange(fn) {
    document.addEventListener(CHANGED, fn);
    onChange('worldfootballSettings', () => fn());
    onChange('worldfootballLists', () => fn());
}
