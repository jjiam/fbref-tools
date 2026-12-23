// The meetings saved from worldfootball.net for an FBref head-to-head page, checked against FBref's own.
// No page access and no writes: the DD panel, the scorebox and the average block all read it through here.
import { mergeHistory } from './history-merge.js';
import { historyFor, wfSettings, withAliases } from './wf-store.js';
import { historyEntry } from '../../adapters/fbref/matchup-page.js';

// fbData: FBref's played meetings (readHistory().matches); teams: its two team names; pairKey: the page's pair key.
// → { found: false } or
//   { found: true, ok, merge, added: [history entries FBref lacks], include, saved, key, linked }
export function olderFor(fbData, teams, pairKey) {
    const hit = pairKey ? historyFor(pairKey, teams) : null;
    if (!hit) return { found: false, added: [], include: false };
    const merge = mergeHistory(fbData, hit.rec, teams, {
        variants: teams.map(t => withAliases([t])),
        accepted: (hit.rec.accepted || {})[pairKey] || null,
    });
    const added = merge.ok ? merge.added.map(historyEntry).filter(Boolean) : [];
    return { found: true, ok: merge.ok, merge, added, include: wfSettings().include, saved: hit.rec, key: hit.key, linked: hit.linked };
}
