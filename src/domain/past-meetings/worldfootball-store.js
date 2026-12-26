// What we keep from worldfootball.net: day lists, head-to-head lists, and the detour to worldfootball.
import { read, write } from '../../infrastructure/storage/index.js';
import { ascending, withAliases, pairTeams, findSameMatch, BOTH_TEAMS, HOUR, MINUTE } from '../../shared/index.js';

const KEEP_HISTORIES = 300; // head-to-head lists kept (most recent)
const DETOUR_TTL = 3 * HOUR; // a detour to worldfootball is remembered for 3 hours

const wfPairKey = (a, b) => [a, b].sort(ascending).join('/');

// ── Day lists ──
export function saveDay(date, games) {
    if (!date || !games.length) return 0;
    const days = read('worldfootballDays');
    const byId = new Map(((days[date] && days[date].games) || []).map(g => [g.id, g]));
    games.forEach(g => byId.set(g.id, g)); // country pages add to the full list
    days[date] = { at: Date.now(), games: [...byId.values()] };
    write('worldfootballDays', days);
    return days[date].games.length;
}

const savedDays = () => read('worldfootballDays');

// ── Finding a game ──
const fixtureOf = fx => ({ utc: fx.utc, date: fx.date, women: fx.women, home: withAliases(fx.homeNames), away: withAliases(fx.awayNames) });
const candidateOf = g => ({
    utc: g.tk ? g.t : null,
    near: g.t,
    home: [g.h, g.hs],
    away: [g.a, g.as],
    women: g.g ? g.g === 'female' : undefined,
    game: g,
});

// The worldfootball game for an FBref fixture: { date, utc, homeNames, awayNames, women } → game or null.
export function findGame(fx, games = null) {
    const list = games || Object.values(savedDays()).flatMap(d => d.games || []);
    const hit = findSameMatch(fixtureOf(fx), list.map(candidateOf));
    return hit ? hit.candidate.game : null;
}

// What worldfootball calls the two teams (long and short name), in FBref's home/away order.
function namesInFBrefOrder(g, swapped) {
    const { home, away } = candidateOf(g);
    return swapped ? { home: away, away: home } : { home, away };
}

// Games to offer when no game matched: same kick-off (±15 minutes) or, without a time,
// games where at least one team matches. Best first, at most 8. Each with `names`: { home, away } as above.
export function candidateGames(fx, games) {
    const fixture = fixtureOf(fx);
    const scored = games.map(g => ({ g, sc: pairTeams(fixture, candidateOf(g)) }));
    let pick;
    if (fx.utc) pick = scored.filter(x => x.g.t && Math.abs(x.g.t - fx.utc) <= 15 * MINUTE);
    if (!pick || !pick.length) pick = scored.filter(x => x.sc.hi >= 0.5);
    return pick
        .sort((a, b) => b.sc.hi + b.sc.lo - a.sc.hi - a.sc.lo)
        .slice(0, 8)
        .map(({ g, sc }) => ({ ...g, names: namesInFBrefOrder(g, sc.swapped) }));
}

// ── The detour to worldfootball (FBref → worldfootball → back) ──
// What to remember on the way: { fbrefUrl: the page to return to, teams, homeNames, awayNames, date, utc, wfMatchId, … }
export function saveWorldfootballDetour(p) {
    write('worldfootballDetour', { ...p, at: Date.now() });
}
export function currentWorldfootballDetour() {
    const p = read('worldfootballDetour');
    return p && Date.now() - p.at < DETOUR_TTL ? p : null;
}
export function endWorldfootballDetour() {
    write('worldfootballDetour', null);
}

// ── Head-to-head lists ──
// rec: { teams: [{id,name},{id,name}], matches, url, matchId }; fbrefPair links it to an FBref page.
export function saveHistory(rec, fbrefPair = null) {
    if (!rec.teams) return null;
    const key = wfPairKey(rec.teams[0].id, rec.teams[1].id);
    const all = read('worldfootballLists');
    const old = all[key] || {};
    const pairs = new Set(old.fbrefPairs || []);
    if (fbrefPair) pairs.add(fbrefPair);
    all[key] = { teams: rec.teams, matches: rec.matches, url: rec.url, at: Date.now(), fbrefPairs: [...pairs] };
    if (old.accepted) all[key].accepted = old.accepted; // a refresh keeps your decision
    Object.entries(all)
        .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
        .slice(KEEP_HISTORIES)
        .forEach(([k]) => delete all[k]);
    write('worldfootballLists', all);
    return key;
}

export function linkHistory(wfKey, fbrefPair) {
    const all = read('worldfootballLists');
    const rec = all[wfKey];
    if (!rec || (rec.fbrefPairs || []).includes(fbrefPair)) return;
    rec.fbrefPairs = [...(rec.fbrefPairs || []), fbrefPair];
    write('worldfootballLists', all);
}

// Your decision on a list that failed the check, for one FBref page. names: { wfId: FBref name }, or null to take it back.
export function acceptHistory(wfKey, fbrefPair, names) {
    const all = read('worldfootballLists');
    const rec = all[wfKey];
    if (!rec) return;
    rec.accepted = { ...(rec.accepted || {}) };
    if (names) rec.accepted[fbrefPair] = names;
    else delete rec.accepted[fbrefPair];
    rec.fbrefPairs = [...new Set([...(rec.fbrefPairs || []), fbrefPair])];
    write('worldfootballLists', all);
}

// Rejected: the saved list is thrown away. Visiting its worldfootball page saves it again.
export function discardHistory(wfKey) {
    const all = read('worldfootballLists');
    if (!all[wfKey]) return;
    delete all[wfKey];
    write('worldfootballLists', all);
}

// The saved list for an FBref head-to-head page: one linked to it, else one whose team names match.
export function historyFor(fbrefPair, [teamA, teamB]) {
    const all = read('worldfootballLists');
    for (const [key, rec] of Object.entries(all)) {
        if ((rec.fbrefPairs || []).includes(fbrefPair)) return { key, rec, linked: true };
    }
    let top = null;
    const teams = { home: withAliases([teamA]), away: withAliases([teamB]) };
    for (const [key, rec] of Object.entries(all)) {
        if (!rec.teams) continue;
        const [x, y] = rec.teams;
        const score = pairTeams(teams, { home: [x.name], away: [y.name] }).lo;
        if (score >= BOTH_TEAMS && (!top || score > top.score)) top = { key, rec, linked: false, score };
    }
    return top;
}

export const worldfootballSettings = () => read('worldfootballSettings');
export function saveWorldfootballSettings(patch) {
    write('worldfootballSettings', { ...worldfootballSettings(), ...patch });
}
