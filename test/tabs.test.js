// Analyze and Astro tabs: in FBref's tab switcher when it is displayed, in an exact replacement when FBref has none.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, fixture } from './helpers/browser.js';

const SMALL = '/en/stathead/matchup/teams/c8ad3091/37fcbb73/Trabzonspor-vs-Kocaelispor-History';
const FULL = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const NOW = { now: '2026-12-21T12:00:00' };
const ROUTES = { [SMALL]: 'matchup-trabzonspor-kocaelispor.html', [FULL]: 'matchup-helmond-emmen.html' };

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

test("a page without FBref's switcher gets an exact replacement with only Analyze and Astro, before the table", async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page } = await open(ctx, 'https://fbref.com' + SMALL);

    const sw = page.locator('.filter.switcher[data-controls="#switcher_games_history"]');
    assert.equal(await sw.count(), 1);
    assert.deepEqual(await sw.locator('> div > a').allTextContents(), ['Analyze', 'Astro']);
    assert.deepEqual(await sw.locator('> div > a').evaluateAll(a => a.map(x => x.className)), ['sr_preset', 'sr_preset']);
    assert.equal(await sw.locator('[data-hide], [data-show]').count(), 0, "none of FBref's show/hide attributes");
    assert.equal(await sw.evaluate(el => el.nextElementSibling.id), 'div_games_history_all', 'drawn right before the history table');
    assert.equal(await page.locator('#fd-btn').isVisible(), true);
    assert.equal(await page.locator('a[style*="fixed"]').count(), 0, 'no floating buttons');
    await ctx.close();
});

test('the tab whose panel is open is current; closing Astro clears it', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page } = await open(ctx, 'https://fbref.com' + SMALL);
    const cur = () => page.$$eval('[data-fd-switcher] > div.current > a', a => a.map(x => x.textContent));

    assert.deepEqual(await cur(), [], 'none current when the page loads');
    await page.click('#fd-btn');
    assert.equal(await page.locator('#fd-dashboard').count(), 1);
    assert.deepEqual(await cur(), ['Analyze']);
    await page.click('#fd-astro-btn');
    assert.equal(await page.locator('#fd-astro').count(), 1);
    assert.deepEqual(await cur(), ['Analyze', 'Astro']);
    await page.click('#fd-astro .fa-close');
    await page.waitForFunction(() => !document.querySelector('#fd-astro-wrap.current'));
    assert.deepEqual(await cur(), ['Analyze']);
    await ctx.close();
});

test("a page with FBref's switcher keeps the tabs inline and draws no replacement", async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page } = await open(ctx, 'https://fbref.com' + FULL);
    assert.equal(await page.locator('[data-fd-switcher]').count(), 0);
    assert.equal(await page.locator('.filter.switcher #fd-btn').textContent(), 'Analyze');
    assert.equal(await page.locator('.filter.switcher #fd-astro-btn').textContent(), 'Astro');
    assert.equal(await page.locator('.filter.switcher').count(), 1);
    await ctx.close();
});

test("FBref's switcher present but not displayed: the replacement is drawn", async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const html = fixture('matchup-helmond-emmen.html').replace(
        '<div class="filter switcher"',
        '<div style="display:none" class="filter switcher"',
    );
    await ctx.route('https://fbref.com' + FULL, r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    const { page } = await open(ctx, 'https://fbref.com' + FULL);
    assert.equal(await page.locator('[data-fd-switcher] a').count(), 2);
    assert.equal(await page.locator('#fd-btn').isVisible(), true);
    assert.equal(await page.locator('.filter.switcher:not([data-fd-switcher]) #fd-btn').count(), 0, 'not in the hidden original');
    await ctx.close();
});

test('no table at all: floating buttons are the last resort', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const html = fixture('matchup-trabzonspor-kocaelispor.html')
        .replace(/<table[\s\S]*<\/table>/, '')
        .replace('id="div_games_history_all"', '')
        .replace(/class="table_container[^"]*"/, '');
    await ctx.route('https://fbref.com' + SMALL, r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
    const { page } = await open(ctx, 'https://fbref.com' + SMALL);
    assert.equal(await page.locator('[data-fd-switcher]').count(), 0);
    const placed = id => page.locator(id).evaluate(a => [getComputedStyle(a).position, getComputedStyle(a).bottom]);
    assert.deepEqual(
        [await placed('#fd-btn'), await placed('#fd-astro-btn')],
        [
            ['fixed', '100px'],
            ['fixed', '150px'],
        ],
    );
    await ctx.close();
});
