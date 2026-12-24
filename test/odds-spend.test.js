// Paid odds: nothing bought is lost, nothing is bought twice, and spending stops when the provider says so. No browser.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { gmMemory, shareLocks, pass, keepGlobals } from './helpers/tabs.js';
import { LEAGUES } from '../src/domain/odds/odds-leagues.js';

const NOW = Date.parse('2026-12-24T09:00:00Z');
const DATE = '2026-12-24';
const START = '2026-12-24T15:00:00Z';
const TOA = LEAGUES.filter(l => l.provider !== 'oddspapi').map(l => l.key);
const OP = LEAGUES.filter(l => l.provider === 'oddspapi');
const HANGS = 'no answer';

test.afterEach(keepGlobals());

const price = p => ({ price: p, players: { 0: { price: p } } });
const toaGame = league => ({
    id: league,
    home_team: 'A',
    away_team: 'B',
    commence_time: START,
    bookmakers: [
        {
            key: 'onexbet',
            title: '1xBet',
            markets: [
                {
                    key: 'h2h',
                    outcomes: [
                        { name: 'A', price: 2 },
                        { name: 'Draw', price: 3 },
                        { name: 'B', price: 4 },
                    ],
                },
            ],
        },
    ],
});
const opGame = (tid, slug) => ({
    fixtureId: `f${tid}`,
    tournamentId: tid,
    participant1Name: 'A',
    participant2Name: 'B',
    startTime: START,
    bookmakerOdds: slug ? { [slug]: { markets: { 101: { outcomes: { 101: price(2), 102: price(3), 103: price(4) } } } } } : {},
});

// Tabs with the odds module, a stopped clock and stand-ins for both providers. answer(request, n) may return
// { status, body } or HANGS or 'offline' or 'timeout' for the n-th request (1, 2, …); otherwise the league's game is returned.
async function shop(copy, { tabs = 1, answer = () => null } = {}) {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: NOW });
    shareLocks();
    const store = gmMemory({ fbt_oddsSettings: { apiKey: 'k', oddspapiKey: 'o', book: '1xbet' } });
    const bought = [];
    globalThis.GM_xmlhttpRequest = o => {
        const u = new URL(o.url);
        const reply = (body, status = 200) =>
            setTimeout(
                () => o.onload({ status, responseText: typeof body === 'string' ? body : JSON.stringify(body), responseHeaders: '' }),
                100,
            );
        if (u.pathname === '/v4/account') return reply({ request_limit: 250, request_count: 1, bookmakers: {} });
        const toa = u.host === 'api.the-odds-api.com';
        const leagues = toa ? [u.pathname.split('/')[3]] : u.searchParams.get('tournamentIds').split(',').map(Number);
        const slug = u.searchParams.get('bookmaker');
        bought.push(toa ? leagues[0] : `${slug}: ${leagues.join(' ')}`);
        const special = answer({ leagues, slug, toa }, bought.length);
        if (special === HANGS) return undefined;
        if (special === 'offline') return setTimeout(o.onerror, 100);
        if (special === 'timeout') return setTimeout(o.ontimeout, 100);
        if (special) return reply(special.body, special.status);
        return reply(toa ? [toaGame(leagues[0])] : leagues.map(t => opGame(t, slug)));
    };
    const Odds = [];
    for (let i = 0; i < tabs; i++) Odds.push((await import(`../src/domain/odds/odds.js?${copy}-${i}`)).Odds);
    const saved = () => Object.keys(JSON.parse(store.get('fbt_keptOdds') || '{}'));
    return { Odds, bought, saved, store };
}

test('The Odds API: each league is saved as soon as it is paid for, so closing the page loses nothing', async () => {
    const { Odds, saved } = await shop('close', { answer: (r, n) => (n === 4 ? HANGS : null) });
    Odds[0].fetchOdds(DATE, TOA.slice(0, 5));
    await pass(3000);
    assert.deepEqual(saved(), TOA.slice(0, 3), 'the page closed while league 4 was loading');
});

test('OddsPapi: a request is saved before the next one, also before the fallback bookmaker is asked', async () => {
    const keys = OP.slice(0, 7).map(l => l.key);
    const second = await shop('op-close', { answer: (r, n) => (n === 2 ? HANGS : null) });
    second.Odds[0].fetchOdds(DATE, keys);
    await pass(5000);
    assert.deepEqual(second.saved(), keys.slice(0, 5), 'the first 5 leagues, while the next request was loading');

    mock.timers.reset();
    const gap = OP[1].tid; // 1xBet has no price for this league: Marathonbet is asked
    const answer = ({ leagues, slug }) =>
        slug === 'marathonbet' ? HANGS : { status: 200, body: leagues.map(t => opGame(t, t === gap ? null : slug)) };
    const fallback = await shop('op-gap', { answer });
    fallback.Odds[0].fetchOdds(DATE, keys.slice(0, 3));
    await pass(5000);
    assert.equal(fallback.bought.length, 2);
    assert.ok(fallback.saved().includes(keys[0]) && fallback.saved().includes(keys[2]), 'the priced leagues');
});

for (const [why, reply] of [
    ['credits used up', { status: 429, body: { message: 'OUT_OF_USAGE' } }],
    ['key refused', { status: 401, body: { message: 'INVALID_KEY' } }],
]) {
    test(`The Odds API, ${why}: no further request, what was bought stays, the reason is given`, async () => {
        const { Odds, bought, saved } = await shop(`stop-${reply.status}`, { answer: (r, n) => (n === 3 ? reply : null) });
        const done = Odds[0].fetchOdds(DATE, TOA.slice(0, 5));
        await pass(5000);
        const res = await done;
        assert.equal(bought.length, 3);
        assert.deepEqual(saved(), TOA.slice(0, 2));
        assert.equal(res.errors.length, 1);
        assert.match(res.errors[0], new RegExp(`HTTP ${reply.status} — ${reply.body.message}`));
    });
}

test('OddsPapi, requests used up: no further request, what was bought stays', async () => {
    const answer = (r, n) => (n === 2 ? { status: 429, body: { error: { code: 'REQUEST_LIMIT_EXCEEDED', message: 'monthly' } } } : null);
    const { Odds, bought, saved } = await shop('op-stop', { answer });
    const keys = OP.slice(0, 15).map(l => l.key);
    const done = Odds[0].fetchOdds(DATE, keys);
    await pass(9000);
    const res = await done;
    assert.equal(bought.length, 2, 'the third batch is not asked for');
    assert.deepEqual(saved(), keys.slice(0, 5));
    assert.match(res.errors.join(), /REQUEST_LIMIT_EXCEEDED/);
});

test('one league failing (server error, offline, timeout, unreadable) does not stop the others', async () => {
    const bad = [null, { status: 500, body: 'oops' }, 'offline', 'timeout', { status: 200, body: '<html>' }, null];
    const { Odds, bought, saved } = await shop('skip', { answer: (r, n) => bad[n - 1] });
    const done = Odds[0].fetchOdds(DATE, TOA.slice(0, 6));
    await pass(8000);
    const res = await done;
    assert.equal(bought.length, 6);
    assert.deepEqual(saved(), [TOA[0], TOA[5]]);
    assert.deepEqual(
        res.errors.map(e => e.split(': ')[1]),
        ['HTTP 500', 'Network error', 'Request timed out', 'Unreadable response'],
    );
});

test('two tabs fetching together buy each league once, from both providers', async () => {
    const { Odds, bought, saved } = await shop('twice', { tabs: 2 });
    const keys = [...TOA.slice(0, 3), ...OP.slice(0, 2).map(l => l.key)];
    const both = Promise.all(Odds.map(o => o.fetchOdds(DATE, keys)));
    await pass(15000);
    await both;
    assert.equal(bought.length, 4, bought.join(', '));
    assert.deepEqual(saved().sort(), [...keys].sort());
});

test('↻ in two tabs at the same time buys once; ↻ later buys again', async () => {
    const { Odds, bought } = await shop('refresh', { tabs: 2 });
    const both = Promise.all(Odds.map(o => o.fetchOdds(DATE, [TOA[0]], { force: true })));
    await pass(5000);
    await both;
    assert.equal(bought.length, 1);
    const later = Odds[1].fetchOdds(DATE, [TOA[0]], { force: true });
    await pass(3000);
    await later;
    assert.equal(bought.length, 2);
});

test('reading kept odds never writes to storage', async () => {
    const { Odds, store } = await shop('read');
    const event = { id: '1', home: 'A', away: 'B', start: START, source: '1xBet' };
    const old = { ...event, id: '2', start: '2026-12-01T15:00:00Z' };
    GM_setValue('fbt_keptOdds', { [TOA[0]]: { at: 1, events: [event, old], dates: [] } });
    GM_setValue('fbref_odds_cache', { [DATE]: { [TOA[1]]: { at: 1, events: [event] } } });
    const before = JSON.stringify([...store]);
    assert.equal(Odds[0].isHeld(TOA[0], DATE), true);
    assert.equal(Odds[0].league(TOA[0]).events.length, 1, 'the game of three weeks ago is left out');
    Odds[0].matchFixture(DATE, TOA[0], { homeNames: ['A'], awayNames: ['B'], utc: Date.parse(START) });
    Odds[0].findKept({ homeNames: ['A'], awayNames: ['B'], utc: Date.parse(START) });
    assert.equal(JSON.stringify([...store]), before);
});

test('odds switched off: nothing is bought, and the message says why', async () => {
    const { Odds, bought } = await shop('off');
    Odds[0].saveSettings({ enabled: false });
    await assert.rejects(Odds[0].fetchOdds(DATE, [TOA[0]]), /Odds are switched off in ⚙️ settings/);
    assert.equal(bought.length, 0);
});

test('a game that cannot be read costs only itself, not the others of the paid answer', async () => {
    const [toa, op] = [TOA[0], OP[0]];
    const book = '1xbet';
    const bad = { ...opGame(op.tid, book), fixtureId: 'bad', startTime: 'soon' };
    const answer = request => ({ status: 200, body: request.toa ? [null, toaGame(toa)] : [null, bad, opGame(op.tid, book)] });
    const { Odds } = await shop('bad-game', { answer });
    const done = Odds[0].fetchOdds(DATE, [toa, op.key]);
    await pass(20000);
    await done;
    assert.deepEqual(
        [toa, op.key].map(key => Odds[0].league(key).events.map(e => e.id)),
        [[toa], [`f${op.tid}`]],
    );
});
