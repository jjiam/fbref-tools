// What buying odds sends to both providers (address, headers, time), and what it saves and reports, compared with what
// 2.29.0 did (fixtures/odds-requests-2.29.0.json): requests cost credits, so they may only change on purpose. No browser.
// To record again after a change you want: RECORD=1 node --test test/odds-requests.test.js
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { gmMemory, shareLocks, pass, keepGlobals } from './helpers/tabs.js';
import { LEAGUES } from '../src/domain/odds/odds-leagues.js';

const FILE = new URL('./fixtures/odds-requests-2.29.0.json', import.meta.url);
const NOW = Date.parse('2026-12-24T09:00:00Z');
const DATE = '2026-12-24';
const TOA = LEAGUES.filter(l => l.provider !== 'oddspapi').map(l => l.key);
const OP = LEAGUES.filter(l => l.provider === 'oddspapi');
const op = (from, to) => OP.slice(from, to).map(l => l.key);
const both = { apiKey: 'toa-key', oddspapiKey: 'op-key' };

const restore = keepGlobals();
test.afterEach(restore);

// ── The providers' answers ──
const outcomes = (h, d, a) => [
    { name: 'Home', price: h },
    { name: 'Draw', price: d },
    { name: 'Away', price: a },
];
const toaBook = (key, title, prices) => ({ key, title, markets: [{ key: 'h2h', outcomes: outcomes(...prices) }] });
const toaGame = (id, bookmakers) => ({ id, home_team: 'Home', away_team: 'Away', commence_time: '2026-12-24T15:00:00Z', bookmakers });
const ONEX = toaBook('onexbet', '1xBet', [2, 3.3, 3.5]);
const MARATHON = toaBook('marathonbet', 'Marathon Bet', [2.05, 3.25, 3.45]);
// Both bookmakers, only the second, neither usable, and none at all.
const toaGames = league => [
    toaGame(`${league}-1`, [MARATHON, ONEX]),
    toaGame(`${league}-2`, [MARATHON]),
    toaGame(`${league}-3`, [toaBook('onexbet', '1xBet', [2, 1, 3])]),
    toaGame(`${league}-4`, []),
];
// Odd tournament numbers have a game 1xBet doesn't price; one game in each is live already (statusId 1).
const opGames = (tid, slug) => {
    const game = (n, priced, statusId) => ({
        fixtureId: `${tid}-${n}`,
        tournamentId: tid,
        statusId,
        participant1Name: 'Home',
        participant2Name: 'Away',
        startTime: '2026-12-24T15:00:00.000Z',
        bookmakerOdds: priced
            ? {
                  [slug]: {
                      markets: { 101: { outcomes: { 101: { price: 2 }, 102: { players: { 0: { price: 3.333 } } }, 103: { price: 4 } } } },
                  },
              }
            : {},
    });
    return [game(1, true, 0), game(2, slug === 'marathonbet' || tid % 2 === 0, 0), game(3, true, 1)];
};
const ACCOUNT = {
    current_subscription_id: 'b',
    subscriptions: [
        { subscription_id: 'a', request_limit: 1, request_count: 1 },
        { subscription_id: 'b', request_limit: 250, request_count: 7, bookmakers: { '1xbet': {}, marathonbet: {} } },
    ],
};

// Failures, as reply(n-th paid request) → what goes wrong with it.
const at = (n, what) => i => (i === n ? what : null);
const status = (code, body) => ({ status: code, body });
const OP_USED_UP = status(429, { error: { code: 'REQUEST_LIMIT_EXCEEDED', message: 'Monthly limit reached' } });

const SCENARIOS = {
    'The Odds API: three leagues': { keys: TOA.slice(0, 3) },
    'The Odds API: Marathonbet first': { keys: TOA.slice(0, 2), settings: { ...both, book: 'marathonbet' } },
    'The Odds API: the same league twice, and one already held': { keys: [TOA[0], TOA[0], TOA[1]], held: [TOA[1]] },
    'The Odds API: refresh a league already held': { keys: [TOA[1]], held: [TOA[1]], force: true },
    'The Odds API: no key': { keys: TOA.slice(0, 2), settings: { oddspapiKey: 'op-key' } },
    'The Odds API: key refused': { keys: TOA.slice(0, 3), reply: at(2, status(401, { message: 'INVALID_KEY' })) },
    'The Odds API: credits used up': { keys: TOA.slice(0, 3), reply: at(2, status(429, { message: 'OUT_OF_USAGE' })) },
    'The Odds API: server error with a message': { keys: TOA.slice(0, 3), reply: at(1, status(500, { message: 'Oops' })) },
    'The Odds API: server error without one': { keys: TOA.slice(0, 2), reply: at(1, status(502, '<html>')) },
    'The Odds API: unreadable, offline, timeout': {
        keys: TOA.slice(0, 4),
        reply: i => [null, status(200, '<html>'), 'offline', 'timeout'][i] || null,
    },
    'OddsPapi: seven leagues, some asked again from the fallback': { keys: op(0, 7) },
    'OddsPapi: Marathonbet first': { keys: op(0, 6), settings: { ...both, book: 'marathonbet' } },
    'OddsPapi: no key': { keys: op(0, 6), settings: { apiKey: 'toa-key' } },
    'OddsPapi: requests used up at once': { keys: op(0, 7), reply: at(1, OP_USED_UP) },
    'OddsPapi: requests used up at the fallback': { keys: op(0, 7), reply: at(2, OP_USED_UP) },
    'OddsPapi: key refused': { keys: op(0, 7), reply: at(1, status(401, { error: { code: 'INVALID_KEY' } })) },
    'OddsPapi: used up, answered with another status': {
        keys: op(0, 7),
        reply: at(1, status(403, { error: { code: 'REQUEST_LIMIT_EXCEEDED', message: 'Monthly limit' } })),
    },
    'OddsPapi: too fast': { keys: op(0, 7), reply: at(1, status(429, { error: { code: 'RATE_LIMITED', message: 'Slow down' } })) },
    'OddsPapi: server error, unreadable, offline, timeout': {
        keys: op(0, 20),
        reply: i => [null, status(500, { error: { message: 'Oops' } }), status(200, '<html>'), 'offline', 'timeout'][i] || null,
    },
    'both providers': { keys: [...TOA.slice(0, 2), ...op(0, 2)] },
    'both providers: OddsPapi used up, The Odds API goes on': { keys: [...op(0, 7), ...TOA.slice(0, 2)], reply: at(1, OP_USED_UP) },
    'settings of 2.13.0, with a bookmaker per provider': { keys: TOA.slice(0, 1), settings: { ...both, bookmaker: 'marathonbet' } },
};

async function run({ keys, settings = both, held = [], force = false, reply = () => null }) {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: NOW });
    shareLocks();
    const old = { id: 'old', home: 'Home', away: 'Away', start: '2026-12-24T18:00:00Z', source: '1xBet', books: 1 };
    const store = gmMemory({
        fbref_odds_settings: settings,
        fbref_odds_leagues: Object.fromEntries(held.map(k => [k, { at: NOW - 3600e3, dates: [DATE], events: [old] }])),
    });
    const sent = [];
    let paid = 0;
    globalThis.GM_xmlhttpRequest = o => {
        const u = new URL(o.url);
        sent.push({ after: Date.now() - NOW, method: o.method, url: o.url, headers: o.headers, timeout: o.timeout });
        const answer = (body, code = 200, responseHeaders = '') =>
            setTimeout(
                () => o.onload({ status: code, responseText: typeof body === 'string' ? body : JSON.stringify(body), responseHeaders }),
                100,
            );
        if (u.pathname === '/v4/account') return answer(ACCOUNT);
        const wrong = reply(++paid);
        if (wrong === 'offline') return setTimeout(o.onerror, 100);
        if (wrong === 'timeout') return setTimeout(o.ontimeout, 100);
        const left = `Content-Type: application/json\r\nX-Requests-Remaining: ${500 - paid}\r\nx-requests-used: ${paid}\r\n`;
        if (wrong) return answer(wrong.body, wrong.status, left);
        if (u.host === 'api.the-odds-api.com') return answer(toaGames(u.pathname.split('/')[3]), 200, left);
        return answer(
            u.searchParams
                .get('tournamentIds')
                .split(',')
                .flatMap(t => opGames(Number(t), u.searchParams.get('bookmaker'))),
        );
    };
    const { Odds } = await import('../src/domain/odds/odds.js');
    const progress = [];
    const done = Odds.fetchOdds(DATE, keys, { force, onProgress: (i, n, name) => progress.push(`${i}/${n} ${name}`) }).catch(err => ({
        threw: err.message,
    }));
    await pass(20000, 50);
    const result = await done;
    const saved = Object.fromEntries([...store].map(([k, v]) => [k, JSON.parse(v)]));
    delete saved.fbref_odds_settings;
    return JSON.parse(JSON.stringify({ sent, progress, result, saved }));
}

const recorded = process.env.RECORD ? {} : JSON.parse(readFileSync(FILE, 'utf8'));
for (const [name, scenario] of Object.entries(SCENARIOS)) {
    test(`as recorded — ${name}`, async () => {
        const now = await run(scenario);
        if (process.env.RECORD) {
            recorded[name] = now;
            writeFileSync(FILE, JSON.stringify(recorded, null, 1) + '\n');
        } else assert.deepEqual(now, recorded[name]);
    });
}
