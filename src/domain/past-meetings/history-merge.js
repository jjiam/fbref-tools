// Merging worldfootball.net meetings into FBref's head-to-head history. Pure functions, no page access.
//
// Rules:
//   • FBref wins: a meeting both have is kept as FBref's row (it has the venue).
//   • Same meeting = same two teams within one day of each other (time zones can shift the date).
//   • Before anything is added, enough of FBref's own meetings must be found in the worldfootball
//     list with the same home team and score, so a list for the wrong teams is never merged by itself.
//   • A list that fails this check can still be accepted by hand (the Day Numbers panel shows it for review).
import { bestSimilarity, DAY } from '../../shared/index.js';

const MIN_NAME = 0.6; // team-name similarity needed when there is nothing to compare
const MIN_OVERLAP = 0.6; // share of FBref's meetings (in the period both cover) that must be found

const dayNum = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY);
const near = (a, b) => Math.abs(dayNum(a) - dayNum(b)) <= 1;

function parseScore(s) {
    const m = String(s || '').match(/(?<!\d)(\d+)\s*[–-]\s*(\d+)/);
    return m ? [+m[1], +m[2]] : null;
}

// fb:  FBref played meetings [{ dateStr, home, away, score }]
// wf:  { teams: [{ id, name }, { id, name }], matches: [{ id, date, home, away, hg, ag, comp, t, rec }] }
// fbTeams: the two FBref team names [teamA, teamB]
// FBref's meetings found in worldfootball's list when its teams are named like this → { names, found, disagree }
function compare(fb, wf, names) {
    let found = 0,
        disagree = 0;
    for (const f of fb) {
        const s = parseScore(f.score);
        const w = wf.matches.find(
            m =>
                near(m.date, f.dateStr) &&
                ((names[m.home] === f.home && names[m.away] === f.away) || (names[m.home] === f.away && names[m.away] === f.home)),
        );
        if (!w) continue;
        if (s && names[w.home] === f.home && w.hg === s[0] && w.ag === s[1]) found++;
        else disagree++;
    }
    return { names, found, disagree };
}

// Meetings only worldfootball has, in FBref's form.
const olderMeetings = (fb, wf, names) =>
    wf.matches
        .filter(m => !fb.some(f => near(f.dateStr, m.date)))
        .map(m => ({
            dateStr: m.date,
            home: names[m.home],
            away: names[m.away],
            score: `${m.hg}–${m.ag}`,
            venue: '',
            comp: m.comp || '',
            source: 'wf',
        }));

// variants: every known name of teamA and of teamB (learned names included), for the name check
// accepted: { wfId: fbName } when you accepted this list by hand, used only when the check fails
// Returns { ok, byHand, reason, names: { wfId: fbName }, added: [...], overlap: { checked, found, disagree } }
//   ok: false with `names` set = the list is readable but fails the check, so it can be reviewed.
export function mergeHistory(fb, wf, fbTeams, { variants = fbTeams.map(t => [t]), accepted = null } = {}) {
    const out = { ok: false, byHand: false, reason: '', names: null, added: [], overlap: { checked: 0, found: 0, disagree: 0 } };
    if (!wf || !wf.teams || wf.teams.length !== 2 || !Array.isArray(wf.matches)) {
        out.reason = 'The saved worldfootball list is incomplete.';
        return out;
    }
    const [x, y] = wf.teams;
    const [A, B] = fbTeams;
    const first = wf.matches.reduce((d, m) => (!d || m.date < d ? m.date : d), null);
    const inRange = first ? fb.filter(m => m.dateStr >= first) : [];

    // Try both ways of pairing the teams; keep the one that explains more of FBref's meetings, else the more similar names.
    const straight = compare(inRange, wf, { [x.id]: A, [y.id]: B });
    const swapped = compare(inRange, wf, { [x.id]: B, [y.id]: A });
    const nameScore = (a, b) => Math.min(bestSimilarity(variants[0], a.name), bestSimilarity(variants[1], b.name));
    const [straightNames, swappedNames] = [nameScore(x, y), nameScore(y, x)];
    const best = (straight.found - swapped.found || straightNames - swappedNames) >= 0 ? straight : swapped;

    out.names = best.names;
    out.overlap = { checked: inRange.length, found: best.found, disagree: best.disagree };
    if (inRange.length && best.found / inRange.length < MIN_OVERLAP)
        out.reason = `Only ${best.found} of FBref's ${inRange.length} meetings since ${first} are in the worldfootball list.`;
    // Nothing to compare: rely on the team names.
    if (!inRange.length && Math.max(straightNames, swappedNames) < MIN_NAME)
        out.reason = `Team names don't match: worldfootball has ${x.name} and ${y.name}, FBref has ${A} and ${B}.`;

    if (out.reason) {
        // Failed the check: only your own decision, made for these two names, lets it through.
        const yours = accepted ? [accepted[x.id], accepted[y.id]] : [];
        if (!(yours.includes(A) && yours.includes(B))) return out;
        out.names = accepted;
        out.byHand = true;
    }
    out.added = olderMeetings(fb, wf, out.names);
    out.ok = true;
    return out;
}
