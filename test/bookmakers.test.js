// 2.13.0 (R33): bookmakers by name, not region — 1xBet first, Marathonbet only where 1xBet has no price.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmSet, gmGet, event, opFixture } from './helpers/browser.js';
import { summarize } from '../src/domain/odds/odds-summary.js';

const PAGE = 'https://fbref.com/en/matches/2026-12-16';
const ROUTES = { '/en/matches/2026-12-16': 'daily-2026-12-16.html' };
const J1 = 'soccer_japan_j_league';
const onlyBooks = (ev, keys) => ({ ...ev, bookmakers: ev.bookmakers.filter(b => keys.includes(b.key)) });
const tipOf = (page, comp, i) =>
    page.locator(`#sched_2026-2027_${comp} tbody tr`).nth(i).locator('td.fd-odds-col').first().getAttribute('title');
const oddsOf = (page, comp, i) =>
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

test('summary: the first bookmaker in the order that prices 1·X·2; none of them → no odds', () => {
    const ev = event('Gamba Osaka', 'Kashiwa Reysol', 0);
    const order = ['onexbet', 'marathonbet'];
    assert.equal(summarize(ev, order).source, '1xBet');
    assert.equal(summarize(ev, order).h2h.home.avg, 2);
    const noOnex = onlyBooks(ev, ['marathonbet', 'betfair']);
    assert.equal(summarize(noOnex, order).source, 'Marathon Bet');
    assert.equal(summarize(noOnex, order).h2h.home.avg, 2.05);
    assert.equal(summarize(onlyBooks(ev, ['betfair']), order).h2h, undefined);
    assert.equal(summarize(ev).h2h.home.n, 3, 'without an order: the average, as before');
});

test('The Odds API: asks for 1xBet + Marathonbet by name (no region); Marathonbet fills games 1xBet lacks', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const api = {
        [J1]: [
            event('Gamba Osaka', 'Kashiwa Reysol', 0, '2026-12-16T10:00:00Z'),
            onlyBooks(event('Kashima Antlers', 'Machida Zelvia', 1, '2026-12-16T10:00:00Z'), ['marathonbet']),
        ],
    };
    const others = [
        'soccer_greece_super_league',
        'soccer_poland_ekstraklasa',
        'soccer_saudi_arabia_pro_league',
        'soccer_uefa_champs_league_women',
    ];
    const cups = ['soccer_italy_coppa_italia', 'soccer_spain_copa_del_rey', 'soccer_england_efl_cup'];
    const { page, errors } = await open(ctx, PAGE, {
        api,
        before: p => gmSet(p, 'fbref_odds_settings', { apiKey: 'test-key', disabled: [...others, ...cups] }),
    });
    await page.click('#fd-watchlist-trigger');
    await page.locator('.fd-odds-strip button').first().click();
    await page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''));
    const [req] = await page.evaluate(() => window.__reqs);
    assert.equal(req.params.bookmakers, 'onexbet,marathonbet');
    assert.equal(req.params.regions, undefined);
    assert.match(await tipOf(page, 25, 0), /1xBet/, 'Gamba Osaka v Kashiwa Reysol');
    assert.deepEqual((await oddsOf(page, 25, 0)).slice(0, 3), ['2.00', '3.30', '3.50']);
    assert.match(await tipOf(page, 25, 1), /Marathonbet/, 'Kashima Antlers v Machida Zelvia: no 1xBet price');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('OddsPapi: 1xBet first; one more request, Marathonbet, only for leagues with games 1xBet left out', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const op = {
        358: [opFixture('Richards Bay FC', 'Orlando Pirates', 358, '2026-12-16T13:30:00Z', [4.1, 3.2, 1.9], 0, ['marathonbet'])],
        9: [opFixture('K Beerschot VA', 'Club NXT', 9, '2026-12-16T19:00:00Z', [1.8, 3.8, 4.0])],
    };
    const toa = ['soccer_japan_j_league', 'soccer_greece_super_league', 'soccer_poland_ekstraklasa', 'soccer_saudi_arabia_pro_league'];
    const more = ['soccer_uefa_champs_league_women', 'soccer_italy_coppa_italia', 'soccer_spain_copa_del_rey', 'soccer_england_efl_cup'];
    const { page, errors } = await open(ctx, PAGE, {
        oddspapi: op,
        before: p => gmSet(p, 'fbref_odds_settings', { apiKey: 'test-key', oddspapiKey: 'op-key', disabled: [...toa, ...more] }),
    });
    await page.click('#fd-watchlist-trigger');
    assert.equal(await page.locator('.fd-odds-strip button').first().textContent(), 'Fetch odds (1 req)');
    await page.locator('.fd-odds-strip button').first().click();
    await page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''));
    const odds = (await page.evaluate(() => window.__reqs)).filter(r => r.path === '/v4/odds-by-tournaments');
    assert.deepEqual(
        odds.map(r => [r.params.bookmaker, r.params.tournamentIds]),
        [
            ['1xbet', odds[0].params.tournamentIds],
            ['marathonbet', '358'],
        ],
    );
    assert.match(await tipOf(page, 52, 0), /Marathonbet/, 'Richards Bay v Orlando Pirates from the fallback');
    assert.match(await tipOf(page, 69, 0), /1xBet/, 'Beerschot v Club NXT from 1xBet');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('one bookmaker for both: "1xBet (default)" shown; choosing Marathonbet makes it the default and 1xBet the fallback', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    // Settings saved by earlier versions: a region, then per-provider bookmakers (2.13.0).
    const old = { apiKey: 'k', region: 'uk', oddspapiKey: 'x', bookmaker: 'onexbet', oddspapiBookmaker: 'pinnacle', books213: true };
    const { page, errors } = await open(ctx, PAGE, { before: p => gmSet(p, 'fbref_odds_settings', old) });
    await page.click('#fd-watchlist-trigger');
    await page.click('[title="Settings (odds, leagues, backup)"]');
    const select = page.locator('#fd-saved-list-panel select.fd-book');
    assert.equal(await page.locator('#fd-saved-list-panel select:not(.fd-xg-show)').count(), 1, 'one bookmaker dropdown');
    assert.deepEqual(await select.locator('option').allTextContents(), ['1xBet (default)', 'Marathonbet']);
    assert.equal(await page.locator('#fd-saved-list-panel h4', { hasText: /The Odds API|OddsPapi/ }).count(), 0, 'no provider headings');

    await select.selectOption('marathonbet');
    assert.deepEqual(await page.locator('#fd-saved-list-panel select.fd-book option').allTextContents(), [
        'Marathonbet (default)',
        '1xBet',
    ]);
    const saved = await gmGet(page, 'fbref_odds_settings');
    assert.equal(saved.book, 'marathonbet');
    for (const k of ['region', 'bookmaker', 'oddspapiBookmaker', 'books213']) assert.equal(saved[k], undefined, `${k} dropped`);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Marathonbet as default: both providers ask Marathonbet first, 1xBet as the fallback', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const op = { 358: [opFixture('Richards Bay FC', 'Orlando Pirates', 358, '2026-12-16T13:30:00Z', [4.1, 3.2, 1.9], 0, ['1xbet'])] };
    const others = [
        'soccer_greece_super_league',
        'soccer_poland_ekstraklasa',
        'soccer_saudi_arabia_pro_league',
        'soccer_uefa_champs_league_women',
    ];
    const cups = ['soccer_italy_coppa_italia', 'soccer_spain_copa_del_rey', 'soccer_england_efl_cup'];
    const api = { [J1]: [event('Gamba Osaka', 'Kashiwa Reysol', 0, '2026-12-16T10:00:00Z')] };
    const { page, errors } = await open(ctx, PAGE, {
        api,
        oddspapi: op,
        before: p =>
            gmSet(p, 'fbref_odds_settings', { apiKey: 'k', oddspapiKey: 'x', book: 'marathonbet', disabled: [...others, ...cups] }),
    });
    await page.click('#fd-watchlist-trigger');
    await page.locator('.fd-odds-strip button').first().click();
    await page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''));
    const reqs = await page.evaluate(() => window.__reqs);
    assert.equal(reqs.find(r => r.path.includes(J1)).params.bookmakers, 'marathonbet,onexbet');
    const opOdds = reqs.filter(r => r.path === '/v4/odds-by-tournaments').map(r => r.params.bookmaker);
    assert.deepEqual(opOdds, ['marathonbet', '1xbet']);
    assert.match(await tipOf(page, 25, 0), /Marathonbet/);
    assert.match(await tipOf(page, 52, 0), /1xBet/, 'Richards Bay v Orlando Pirates: only 1xBet prices it');
    assert.deepEqual(errors, []);
    await ctx.close();
});
