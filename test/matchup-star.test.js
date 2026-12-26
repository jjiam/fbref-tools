// The ☆ beside the odds on head-to-head pages: the same as the one on the day's matches (src/pages/matchup-star.js).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, settled, fixture, fromOtherTab, gmGet, gmSet } from './helpers/browser.js';

const DAY = '/en/matches/2026-12-17';
const GAME = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const ROUTES = { [DAY]: 'daily-2026-12-17.html', [GAME]: 'matchup-braga-egnatia.html' };
const NOW = { now: '2026-12-17T14:30:00' };
const MOCK = [
    ['xgaura\\.com/today-predictions', fixture('xgaura-today-2026-12-17.html')],
    ['xgaura\\.com/', '<html></html>'],
];
const h2h = { home: 1.36, draw: 4.9, away: 8.5 };
const EVENT = { id: '1', home: 'Braga', away: 'FK Egnatia', start: '2026-12-17T20:00:00.000Z', source: '1xBet', h2h };

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const seed = async page => {
    const at = Date.parse('2026-12-17T13:00:00Z');
    await gmSet(page, 'fbt_oddsSettings', { apiKey: 'k' });
    await gmSet(page, 'fbt_keptOdds', { soccer_uefa_europa_conference_league: { at, dates: ['2026-12-17'], events: [EVENT] } });
    await gmSet(page, 'fbt_powerDates', { '3ae11b52/69d84c29': { url: '/x', powerDate: '12-17', count: 2, savedAt: at } });
};
const openPage = async (ctx, path, first) => {
    const { page, errors } = await open(ctx, `https://fbref.com${path}`, { mock: MOCK, before: first });
    await settled(page, 900);
    return { page, errors };
};
// The day's matches, with a click on the game's Head-to-Head link (staying on the page).
const openDay = async ctx => {
    const day = await openPage(ctx, DAY, seed);
    await day.page.evaluate(() => document.addEventListener('click', e => e.target.closest('a') && e.preventDefault()));
    await day.page.locator('a[href*="/matchup/teams/69d84c29/3ae11b52/"]').first().click();
    await settled(day.page, 400);
    return day;
};
const star = page => page.locator('#fd-xg .fd-save-btn');
const saved = async page => (await gmGet(page, 'fbt_watchlist')).map(m => ({ ...m, savedAt: 0 }));

test('a game starred here is saved just as from the day’s matches: no second copy, and the same star there', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const day = await openDay(ctx);
    const there = day.page.locator('table.stats_table .fd-save-btn').first();
    await there.click();
    const fromDay = await saved(day.page);
    assert.equal(fromDay.length, 1);
    assert.ok(fromDay[0].odds && fromDay[0].power, 'with its odds and power date');
    await there.click();
    assert.deepEqual(await saved(day.page), []);
    await day.page.close();

    const { page, errors } = await openPage(ctx, GAME);
    assert.equal(await star(page).getAttribute('aria-pressed'), 'false');
    await star(page).click();
    assert.equal(await star(page).getAttribute('title'), 'Remove from watchlist');
    const fromHere = await saved(page);
    assert.deepEqual(fromHere, fromDay);
    assert.deepEqual(errors, []);
    await page.close();

    const again = await openPage(ctx, DAY);
    assert.equal(await again.page.locator('table.stats_table .fd-save-btn').first().getAttribute('aria-pressed'), 'true');
    assert.equal((await saved(again.page)).length, 1);
    await ctx.close();
});

test('starred already: filled; another click removes it; a change in another tab is followed', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const day = await openDay(ctx);
    await day.page.locator('table.stats_table .fd-save-btn').first().click();
    const list = await gmGet(day.page, 'fbt_watchlist');
    await day.page.close();

    const { page } = await openPage(ctx, GAME);
    assert.equal(await star(page).getAttribute('aria-pressed'), 'true');
    await star(page).click();
    assert.deepEqual(await gmGet(page, 'fbt_watchlist'), []);
    await fromOtherTab(page, 'fbt_watchlist', list);
    assert.equal(await star(page).getAttribute('aria-pressed'), 'true');
    // Picking an odd draws the odds again; the star stays.
    await page.locator('#fd-xg .fd-xg-odds .fd-pickable').first().click();
    assert.equal(await star(page).count(), 1);
    await ctx.close();
});

test('opened without the day’s matches: no star, as the game could be saved twice', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page, errors } = await openPage(ctx, GAME, seed);
    assert.equal(await page.locator('#fd-xg .fd-xg-odds').count(), 1);
    assert.equal(await star(page).count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});
