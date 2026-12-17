// Everything that reads xGaura.com: a day's predictions list (each game's model xG for both teams).
// xGaura's days run on its own time zone (West Africa Time, UTC+1).
import { clean } from '../core/dom.js';

export const XG_ORIGIN = 'https://www.xgaura.com';
const WAT = 3600e3; // UTC+1

const ymd = ms => new Date(ms).toISOString().slice(0, 10);
const addDays = (date, n) => ymd(Date.parse(date + 'T12:00:00Z') + n * 864e5);

// The xGaura day a kick-off falls on.
export const xgDateOf = utc => ymd(utc + WAT);

// The list for a date: the named pages around today (xGaura's today), else /predictions/<date>.
// ?all=1 lists every game (dated pages show the top 100 otherwise).
export function dayUrl(date, now = Date.now()) {
    const today = xgDateOf(now);
    const named = { [addDays(today, -1)]: 'yesterday', [today]: 'today', [addDays(today, 1)]: 'tomorrow' }[date];
    return `${XG_ORIGIN}/${named ? `${named}-predictions` : `predictions/${date}`}?all=1`;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// "Today's Football Predictions (17 Dec 2026) – …" / "… – Tuesday 15 December 2026 | xGaura" → "2026-12-17".
export function titleDate(title) {
    const m = String(title || '').match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})\b/);
    const mi = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
    return mi < 0 ? null : `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * @typedef {{ id: string, path: string, h: string, a: string, xh: number, xa: number, t: number|null }} XgGame
 */

// A day's list → { date (from the page title, or null), games: XgGame[] }. Rows without both xG values are skipped.
// t = kick-off (ms) for upcoming games; finished and live rows show no time.
export function readDay(doc) {
    /** @type {Map<string, XgGame>} */
    const games = new Map();
    doc.querySelectorAll('a.fm-fx[data-id]').forEach(a => {
        const names = [...a.querySelectorAll('.fm-fx-m .fm-fx-r b')].map(b => clean(b.textContent));
        const xg = [...a.querySelectorAll('.xgr-xg b')].map(b => parseFloat(b.textContent));
        if (names.length < 2 || xg.length < 2 || xg.some(isNaN)) return;
        const ts = a.querySelector('time[data-ts]');
        const sec = ts ? Number(ts.getAttribute('data-ts')) : NaN;
        const id = a.getAttribute('data-id');
        games.set(id, {
            id,
            path: a.getAttribute('href') || '',
            h: names[0],
            a: names[1],
            xh: xg[0],
            xa: xg[1],
            t: sec > 0 ? sec * 1000 : null,
        });
    });
    return { date: titleDate(doc.title), games: [...games.values()] };
}
