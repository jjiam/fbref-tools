// Is this the same match? The one rule for pairing an FBref fixture with another site's list of games (odds feeds,
// worldfootball.net, xGaura), whose team names differ. Pure: known names go in, the game comes out.
//
//   fixture     { utc, date, home, away, women }   utc: kick-off (ms) or null; date: "YYYY-MM-DD"
//   candidate   { utc, near, home, away, women }   utc: kick-off or null; near: roughly when (ms), if only that is known
//   home, away  every known name of the team; women: true, false, or undefined when not known
//
// A candidate is the same match when it is near enough in time and
//   both teams     match (≥ 0.6), or
//   the kick-off   is the same (±5 min), one team matches clearly (≥ 0.9) and the other loosely (≥ 0.4 or one word), or
//   one team       (only with `oneTeam`) matches clearly, and in no other game then: a team plays once at a time ("Red
//                  Star" = "Crvena Zvezda"). At the same kick-off; or at any, with `anyTime`: a team plays once a day.
//                  For xG, and for odds within the game's own league. Not for past meetings, nor across leagues:
//                  "Barcelona" is also a club in Ecuador.
// A women's game is never a men's game.
import { bestSimilarity, norm } from './team-match.js';
import { HOUR, MINUTE } from './time.js';

export const BOTH_TEAMS = 0.6;
const CLEAR = 0.9;
const LOOSE = 0.4;
export const SAME_KICKOFF = 5 * MINUTE;
const SAME_GAME = 3 * HOUR; // kick-offs this close can be one game (a late change, a wrong hour)
const SAME_DAY = 36 * HOUR; // around noon of the fixture's date, when a kick-off is missing

const words = name => norm(name).filter(w => w.length >= 3);
const shareWord = (names, others) => {
    const known = new Set(others.flatMap(words));
    return names.some(n => words(n).some(w => known.has(w)));
};
const nameScore = (names, others) => Math.max(0, ...others.filter(Boolean).map(o => bestSimilarity(names, o)));

// How well two teams match two others, home with home or the other way round (`swapped`), whichever fits better.
// → { swapped, home, away: the two scores, lo, hi: the lower and the higher one }
export function pairTeams(a, b) {
    const score = swapped => {
        const home = nameScore(a.home, swapped ? b.away : b.home);
        const away = nameScore(a.away, swapped ? b.home : b.away);
        return { swapped, home, away, lo: Math.min(home, away), hi: Math.max(home, away) };
    };
    const [straight, swapped] = [score(false), score(true)];
    const rank = s => s.lo + s.hi / 100;
    return rank(swapped) > rank(straight) ? swapped : straight;
}

// Time between fixture and candidate (ms), or null when they are too far apart to be one game.
function timeGap(fixture, candidate, anyTime) {
    let gap = null;
    let limit = SAME_DAY;
    const at = candidate.utc || candidate.near;
    if (fixture.utc && candidate.utc) {
        gap = Math.abs(fixture.utc - candidate.utc);
        limit = SAME_GAME;
    } else if (fixture.date && at) gap = Math.abs(Date.parse(`${fixture.date}T12:00:00Z`) - at);
    if (anyTime) return gap ?? 0;
    return gap !== null && gap <= limit ? gap : null;
}

const otherSex = (a, b) => typeof a.women === 'boolean' && typeof b.women === 'boolean' && a.women !== b.women;

// The same match among the candidates → { candidate, swapped } or null.
//   oneTeam   see above
//   anyTime   the candidates are already the right day's games of one competition: don't compare times
export function findSameMatch(fixture, candidates, { oneTeam = false, anyTime = false } = {}) {
    let best = null;
    const clear = []; // one team matches clearly, at the time asked for
    for (const candidate of candidates) {
        const gap = timeGap(fixture, candidate, anyTime);
        if (gap === null || otherSex(fixture, candidate)) continue;
        const sameKickoff = !!fixture.utc && !!candidate.utc && Math.abs(fixture.utc - candidate.utc) <= SAME_KICKOFF;
        const teams = pairTeams(fixture, candidate);
        const { lo, hi, swapped } = teams;
        if ((sameKickoff || anyTime) && hi >= CLEAR) clear.push({ candidate, swapped });
        const weaker = teams.home <= teams.away ? 'home' : 'away';
        const loosely = lo >= LOOSE || shareWord(fixture[weaker], candidate[swapped ? otherSide(weaker) : weaker]);
        if (!(lo >= BOTH_TEAMS || (sameKickoff && hi >= CLEAR && loosely))) continue;
        const score = lo + hi / 100;
        if (!best || score > best.score || (score === best.score && gap < best.gap)) best = { score, gap, candidate, swapped };
    }
    if (best) return { candidate: best.candidate, swapped: best.swapped };
    return oneTeam && clear.length === 1 ? clear[0] : null;
}
const otherSide = side => (side === 'home' ? 'away' : 'home');
