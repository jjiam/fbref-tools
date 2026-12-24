// FBref's scorebox: the older meetings (worldfootball.net) counted next to FBref's own numbers, which are never changed.
// When FBref has no meeting of the two teams its scorebox holds no counts: FBref's column stays empty and
// worldfootball's figures keep their place at the side.
import { el } from '../../infrastructure/dom/index.js';
import { bestSimilarity } from '../../shared/index.js';
import { readScorebox } from '../../adapters/fbref/index.js';

export const SCOREBOX_CSS = `
.fd-sb-line{position:relative}
.fd-sb-new{position:absolute;left:50%;margin-left:64px;white-space:nowrap;text-align:left;font-weight:bold;color:#01371a;border-left:3px solid #01371a;padding-left:8px}
.fd-sb-note{font-size:12px;color:#01371a;margin-top:4px}
`;

const shortDate = ms => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });

// Which of the two teams a name is: exact, else the most similar.
function sideOf(name, teams) {
    const i = teams.indexOf(name);
    if (i >= 0) return i;
    return bestSimilarity([name], teams[0]) >= bestSimilarity([name], teams[1]) ? 0 : 1;
}

const meetings = n => `${n} meeting${n === 1 ? '' : 's'}`;
const LABEL = { w: ['win', 'wins'], d: ['draw', 'draws'], l: ['loss', 'losses'], goals: ['goal', 'goals'] };

// FBref's scorebox: next to each count, FBref's count plus the older meetings. Idempotent.
// totals: olderTotals() (summary.js) or null.
export function renderScoreboxSide(totals) {
    document.querySelectorAll('.fd-sb-new, .fd-sb-own, .fd-sb-note').forEach(n => n.remove());
    document.querySelectorAll('.fd-sb-line').forEach(n => n.classList.remove('fd-sb-line'));
    if (!totals) return;
    const { boxes, meta } = readScorebox();
    let own = 0; // boxes where FBref has no counts
    if (!boxes.length) return;
    for (const { box, name, counts } of boxes) {
        const extra = totals.extra.teams[sideOf(name, totals.teams)];
        for (const { line, kind, n: fbref } of counts) {
            const n = fbref + extra[kind];
            line.classList.add('fd-sb-line');
            line.append(
                el(
                    'span',
                    { class: 'fd-sb-new', title: `FBref: ${fbref} · with ${totals.added} older meetings from worldfootball: ${n}` },
                    `${n} ${LABEL[kind][n === 1 ? 0 : 1]}`,
                ),
            );
        }
        if (counts.length) continue;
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
