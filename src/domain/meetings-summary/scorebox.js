// FBref's scorebox: the older meetings (worldfootball.net) counted next to FBref's own numbers, which are never changed.
// When FBref has no meeting of the two teams its scorebox holds no counts: FBref's column stays empty and
// worldfootball's figures keep their place at the side.
import { COLOR, el } from '../../infrastructure/dom/index.js';
import { bestSimilarity } from '../../shared/index.js';
import { readScorebox } from '../../adapters/fbref/index.js';

export const SCOREBOX_CSS = `
.fd-sb-line{position:relative}
.fd-sb-new{position:absolute;left:50%;margin-left:64px;white-space:nowrap;text-align:left;font-weight:bold;color:${COLOR.green};border-left:3px solid ${COLOR.green};padding-left:8px}
.fd-sb-note{font-size:12px;color:${COLOR.green};margin-top:4px}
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

const count = (n, kind) => `${n} ${LABEL[kind][n === 1 ? 0 : 1]}`;
const figure = (text, title) => el('span', { class: 'fd-sb-new', title }, text);

// FBref has counts for this team: next to each, FBref's count plus the older meetings.
function besideCounts(counts, extra, added) {
    for (const { line, kind, n: fbref } of counts) {
        const n = fbref + extra[kind];
        line.classList.add('fd-sb-line');
        line.append(figure(count(n, kind), `FBref: ${fbref} · with ${added} older meetings from worldfootball: ${n}`));
    }
}

// FBref has none: its column stays empty, but as tall as a count.
function besideNothing(box, extra, added) {
    const title = `From ${meetings(added)} on worldfootball; FBref has none`;
    for (const kind of ['w', 'd', 'l', 'goals'])
        box.append(el('div', { class: 'fd-sb-line fd-sb-own' }, '\u00a0', figure(count(extra[kind], kind), title)));
}

// FBref's scorebox with the older meetings at the side. Idempotent. totals: olderTotals() (summary.js) or null.
export function renderScoreboxSide(totals) {
    document.querySelectorAll('.fd-sb-new, .fd-sb-own, .fd-sb-note').forEach(n => n.remove());
    document.querySelectorAll('.fd-sb-line').forEach(n => n.classList.remove('fd-sb-line'));
    if (!totals) return;
    const { boxes, meta } = readScorebox();
    if (!boxes.length) return;
    for (const { box, name, counts } of boxes) {
        const extra = totals.extra.teams[sideOf(name, totals.teams)];
        if (counts.length) besideCounts(counts, extra, totals.added);
        else besideNothing(box, extra, totals.added);
    }
    const own = boxes.some(b => !b.counts.length);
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
