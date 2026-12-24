// Daily page: what keeps the watchlist right — un-starring, clearing, other tabs, tables FBref adds later, the "today"
// page without a date in its address — and the odds switches in ⚙️.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmGet, gmSet, fromOtherTab } from './helpers/browser.js';

const URL = 'https://fbref.com/en/matches/2026-12-13';
const ROUTES = { '/en/matches/2026-12-13': 'daily-2026-12-13.html', '/en/matches/': 'daily-2026-12-13.html' };
const LIST = 'fbref_watchlist_registry';
const EPL = '#sched_2026-2027_9';
const ARSENAL = '2026-12-13|Premier League|Arsenal|Bournemouth'; // third row
const match = (id, more = {}) => {
    const [date, comp, home, away] = id.split('|');
    return { id, date, comp, home, away, time: '', score: '', notes: '', url: '', ...more };
};
const KEY = { apiKey: 'test-key' };

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

// Opens the daily page with these values in storage, runs `check`, and expects no script errors.
async function onPage(check, { url = URL, store = {}, now, api, prepare = () => {} } = {}) {
    const ctx = await fbrefContext(browser, ROUTES, now ? { now } : {});
    const seed = async page => {
        for (const [k, v] of Object.entries(store)) await gmSet(page, k, v);
        await page.evaluate(prepare);
    };
    const { page, errors } = await open(ctx, url, { before: seed, api });
    const star = i => page.locator(`${EPL} tbody tr`).nth(i).locator('.fd-save-btn');
    await check({ page, star, list: () => gmGet(page, LIST), count: () => page.locator('#fd-watchlist-trigger .fd-badge').innerText() });
    assert.deepEqual(errors, []);
    await ctx.close();
}
const openSettings = async page => {
    await page.click('#fd-watchlist-trigger');
    await page.click('#fd-saved-list-panel [title^="Settings"]');
};

test('☆ again removes the match: from the list, the count, the row and the open panel; the others stay', async () => {
    await onPage(async ({ page, star, list, count }) => {
        await star(2).click();
        await star(0).click();
        await page.click('#fd-watchlist-trigger');
        assert.equal(await star(2).getAttribute('aria-label'), 'Remove from watchlist');
        assert.equal(await page.locator(`${EPL} tr.fd-saved-row`).count(), 2);
        await star(2).click();
        assert.deepEqual(
            (await list()).map(m => m.id),
            ['2026-12-13|Premier League|Brighton|Everton'],
        );
        assert.equal(await star(2).getAttribute('aria-label'), 'Add to watchlist');
        assert.equal(await star(2).getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator(`${EPL} tr.fd-saved-row`).count(), 1);
        assert.equal(await page.locator('.fd-watch-item').count(), 1);
        assert.equal(await count(), '1');
        await star(0).click();
        assert.equal(await page.locator('#fd-watchlist-trigger .fd-badge').isVisible(), false, 'no badge at 0');
    });
});

test('🧹 removes matches from before today, 🗑️ all of them; both ask first', async () => {
    const list = [match('2026-12-12|Serie A|A|B'), match('2026-12-13|Serie A|C|D'), match('2026-12-20|Serie A|E|F')];
    await onPage(
        async ({ page, list: saved }) => {
            const homes = async () => (await saved()).map(m => m.home);
            await page.click('#fd-watchlist-trigger');
            const past = page.locator('[title="Remove matches from before today"]');
            const all = page.locator('[title="Clear all"]');
            page.once('dialog', d => d.dismiss());
            await past.click();
            page.once('dialog', d => d.dismiss());
            await all.click();
            assert.deepEqual(await homes(), ['A', 'C', 'E'], 'dismissed: nothing removed');
            page.once('dialog', d => d.accept());
            await past.click();
            assert.deepEqual(await homes(), ['C', 'E'], "today's match stays");
            assert.equal(await past.isDisabled(), true);
            page.once('dialog', d => d.accept());
            await all.click();
            assert.deepEqual(await homes(), []);
            assert.equal(await all.isDisabled(), true);
        },
        { store: { [LIST]: list } },
    );
});

// "/en/matches/" shows today by FBref's clock, which may be another day than the visitor's.
for (const [how, prepare, date] of [
    ['its heading', () => {}, '2026-12-13'],
    ['the "previous day" link', () => document.querySelector('h1').remove(), '2026-12-13'],
    ['the "next day" link', () => document.querySelectorAll('h1, .prevnext a.prev').forEach(n => n.remove()), '2026-12-13'],
    ['your own date, if the page says nothing', () => document.querySelectorAll('h1, .prevnext').forEach(n => n.remove()), '2026-12-15'],
]) {
    test(`the "today" page without a date in its address takes the date from ${how}`, async () => {
        const at = async ({ star, list }) => {
            await star(2).click();
            const [saved] = await list();
            assert.equal(saved.date, date);
            assert.equal(saved.id, `${date}|Premier League|Arsenal|Bournemouth`);
        };
        await onPage(at, { url: 'https://fbref.com/en/matches/', now: '2026-12-15T09:00:00', prepare });
    });
}

test('another tab changes the watchlist or a selected odd: stars, count, panel and odds follow', async () => {
    const at = Date.parse('2026-12-13T08:00:00');
    const price = p => ({ avg: p, best: { price: p, book: '1xBet' }, n: 1 });
    const h2h = { home: price(2), draw: price(3), away: price(4) };
    const kept = { id: '1', home: 'Arsenal', away: 'Bournemouth', start: '2026-12-13T14:00:00Z', source: '1xBet', books: 1, h2h };
    await onPage(
        async ({ page, star, count }) => {
            await page.click('#fd-watchlist-trigger');
            await fromOtherTab(page, LIST, [match(ARSENAL)]);
            assert.equal(await star(2).getAttribute('aria-pressed'), 'true');
            assert.equal(await count(), '1');
            assert.equal(await page.locator('.fd-watch-item').count(), 1);
            await fromOtherTab(page, LIST, []);
            assert.equal(await star(2).getAttribute('aria-pressed'), 'false');
            assert.equal(await page.locator('.fd-watch-item').count(), 0);

            const cells = page.locator(`${EPL} tbody tr`).nth(2).locator('td.fd-odds-col');
            assert.match(await cells.nth(1).getAttribute('class'), /fd-pickable/);
            await fromOtherTab(page, 'fbref_odds_picks', { [ARSENAL]: 'X' });
            assert.match(await cells.nth(1).getAttribute('class'), /fd-picked/);
            await fromOtherTab(page, 'fbref_odds_picks', {});
            assert.doesNotMatch(await cells.nth(1).getAttribute('class'), /fd-picked/);
        },
        { store: { fbref_odds_settings: KEY, fbref_odds_leagues: { soccer_epl: { at, events: [kept], dates: [] } } } },
    );
});

test('a power date found in another tab puts ⚡ on the saved match', async () => {
    await onPage(
        async ({ page, list }) => {
            await page.click('#fd-watchlist-trigger');
            assert.equal(await page.locator('.fd-power').count(), 0);
            const href = await page
                .locator(`${EPL} tbody tr`)
                .nth(2)
                .locator('a[href*="/stathead/matchup/teams/"]')
                .first()
                .getAttribute('href');
            const pair = href
                .match(/teams\/([0-9a-f]{8})\/([0-9a-f]{8})/)
                .slice(1, 3)
                .sort()
                .join('/');
            const found = { url: '/x', powerDate: '12-13', count: 2, savedAt: Date.parse('2026-12-13T09:00:00') };
            await fromOtherTab(page, 'fbref_power_dates', { [pair]: found });
            assert.equal(await page.locator('.fd-power').count(), 1);
            assert.deepEqual((await list())[0].power, { date: '12-13', count: 2, url: '/x' });
        },
        { store: { [LIST]: [match(ARSENAL)] } },
    );
});

test('a saved match takes the new score, notes and time from its page, and keeps the rest', async () => {
    const saved = match(ARSENAL, { time: '00:00', savedAt: 5, url: 'https://fbref.com/en/matches/abc', mine: 'kept' });
    const other = match('2026-12-14|Serie A|C|D');
    const prepare = () => {
        const row = document.querySelectorAll('#sched_2026-2027_9 tbody tr')[2];
        row.querySelector('[data-stat="score"]').textContent = '2–1';
        row.querySelector('[data-stat="notes"]').textContent = 'Extra time';
    };
    await onPage(
        async ({ list }) => {
            const [m, rest] = await list();
            assert.equal(m.score, '2–1');
            assert.equal(m.notes, 'Extra time');
            assert.match(m.time, /^\d{1,2}:\d{2}/);
            assert.notEqual(m.time, '00:00');
            assert.equal(m.savedAt, 5);
            assert.equal(m.mine, 'kept');
            assert.ok(m.url, 'the link stays when the page has none');
            assert.deepEqual(rest, other);
        },
        { store: { [LIST]: [saved, other] }, prepare },
    );
});

test('tables and rows FBref adds later get their stars, once', async () => {
    await onPage(async ({ page, star, list }) => {
        const stars = await page.locator('.fd-save-btn').count();
        await page.evaluate(sel => {
            const wrap = document.querySelector(sel).closest('.table_wrapper');
            const late = wrap.cloneNode(true);
            late.querySelectorAll('.fd-save-btn').forEach(n => n.remove());
            late.querySelector('table').id = 'sched_2026-2027_10';
            late.querySelector('caption a').textContent = 'Championship';
            wrap.after(late);
        }, EPL);
        const rows = await page.locator(`${EPL} tbody tr`).count();
        await page.waitForFunction(n => document.querySelectorAll('.fd-save-btn').length === n, stars + rows);
        await page.locator('#sched_2026-2027_10 .fd-save-btn').first().click();
        assert.equal((await list())[0].id, '2026-12-13|Championship|Brighton|Everton');
        await star(0).click();
        assert.equal((await list()).length, 2);
    });
});

test('⚙️ odds switches: show odds, women, all leagues, and fetch when the page opens', async () => {
    await onPage(
        async ({ page }) => {
            const settings = () => gmGet(page, 'fbref_odds_settings');
            const box = text => page.locator('#fd-saved-list-panel label', { hasText: text }).locator('input').first();
            const columns = () => page.locator(`${EPL} th.fd-odds-col`).count();
            await openSettings(page);
            assert.equal(await columns(), 6);
            await box('Show leagues').click();
            assert.equal((await settings()).enabled, false);
            assert.equal(await columns(), 0, 'no odds columns');
            await box('Show leagues').click();
            assert.equal(await columns(), 6);
            await box("Include women's").click();
            assert.equal((await settings()).includeWomen, false);
            await box('Fetch odds au').click();
            assert.equal((await settings()).autoFetch, true);
            await page.locator('label.fd-master input').click();
            assert.equal((await settings()).allLeagues, false);
            assert.equal(await page.locator('.fd-league-buy').count(), 1, 'an Odds button on the heading');
            assert.deepEqual(await page.evaluate(() => window.__reqs), [], 'a switch buys nothing');
        },
        {
            store: { fbref_odds_settings: KEY },
            // The saved page has no competition headings.
            prepare: () =>
                document
                    .querySelector('#all_sched_2026-2027_9')
                    .insertAdjacentHTML('afterbegin', '<div class="section_heading"><h2>Premier League</h2></div>'),
        },
    );
    const buys = ({ page }) => page.waitForFunction(() => window.__reqs.length > 0);
    await onPage(buys, { api: {}, store: { fbref_odds_settings: { ...KEY, autoFetch: true } } });
    const buysNothing = async ({ page }) => assert.deepEqual(await page.evaluate(() => window.__reqs), []);
    await onPage(buysNothing, { api: {}, now: '2026-12-14T09:00:00', store: { fbref_odds_settings: { ...KEY, autoFetch: true } } });
});

test('a failed fetch is reported in the odds line, and the page can try again', async () => {
    await onPage(
        async ({ page }) => {
            await page.click('#fd-watchlist-trigger');
            await page.evaluate(() => {
                window.GM_xmlhttpRequest = o => setTimeout(o.onerror, 10);
            });
            const fetchOdds = page.locator('.fd-odds-strip button').first();
            await fetchOdds.click();
            const line = page.locator('.fd-odds-strip .fd-err');
            await line.waitFor();
            assert.match(await line.getAttribute('title'), /Premier League: Network error/);
            assert.equal(await fetchOdds.isDisabled(), false);
        },
        { store: { fbref_odds_settings: KEY } },
    );
});

test('a page left open past midnight buys nothing for the day that is over', async () => {
    await onPage(
        async ({ page }) => {
            await page.click('#fd-watchlist-trigger');
            await page.clock.setFixedTime(new Date('2026-12-14T00:10:00'));
            await page.locator('.fd-odds-strip button').first().click();
            await page.waitForTimeout(300);
            assert.deepEqual(await page.evaluate(() => window.__reqs), []);
        },
        { api: {}, store: { fbref_odds_settings: KEY } },
    );
});
