// Everything that reads xGaura.com: a day's predictions list (each game's model xG for both teams).
// xGaura's days run on its own time zone (West Africa Time, UTC+1).
import { clean } from '../../infrastructure/dom/index.js';
import { DAY, HOUR } from '../../shared/index.js';

export const XG_ORIGIN = 'https://www.xgaura.com';
const WAT = HOUR; // UTC+1

const ymd = ms => new Date(ms).toISOString().slice(0, 10);
const addDays = (date, n) => ymd(Date.parse(date + 'T12:00:00Z') + n * DAY);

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
 * @typedef {{ label: string, prob: number|null, odds: number|null, ev: string, verdict: string }} XgPick
 * @typedef {{ id: string, path: string, h: string, a: string, xh: number, xa: number, t: number|null,
 *   p: number[], o25: number|null, btts: number|null, pick: XgPick|null, league: string, country: string,
 *   status: string, score: number[]|null, note: string }} XgGame
 */

const num = s => {
    const n = parseFloat(String(s || '').replace(/[^\d.+-]/g, ''));
    return isNaN(n) ? null : n;
};

// The address of the games xGaura leaves out until "Show all N matches" is clicked, or null when the list is whole.
// Only an address on xGaura itself is accepted.
function restOf(doc) {
    const more = doc.querySelector('.more-wrap[data-src]');
    const src = more ? more.getAttribute('data-src') : '';
    return /^\/(?!\/)/.test(src) ? XG_ORIGIN + src : null;
}

// A day's list → { date (from the page title, or null), games: XgGame[], next (address of the rest, or null) }. Rows without both xG values are skipped.
//   t        kick-off (ms) for upcoming games; finished and live rows show no time
//   p        model probabilities 1 · X · 2 (%); o25, btts (%)
//   pick     { label "Under 3.5", prob 68, odds 1.62, ev "+10%", verdict "Model pick" | "Correct ✓" | "Wrong ✗" }
//   status   "" (to come), "FT", "63'", "Postponed"…; score [home, away] once there is one; note e.g. "Pens 3–4"
export function readDay(doc) {
    /** @type {Map<string, XgGame>} */
    const games = new Map();
    doc.querySelectorAll('a.fm-fx[data-id]').forEach(a => {
        const q = sel => a.querySelector(sel);
        const all = sel => [...a.querySelectorAll(sel)].map(b => clean(b.textContent));
        const names = all('.fm-fx-m .fm-fx-r b');
        const xg = all('.xgr-xg b').map(parseFloat);
        if (names.length < 2 || xg.length < 2 || xg.some(isNaN)) return;
        const ts = q('time[data-ts]');
        const sec = ts ? Number(ts.getAttribute('data-ts')) : NaN;
        const id = a.getAttribute('data-id');
        const sc = all('.fm-fx-m .fm-fx-r em.sc').map(num);
        const gl = all('.xgr-gl b').map(num);
        const pk = q('.xgr-pk');
        const section = a.closest('section');
        const lg = section && section.querySelector('h3 span');
        games.set(id, {
            id,
            path: a.getAttribute('href') || '',
            h: names[0],
            a: names[1],
            xh: xg[0],
            xa: xg[1],
            t: sec > 0 ? sec * 1000 : null,
            p: all('.xgr-1x2 b').map(num),
            o25: gl[0] ?? null,
            btts: gl[1] ?? null,
            pick: pk
                ? {
                      label: clean((pk.querySelector('b') || {}).textContent),
                      prob: num((pk.querySelector('em') || {}).textContent),
                      odds: num((pk.querySelector('u') || {}).textContent),
                      ev: clean((pk.querySelector('i') || {}).textContent).replace(/^EV\s*/, ''),
                      verdict: clean((pk.querySelector('small') || {}).textContent),
                  }
                : null,
            league: lg ? clean((lg.querySelector('a, b') || {}).textContent) : '',
            country: lg ? clean((lg.querySelector('small') || {}).textContent) : '',
            status: ts ? '' : clean((q('.fm-fx-t') || {}).textContent),
            score: sc.length === 2 && sc.every(n => n !== null) ? sc : null,
            note: clean((q('.fm-fx-m .xt') || {}).textContent),
        });
    });
    return { date: titleDate(doc.title), games: [...games.values()], next: restOf(doc) };
}
