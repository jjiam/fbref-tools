// The Odds API (the-odds-api.com): 1 request = 1 league, all its upcoming games, from both bookmakers at once.
// It costs 1 credit (1 market, up to 10 bookmakers); free when the league has no games.
import { read, write } from '../../infrastructure/storage/index.js';
import { request, parseJSON, sleep } from '../../infrastructure/http/index.js';
import { leagueByKey } from './odds-leagues.js';
import { settings, bookOrder, BOOKS, BOOK_NAMES } from './odds-settings.js';
import { summarize, readGames } from './odds-summary.js';
import { OddsError, kindOf, stopsBuying } from './odds-error.js';

const API = 'https://api.the-odds-api.com';
const GAP = 250; // ms after each league
const BOOK_KEYS = { '1xbet': 'onexbet', marathonbet: 'marathonbet' }; // our name → theirs
const NAMES = Object.fromEntries(BOOKS.map(b => [BOOK_KEYS[b], BOOK_NAMES[b]]));

// Credits left, from the last answer: { remaining, used, at } or null.
export const credits = () => read('oddsCredits');

function keepCredits(headers) {
    if (headers['x-requests-remaining'] === undefined) return;
    write('oddsCredits', {
        remaining: Number(headers['x-requests-remaining']),
        used: Number(headers['x-requests-used']),
        at: Date.now(),
    });
}

// The reason an error answer gives, if any: { message, error_code }.
function reasonOf(text) {
    try {
        return JSON.parse(text) || {};
    } catch (err) {
        return {}; // not JSON: the status says enough
    }
}

// An answer of the provider, with its credits kept; an OddsError for any status but 2xx.
async function ask(path, params = {}) {
    const key = settings().apiKey;
    if (!key) throw new OddsError('no key', 'No API key set');
    const answer = await request(`${API}${path}?${new URLSearchParams(params)}`, {
        headers: { 'x-api-key': key, Accept: 'application/json' },
    });
    keepCredits(answer.headers);
    if (answer.ok) return answer;
    const { message, error_code: code } = reasonOf(answer.text);
    throw new OddsError(kindOf(answer.status, code), `HTTP ${answer.status}${message ? ` — ${message}` : ''}`);
}

// Checks the key and reads the credits left. Free: the list of sports doesn't count against the quota.
export async function checkTheOddsApi() {
    const { headers } = await ask('/v4/sports');
    if (headers['x-requests-remaining'] === undefined) throw new Error('No credit count in the answer');
}

// Buys leagues one by one. onStep(name): before each request; save(key, { at, events }): as soon as a league is there;
// onError(message): the others go on, unless the provider would refuse them too.
export async function buyFromTheOddsApi(keys, { onStep, save, onError }) {
    const books = bookOrder().map(b => BOOK_KEYS[b]);
    for (const key of keys) {
        const { name } = leagueByKey(key) || { name: key };
        onStep(name);
        try {
            // No date window: the whole league's upcoming games for the same price.
            // Named bookmakers instead of a region: up to 10 cost the same as one region.
            const answer = await ask(`/v4/sports/${key}/odds`, {
                bookmakers: books.join(','),
                markets: 'h2h', // 1X2 only: double chance is worked out from it
                oddsFormat: 'decimal',
                dateFormat: 'iso',
            });
            const events = parseJSON(answer.text);
            if (!Array.isArray(events)) throw new Error('Unreadable response');
            save(key, { at: Date.now(), events: readGames(events, e => summarize(e, books, NAMES)).filter(e => e.h2h) });
        } catch (err) {
            onError(`${name}: ${err.message}`);
            if (stopsBuying(err)) break;
        }
        await sleep(GAP);
    }
}
