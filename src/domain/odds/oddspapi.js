// OddsPapi (oddspapi.io), for competitions The Odds API doesn't cover: 1 request (of 250 a month on the free plan) buys
// up to 5 leagues from one bookmaker; every call counts, even an empty one. See docs/oddspapi.md.
import { read, write } from '../../infrastructure/storage/index.js';
import { request, sleep } from '../../infrastructure/http/index.js';
import { leagueByKey } from './odds-leagues.js';
import { settings, bookOrder, BOOK_NAMES } from './odds-settings.js';
import { priced, readGames } from './odds-summary.js';
import { OddsError, kindOf, stopsBuying } from './odds-error.js';

const API = 'https://api.oddspapi.io';
const BATCH = 5; // leagues per request
const GAP = 1100; // ms between odds requests (its limit: 1 s)

export const requestsFor = leagueCount => Math.ceil(leagueCount / BATCH);

// Requests used and allowed this month, from the last check: { limit, used, at, books } or null.
export const opCredits = () => read('oddspapiCredits');

async function get(path, params = {}) {
    const key = settings().oddspapiKey;
    if (!key) throw new OddsError('no key', 'No OddsPapi key set');
    const answer = await request(`${API}${path}?${new URLSearchParams({ ...params, apiKey: key })}`, {
        headers: { Accept: 'application/json' },
        timeout: 30000,
    });
    let body = null;
    try {
        body = JSON.parse(answer.text);
    } catch (err) {
        /* no content: reported below with its status */
    }
    if (answer.ok && body) return body;
    const e = body && body.error;
    const why = e ? ` — ${e.code || ''}${e.message ? ` ${e.message}` : ''}` : '';
    throw new OddsError(kindOf(answer.status, e && e.code), `HTTP ${answer.status}${why}`);
}

// Requests used / allowed this month and the bookmakers the key can use. /v4/account doesn't count against the
// quota. Its numbers are in subscriptions[] (the current one).
export async function checkOddspapi() {
    const a = (await get('/v4/account')) || {};
    const subs = Array.isArray(a.subscriptions) ? a.subscriptions : [];
    const sub = subs.find(x => x && x.subscription_id === a.current_subscription_id) || subs[0] || a;
    const limit = Number(sub.request_limit);
    const used = Number(sub.request_count);
    if (!Number.isFinite(limit) || !Number.isFinite(used)) throw new Error('No request counts in the account answer');
    const books = sub.bookmakers && typeof sub.bookmakers === 'object' ? Object.keys(sub.bookmakers) : [];
    write('oddspapiCredits', { limit, used, at: Date.now(), books });
}

// One OddsPapi fixture → the stored form (as summarize() gives for The Odds API), or one without odds (no
// h2h) when that bookmaker doesn't price all of 1·X·2. Full-time result is market 101: 101 = 1, 102 = X, 103 = 2.
function summarizeOp(fx, slug) {
    const book = fx.bookmakerOdds && fx.bookmakerOdds[slug];
    const outcomes = book && book.markets && book.markets['101'] && book.markets['101'].outcomes;
    const priceOf = id => {
        const o = outcomes && outcomes[id];
        const p = o && (o.players && o.players['0'] && o.players['0'].price ? o.players['0'].price : o.price);
        return p > 1 ? Number(p) : null;
    };
    const h = priceOf('101'),
        d = priceOf('102'),
        a = priceOf('103');
    const start = fx.startTime ? new Date(fx.startTime).toISOString().replace(/\.\d{3}Z$/, 'Z') : '';
    const base = { id: fx.fixtureId, home: fx.participant1Name || '', away: fx.participant2Name || '', start };
    return h && d && a ? priced(base, { h, d, a }, BOOK_NAMES[slug] || slug) : base;
}

// The fixtures not started yet, of the given leagues, from one bookmaker.
async function upcoming(leagues, book) {
    const fixtures = await get('/v4/odds-by-tournaments', {
        tournamentIds: leagues.map(l => l.tid).join(','),
        bookmaker: book,
        verbosity: 3,
    });
    const list = Array.isArray(fixtures) ? fixtures : Object.values(fixtures || {});
    return list.filter(f => f && (f.statusId === 0 || f.statusId === undefined));
}

// Buys one batch from the chosen bookmaker. Leagues with games it doesn't price are asked again from the fallback
// bookmaker (1 more request, only when needed); if that fails, they are saved with the prices there are.
async function buyBatch(batch, { save, onError }) {
    const [book, fallback] = bookOrder();
    const saveLeague = (l, events) => save(l.key, { at: Date.now(), events: events.filter(e => e.h2h) });

    const list = await upcoming(batch, book);
    const gaps = [];
    for (const l of batch) {
        const events = readGames(
            list.filter(f => Number(f.tournamentId) === l.tid),
            f => summarizeOp(f, book),
        );
        if (events.some(e => !e.h2h)) gaps.push({ l, events });
        else saveLeague(l, events);
    }
    if (!gaps.length) return;

    await sleep(GAP);
    const byId = new Map();
    try {
        const more = await upcoming(
            gaps.map(g => g.l),
            fallback,
        );
        readGames(more, f => summarizeOp(f, fallback)).forEach(e => byId.set(String(e.id), e));
    } catch (err) {
        onError(`OddsPapi fallback ${fallback}: ${err.message}`);
    }
    for (const { l, events } of gaps) {
        const filled = events.map(e => (e.h2h ? e : byId.get(String(e.id)) || e));
        saveLeague(l, filled);
    }
}

// Buys leagues, BATCH per request. onStep(names): before each batch; save(key, { at, events }): as soon as a league is
// complete, so a page closed meanwhile loses nothing paid for; onError(message): the others go on, unless the provider
// would refuse them too.
export async function buyFromOddspapi(keys, { onStep, save, onError }) {
    if (!keys.length) return;
    for (let i = 0; i < keys.length; i += BATCH) {
        const batch = keys
            .slice(i, i + BATCH)
            .map(leagueByKey)
            .filter(Boolean);
        const names = batch.map(l => l.name).join(', ');
        onStep(names);
        try {
            await buyBatch(batch, { save, onError });
        } catch (err) {
            onError(`OddsPapi (${names}): ${err.message}`);
            if (stopsBuying(err)) break;
        }
        if (i + BATCH < keys.length) await sleep(GAP);
    }
    // The count shown in ⚙️. The odds are saved: a failed check changes nothing for them.
    await checkOddspapi().catch(err => console.warn('[FBref Tools] OddsPapi requests left:', err));
}
