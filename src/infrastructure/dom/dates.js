// Calendar helpers (local dates as YYYY-MM-DD strings).

export const MONTHS = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
];

const pad = n => String(n).padStart(2, '0');
export const isoFromParts = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

export function todayISO() {
    const d = new Date();
    return isoFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function addDays(iso, n) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

const DAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-12-15" → "Tue 15 Dec 2026"
export function longDate(iso) {
    const d = new Date(iso + 'T12:00:00Z');
    return `${DAY_ABBR[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// "2026-12-15" → "Tue, Dec 15, 2026", the way the visitor's language writes it; other text stays as it is
export function localDate(iso) {
    const d = new Date(iso + 'T12:00:00Z');
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// "2026-12-14" → "14.12.2026" (worldfootball's style)
export const dottedDate = iso => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
