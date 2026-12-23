// Women's competitions: "(Women)" + W badge wherever a competition is shown, and the odds switch.
// Uses a trimmed copy of FBref's page for Wednesday 16 December 2026, where FBref heads the Women's
// Champions League (competition 181) simply "Champions League".
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmGet, gmSet, event } from './helpers/browser.js';

const URL = 'https://fbref.com/en/matches/2026-12-16';
const ROUTES = { '/en/matches/2026-12-16': 'daily-2026-12-16.html', '/en/matches/2026-12-13': 'daily-2026-12-13.html' };
const API = {
    soccer_uefa_champs_league_women: [
        ['Manchester City Women', 'Landhaus Women'],
        ['Arsenal Women', 'Inter Milan Women'],
    ].map(([h, a], i) => event(h, a, i, '2026-12-16T20:00:00Z')),
    soccer_england_efl_cup: [['Crystal Palace', 'Sunderland']].map(([h, a], i) => event(h, a, i, '2026-12-16T19:30:00Z')),
};
const settings = extra => page => gmSet(page, 'fbref_odds_settings', { apiKey: 'test-key', ...extra });
const UWCL = '#sched_2026-2027_181';

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const badged = page =>
    page.$$eval('.section_heading h2', hs =>
        hs.filter(h => h.querySelector('.fbt-women')).map(h => h.textContent.replace(/\s+/g, ' ').trim()),
    );

test('daily page: W on the women\'s headings only; a starred game reads "Champions League (Women)"', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, URL);
    assert.deepEqual(await badged(page), ['Champions LeagueW', 'es Liga FW']);

    await page.locator(`${UWCL} .fd-save-btn`).first().click();
    const [saved] = await gmGet(page, 'fbref_watchlist_registry');
    assert.equal(saved.id, '2026-12-16|Champions League|Manchester City|Landhaus', 'the id is unchanged');
    assert.equal(saved.women, true);
    await page.click('#fd-watchlist-trigger');
    assert.match(await page.locator('.fd-watch-item .fd-match-meta').first().textContent(), /Champions League \(Women\)W$/);
    assert.equal(await page.locator('.fd-watch-item .fbt-women').count(), 1);

    // 13 December (saved without FBref's headings): a women's Serie A (208) game is flagged, a men's (11) is not.
    const p13 = await open(ctx, 'https://fbref.com/en/matches/2026-12-13');
    await p13.page.locator('#sched_2026-2027_208 .fd-save-btn').first().click();
    await p13.page.locator('#sched_2026-2027_11 .fd-save-btn').first().click();
    const flags = (await gmGet(p13.page, 'fbref_watchlist_registry')).filter(m => m.date === '2026-12-13').map(m => !!m.women);
    assert.deepEqual(flags, [true, false]);
    assert.deepEqual([...errors, ...p13.errors], []);
    await ctx.close();
});

test("odds: the Women's Champions League is fetched and matched; the switch leaves it out", async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, URL, { api: API, before: settings({}) });
    await page.click('#fd-watchlist-trigger');
    await page.locator('.fd-odds-strip button').first().click();
    await page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''), null, {
        timeout: 15000,
    });
    const leagues = (await page.evaluate(() => window.__reqs)).map(r => r.path.split('/')[3]);
    assert.ok(leagues.includes('soccer_uefa_champs_league_women'));
    // Manchester City v Landhaus (FBref) = Manchester City Women v Landhaus Women (feed).
    const first = await page.$$eval(`${UWCL} tbody tr`, rows =>
        [...rows[0].querySelectorAll('td.fd-odds-col')].map(c => c.getAttribute('data-v')),
    );
    assert.equal(first.length, 6);
    assert.ok(first.every(Boolean));
    await ctx.close();

    // Switched off: not requested, and greyed out in ⚙️ with its W badge.
    const ctx2 = await fbrefContext(browser, ROUTES);
    const p2 = await open(ctx2, URL, { api: API, before: settings({ includeWomen: false }) });
    await p2.page.click('#fd-watchlist-trigger');
    await p2.page.locator('.fd-odds-strip button').first().click();
    await p2.page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''), null, {
        timeout: 15000,
    });
    const off = (await p2.page.evaluate(() => window.__reqs)).map(r => r.path.split('/')[3]);
    assert.ok(off.includes('soccer_england_efl_cup'));
    assert.ok(!off.includes('soccer_uefa_champs_league_women'));
    assert.equal(await p2.page.locator(`${UWCL} .fd-odds-col`).count(), 0);

    await p2.page.click('[title="Settings (odds, leagues, backup)"]');
    const sw = p2.page.locator('label', { hasText: "Include women's competitions" });
    assert.equal(await sw.locator('input').isChecked(), false);
    const uwcl = p2.page.locator('.fd-league-list label', { hasText: 'Champions League (Women)' });
    assert.equal(await uwcl.locator('input').isDisabled(), true);
    assert.equal(await uwcl.locator('.fbt-women').count(), 1);
    assert.deepEqual([...errors, ...p2.errors], []);
    await ctx2.close();
});

test("head-to-head page: W on the DD and Astro titles for a women's matchup only", async () => {
    const OXF = '/en/stathead/matchup/teams/604617a2/03d10d77/Oxford-United-vs-Doncaster-Rovers-History';
    const MEN = '/en/stathead/matchup/teams/604617a2/03d10d77/Men-History';
    const ctx = await fbrefContext(
        browser,
        { [OXF]: 'matchup-oxford-doncaster-women.html', [MEN]: 'matchup-oxford-doncaster.html' },
        { now: '2026-12-14T12:00:00' },
    );
    const { page, errors } = await open(ctx, 'https://fbref.com' + OXF, { mock: [['.', { results: { bindings: [] }, search: [] }]] });
    await page.click('#fd-btn');
    assert.equal(await page.locator('#fd-dashboard .fd-title .fbt-women').count(), 1);
    await page.click('#fd-astro-btn');
    assert.equal(await page.locator('#fd-astro .fa-title .fbt-women').count(), 1);

    const men = await open(ctx, 'https://fbref.com' + MEN, { mock: [['.', { results: { bindings: [] }, search: [] }]] });
    await men.page.click('#fd-btn');
    assert.equal(await men.page.locator('#fd-dashboard .fd-title .fbt-women').count(), 0);
    assert.deepEqual([...errors, ...men.errors], []);
    await ctx.close();
});

test("head-to-head page: the men's kept odds are not shown on the women's page of the same clubs", async () => {
    // Both games kick off at 19:45 UTC on 15 December 2026.
    const price = p => ({ avg: p, best: { price: p, book: '1xBet' }, n: 1 });
    const h2h = { home: price(2), draw: price(3), away: price(4) };
    const men = { id: '1', home: 'Doncaster Rovers', away: 'Oxford United', start: '2026-12-15T19:45:00Z', source: '1xBet', books: 1, h2h };
    const oddsOn = async file => {
        const path = '/en/stathead/matchup/teams/aaaaaaaa/bbbbbbbb/x';
        const ctx = await fbrefContext(browser, { [path]: file }, { now: '2026-12-14T09:00:00' });
        ctx.__gm.fbref_odds_leagues = JSON.stringify({ soccer_england_league1: { at: 1, dates: ['2026-12-15'], events: [men] } });
        const { page, errors } = await open(ctx, 'https://fbref.com' + path);
        await page.locator('#fd-xg .fd-xg-top').waitFor();
        const shown = await page.locator('#fd-xg .fd-xg-odds').count();
        assert.deepEqual(errors, []);
        await ctx.close();
        return shown;
    };
    assert.equal(await oddsOn('matchup-oxford-doncaster.html'), 1);
    assert.equal(await oddsOn('matchup-oxford-doncaster-women.html'), 0);
});
