// What recent form keeps: both teams' links from the day's matches, teams' results, and when FBref was last asked.
// How long results stay fresh, and when to ask again, is decided in form.js.
import { read, write } from '../../infrastructure/storage/index.js';
import { DAY } from '../../shared/index.js';

const LINKS_TTL = 7 * DAY; // saved links are dropped after 7 days
const KEEP_TEAMS = 200;

/** @typedef {{ id: string, name: string, path: string }} TeamLink */

// ── Links saved from the day's matches ──

/** @param {string} key  @param {{ home: TeamLink, away: TeamLink, utc: number|null, compId?: string|null, date?: string|null, matchId?: string|null }} rec */
export function saveLinks(key, rec) {
    if (!key || !rec.home || !rec.away) return;
    const all = read('teamLinks');
    const now = Date.now();
    for (const [k, r] of Object.entries(all)) if (!r || now - (r.at || 0) > LINKS_TTL) delete all[k];
    all[key] = { ...rec, at: now };
    write('teamLinks', all);
}

export function linksFor(key) {
    const r = key ? read('teamLinks')[key] : null;
    return r && r.home && r.away && Date.now() - (r.at || 0) <= LINKS_TTL ? r : null;
}

// ── Teams' results ──
export const keptTeam = id => read('teamForm')[id] || null;

export function keepTeam(id, rec) {
    const all = read('teamForm');
    all[id] = rec;
    Object.entries(all)
        .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
        .slice(KEEP_TEAMS)
        .forEach(([k]) => delete all[k]);
    write('teamForm', all);
}

// ── Requests to FBref, of all tabs ──
const requests = () => read('fbrefRequests');
export const lastRequest = () => Number(requests().lastAt) || 0;
export const pausedUntil = () => Math.max(0, Number(requests().pausedUntil) || 0);
export const noteRequest = () => write('fbrefRequests', { ...requests(), lastAt: Date.now() });
export const pauseUntil = time => write('fbrefRequests', { ...requests(), pausedUntil: time });
