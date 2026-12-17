// R36: xGaura's card for the game on head-to-head pages, beside Recent form.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, fixture, gmSet } from './helpers/browser.js';

const MATCHUP = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const ROUTES = { '/en/matches/2026-12-17': 'daily-2026-12-17.html', [MATCHUP]: 'matchup-braga-egnatia.html' };
const NOW = { now: '2026-12-17T14:30:00' };
const LIST = fixture('xgaura-today-2026-12-17.html');
const MOCK = [
    ['xgaura\\.com/today-predictions', LIST],
    ['xgaura\\.com/', '<html><head><title>xGaura</title></head><body></body></html>'],
];

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const xgRequests = page => page.evaluate(() => (window.__xgReqs || []).map(r => r.url));

async function readCard(page) {
    await page.locator('#fd-xg .fd-xg-grid, #fd-xg .fd-xg-note:not(:text("Loading"))').first().waitFor({ timeout: 8000 });
    return page.evaluate(() => {
        const t = s => [...document.querySelectorAll(s)].map(x => x.textContent.trim());
        return {
            head: t('#fd-xg .fd-xg-h')[0],
            league: t('#fd-xg .fd-xg-lg')[0],
            teams: t('#fd-xg .fd-xg-teams > span'),
            p: t('#fd-xg .fd-xg-1x2 b'),
            top: t('#fd-xg .fd-xg-1x2 .fd-top small'),
            goals: t('#fd-xg .fd-xg-goals b'),
            pick: t('#fd-xg .fd-xg-pick')[0],
            diff: t('#fd-xg .fd-xg-diff')[0],
            link: (document.querySelector('#fd-xg .fd-xg-foot a') || {}).href,
            note: t('#fd-xg .fd-xg-note')[0],
            inBox: !!document.querySelector('#fd-h2h-boxes > #fd-form + #fd-xg'),
        };
    });
}

const BRAGA = {
    head: 'xG Braga vs FK Egnatia',
    teams: ['Braga', '1.75', 'FK Egnatia', '0.67'],
    p: ['68', '22', '10'],
    top: ['1'],
    goals: ['53', '49'],
    pick: 'Model pickUnder 3.568% @1.62 EV +10%',
    diff: 'xGdiff +1.08 · advantage Braga',
    link: 'https://www.xgaura.com/match/1636390-sc-braga-vs-egnatia-rrogozhine',
};

test('opened from the day’s matches: the card uses the saved game and the kept xGaura list (no new request)', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const daily = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', { mock: MOCK });
    await daily.page.waitForFunction(() => (window.__xgReqs || []).length >= 1, null, { timeout: 8000 });
    await daily.page.waitForTimeout(300);
    await daily.page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));
    await daily.page.click('a[href="/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History"]');
    await daily.page.waitForTimeout(150);

    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK });
    const c = await readCard(page);
    for (const [k, v] of Object.entries(BRAGA)) assert.deepEqual(c[k], v, k);
    assert.match(c.league, /^Europe · UEFA Europa Conference League · \d{1,2}:\d\d/);
    assert.ok(c.inBox, 'beside Recent form, in one box');
    assert.deepEqual(await xgRequests(page), [], 'the day list kept by the daily page is used');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('opened another way: the page’s next fixture finds the game', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK });
    const c = await readCard(page);
    for (const [k, v] of Object.entries(BRAGA)) assert.deepEqual(c[k], v, k);
    assert.deepEqual(await xgRequests(page), ['https://www.xgaura.com/today-predictions?all=1']);
    assert.match(await page.locator('#fd-form').innerText(), /Open this page from the day’s matches/, 'Recent form still needs the click');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('not on xGaura’s list: a note; ⚙️ xG Off: no card and no request', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const empty = [
        [
            'xgaura\\.com/today-predictions',
            "<html><head><title>Today's Football Predictions (17 Dec 2026) | xGaura</title></head><body></body></html>",
        ],
    ];
    const a = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: empty });
    const c = await readCard(a.page);
    assert.equal(c.note, 'This game is not on xGaura’s list.');
    assert.deepEqual(a.errors, []);

    const b = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK, before: p => gmSet(p, 'fbref_xg_settings', { show: 'off' }) });
    await b.page.waitForTimeout(500);
    assert.equal(await b.page.locator('#fd-xg').count(), 0);
    assert.equal(await b.page.locator('#fd-form').count(), 1, 'Recent form stays');
    assert.deepEqual(await xgRequests(b.page), []);
    assert.deepEqual(b.errors, []);
    await ctx.close();
});
