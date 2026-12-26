// Kick-off times: FBref gives the UTC moment (data-venue-epoch) and the local time at the venue
// (data-venue-time). The difference is the venue's UTC offset on that day.

// Offset in minutes (local − UTC), rounded to 15 minutes; null if it can't be worked out.
export function utcOffsetMinutes(utcMs, localHHMM) {
    const m = String(localHHMM || '').match(/^(\d{1,2}):(\d{2})/);
    if (!utcMs || !m) return null;
    const d = new Date(utcMs);
    let diff = +m[1] * 60 + +m[2] - (d.getUTCHours() * 60 + d.getUTCMinutes());
    if (diff > 14 * 60) diff -= 1440; // local time is on the previous day
    if (diff < -12 * 60) diff += 1440; // local time is on the next day
    return Math.round(diff / 15) * 15;
}

// "UTC+1", "UTC−3:30", "UTC±0"
export function formatOffset(min) {
    if (min === null || min === undefined) return '';
    if (min === 0) return 'UTC±0';
    const a = Math.abs(min);
    return `UTC${min > 0 ? '+' : '−'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`;
}

// In the visitor's own time and way of writing: "20:00", "25 Dec" and "12/25/26, 8:00 PM"
export const localClock = ms => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const localDay = ms => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });
export const localStamp = ms => new Date(ms).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });

// "19:00 UTC"
export const utcClock = ms => new Date(ms).toISOString().slice(11, 16) + ' UTC';

// "2026-12-15 19:45 UTC"
export const utcStamp = ms => `${new Date(ms).toISOString().slice(0, 10)} ${utcClock(ms)}`;
