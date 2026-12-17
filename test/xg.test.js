// xG from xGaura on the day's matches page: HxG · AxG after the odds columns.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, fixture } from './helpers/browser.js';
import { dayUrl, titleDate, xgDateOf } from '../src/sources/xgaura.js';

const ROUTES = { '/en/matches/2026-12-16': 'daily-2026-12-16.html' };
const DAY16 = fixture('xgaura-2026-12-16.html');
const DAY17 = fixture('xgaura-2026-12-17.html');

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

// { "<home> v <away>": "HxG/AxG" } for every fixture row ("/" when empty).
const xgCells = page =>
    page.$$eval('table.stats_table tbody tr', rows =>
        Object.fromEntries(
            rows
                .filter(r => r.querySelector('[data-stat="home_team"] a'))
                .map(r => {
                    const name = s => r.querySelector(`[data-stat="${s}"] a`).textContent.trim();
                    const v = [...r.querySelectorAll('.fd-xg-col')].map(c => c.getAttribute('data-v'));
                    return [`${name('home_team')} v ${name('away_team')}`, v.join('/')];
                }),
        ),
    );
// Waits for n requests to xGaura (1.5 s apart) and the columns to fill.
const xgSettled = async (page, n) => {
    await page.waitForFunction(k => (window.__xgReqs || []).length >= k, n, { timeout: 8000 });
    await page.waitForTimeout(300);
};
const xgRequests = page => page.evaluate(() => (window.__xgReqs || []).map(r => r.url));

test('HxG · AxG filled from the xGaura days the games fall on, after the odds columns', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-20T09:00:00' });
    const mock = [
        ['xgaura\\.com/predictions/2026-12-16\\?all=1', DAY16],
        ['xgaura\\.com/predictions/2026-12-17\\?all=1', DAY17],
    ];
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await xgSettled(page, 2);

    assert.deepEqual(await xgRequests(page), [
        'https://www.xgaura.com/predictions/2026-12-16?all=1',
        'https://www.xgaura.com/predictions/2026-12-17?all=1',
    ]);
    const heads = await page.$$eval('#sched_2026-2027_690 thead th', t => t.slice(-2).map(c => c.getAttribute('data-label')));
    assert.deepEqual(heads, ['HxG', 'AxG'], 'last two columns');

    const xg = await xgCells(page);
    assert.equal(xg['Crystal Palace v Sunderland'], '1.45/1.05', 'kick-off + names');
    assert.equal(xg['Liverpool v Bournemouth'], '2.10/0.95');
    assert.equal(xg['Napoli v Fiorentina'], '1.62/1.11', 'finished on xGaura: names within the day');
    assert.equal(xg['Al-Fayha v Al-Nassr'], '0.90/1.80', 'live on xGaura');
    assert.equal(xg['Beerschot Wilrijk v Club NXT'], '1.30/1.20', '"Beerschot VA": same kick-off, one clear name');
    assert.equal(xg['Bucaramanga v Santa Fe'], '1.37/1.11', '19:30 in Colombia = 17 Dec on xGaura');
    assert.equal(xg['Girona v Alavés'], '/', 'not on the list');
    const tip = await page.locator('#sched_2026-2027_690 tbody tr').first().locator('.fd-xg-col').first().getAttribute('title');
    assert.match(tip, /^xGaura: Crystal Palace v Sunderland · xG 1\.45–1\.05\nhttps:\/\/www\.xgaura\.com\/match\/9001-/);
    assert.deepEqual(errors, []);

    // Reopened: the kept lists are used (a past day is read once a day).
    const again = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await again.page.waitForTimeout(300);
    assert.deepEqual(await xgRequests(again.page), []);
    assert.equal((await xgCells(again.page))['Crystal Palace v Sunderland'], '1.45/1.05');
    await ctx.close();
});

test("today's page reads xGaura's today and tomorrow lists", async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-16T12:00:00' });
    const mock = [
        ['xgaura\\.com/today-predictions', DAY16],
        ['xgaura\\.com/tomorrow-predictions', DAY17],
    ];
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await xgSettled(page, 2);
    assert.deepEqual(await xgRequests(page), [
        'https://www.xgaura.com/today-predictions?all=1',
        'https://www.xgaura.com/tomorrow-predictions?all=1',
    ]);
    const xg = await xgCells(page);
    assert.equal(xg['Crystal Palace v Sunderland'], '1.45/1.05');
    assert.equal(xg['Bucaramanga v Santa Fe'], '1.37/1.11');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a list for another date is not used', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-20T09:00:00' });
    const mock = [['xgaura\\.com/predictions/2026-12-1[67]', DAY17]]; // the 17th's list for both days
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await xgSettled(page, 2);
    const xg = await xgCells(page);
    assert.equal(xg['Crystal Palace v Sunderland'], '/');
    assert.equal(xg['Bucaramanga v Santa Fe'], '1.37/1.11');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('xGaura days, page names and title dates', () => {
    assert.equal(xgDateOf(Date.parse('2026-12-16T22:59:00Z')), '2026-12-16');
    assert.equal(xgDateOf(Date.parse('2026-12-16T23:00:00Z')), '2026-12-17', 'UTC+1');
    const now = Date.parse('2026-12-17T10:00:00Z');
    assert.equal(dayUrl('2026-12-16', now), 'https://www.xgaura.com/yesterday-predictions?all=1');
    assert.equal(dayUrl('2026-12-17', now), 'https://www.xgaura.com/today-predictions?all=1');
    assert.equal(dayUrl('2026-12-18', now), 'https://www.xgaura.com/tomorrow-predictions?all=1');
    assert.equal(dayUrl('2026-12-21', now), 'https://www.xgaura.com/predictions/2026-12-21?all=1');
    assert.equal(titleDate("Today's Football Predictions (17 Dec 2026) – Model Probabilities for Every Match | xGaura"), '2026-12-17');
    assert.equal(titleDate('Football Predictions & Results – Tuesday 15 December 2026 | xGaura'), '2026-12-15');
    assert.equal(titleDate('xGaura'), null);
});

test('real pages, 17 Dec: every game xGaura lists is paired, the odd names included', async () => {
    const ctx = await fbrefContext(browser, { '/en/matches/2026-12-17': 'daily-2026-12-17.html' }, { now: '2026-12-17T14:30:00' });
    const mock = [
        ['xgaura\\.com/today-predictions', fixture('xgaura-today-2026-12-17.html')],
        ['xgaura\\.com/', '<html><head><title>xGaura</title></head><body></body></html>'],
    ];
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', { mock });
    await page.waitForFunction(() => document.querySelectorAll('td.fd-xg-col[data-v]:not([data-v=""])').length > 0, null, {
        timeout: 8000,
    });
    await page.waitForTimeout(300);
    const xg = await xgCells(page);
    const missing = Object.entries(xg)
        .filter(([, v]) => v === '/')
        .map(([k]) => k);
    assert.deepEqual(missing, ['FC Andorra v Tenerife'], 'the only game xGaura does not list');
    assert.equal(xg['Crewe Alexandra v Salford City FC'], '1.43/1.53', 'as on xGaura');
    assert.equal(xg['Kongsvinger v HamKam'], '2.18/1.53', '"HamKam" = "Ham-Kam"');
    assert.equal(xg['Red Star v Trabzonspor'], '1.51/1.41', '"Crvena Zvezda": one clear team at the same kick-off');
    assert.equal(xg["Inter d'Escaldes v AGF"], '1.08/1.60', '"Aarhus"');
    assert.equal(xg['Braga v FK Egnatia'], '1.75/0.67');
    assert.deepEqual(errors, []);
    await ctx.close();
});
