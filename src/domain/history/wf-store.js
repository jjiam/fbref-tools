// What we keep from worldfootball.net: day lists, head-to-head lists, and the trip in progress.
import { KEYS, readMap, write } from '../../infrastructure/storage/storage.js';
import { bestSimilarity } from '../../shared/team-match.js';

const KEEP_DAYS = 7; // day lists kept
const KEEP_HISTORIES = 300; // head-to-head lists kept (most recent)
const PENDING_TTL = 3 * 3600e3; // a trip to worldfootball is remembered for 3 hours
const NAME_MIN = 0.6;
const NAME_WEAK = 0.4; // enough for one team when the other matches clearly and the kick-off is the same
const NAME_CLEAR = 0.9;
const SAME_KICKOFF = 5 * 60e3;
const TIME_WINDOW = 3 * 3600e3; // kick-offs within 3 hours count as the same game

const wfPairKey = (a, b) => [a, b].sort().join('/');

// ── Day lists ──
export function saveDay(date, games) {
    if (!date || !games.length) return 0;
    const days = readMap(KEYS.wfDays);
    const byId = new Map(((days[date] && days[date].games) || []).map(g => [g.id, g]));
    games.forEach(g => byId.set(g.id, g)); // country pages add to the full list
    days[date] = { at: Date.now(), games: [...byId.values()] };
    Object.keys(days)
        .sort()
        .reverse()
        .slice(KEEP_DAYS)
        .forEach(d => delete days[d]);
    write(KEYS.wfDays, days);
    return days[date].games.length;
}

const savedDays = () => readMap(KEYS.wfDays);

// ── Learned team names ("Braga" = "S.C. Braga"), saved when you pick a game by hand ──
const aliasKey = n =>
    String(n || '')
        .trim()
        .toLowerCase();
const teamAliases = () => readMap(KEYS.teamAliases);

// The names plus any learned worldfootball names for them.
export function withAliases(names) {
    const map = teamAliases();
    const out = names.filter(Boolean);
    names.forEach(n => (map[aliasKey(n)] || []).forEach(a => out.includes(a) || out.push(a)));
    return out;
}

export function learnAlias(fbrefName, wfNames) {
    if (!fbrefName) return;
    const map = teamAliases();
    const k = aliasKey(fbrefName);
    const list = new Set(map[k] || []);
    wfNames.filter(Boolean).forEach(n => list.add(n));
    map[k] = [...list];
    write(KEYS.teamAliases, map);
}

// How well a worldfootball game's teams match an FBref fixture's, either way round.
// → { home, away, swapped }: the scores for FBref's home and away team.
function sideScores(fx, g) {
    const homeNames = withAliases(fx.homeNames),
        awayNames = withAliases(fx.awayNames);
    const s = (names, wfNames) => Math.max(...wfNames.filter(Boolean).map(n => bestSimilarity(names, n)));
    const straight = { home: s(homeNames, [g.h, g.hs]), away: s(awayNames, [g.a, g.as]), swapped: false };
    const swapped = { home: s(homeNames, [g.a, g.as]), away: s(awayNames, [g.h, g.hs]), swapped: true };
    const rank = x => Math.min(x.home, x.away) + Math.max(x.home, x.away) / 100;
    return rank(swapped) > rank(straight) ? swapped : straight;
}

// The worldfootball game for an FBref fixture: { date, utc, homeNames, awayNames } → game or null.
//   • Both teams match (≥ 0.6), kick-off within 3 hours (or the same day ±1 when a time is missing), or
//   • the kick-off is the same to the minute, one team matches clearly (≥ 0.9) and the other loosely (≥ 0.4).
export function findGame(fx, games = null) {
    const list = games || Object.values(savedDays()).flatMap(d => d.games || []);
    let top = null;
    for (const g of list) {
        let gap;
        if (fx.utc && g.t && g.tk) {
            gap = Math.abs(fx.utc - g.t);
            if (gap > TIME_WINDOW) continue;
        } else if (fx.date && g.t) {
            gap = Math.abs(Date.parse(fx.date + 'T12:00:00Z') - g.t);
            if (gap > 36 * 3600e3) continue;
        } else continue;
        const sc = sideScores(fx, g);
        const lo = Math.min(sc.home, sc.away),
            hi = Math.max(sc.home, sc.away);
        const sameKickoff = fx.utc && g.tk && gap <= SAME_KICKOFF;
        if (!(lo >= NAME_MIN || (sameKickoff && hi >= NAME_CLEAR && lo >= NAME_WEAK))) continue;
        const score = lo + hi / 100;
        if (!top || score > top.score || (score === top.score && gap < top.gap)) top = { score, gap, g };
    }
    return top ? top.g : null;
}

// Games to offer when no game matched: same kick-off (±15 minutes) or, without a time,
// games where at least one team matches. Best first, at most 8.
export function candidateGames(fx, games) {
    const scored = games.map(g => ({ g, sc: sideScores(fx, g) }));
    let pick;
    if (fx.utc) pick = scored.filter(x => x.g.t && Math.abs(x.g.t - fx.utc) <= 15 * 60e3);
    if (!pick || !pick.length) pick = scored.filter(x => Math.max(x.sc.home, x.sc.away) >= 0.5);
    return pick
        .sort(
            (a, b) =>
                Math.max(b.sc.home, b.sc.away) +
                Math.min(b.sc.home, b.sc.away) -
                Math.max(a.sc.home, a.sc.away) -
                Math.min(a.sc.home, a.sc.away),
        )
        .slice(0, 8)
        .map(x => ({ ...x.g, swapped: x.sc.swapped }));
}

// ── Trip in progress (FBref → worldfootball → back) ──
export function setPending(p) {
    write(KEYS.wfPending, { ...p, at: Date.now() });
}
export function getPending() {
    const p = readMap(KEYS.wfPending);
    return p.at && Date.now() - p.at < PENDING_TTL ? p : null;
}
export function clearPending() {
    write(KEYS.wfPending, {});
}

// ── Head-to-head lists ──
// rec: { teams: [{id,name},{id,name}], matches, url, matchId }; fbrefPair links it to an FBref page.
export function saveHistory(rec, fbrefPair = null) {
    if (!rec.teams) return null;
    const key = wfPairKey(rec.teams[0].id, rec.teams[1].id);
    const all = readMap(KEYS.wfHistory);
    const old = all[key] || {};
    const pairs = new Set(old.fbrefPairs || []);
    if (fbrefPair) pairs.add(fbrefPair);
    all[key] = { teams: rec.teams, matches: rec.matches, url: rec.url, at: Date.now(), fbrefPairs: [...pairs] };
    if (old.accepted) all[key].accepted = old.accepted; // a refresh keeps your decision
    Object.entries(all)
        .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
        .slice(KEEP_HISTORIES)
        .forEach(([k]) => delete all[k]);
    write(KEYS.wfHistory, all);
    return key;
}

export function linkHistory(wfKey, fbrefPair) {
    const all = readMap(KEYS.wfHistory);
    const rec = all[wfKey];
    if (!rec || (rec.fbrefPairs || []).includes(fbrefPair)) return;
    rec.fbrefPairs = [...(rec.fbrefPairs || []), fbrefPair];
    write(KEYS.wfHistory, all);
}

// Your decision on a list that failed the check, for one FBref page. names: { wfId: FBref name }, or null to take it back.
export function acceptHistory(wfKey, fbrefPair, names) {
    const all = readMap(KEYS.wfHistory);
    const rec = all[wfKey];
    if (!rec) return;
    rec.accepted = { ...(rec.accepted || {}) };
    if (names) rec.accepted[fbrefPair] = names;
    else delete rec.accepted[fbrefPair];
    rec.fbrefPairs = [...new Set([...(rec.fbrefPairs || []), fbrefPair])];
    write(KEYS.wfHistory, all);
}

// Rejected: the saved list is thrown away. Visiting its worldfootball page saves it again.
export function discardHistory(wfKey) {
    const all = readMap(KEYS.wfHistory);
    if (!all[wfKey]) return;
    delete all[wfKey];
    write(KEYS.wfHistory, all);
}

// The saved list for an FBref head-to-head page: one linked to it, else one whose team names match.
export function historyFor(fbrefPair, [teamA, teamB]) {
    const all = readMap(KEYS.wfHistory);
    for (const [key, rec] of Object.entries(all)) {
        if ((rec.fbrefPairs || []).includes(fbrefPair)) return { key, rec, linked: true };
    }
    let top = null;
    const A = withAliases([teamA]),
        B = withAliases([teamB]);
    for (const [key, rec] of Object.entries(all)) {
        if (!rec.teams) continue;
        const [x, y] = rec.teams;
        const score = Math.max(
            Math.min(bestSimilarity(A, x.name), bestSimilarity(B, y.name)),
            Math.min(bestSimilarity(A, y.name), bestSimilarity(B, x.name)),
        );
        if (score >= NAME_MIN && (!top || score > top.score)) top = { key, rec, linked: false, score };
    }
    return top;
}

export function wfSettings() {
    return { include: true, ...readMap(KEYS.wfSettings) };
}
export function saveWfSettings(patch) {
    write(KEYS.wfSettings, { ...wfSettings(), ...patch });
}
