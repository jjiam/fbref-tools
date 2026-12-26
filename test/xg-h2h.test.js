// R36: xGaura's card for the game on head-to-head pages, beside Recent form.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, settled, fixture, gmSet, event } from './helpers/browser.js';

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
            listed: [...document.querySelectorAll('#fd-xg .fd-xg-n')].map(x => x.getAttribute('title')),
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
    await settled(daily.page, 400);
    await daily.page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));
    await daily.page.click('a[href="/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History"]');
    await settled(daily.page, 400);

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

    const b = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK, before: p => gmSet(p, 'fbt_xgSettings', { show: 'off' }) });
    await settled(b.page);
    assert.equal(await b.page.locator('#fd-xg').count(), 0);
    assert.equal(await b.page.locator('#fd-form').count(), 1, 'Recent form stays');
    assert.deepEqual(await xgRequests(b.page), []);
    assert.deepEqual(b.errors, []);
    await ctx.close();
});

test('the card shows the odds already fetched on the day’s matches page (1xBet), without buying any', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const api = { soccer_uefa_europa_conference_league: [event('Braga', 'FK Egnatia', 0, '2026-12-17T20:00:00Z')] };
    const settings = p => gmSet(p, 'fbt_oddsSettings', { apiKey: 'k', allLeagues: true, autoFetch: true });
    const daily = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', { mock: MOCK, api, before: settings });
    await daily.page.waitForFunction(() => document.querySelector('td.fd-odds-col[data-v]:not([data-v=""])'), null, { timeout: 8000 });
    await daily.page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));
    await daily.page.click(`a[href="${MATCHUP}"]`);
    await settled(daily.page, 400);

    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK, api });
    await readCard(page);
    const odds = await page.evaluate(() => ({
        labels: [...document.querySelectorAll('#fd-xg .fd-xg-odds small')].map(x => x.textContent),
        values: [...document.querySelectorAll('#fd-xg .fd-xg-odds b')].map(x => x.textContent),
    }));
    assert.deepEqual(odds.labels, ['1', 'X', '2', '1X', '12', 'X2', '1xBet']);
    assert.deepEqual(odds.values.slice(0, 3), ['2.00', '3.30', '3.50'], '1xBet prices, FBref home/away order');
    assert.equal(odds.values.length, 6);
    assert.equal(await page.evaluate(() => window.__reqs.filter(r => r.host === 'api.the-odds-api.com').length), 0, 'nothing bought here');
    assert.deepEqual(errors, []);

    // A link saved before 2.18.0 (no competition or date), and the page opened directly: still found.
    await page.evaluate(() => {
        const links = JSON.parse(window.__gm.fbt_teamLinks);
        for (const k of Object.keys(links)) {
            delete links[k].compId;
            delete links[k].date;
        }
        window.GM_setValue('fbt_teamLinks', links);
    });
    const old = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK });
    await readCard(old.page);
    assert.deepEqual(await old.page.$$eval('#fd-xg .fd-xg-odds b', b => b.slice(0, 3).map(x => x.textContent)), ['2.00', '3.30', '3.50']);
    await old.page.evaluate(() => window.GM_setValue('fbt_teamLinks', {}));
    const direct = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK });
    await readCard(direct.page);
    assert.deepEqual(await direct.page.$$eval('#fd-xg .fd-xg-odds b', b => b.slice(0, 3).map(x => x.textContent)), [
        '2.00',
        '3.30',
        '3.50',
    ]);
    assert.deepEqual([...old.errors, ...direct.errors], []);
    await ctx.close();
});

test('no kept odds: a short note instead', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK });
    await readCard(page);
    assert.equal(
        await page.locator('#fd-xg .fd-xg-nodds').innerText(),
        'No odds kept for this game: fetch them on the day’s matches page.',
    );
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('an odd clicked on the card is the same pick as on the day’s matches and in the watchlist; clicking again removes it', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const api = { soccer_uefa_europa_conference_league: [event('Braga', 'FK Egnatia', 0, '2026-12-17T20:00:00Z')] };
    const settings = p => gmSet(p, 'fbt_oddsSettings', { apiKey: 'k', allLeagues: true, autoFetch: true });
    const daily = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', { mock: MOCK, api, before: settings });
    await daily.page.waitForFunction(() => document.querySelector('td.fd-odds-col[data-v]:not([data-v=""])'), null, { timeout: 8000 });
    await daily.page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));
    await daily.page.click(`a[href="${MATCHUP}"]`);
    await settled(daily.page, 400);

    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK, api });
    await readCard(page);
    const cell = n => page.locator('#fd-xg .fd-xg-odds .fd-xg-c').nth(n);
    assert.match(await cell(0).getAttribute('class'), /fd-pickable/);
    await cell(0).click();
    assert.match(await cell(0).getAttribute('class'), /fd-picked/);
    const picks = await page.evaluate(() => JSON.parse(window.__gm.fbt_selectedOdds));
    assert.deepEqual(Object.values(picks), ['1']);
    assert.match(Object.keys(picks)[0], /^2026-12-17\|.+\|Braga\|FK Egnatia$/, 'the id the matches page and watchlist use');
    // another odd replaces it, like on the matches page
    await cell(2).click();
    assert.deepEqual(Object.values(await page.evaluate(() => JSON.parse(window.__gm.fbt_selectedOdds))), ['2']);
    assert.doesNotMatch(await cell(0).getAttribute('class'), /fd-picked/);
    assert.match(await cell(2).getAttribute('class'), /fd-picked/);

    // the day's matches page shows it on that game's row
    const again = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', { mock: MOCK, api });
    await again.page.waitForFunction(() => document.querySelector('td.fd-odds-col.fd-picked'), null, { timeout: 8000 });
    const picked = await again.page.$$eval('td.fd-odds-col.fd-picked', c =>
        c.map(x => `${x.getAttribute('data-v')}|${x.closest('tr').textContent.includes('Braga')}`),
    );
    assert.deepEqual(picked, ['3.50|true']);

    // clicking the same odd again deselects it
    await cell(2).click();
    assert.deepEqual(await page.evaluate(() => JSON.parse(window.__gm.fbt_selectedOdds)), {});
    assert.doesNotMatch(await cell(2).getAttribute('class'), /fd-picked/);
    assert.deepEqual([...errors, ...again.errors], []);
    await ctx.close();
});

test('opened without the day’s matches (no pick id): the odds show but are not selectable, with a hint', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const api = { soccer_uefa_europa_conference_league: [event('Braga', 'FK Egnatia', 0, '2026-12-17T20:00:00Z')] };
    const settings = p => gmSet(p, 'fbt_oddsSettings', { apiKey: 'k', allLeagues: true, autoFetch: true });
    const daily = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', { mock: MOCK, api, before: settings });
    await daily.page.waitForFunction(() => document.querySelector('td.fd-odds-col[data-v]:not([data-v=""])'), null, { timeout: 8000 });
    const direct = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK });
    await readCard(direct.page);
    assert.equal(await direct.page.locator('#fd-xg .fd-xg-odds .fd-pickable').count(), 0);
    assert.match(await direct.page.locator('#fd-xg .fd-xg-odds small[title]').innerText(), /not selectable/);
    await direct.page.locator('#fd-xg .fd-xg-odds .fd-xg-c').first().click();
    assert.equal(await direct.page.evaluate(() => window.__gm.fbt_selectedOdds || null), null);
    await ctx.close();
});

// Kept odds for Braga v FK Egnatia, starting at `start`.
const oddsAt = (p, start) => {
    const game = {
        id: '1',
        home: 'Braga',
        away: 'FK Egnatia',
        start: new Date(start).toISOString(),
        source: '1xBet',
        h2h: { home: 2, draw: 3, away: 4 },
    };
    const league = { at: Date.parse(NOW.now) - 2 * 3600e3, dates: ['2026-12-17'], events: [game] };
    return gmSet(p, 'fbt_keptOdds', { soccer_uefa_europa_conference_league: league });
};
const linksTo = (p, more) => {
    const link = (id, name, path) => ({ id, name, path: `/en/squads/${id}/${path}-Stats` });
    const links = { home: link('69d84c29', 'Braga', 'Braga'), away: link('3ae11b52', 'FK Egnatia', 'FK-Egnatia') };
    return gmSet(p, 'fbt_teamLinks', { '3ae11b52/69d84c29': { ...links, date: '2026-12-17', at: Date.parse(NOW.now), ...more } });
};
const cardWith = async seed => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP, { mock: MOCK, before: seed });
    const read = await readCard(page);
    const odds = await page.locator('#fd-xg .fd-xg-odds').count();
    const title = odds ? await page.locator('#fd-xg .fd-xg-lg span').getAttribute('title') : '';
    assert.deepEqual(errors, []);
    await ctx.close();
    return { ...read, odds, title };
};
const KO = Date.parse('2026-12-17T20:00:00Z');
const quarter = 15 * 60e3;

test('a game xGaura lists the other way round is shown in FBref’s order, and says so', async () => {
    const link = (id, name, path) => ({ id, name, path: `/en/squads/${id}/${path}-Stats` });
    // FBref has Egnatia at home, xGaura has Braga at home.
    const turned = { home: link('3ae11b52', 'FK Egnatia', 'FK-Egnatia'), away: link('69d84c29', 'Braga', 'Braga'), utc: KO };
    const card = await cardWith(p => linksTo(p, turned));
    assert.equal(card.head, 'xG FK Egnatia vs Braga');
    assert.deepEqual(card.teams, ['FK Egnatia', '0.67', 'Braga', '1.75']);
    assert.deepEqual(card.p, ['10', '22', '68']);
    assert.deepEqual(card.top, ['2']);
    assert.deepEqual(card.listed, ['xGaura: Egnatia Rrogozhinë', 'xGaura: SC Braga']);
    assert.equal(card.diff, 'xGdiff −1.08 · advantage Braga');
    assert.match(card.league, /listed the other way round on xGaura$/);
});

test('the card’s kick-off: the odds site’s first; others beside it only when they differ', async () => {
    assert.doesNotMatch((await cardWith(p => linksTo(p, { utc: KO }))).league, /\(/);
    const noOdds = await cardWith(p => linksTo(p, { utc: KO - quarter }));
    assert.match(noOdds.league, /· \S*45\D* ?\w* \(xGaura: \S*00/);
    const all = await cardWith(async p => {
        await linksTo(p, { utc: KO - quarter });
        await oddsAt(p, KO);
    });
    assert.match(all.league, /· \S*00\D* ?\w* \(FBref: \S*45/);
    assert.match(all.title, /according to odds site, xGaura, fetched 2 h ago/);
    assert.equal(all.odds, 1);
});

test('no kick-off and no competition known: odds and xGaura’s numbers are found by teams and date', async () => {
    const card = await cardWith(async p => {
        await linksTo(p, { utc: null, compId: null });
        await oddsAt(p, KO);
    });
    assert.equal(card.odds, 1);
    assert.deepEqual(card.teams, BRAGA.teams);
    const noOdds = await cardWith(p => linksTo(p, { utc: null, compId: null }));
    assert.equal(noOdds.odds, 0);
    assert.deepEqual(noOdds.teams, BRAGA.teams, 'xGaura by names within the day');
});
