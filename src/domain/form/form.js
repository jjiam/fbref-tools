// Recent form (R17). The day's matches page saves both teams' links when a Head-to-Head link is opened;
// the head-to-head page then reads the two team pages from FBref and keeps each team's results
// until that team plays again.
import { read, write } from '../../infrastructure/storage/index.js';
import { inTurn, sleep } from '../../infrastructure/http/index.js';
import { DAY, HOUR } from '../../shared/index.js';
import { isChallenge, keyFromHref, readTeamGames } from '../../adapters/fbref/index.js';

export const FORM_GAMES = 5; // results shown per team

const LINKS_TTL = 7 * DAY; // saved links are dropped after 7 days
const AFTER_KICKOFF = 3 * HOUR; // a result is expected 3 hours after kick-off
const RECHECK = 6 * HOUR; // next result late, or no next game listed: look again after 6 hours
const GAP = 3000; // at least 3 s between our requests to FBref (FBref allows 10 a minute, your own pages included)
const TIMEOUT = 20000; // no answer to a request by then: given up
const PAUSE = HOUR; // after FBref refuses a request, ask nothing for an hour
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

// ── Kept results ──

// Fresh until the team's next game has been played (+3 h); if that game is already past
// (result not posted yet) or none is listed, for 6 hours after reading.
export function isFresh(rec, now = Date.now()) {
    if (!rec || !rec.at) return false;
    const done = rec.next ? rec.next + AFTER_KICKOFF : 0;
    if (done > rec.at) return now < done; // the next game was still to come when the page was read
    return now - rec.at < RECHECK;
}

const keptTeam = id => read('teamForm')[id] || null;

function keepTeam(id, rec) {
    const all = read('teamForm');
    all[id] = rec;
    Object.entries(all)
        .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
        .slice(KEEP_TEAMS)
        .forEach(([k]) => delete all[k]);
    write('teamForm', all);
}

// ── Requests to FBref ──

export class FormError extends Error {
    /** @param {'paused'|'refused'|'failed'} kind */
    constructor(kind, message) {
        super(message);
        this.kind = kind;
    }
}

const state = () => read('fbrefRequests');
export const pausedUntil = () => Math.max(0, Number(state().pausedUntil) || 0);

// One request at a time, at least GAP apart, in this tab and across tabs. Everything is decided when the turn comes:
// how long to wait since the last request of any tab, whether FBref refused one meanwhile, and whether another tab
// has already fetched the same thing (`ready()` returns it, else null).
let chain = Promise.resolve();
function queued(ready, fn) {
    const turn = async () => {
        const wait = ready() ? 0 : (Number(state().lastAt) || 0) + GAP - Date.now();
        if (wait > 0) await sleep(Math.min(wait, GAP));
        const got = ready();
        if (got) return got;
        if (pausedUntil() > Date.now()) throw new FormError('paused', 'FBref asked us to slow down; trying again later.');
        write('fbrefRequests', { ...state(), lastAt: Date.now() });
        return fn();
    };
    const run = chain.then(() => inTurn('fbref-tools:team-pages', turn));
    chain = run.catch(() => {});
    return run;
}

// → { status, ok, html }. No answer in time counts as failed: other tabs are waiting for their turn.
async function fetchPage(path) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT);
    try {
        const res = await fetch(path, { credentials: 'same-origin', signal: stop.signal });
        return { status: res.status, ok: res.ok, html: await res.text() };
    } catch (err) {
        throw new FormError('failed', 'Could not reach FBref.');
    } finally {
        clearTimeout(timer);
    }
}

async function readTeamPage(path) {
    const { html, ...res } = await fetchPage(path);
    if (res.status === 403 || res.status === 429 || res.status === 503 || isChallenge(html)) {
        write('fbrefRequests', { ...state(), pausedUntil: Date.now() + PAUSE });
        throw new FormError('refused', 'FBref refused the request (too many requests or a browser check). Paused for an hour.');
    }
    if (!res.ok) throw new FormError('failed', `FBref answered ${res.status}.`);
    const results = readTeamGames(new DOMParser().parseFromString(html, 'text/html'));
    if (!results) throw new FormError('failed', 'No Scores & Fixtures table on the team page.');
    return results;
}

// A team's results: kept ones while fresh, else read from its FBref page.
// → { rec: { at, path, games, next }, kept: boolean, stale?: FormError }
//   With an error but older results kept, those are returned with `stale` set.
/** @param {TeamLink} team */
export async function formOf(team) {
    const kept = keptTeam(team.id);
    const ready = () => {
        const rec = keptTeam(team.id);
        return isFresh(rec) ? { rec, kept: true } : null;
    };
    const have = ready();
    if (have) return have;
    try {
        return await queued(ready, async () => {
            const results = await readTeamPage(team.path);
            const rec = { at: Date.now(), path: team.path, ...results };
            keepTeam(team.id, rec);
            return { rec, kept: false };
        });
    } catch (err) {
        if (kept && kept.games) return { rec: kept, kept: true, stale: err };
        throw err;
    }
}

export const pairKeyOfPage = () => keyFromHref(location.pathname);
