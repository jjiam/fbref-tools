// Daily page: stars, watchlist, odds columns, selected odds, settings.
// Uses a trimmed copy of FBref's real page for Sunday 13 December 2026.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmGet, gmSet, event } from './helpers/browser.js';

const URL = 'https://fbref.com/en/matches/2026-12-13';
const ROUTES = { '/en/matches/2026-12-13': 'daily-2026-12-13.html' };

// Odds API stand-in: full names, one EPL fixture with home/away swapped, one fixture not on the page.
const API = {
    soccer_epl: [
        ['Brighton and Hove Albion', 'Everton'],
        ['Sunderland', 'Nottingham Forest'],
        ['Arsenal', 'Bournemouth'],
        ['Coventry City', 'Aston Villa'],
        ['Manchester United', 'Crystal Palace'],
        ['Liverpool', 'Chelsea'],
    ].map(([h, a], i) => event(h, a, i)),
    soccer_italy_serie_a: [
        ['Lazio', 'AS Roma'],
        ['Inter Milan', 'Torino'],
        ['Parma', 'Fiorentina'],
        ['Napoli', 'AC Milan'],
    ].map(([h, a], i) => event(h, a, i)),
};
// disabled = exceptions; "All leagues on the page" on.
const withKey = disabled => page => gmSet(page, 'fbref_odds_settings', { apiKey: 'test-key', disabled, allLeagues: true });

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const oddsRow = (page, table, i) =>
    page.$$eval(`#${table} tbody tr`, (rows, n) => [...rows[n].querySelectorAll('td.fd-odds-col')].map(c => c.getAttribute('data-v')), i);

test('stars every fixture row and keeps the watchlist', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, URL);
    const rows = await page.locator('table.stats_table tbody tr').count();
    assert.equal(await page.locator('.fd-save-btn').count(), rows);
    // The star sits alone in the notes cell and adds no text (CSV export stays clean).
    const notes = page.locator('#sched_2026-2027_9 tbody tr').first().locator('[data-stat="notes"]');
    assert.equal(await notes.locator('.fd-save-btn').count(), 1);
    assert.equal((await notes.textContent()).trim(), '');

    await page.locator('#sched_2026-2027_9 .fd-save-btn').nth(2).click();
    const list = await gmGet(page, 'fbref_watchlist_registry');
    assert.equal(list.length, 1);
    assert.equal(list[0].id, '2026-12-13|Premier League|Arsenal|Bournemouth', 'competition name has no flag text');
    assert.match(list[0].time, /^\d{1,2}:\d{2}/, 'kick-off time saved');
    assert.equal(await page.locator('#fd-watchlist-trigger .fd-badge').textContent(), '1');

    await page.click('#fd-watchlist-trigger');
    assert.equal(await page.locator('.fd-watch-item').count(), 1);
    assert.match(await page.locator('.fd-watch-item .fd-match-title').textContent(), /Arsenal vs Bournemouth/);
    assert.equal(await page.locator('.fd-watch-item').getByText('Upcoming').count(), 0, '"Upcoming" was removed');

    await page.locator('.fd-remove-btn').click();
    assert.equal((await gmGet(page, 'fbref_watchlist_registry')).length, 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('fetches odds only for enabled leagues with games, then fills six columns', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, URL, { api: API, before: withKey(['soccer_japan_j_league']) });

    await page.click('#fd-watchlist-trigger');
    const fetchBtn = page.locator('.fd-odds-strip button').first();
    assert.match(await fetchBtn.textContent(), /^Fetch odds \(\d+ cr\)$/);
    await fetchBtn.click();
    await page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''), null, {
        timeout: 15000,
    });

    const reqs = await page.evaluate(() => window.__reqs);
    const leagues = reqs.map(r => r.path.split('/')[3]);
    assert.ok(leagues.includes('soccer_epl'));
    assert.ok(!leagues.includes('soccer_japan_j_league'), 'a disabled league is not requested');
    assert.ok(reqs.every(r => r.params.markets === 'h2h' && r.params.bookmakers === 'onexbet,marathonbet' && r.key === 'test-key'));

    // Brighton v Everton (row 0) and the swapped Crystal Palace v Manchester Utd (row 4).
    assert.deepEqual(await oddsRow(page, 'sched_2026-2027_9', 0), ['2.00', '3.30', '3.50', '1.25', '1.27', '1.70']);
    assert.deepEqual(await oddsRow(page, 'sched_2026-2027_9', 4), ['3.90', '3.30', '2.40', '1.79', '1.49', '1.39']);
    const labels = await page.$$eval('#sched_2026-2027_9 thead th.fd-odds-col', hs => hs.map(h => h.getAttribute('data-label')));
    assert.deepEqual(labels, ['1', 'X', '2', '1X', '12', 'X2']);
    // No columns on uncovered (women's Serie A, Croatian) or disabled (J1) competitions.
    for (const id of ['208', '63', '25']) assert.equal(await page.locator(`#sched_2026-2027_${id} .fd-odds-col`).count(), 0, `table ${id}`);
    // Values are drawn by CSS, so the cells hold no text.
    assert.equal(await page.locator('#sched_2026-2027_9 td.fd-odds-col').first().textContent(), '');
    assert.equal((await gmGet(page, 'fbref_odds_credits')).remaining < 500, true);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('selecting an odd: one per match, shared by table and watchlist', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page } = await open(ctx, URL, { api: API, before: withKey([]) });
    await page.click('#fd-watchlist-trigger');
    await page.locator('.fd-odds-strip button').first().click();
    await page.waitForFunction(() => document.querySelector('#sched_2026-2027_9 td.fd-odds-col')?.getAttribute('data-v'), null, {
        timeout: 15000,
    });

    const row = page.locator('#sched_2026-2027_9 tbody tr').nth(2); // Arsenal v Bournemouth
    await row.locator('.fd-save-btn').click();
    await row.locator('td.fd-odds-col').nth(3).click(); // 1X
    const id = '2026-12-13|Premier League|Arsenal|Bournemouth';
    assert.deepEqual(await gmGet(page, 'fbref_odds_picks'), { [id]: '1X' });
    assert.equal(await row.locator('td.fd-picked').count(), 1);
    assert.equal(await page.locator('.fd-watch-item .fd-pill.fd-picked .fd-pill-k').textContent(), '1X');

    await page.locator('.fd-watch-item .fd-pill').first().click(); // switch to 1 from the watchlist
    assert.deepEqual(await gmGet(page, 'fbref_odds_picks'), { [id]: '1' });
    assert.equal(await row.locator('td.fd-odds-col').first().getAttribute('class'), 'fd-odds-col fd-pickable fd-picked');

    await row.locator('td.fd-odds-col').first().click(); // click again: deselect
    assert.deepEqual(await gmGet(page, 'fbref_odds_picks'), {});
    await ctx.close();
});

test('an exception stays off even with "All leagues on the page" on', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page } = await open(ctx, URL, { before: withKey(['soccer_epl']) });
    assert.equal(await page.locator('#sched_2026-2027_9 .fd-odds-col').count(), 0, 'EPL is an exception');
    await page.click('#fd-watchlist-trigger');
    await page.click('#fd-saved-list-panel .fd-panel-header button[title^="Settings"]');
    assert.equal(await page.locator('label.fd-master input').isChecked(), true);
    const epl = page.locator('.fd-league-list label').filter({ hasText: /^Premier League/ });
    assert.equal(await epl.locator('.fd-exception').count(), 1);
    await epl.locator('input').check();
    assert.deepEqual((await gmGet(page, 'fbref_odds_settings')).disabled, []);
    assert.ok((await page.locator('#sched_2026-2027_9 .fd-odds-col').count()) > 0, 'EPL columns back');
    assert.equal(await page.locator('.fd-league-list input:disabled').count(), 0, 'the list is never greyed out');
    await ctx.close();
});

test('old saves are migrated to the new id', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const legacy = { id: '2026-12-13|eng Premier League|Arsenal|Bournemouth', date: '2026-12-13', home: 'Arsenal', away: 'Bournemouth' };
    const { page } = await open(ctx, URL, { before: p => gmSet(p, 'fbref_watchlist_registry', JSON.stringify([legacy])) });
    const list = await gmGet(page, 'fbref_watchlist_registry');
    assert.equal(list.length, 1);
    assert.equal(list[0].id, '2026-12-13|Premier League|Arsenal|Bournemouth');
    assert.equal(list[0].comp, 'Premier League');
    await ctx.close();
});
