// The Day Numbers analysis: which past meetings a day number (DD) points to, and what they say about the two teams.
// Pure: past meetings in (domain/past-meetings), results out. Nothing here knows about the page or the panel.
import { digitSum, reduceToRoot, daysWithRoot, powerLabel } from './numbers.js';

// ── The three functions ──

// Exact numbers: meetings on that day of the month, in any month (17 → the 17th only).
export const exactNumbers = (meetings, dd) => meetings.filter(m => m.day === dd);

// Family numbers: meetings on a day with the same fully reduced digit sum (17 → 1+7 = 8 → the 8th, 17th and 26th).
export function familyNumbers(meetings, dd) {
    const root = rootOf(dd);
    return meetings.filter(m => rootOf(m.day) === root);
}

// Power numbers: meetings on that day of this month, in any year. month: 0–11.
export const powerNumbers = (meetings, dd, month) => meetings.filter(m => m.day === dd && m.month === month);

// ── About a day number ──
const rootOf = day => reduceToRoot(digitSum(day));

// → { dd, sum, root, family: the days 1–31 in its family }
export function dayNumber(dd) {
    const root = rootOf(dd);
    return { dd, sum: digitSum(dd), root, family: daysWithRoot(root) };
}

// What was typed → { dd } or { error: 'not a number' | 'out of range' }.
export function readDay(text) {
    if (!/^\d{1,2}$/.test(text)) return { error: 'not a number' };
    const dd = Number.parseInt(text, 10);
    return dd < 1 || dd > 31 ? { error: 'out of range' } : { dd };
}

// What is saved for ⚡ when a page has power numbers; null when it has none.
export function powerDate(meetings, dd, month) {
    const hits = powerNumbers(meetings, dd, month);
    return { label: powerLabel(month, dd), hits, record: hits.length ? { count: hits.length, dates: hits.map(m => m.dateStr) } : null };
}

// ── What the meetings say ──

// One team's results, oldest first: { count, wins, draws, losses }, each a list of { date, opp, score }.
export function teamRecord(meetings, team) {
    const rec = { count: 0, wins: [], draws: [], losses: [] };
    for (const m of meetings) {
        if (m.home !== team && m.away !== team) continue;
        rec.count++;
        const list = m.winner === team ? rec.wins : m.winner === 'Draw' ? rec.draws : rec.losses;
        list.push({ date: m.dateStr, opp: m.home === team ? m.away : m.home, score: m.score });
    }
    for (const list of [rec.wins, rec.draws, rec.losses]) list.sort((a, b) => a.date.localeCompare(b.date));
    return rec;
}

// How a team did in these meetings: 'edge' (win rate more than 10 points above loss rate), 'struggles' (the other way
// round) or 'mixed', with the rate it rests on (%). null without meetings.
const MARGIN = 10;
export function verdict(rec) {
    if (!rec.count) return null;
    const win = (rec.wins.length / rec.count) * 100;
    const loss = (rec.losses.length / rec.count) * 100;
    if (win > loss + MARGIN) return { kind: 'edge', rate: win };
    if (loss > win + MARGIN) return { kind: 'struggles', rate: loss };
    return { kind: 'mixed', rate: null };
}

// The whole analysis of one day number. mode: 'exact' or 'family'.
// → { mode, day (dayNumber), meetings (oldest first), records: [team A's, team B's], verdict (team A's) }
export function analyze(meetings, teams, dd, mode) {
    const found = mode === 'exact' ? exactNumbers(meetings, dd) : familyNumbers(meetings, dd);
    const records = teams.map(t => teamRecord(found, t));
    return { mode, day: dayNumber(dd), meetings: [...found].sort((a, b) => a.time - b.time), records, verdict: verdict(records[0]) };
}

// Spatial Domination: who won the meetings picked in FBref's table → { count, wins: [first team, second team], draws }.
export function spatial(meetings, teams) {
    const wonBy = winner => meetings.filter(m => m.winner === winner).length;
    return { count: meetings.length, wins: teams.map(wonBy), draws: wonBy('Draw') };
}
