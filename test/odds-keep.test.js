// 2.9.0: a league's odds are bought once, kept until its games are played, and reused on other days.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmSet, gmGet, event } from './helpers/browser.js';
import { LEAGUES } from '../src/domain/odds/odds-leagues.js';

function gmMemory() {
    const store = new Map();
    globalThis.GM_getValue = (k, d) => (store.has(k) ? structuredClone(store.get(k)) : d);
    globalThis.GM_setValue = (k, v) => store.set(k, structuredClone(v));
    return store;
}
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const localDate = ms => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('kept odds: played games stay 5 days, then drop; a league is held for days it has games or was bought for', async () => {
    gmMemory();
    const { Odds } = await import('../src/domain/odds/odds.js');
    const { mergeEvents } = await import('../src/domain/odds/kept-odds.js');
    const now = Date.now();
    const ev = (home, start) => ({ id: home, home, away: 'X', start: iso(start), source: '1xBet' });
    GM_setValue('fbt_keptOdds', {
        soccer_epl: {
            at: now - 864e5,
            events: [ev('LastWeek', now - 6 * 864e5), ev('Played', now - 10 * 3600e3), ev('Ahead', now + 48 * 3600e3)],
            dates: [],
        },
    });
    assert.deepEqual(
        Odds.league('soccer_epl').events.map(e => e.home),
        ['Played', 'Ahead'],
        'a game played 10 h ago keeps its odds; one played 6 days ago is gone',
    );

    // Fetched again: games to come take the new prices; a game already kicked off keeps its pre-match prices,
    // even when the bookmaker no longer lists it or prices it live.
    const old = [{ ...ev('Started', now - 3600e3), h2h: 'pre' }, { ...ev('Later', now + 864e5), h2h: 'old' }, ev('Gone', now + 2 * 864e5)];
    const fresh = [
        { ...ev('Started', now - 3600e3), id: 'live-id', h2h: 'live' },
        { ...ev('Later', now + 864e5), h2h: 'new' },
    ];
    assert.deepEqual(
        mergeEvents(old, fresh, now).map(e => `${e.home}:${e.h2h}`),
        ['Started:pre', 'Later:new'],
    );
    const rematch = { ...ev('Started', now + 864e5), id: 'rematch', h2h: 'next' };
    assert.deepEqual(
        mergeEvents(old, [rematch], now).map(e => `${e.home}:${e.h2h}`),
        ['Started:pre', 'Started:next'],
        'the same teams again tomorrow is another game',
    );
    const running = ev('Running', now - 3600e3); // same opponent name as every game here
    assert.deepEqual(
        mergeEvents([old[0], ev('Other', now - 3600e3)], [running], now).map(e => e.home),
        ['Started', 'Other', 'Running'],
        'a game already kicked off is taken when nothing is kept for it',
    );
    assert.equal(mergeEvents([old[0]], [{ ...old[0], home: 'Renamed' }], now).length, 1, 'the same game under another name');
    assert.equal(Odds.isHeld('soccer_epl', localDate(now + 48 * 3600e3)), true, 'a day with kept games');
    assert.equal(Odds.isHeld('soccer_epl', localDate(now + 10 * 864e5)), false, 'a day beyond what was bought');
});

const PAGES = { '/en/matches/2026-12-13': 'daily-2026-12-13.html', '/en/matches/2026-12-16': 'daily-2026-12-16.html' };
const J1 = 'soccer_japan_j_league';
const API = {
    [J1]: [
        event('Sanfrecce Hiroshima', 'Kashima Antlers', 0, '2026-12-13T04:00:00Z'),
        event('Gamba Osaka', 'Kashiwa Reysol', 1, '2026-12-16T10:00:00Z'),
        event('Kashima Antlers', 'Machida Zelvia', 2, '2026-12-16T10:00:00Z'),
    ],
};
// Every league but J1 is an exception, so the requests are easy to count.
const onlyJ1 = page =>
    gmSet(page, 'fbt_oddsSettings', { apiKey: 'test-key', allLeagues: true, disabled: LEAGUES.map(l => l.key).filter(k => k !== J1) });
const j1Odds = (page, i) =>
    page.$$eval(
        '#sched_2026-2027_25 tbody tr',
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

// J1 bought on Sunday's page; `sun` is that page.
const j1Bought = async () => {
    const ctx = await fbrefContext(browser, PAGES, { now: '2026-12-12T20:00:00' });
    const sun = await open(ctx, 'https://fbref.com/en/matches/2026-12-13', { api: API, before: onlyJ1 });
    await sun.page.click('#fd-watchlist-trigger');
    const fetchBtn = sun.page.locator('.fd-odds-strip button').first();
    assert.equal(await fetchBtn.textContent(), 'Fetch odds (1 cr)');
    await fetchBtn.click();
    await sun.page.waitForFunction(() => /\(0 cr\)/.test(document.querySelector('.fd-odds-strip button')?.textContent || ''));
    return { ctx, sun };
};
const wednesday = ctx => open(ctx, 'https://fbref.com/en/matches/2026-12-16', { api: API });

test('one request buys the whole league, whatever the day', async () => {
    const { ctx, sun } = await j1Bought();
    const reqs = await sun.page.evaluate(() => window.__reqs);
    assert.equal(reqs.length, 1);
    assert.equal(reqs[0].path, `/v4/sports/${J1}/odds`);
    assert.equal(reqs[0].params.commenceTimeFrom, undefined, 'no date window: the whole league');
    assert.equal((await j1Odds(sun.page, 0)).filter(Boolean).length, 6, 'Sanf. Hiroshima v Kashima Antlers');
    const kept = await gmGet(sun.page, 'fbt_keptOdds');
    assert.equal(kept[J1].events.length, 3);
    assert.deepEqual(sun.errors, []);
    await ctx.close();
});

test('Wednesday reuses the league bought on Sunday: nothing to buy, the odds are there', async () => {
    const { ctx } = await j1Bought();
    const wed = await wednesday(ctx);
    await wed.page.click('#fd-watchlist-trigger');
    assert.equal(await wed.page.locator('.fd-odds-strip button').first().textContent(), 'Fetch odds (0 cr)');
    assert.equal((await j1Odds(wed.page, 0)).filter(Boolean).length, 6, 'Gamba Osaka v Kashiwa Reysol');
    assert.equal((await wed.page.evaluate(() => window.__reqs)).length, 0);
    assert.deepEqual(wed.errors, []);
    await ctx.close();
});

test('↻ on a heading buys that league again, and nothing else', async () => {
    const { ctx } = await j1Bought();
    const wed = await wednesday(ctx);
    const refresh = wed.page.locator('#all_sched_2026-2027_25 .section_heading h2 .fd-league-refresh');
    assert.match(await refresh.getAttribute('title'), /J1 League: odds fetched .* ago\. ↻ buys them again \(1 credit\)/);
    assert.equal(await wed.page.locator('.fd-league-refresh').count(), 1, 'only held leagues get ↻');
    await refresh.click();
    await wed.page.waitForFunction(() => window.__reqs.length === 1);
    assert.equal((await wed.page.evaluate(() => window.__reqs))[0].path, `/v4/sports/${J1}/odds`);
    assert.deepEqual(wed.errors, []);
    await ctx.close();
});

test('played games drop out: after Sunday, a Sunday-only purchase no longer counts for Wednesday', async () => {
    const ctx = await fbrefContext(browser, PAGES, { now: '2026-12-15T12:00:00' });
    const sunday = { [J1]: { at: Date.parse('2026-12-12T20:00:00Z'), events: [], dates: ['2026-12-13'] } };
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', {
        api: API,
        before: async p => {
            await onlyJ1(p);
            await gmSet(p, 'fbt_keptOdds', sunday);
        },
    });
    await page.click('#fd-watchlist-trigger');
    assert.equal(await page.locator('.fd-odds-strip button').first().textContent(), 'Fetch odds (1 cr)');
    assert.equal(await page.locator('.fd-league-refresh').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('switch off: headings get "Odds · 1 cr" (not exceptions); after buying, it turns into ↻; switch on counts the rest', async () => {
    const ctx = await fbrefContext(browser, PAGES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', {
        api: API,
        before: p => gmSet(p, 'fbt_oddsSettings', { apiKey: 'test-key', allLeagues: false, disabled: ['soccer_england_efl_cup'] }),
    });
    const heading = id => page.locator(`#all_sched_2026-2027_${id} .section_heading h2`);
    await page.click('#fd-watchlist-trigger');
    const fetchBtn = page.locator('.fd-odds-strip button').first();
    assert.equal(await fetchBtn.textContent(), 'Fetch odds (0 cr)');
    assert.match(await page.locator('.fd-odds-strip .fd-strip-text').textContent(), /"All leagues on the page" is off/);

    assert.equal(await heading(25).locator('.fd-league-buy').textContent(), 'Odds · 1 cr', 'J1 League');
    assert.equal(await heading(569).locator('.fd-league-buy').count(), 1, 'Copa del Rey');
    assert.equal(await heading(690).locator('.fd-league-buy, .fd-league-refresh').count(), 0, 'EFL Cup is an exception');
    assert.equal(await heading(41).locator('.fd-league-buy').count(), 0, 'Primera A has no odds coverage');

    await heading(25).locator('.fd-league-buy').click();
    await page.waitForFunction(() => window.__reqs.length === 1);
    await heading(25).locator('.fd-league-refresh').waitFor();
    assert.equal((await page.evaluate(() => window.__reqs))[0].path, `/v4/sports/${J1}/odds`);
    assert.equal(await heading(25).locator('.fd-league-buy').count(), 0);

    // ⚙️: switch on → Fetch odds covers the 6 other covered leagues on the page (EFL Cup still an exception).
    await page.click('#fd-saved-list-panel .fd-panel-header button[title^="Settings"]');
    await page.locator('label.fd-master input').check();
    await page.click('#fd-saved-list-panel .fd-panel-header button[title^="Back"]');
    assert.equal(await page.locator('.fd-odds-strip button').first().textContent(), 'Fetch odds (6 cr)');
    assert.equal(await page.locator('.fd-league-buy').count(), 0, 'no Odds buttons while the switch is on');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('"Refresh all" buys every enabled league again after asking; the exceptions buttons clear and tick them all', async () => {
    const ctx = await fbrefContext(browser, PAGES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', {
        api: {},
        before: p => gmSet(p, 'fbt_oddsSettings', { apiKey: 'test-key' }),
    });
    const paths = async () => (await page.evaluate(() => window.__reqs.map(r => r.path))).sort();
    const button = name => page.locator('#fd-saved-list-panel button', { hasText: name });
    const idle = () => page.waitForFunction(() => !/Fetching/.test(document.querySelector('.fd-strip-text').textContent));
    await page.click('#fd-watchlist-trigger');
    await button('Fetch odds').click();
    await idle();
    const first = await paths();
    assert.ok(first.length > 1);

    let question = '';
    page.once('dialog', d => ((question = d.message()), d.dismiss()));
    await button('Refresh all').click();
    assert.match(question, new RegExp(`Refresh odds for ${first.length} league\\(s\\)\\? Uses ${first.length} cr\\.`));
    assert.equal((await paths()).length, first.length, 'dismissed: nothing bought');
    page.once('dialog', d => d.accept());
    await button('Refresh all').click();
    await idle();
    assert.deepEqual(await paths(), [...first, ...first].sort(), 'each league once more');

    await page.click('[title="Settings (odds, leagues, backup)"]');
    await button('Make all exceptions').click();
    assert.equal((await gmGet(page, 'fbt_oddsSettings')).disabled.length, LEAGUES.length);
    await button('Clear exceptions').click();
    assert.deepEqual((await gmGet(page, 'fbt_oddsSettings')).disabled, []);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the Odds button on a heading: not when every game left is postponed, cancelled or awarded', async () => {
    const ctx = await fbrefContext(browser, PAGES, { now: '2026-12-15T12:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', {
        before: async p => {
            await gmSet(p, 'fbt_oddsSettings', { apiKey: 'test-key', allLeagues: false });
            await p.evaluate(() => {
                const note = (table, from) =>
                    [...document.querySelectorAll(`#sched_2026-2027_${table} tbody tr [data-stat="notes"]`)]
                        .slice(from)
                        .forEach((cell, i) => {
                            cell.textContent = ['Match Postponed', 'Match Cancelled', 'Awarded'][i % 3];
                        });
                note(25, 0); // J1 League: all of them
                note(569, 1); // Copa del Rey: all but one
            });
        },
    });
    const buy = id => page.locator(`#all_sched_2026-2027_${id} .section_heading .fd-league-buy`).count();
    assert.equal(await buy(25), 0, 'nothing left to play');
    assert.equal(await buy(569), 1, 'one game left');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the odds of a day do not depend on the visitor’s time zone: FBref files a game under the date at its venue', async () => {
    gmMemory();
    const { matchFixture } = await import('../src/domain/odds/find-odds.js');
    const { isHeld } = await import('../src/domain/odds/kept-odds.js');
    const zone = process.env.TZ;
    const shown = start => {
        const h2h = { home: 2, draw: 3, away: 4 };
        GM_setValue('fbt_keptOdds', {
            soccer_epl: { at: 1, dates: [], events: [{ id: '1', home: 'A', away: 'B', start, source: 'x', h2h }] },
        });
        const odds = matchFixture('2099-12-16', 'soccer_epl', { homeNames: ['A'], awayNames: ['B'], utc: Date.parse(start) });
        assert.equal(isHeld('soccer_epl', '2099-12-16'), !!odds);
        return !!odds;
    };
    for (const tz of ['UTC', 'Africa/Lagos', 'Asia/Tokyo', 'Australia/Sydney', 'America/Los_Angeles']) {
        process.env.TZ = tz;
        assert.equal(shown('2099-12-15T21:00:00Z'), true, `Auckland, 10:00 on the 16th (${tz})`);
        assert.equal(shown('2099-12-16T20:00:00Z'), true, `Madrid, 21:00 (${tz})`);
        assert.equal(shown('2099-12-17T06:30:00Z'), true, `Los Angeles, 22:30 (${tz})`);
        assert.equal(shown('2099-12-15T19:00:00Z'), false, `the day before (${tz})`);
        assert.equal(shown('2099-12-17T12:00:00Z'), false, `the day after (${tz})`);
    }
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
});
