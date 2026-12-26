// Head-to-head page: Analyze tab, Day Numbers panel, power dates, and the ⚡ back on the daily page.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmGet } from './helpers/browser.js';

const MATCHUP = '/en/stathead/matchup/teams/e4a775cb/8ef52968/Nottingham-Forest-vs-Sunderland-History';
const ROUTES = {
    '/en/matches/2026-12-13': 'daily-2026-12-13.html',
    [MATCHUP]: 'matchup-sunderland-forest.html',
    '/en/matches/abcd1234/Sunderland-Nottingham-Forest-Match-Report': 'matchup-sunderland-forest.html',
};

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

// The head-to-head page with a day analysed: "exact", or "" for the reduced sum.
const analysed = async (day, mode) => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    await page.click('#fd-btn');
    await page.fill('#fd-input', day);
    await page.click(mode === 'exact' ? '#fd-analyze-exact-btn' : '#fd-analyze-btn');
    return { ctx, page, errors };
};

test('the Analyze tab opens the Day Numbers panel with the page’s played matches', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);

    assert.equal(await page.locator('.filter #fd-btn').textContent(), 'Analyze', "tab sits in FBref's tab row");
    assert.equal(await page.locator('#fd-saved-list-panel').count(), 0, 'no watchlist on this page');
    await page.click('#fd-btn');
    assert.match(await page.locator('.fd-parsed').textContent(), /Parsed 6 matches/, 'unplayed row is skipped');
    assert.equal(await page.locator('.fd-badge').count(), 6);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('exact analysis: matches on that day, the power date, and a team’s details on a click', async () => {
    const { ctx, page, errors } = await analysed('13', 'exact');
    assert.equal(await page.locator('.fd-hist .fd-date').count(), 4);
    assert.match(await page.locator('#fd-power').textContent(), /Power dates found 1 \(12-13\)/);
    assert.deepEqual(await page.$$eval('.fd-hist .fd-venue', v => v.map(x => x.textContent)), [
        'Town Ground',
        'Newcastle Road',
        'City Ground',
        'Roker Park',
    ]);

    await page.locator('.fd-team-card').first().click();
    assert.equal(await page.locator('.fd-col').count(), 3);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('reduced-sum analysis: matches on every day with the same digit sum', async () => {
    const { ctx, page, errors } = await analysed('22', ''); // 2+2 = 4 → days 4, 13, 22, 31
    assert.match(await page.locator('.fd-mode').textContent(), /Matches DD: 4, 13, 22, 31/);
    assert.equal(await page.locator('.fd-hist .fd-date').count(), 6);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a day that does not exist is refused', async () => {
    const { ctx, page, errors } = await analysed('40', '');
    assert.match(await page.locator('.fd-error').textContent(), /between 1 and 31/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a power date found on the matchup page shows ⚡ in the daily watchlist', async () => {
    const ctx = await fbrefContext(browser, ROUTES);

    const daily1 = await open(ctx, 'https://fbref.com/en/matches/2026-12-13');
    await daily1.page.locator('#sched_2026-2027_9 tbody tr').nth(1).locator('.fd-save-btn').click(); // Sunderland v Forest
    await daily1.page.close();

    const m = await open(ctx, 'https://fbref.com' + MATCHUP);
    await m.page.click('#fd-btn');
    await m.page.fill('#fd-input', '13');
    await m.page.click('#fd-analyze-exact-btn');
    const power = await gmGet(m.page, 'fbt_powerDates');
    assert.deepEqual(Object.keys(power), ['8ef52968/e4a775cb']);
    assert.equal(power['8ef52968/e4a775cb'].powerDate, '12-13');
    // A later analysis with no hits must not erase it.
    await m.page.fill('#fd-input', '20');
    await m.page.click('#fd-analyze-exact-btn');
    assert.equal((await gmGet(m.page, 'fbt_powerDates'))['8ef52968/e4a775cb'].powerDate, '12-13');
    await m.page.close();

    const daily2 = await open(ctx, 'https://fbref.com/en/matches/2026-12-13');
    await daily2.page.click('#fd-watchlist-trigger');
    const title = daily2.page.locator('.fd-watch-item .fd-match-info');
    assert.match(await title.textContent(), /^Sunderland vs Nottingham⚡/, '⚡ after the match title');
    assert.match(await daily2.page.locator('.fd-power').getAttribute('title'), /Power date 12-13: 1 match on that day/);
    await ctx.close();
});

test('match report pages run neither module', async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/abcd1234/Sunderland-Nottingham-Forest-Match-Report');
    assert.equal(await page.locator('.fd-save-btn, #fd-watchlist-trigger, #fd-btn').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the date details mark the power dates, and only those, with an arrow: exact day and family', async () => {
    // "Now" is December: 1903-12-13 is the one meeting on 13 December.
    const marked = page =>
        page.$$eval('.fd-col-item', all =>
            all.filter(e => e.querySelector('.fd-power-mark')).map(e => e.querySelector('strong').textContent),
        );
    for (const mode of ['exact', '']) {
        const { ctx, page, errors } = await analysed('13', mode);
        for (const team of [0, 1]) {
            await page.locator('.fd-team-card').nth(team).click();
            assert.deepEqual(await marked(page), ['1903-12-13'], `${mode} ${team}`);
        }
        assert.equal(await page.locator('.fd-power-mark').evaluate(e => getComputedStyle(e, '::before').content), '"←"');
        // Another day: no power date, no arrow.
        await page.fill('#fd-input', '4');
        await page.click('#fd-analyze-btn');
        await page.locator('.fd-team-card').first().click();
        assert.ok((await page.locator('.fd-col-item').count()) > 0);
        assert.deepEqual(await marked(page), []);
        assert.deepEqual(errors, []);
        await ctx.close();
    }
});

test('Spatial: the last 5 games always, and the rows left by FBref’s "Show Only Selected Rows" until all are shown again', async () => {
    const { ctx, page, errors } = await analysed('13', 'exact');
    // What FBref's script does (sr_st_statline_rowHighlight, sr_st_statline_rowSelect).
    const pick = wanted =>
        page.evaluate(dates => {
            for (const row of document.querySelectorAll('table.stats_table tbody tr'))
                row.classList.toggle('rowSum', dates === 'all' || dates.some(d => row.textContent.includes(d)));
        }, wanted);
    const isolate = on => page.evaluate(v => document.querySelector('table.stats_table').classList.toggle('isolate', v), on);
    const words = async () => (await page.locator('#fd-spatial').innerText()).replace(/\s+/g, ' ').trim();
    // Newest first: draw, Nottingham, Sunderland, Nottingham, draw.
    const ANY = 'Spatial any (last 5 games) Nottingham 2 Sunderland 1 Draw 2 🧪 weighted Nottingham 40% Sunderland 20% Draw 40%';

    await pick('all'); // the fixture still to be played as well
    assert.equal(await words(), ANY, 'picked only: not yet');
    await isolate(true);
    const all = await words();
    assert.match(
        all,
        /^Spatial exact \(6 selected rows\) Nottingham 2 Sunderland 2 Draw 2 🧪 weighted Nottingham \d+% Sunderland \d+% Draw \d+% /,
    );
    assert.ok(all.endsWith(ANY));
    // They stay the last part of the results when another day is analysed, or something else is typed.
    for (const day of ['4', 'x']) {
        await page.fill('#fd-input', day);
        await page.click('#fd-analyze-btn');
        assert.equal(await page.locator('#fd-results-area > :last-child').getAttribute('id'), 'fd-spatial');
        assert.equal(await words(), all);
    }
    await isolate(false);
    assert.equal(await words(), ANY);
    await pick(['1903-12-13']);
    await isolate(true);
    assert.ok(
        (await words()).startsWith(
            'Spatial exact (1 selected row) Nottingham 1 Sunderland 0 Draw 0 🧪 weighted Nottingham 100% Sunderland 0% Draw 0% ',
        ),
    );
    assert.deepEqual(errors, []);
    await ctx.close();
});
