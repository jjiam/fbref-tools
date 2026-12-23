// 2.11.0: a star in an exception league asks "Enable <league>?". Other leagues: no change (page rule).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmSet, gmGet, event } from './helpers/browser.js';
import { LEAGUES } from '../src/domain/odds/odds-leagues.js';

const PAGE = 'https://fbref.com/en/matches/2026-12-16';
const ROUTES = { '/en/matches/2026-12-16': 'daily-2026-12-16.html' };
const COPPA = 'soccer_italy_coppa_italia';
const COPA = 'soccer_spain_copa_del_rey';
const API = {
    [COPPA]: [event('Napoli', 'Fiorentina', 0, '2026-12-16T20:00:00Z')],
    [COPA]: [event('Castellon', 'Albacete', 1, '2026-12-16T18:00:00Z')],
};
const ALL = LEAGUES.map(l => l.key);
const settings = extra => p => gmSet(p, 'fbref_odds_settings', { apiKey: 'test-key', allLeagues: true, disabled: [], ...extra });
const oddsOf = (page, comp, i = 0) =>
    page.$$eval(
        `#sched_2026-2027_${comp} tbody tr`,
        (rows, n) => [...rows[n].querySelectorAll('td.fd-odds-col')].map(c => c.getAttribute('data-v')),
        i,
    );
const star = (page, comp, i = 0) => page.locator(`#sched_2026-2027_${comp} .fd-save-btn`).nth(i).click();
const reqs = page => page.evaluate(() => window.__reqs.map(r => r.path.split('/')[3]));

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

test('exception with kept odds: the popup says so; Enable fills the table from them, buying nothing', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    // Bought while Coppa Italia was allowed…
    const first = await open(ctx, PAGE, { api: API, before: settings({ disabled: ALL.filter(k => k !== COPPA) }) });
    await first.page.click('#fd-watchlist-trigger');
    await first.page.locator('.fd-odds-strip button').first().click();
    await first.page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''));
    // …then made an exception: the table hides its kept odds.
    const { page, errors } = await open(ctx, PAGE, { api: API, before: settings({ disabled: ALL }) });
    assert.equal(await page.locator('#sched_2026-2027_529 .fd-odds-col').count(), 0);

    await star(page, 529);
    const dialog = page.locator('.fd-enable-dialog');
    await dialog.waitFor();
    assert.equal(await dialog.locator('h3').textContent(), 'Enable Coppa Italia?');
    assert.match(await dialog.textContent(), /already kept \(fetched .* ago\).*No credits/);
    await dialog.locator('.fd-enable-yes').click();
    await page.locator('#sched_2026-2027_529 td.fd-odds-col').first().waitFor();
    assert.equal((await oddsOf(page, 529)).filter(Boolean).length, 6);
    assert.deepEqual(await reqs(page), [], 'nothing bought');
    assert.ok(!(await gmGet(page, 'fbref_odds_settings')).disabled.includes(COPPA), 'no longer an exception');
    const [saved] = await gmGet(page, 'fbref_watchlist_registry');
    assert.ok(saved.odds, 'the watchlist entry has the odds');
    assert.deepEqual([...first.errors, ...errors], []);
    await ctx.close();
});

test('exception without kept odds: "Not now" keeps it an exception; "Enable" buys the league and fills the table', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, PAGE, { api: API, before: settings({ disabled: [COPA] }) });
    const dialog = page.locator('.fd-enable-dialog');

    await star(page, 569, 0);
    await dialog.waitFor();
    assert.match(await dialog.textContent(), /will be fetched: 1 credit \(free if it has no games\)/);
    await dialog.locator('.fd-enable-no').click();
    assert.equal(await dialog.count(), 0);
    assert.deepEqual(await reqs(page), []);
    assert.deepEqual((await gmGet(page, 'fbref_odds_settings')).disabled, [COPA]);
    const list = await gmGet(page, 'fbref_watchlist_registry');
    assert.equal(list.length, 1, 'the game is saved anyway');
    assert.equal(list[0].odds, undefined);

    await star(page, 569, 1);
    await dialog.waitFor();
    await page.keyboard.press('Enter'); // Enable has the focus
    await page.waitForFunction(() => window.__reqs.length === 1);
    assert.deepEqual(await reqs(page), [COPA]);
    await page.locator('#sched_2026-2027_569 td.fd-odds-col[data-v]:not([data-v=""])').first().waitFor();
    assert.equal((await oddsOf(page, 569, 0)).filter(Boolean).length, 6, 'Castellón v Albacete');
    assert.deepEqual((await gmGet(page, 'fbref_odds_settings')).disabled, []);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a league that is not an exception: the star adds no fetch and no popup (the page rule covers it)', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, PAGE, { api: API, before: settings({}) });
    await star(page, 25, 0);
    await page.waitForTimeout(300);
    assert.deepEqual(await reqs(page), []);
    assert.equal(await page.locator('.fd-enable-dialog').count(), 0);
    assert.equal((await gmGet(page, 'fbref_watchlist_registry')).length, 1);
    assert.deepEqual(errors, []);
    await ctx.close();
});
