// 2.12.0 (R11): OddsPapi for competitions The Odds API doesn't cover — 1 request buys up to 5 leagues.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmSet, gmGet, event, opFixture } from './helpers/browser.js';

const PAGE = 'https://fbref.com/en/matches/2026-12-16';
const ROUTES = { '/en/matches/2026-12-16': 'daily-2026-12-16.html' };
// OddsPapi tournaments on the 16 Dec page: Primera A 241, South Africa 358, Challenger Pro League 9, ISL 1900, Liga F 1127.
const OP = {
    358: [
        opFixture('Richards Bay FC', 'Orlando Pirates', 358, '2026-12-16T13:30:00Z', [4.1, 3.2, 1.9], 0),
        opFixture('Polokwane City FC', 'Golden Arrows', 358, '2026-12-16T16:00:00Z', [2.3, 3.0, 3.3], 1),
    ],
    9: [opFixture('K Beerschot VA', 'Club NXT', 9, '2026-12-16T19:00:00Z', [1.8, 3.8, 4.0])],
};
const API = { soccer_japan_j_league: [event('Gamba Osaka', 'Kashiwa Reysol', 0, '2026-12-16T10:00:00Z')] };
const keys = extra => p => gmSet(p, 'fbt_oddsSettings', { apiKey: 'test-key', oddspapiKey: 'op-test-key', ...extra });
const oddsOf = (page, comp, i = 0) =>
    page.$$eval(
        `#sched_2026-2027_${comp} tbody tr`,
        (rows, n) => [...rows[n].querySelectorAll('td.fd-odds-col')].map(c => c.getAttribute('data-v')),
        i,
    );

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

test('no OddsPapi key: its leagues stay as before (no columns, no buttons, not counted)', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, PAGE, { api: API, oddspapi: OP, before: keys({ oddspapiKey: '' }) });
    await page.click('#fd-watchlist-trigger');
    assert.equal(await page.locator('.fd-odds-strip button').first().textContent(), 'Fetch odds (8 cr)');
    assert.equal(await page.locator('#sched_2026-2027_52 .fd-odds-col').count(), 0);
    assert.equal(await page.locator('#all_sched_2026-2027_52 .fd-league-buy, #all_sched_2026-2027_52 .fd-league-refresh').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('with a key: 5 OddsPapi leagues cost 1 request; the table fills with the bookmaker named; requests left shown', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    // The Odds API leagues are exceptions here, so only OddsPapi is bought.
    const toa = ['soccer_japan_j_league', 'soccer_greece_super_league', 'soccer_poland_ekstraklasa', 'soccer_saudi_arabia_pro_league'];
    const more = ['soccer_uefa_champs_league_women', 'soccer_italy_coppa_italia', 'soccer_spain_copa_del_rey', 'soccer_england_efl_cup'];
    const { page, errors } = await open(ctx, PAGE, { api: API, oddspapi: OP, before: keys({ disabled: [...toa, ...more] }) });
    await page.click('#fd-watchlist-trigger');
    const fetchBtn = page.locator('.fd-odds-strip button').first();
    assert.equal(await fetchBtn.textContent(), 'Fetch odds (1 req)');
    await fetchBtn.click();
    await page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''));

    const reqs = await page.evaluate(() => window.__reqs.filter(r => r.host === 'api.oddspapi.io'));
    const odds = reqs.filter(r => r.path === '/v4/odds-by-tournaments');
    assert.equal(odds.length, 1, 'one request for five leagues');
    assert.deepEqual(
        odds[0].params.tournamentIds
            .split(',')
            .map(Number)
            .sort((a, b) => a - b),
        [9, 241, 358, 1127, 1900],
    );
    assert.equal(odds[0].params.bookmaker, '1xbet');
    assert.equal(odds[0].params.verbosity, '3');
    assert.ok(
        reqs.some(r => r.path === '/v4/account'),
        'requests left checked (free)',
    );

    assert.deepEqual(
        await oddsOf(page, 52, 0),
        ['4.10', '3.20', '1.90', '1.80', '1.30', '1.19'],
        'Richards Bay v Orlando Pirates, with double chance',
    );
    assert.match(
        await page.locator('#sched_2026-2027_52 tbody tr').first().locator('td.fd-odds-col').first().getAttribute('title'),
        /^1 · 1xBet · click/,
    );
    assert.equal(
        (await oddsOf(page, 69, 0)).filter(Boolean).length,
        6,
        'Beerschot Wilrijk v Club NXT (OddsPapi: "K Beerschot VA", same kick-off)',
    );
    assert.match(await page.locator('.fd-odds-strip .fd-strip-text').textContent(), /OddsPapi: 249 left/);
    assert.deepEqual(await gmGet(page, 'fbt_oddspapiCredits').then(c => [c.limit, c.used]), [250, 1]);

    // ↻ on an OddsPapi heading names its cost in requests.
    assert.match(await page.locator('#all_sched_2026-2027_52 .fd-league-refresh').getAttribute('title'), /1 OddsPapi request/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('both providers on one page: "Fetch odds (8 cr + 1 req)"; ⚙️ marks OddsPapi leagues', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, PAGE, { api: API, oddspapi: OP, before: keys({}) });
    await page.click('#fd-watchlist-trigger');
    assert.equal(await page.locator('.fd-odds-strip button').first().textContent(), 'Fetch odds (8 cr + 1 req)');
    await page.click('[title="Settings (odds, leagues, backup)"]');

    // OddsPapi section: Save checks the key (free) and answers like The Odds API's line; the bookmaker list fills.
    assert.equal(await page.locator('#fd-saved-list-panel button', { hasText: 'Check' }).count(), 0, 'no Check button');
    await page.locator('input[placeholder="OddsPapi key"] + button').click();
    await page.locator('.fd-credits', { hasText: 'OddsPapi · Credits left: 250 (used 0) · ' }).waitFor();
    assert.equal(await page.locator('#fd-saved-list-panel h4', { hasText: 'Columns & bookmakers' }).count(), 0);

    const row = page.locator('.fd-league-list label', { hasText: 'South African Premiership' });
    assert.equal(await row.locator('.fd-provider').textContent(), 'OddsPapi');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('cost: 6 OddsPapi leagues = 2 requests; mixed providers read "1 cr + 1 req"', async () => {
    const store = new Map();
    globalThis.GM_getValue = (k, d) => (store.has(k) ? structuredClone(store.get(k)) : d);
    globalThis.GM_setValue = (k, v) => store.set(k, structuredClone(v));
    const { Odds } = await import('../src/domain/odds/odds.js');
    const six = ['op_170', 'op_172', 'op_187', 'op_152', 'op_210', 'op_218'];
    assert.deepEqual(Odds.costOf(six), { credits: 0, requests: 2 });
    assert.equal(Odds.costText(Odds.costOf(six)), '2 req');
    assert.equal(Odds.costText(Odds.costOf(['soccer_epl', 'op_170'])), '1 cr + 1 req');
    assert.equal(Odds.costText(Odds.costOf(['soccer_epl'])), '1 cr');
});

test('⚙️: ticking a league keeps the scroll position; keys, dropdowns and buttons share one compact height', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, PAGE, { api: API, oddspapi: OP, before: keys({}) });
    // Page styles as large as FBref's must not reach the panel's controls.
    await page.addStyleTag({ content: 'select, input { padding: 14px !important; font-size: 20px; height: 56px; min-width: 220px; }' });
    await page.click('#fd-watchlist-trigger');
    await page.click('[title="Settings (odds, leagues, backup)"]');
    const heights = await page.$$eval(
        '#fd-saved-list-panel .fd-settings select, #fd-saved-list-panel .fd-settings input[type=password], #fd-saved-list-panel .fd-settings .fd-small-btn',
        els => [...new Set(els.map(e => Math.round(e.getBoundingClientRect().height)))],
    );
    assert.deepEqual(heights, [24]);

    const body = page.locator('#fd-saved-list-panel .fd-panel-body');
    await page.locator('.fd-league-list').scrollIntoViewIfNeeded();
    await page.locator('.fd-league-list').evaluate(l => (l.scrollTop = 120));
    const was = await body.evaluate(b => b.scrollTop);
    assert.ok(was > 0);
    // A plain click (Playwright's own click would scroll the row into view first).
    await page
        .locator('.fd-league-list label')
        .nth(6)
        .locator('input')
        .evaluate(i => i.click());
    assert.equal(await body.evaluate(b => b.scrollTop), was, 'panel stays where it was');
    assert.equal(await page.locator('.fd-league-list').evaluate(l => l.scrollTop), 120, 'league list too');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('within a league and day one clear team is enough, whatever the kick-off and the other name', async () => {
    const store = new Map();
    globalThis.GM_getValue = (k, d) => (store.has(k) ? structuredClone(store.get(k)) : d);
    globalThis.GM_setValue = (k, v) => store.set(k, structuredClone(v));
    const { Odds } = await import('../src/domain/odds/odds.js');
    // Tomorrow 19:00 UTC, so the game is never "played" whenever the test runs.
    const ko = new Date(Date.now() + 864e5);
    ko.setUTCHours(19, 0, 0, 0);
    const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const date = iso(ko).slice(0, 10);
    const ev = (id, home, away, start) => ({
        id,
        home,
        away,
        start: iso(start),
        source: '1xBet',
        h2h: { home: 1.3, draw: 6, away: 8 },
    });
    GM_setValue('fbt_keptOdds', {
        op_9: {
            at: Date.now(),
            dates: [],
            events: [ev('a', 'K Beerschot VA', 'Club NXT', ko.getTime()), ev('b', 'Lommel SK', 'RSCA Futures', ko.getTime() + 2 * 3600e3)],
        },
    });
    const home = ['Beerschot Wilrijk', 'Beerschot Wilrijk'];
    const away = ['Club NXT', 'Club NXT'];
    const find = (homeNames, awayNames, utc) => Odds.matchFixture(date, 'op_9', { homeNames, awayNames, utc });
    assert.ok(find(home, away, ko.getTime()), 'same kick-off: accepted');
    assert.ok(find(home, away, null), 'no kick-off time');
    assert.ok(find(home, away, ko.getTime() + 3600e3), 'another kick-off');
    assert.equal(find(['Patro Eisden'], ['Seraing'], ko.getTime()), null, 'neither team at that time: not taken');
    assert.ok(find(['Patro Eisden'], away, ko.getTime()), 'one team clear in its own league at that time: enough');
    assert.ok(find(['Patro Eisden'], away, ko.getTime() + 3600e3), 'one team clear, another kick-off');
    assert.ok(find(['Lommel'], ['RSCA Futures'], ko.getTime() + 2 * 3600e3), 'clear names still match as before');
});

test('saving a key of The Odds API checks it and shows the credits left, for free', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, PAGE);
    await page.click('#fd-watchlist-trigger');
    await page.click('#fd-saved-list-panel .fd-panel-header button[title^="Settings"]');
    const line = page.locator('.fd-credits', { hasText: 'The Odds API' });
    assert.equal(await line.textContent(), 'The Odds API · Credits left: shown after Save.');
    const key = page.locator('input[placeholder="The Odds API key"]');
    const saveKey = () => page.locator('.fd-row', { has: key }).getByRole('button', { name: 'Save' }).click();

    await key.fill(' my-key ');
    await saveKey();
    await page.locator('.fd-credits', { hasText: 'The Odds API · Credits left: 500 (used 0) · ' }).waitFor();
    const asked = await page.evaluate(() => window.__reqs.map(r => [r.path, r.key]));
    assert.deepEqual(asked, [['/v4/sports', 'my-key']]);

    // A key that is not accepted: the reason, under the key.
    await page.evaluate(() => {
        window.GM_xmlhttpRequest = o => o.onload({ status: 401, responseText: '{"message":"API key is not valid"}', responseHeaders: '' });
    });
    await saveKey();
    await page.getByText('Check failed: HTTP 401 — API key is not valid').waitFor();
    assert.deepEqual(errors, []);
    await ctx.close();
});
