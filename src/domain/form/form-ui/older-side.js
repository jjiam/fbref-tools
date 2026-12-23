// Head-to-head page: the meetings saved from worldfootball.net, counted next to FBref's own numbers (side by side,
// FBref's are never changed). Shown in the scorebox (wins, draws, losses, goals) and in the head-to-head average.
// When FBref has no meeting of the two teams its scorebox holds no counts: FBref's column stays empty and
// worldfootball's figures keep their place at the side.
// Follows the DD panel's "Include older matches from worldfootball" setting.
import { el } from '../../../infrastructure/dom/dom.js';
import { KEYS, onChange } from '../../../infrastructure/storage/storage.js';
import { Power } from '../../../shared/power.js';
import { olderFor } from '../../history/older-meetings.js';
import { tally } from '../../history/h2h-tally.js';
import { bestSimilarity } from '../../../shared/team-match.js';
import { readHistory } from '../../../adapters/fbref/matchup-page.js';

export const WF_CHANGED = 'fbref-tools:wf-changed';

export const OLDER_CSS = `
.fd-sb-line{position:relative}
.fd-sb-new{position:absolute;left:50%;margin-left:64px;white-space:nowrap;text-align:left;font-weight:bold;color:#01371a;border-left:3px solid #01371a;padding-left:8px}
.fd-sb-note{font-size:12px;color:#01371a;margin-top:4px}
#fd-form .fd-h2h-new{margin-left:auto;padding-left:10px;border-left:3px solid #01371a;color:#01371a;white-space:nowrap}
#fd-form .fd-h2h-new b{margin-right:6px}
#fd-form .fd-h2h-h .fd-h2h-newhead{color:#01371a;font-weight:bold}
`;

const shortDate = ms => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });

// The older meetings counted for this page, or null (nothing saved, not valid, switched off, or nothing FBref lacks).
// → { teams: [A, B], extra: tally of the older meetings, added, savedAt }
export function olderTotals(table) {
    const { matches, teams } = readHistory(table);
    const r = olderFor(matches, teams, Power.keyFromHref(location.pathname));
    if (!r.found || !r.ok || !r.include || !r.added.length) return null;
    return { teams, extra: tally(r.added, teams), added: r.added.length, savedAt: r.saved.at };
}

// Which of the two teams a name is: exact, else the most similar.
function sideOf(name, teams) {
    const i = teams.indexOf(name);
    if (i >= 0) return i;
    return bestSimilarity([name], teams[0]) >= bestSimilarity([name], teams[1]) ? 0 : 1;
}

const KINDS = { win: 'w', draw: 'd', loss: 'l', goal: 'goals' };
const meetings = n => `${n} meeting${n === 1 ? '' : 's'}`;
const LABEL = { w: ['win', 'wins'], d: ['draw', 'draws'], l: ['loss', 'losses'], goals: ['goal', 'goals'] };

// FBref's scorebox (#sb_h2h): next to each count, FBref's count plus the older meetings. Idempotent.
export function renderScoreboxSide(totals) {
    document.querySelectorAll('.fd-sb-new, .fd-sb-own, .fd-sb-note').forEach(n => n.remove());
    document.querySelectorAll('.fd-sb-line').forEach(n => n.classList.remove('fd-sb-line'));
    if (!totals) return;
    const boxes = [...document.querySelectorAll('#sb_h2h .scorebox_team')];
    if (!boxes.length) return;
    let own = 0; // boxes where FBref has no counts
    for (const box of boxes) {
        const link = box.querySelector('strong a');
        if (!link) continue;
        const extra = totals.extra.teams[sideOf(link.textContent.trim(), totals.teams)];
        let counts = 0;
        for (const line of box.children) {
            const m = line.tagName === 'DIV' && line.textContent.trim().match(/^(\d+)\s+(win|draw|loss|goal)/);
            if (!m) continue;
            counts++;
            const key = KINDS[m[2]];
            const n = +m[1] + extra[key];
            line.classList.add('fd-sb-line');
            line.append(
                el(
                    'span',
                    { class: 'fd-sb-new', title: `FBref: ${m[1]} · with ${totals.added} older meetings from worldfootball: ${n}` },
                    `${n} ${LABEL[key][n === 1 ? 0 : 1]}`,
                ),
            );
        }
        if (counts) continue;
        own++;
        const title = `From ${meetings(totals.added)} on worldfootball; FBref has none`;
        for (const key of ['w', 'd', 'l', 'goals'])
            box.append(
                el(
                    'div',
                    { class: 'fd-sb-line fd-sb-own' },
                    '\u00a0', // FBref's column: empty, but as tall as a count
                    el('span', { class: 'fd-sb-new', title }, `${extra[key]} ${LABEL[key][extra[key] === 1 ? 0 : 1]}`),
                ),
            );
    }
    const meta = document.querySelector('#sb_h2h .scorebox_meta');
    if (meta)
        meta.append(
            el(
                'div',
                { class: 'fd-sb-note' },
                own
                    ? `Green-bar figures: ${meetings(totals.added)} from worldfootball, FBref has none (saved ${shortDate(totals.savedAt)}).`
                    : `Green-bar figures: FBref's totals plus ${totals.added} older meeting${totals.added === 1 ? '' : 's'} from worldfootball (saved ${shortDate(totals.savedAt)}).`,
            ),
        );
}

// Re-draw when the setting changes: in this tab (the DD panel's tick box) or in another.
export function listenOlder(refresh) {
    document.addEventListener(WF_CHANGED, refresh);
    onChange(KEYS.wfSettings, () => refresh());
    onChange(KEYS.wfHistory, () => refresh());
}
