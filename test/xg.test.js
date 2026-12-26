// xG from xGaura on the day's matches page: HxG · AxG after the odds columns.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, settled, fixture, gmSet } from './helpers/browser.js';
import { dayUrl, titleDate, xgDateOf } from '../src/domain/xg/xgaura.js';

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
const diffOf = (page, home) =>
    page.$$eval(
        'table.stats_table tbody tr',
        (rows, h) => {
            const r = rows.find(x => (x.querySelector('[data-stat="home_team"] a') || {}).textContent === h);
            const c = r && r.querySelector('.fd-xg-col[data-col="xGdiff"]');
            return c ? [c.getAttribute('data-v'), c.getAttribute('data-sign'), c.title.split('\n')[0]] : null;
        },
        home,
    );
const xgCells = page =>
    page.$$eval('table.stats_table tbody tr', rows =>
        Object.fromEntries(
            rows
                .filter(r => r.querySelector('[data-stat="home_team"] a'))
                .map(r => {
                    const name = s => r.querySelector(`[data-stat="${s}"] a`).textContent.trim();
                    const get = k => {
                        const c = r.querySelector(`.fd-xg-col[data-col="${k}"]`);
                        return c ? c.getAttribute('data-v') : '';
                    };
                    return [`${name('home_team')} v ${name('away_team')}`, `${get('HxG')}/${get('AxG')}`];
                }),
        ),
    );
// Waits for n requests to xGaura (1.5 s apart) and the columns to fill.
const xgSettled = async (page, n) => {
    await page.waitForFunction(k => (window.__xgReqs || []).length >= k, n, { timeout: 8000 });
    await settled(page, 400);
};
const xgRequests = page => page.evaluate(() => (window.__xgReqs || []).map(r => r.url));

// The matches of 16 December, a day that is over, with xGaura's lists read.
const day16 = async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-20T09:00:00' });
    const mock = [
        ['xgaura\\.com/predictions/2026-12-16\\?all=1', DAY16],
        ['xgaura\\.com/predictions/2026-12-17\\?all=1', DAY17],
    ];
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await xgSettled(page, 2);
    return { ctx, mock, page, errors };
};

test('HxG · AxG filled from the xGaura days the games fall on, after the odds columns', async () => {
    const { ctx, page, errors } = await day16();

    assert.deepEqual(await xgRequests(page), [
        'https://www.xgaura.com/predictions/2026-12-16?all=1',
        'https://www.xgaura.com/predictions/2026-12-17?all=1',
    ]);
    const heads = await page.$$eval('#sched_2026-2027_690 thead th', t => t.slice(-3).map(c => c.getAttribute('data-label')));
    assert.deepEqual(heads, ['HxG', 'AxG', 'xGdiff'], 'last three columns');

    const xg = await xgCells(page);
    assert.equal(xg['Crystal Palace v Sunderland'], '1.45/1.05', 'kick-off + names');
    assert.equal(xg['Liverpool v Bournemouth'], '2.10/0.95');
    assert.equal(xg['Napoli v Fiorentina'], '1.62/1.11', 'finished on xGaura: names within the day');
    assert.equal(xg['Al-Fayha v Al-Nassr'], '0.90/1.80', 'live on xGaura');
    assert.equal(xg['Beerschot Wilrijk v Club NXT'], '1.30/1.20', '"Beerschot VA": same kick-off, one clear name');
    assert.equal(xg['Bucaramanga v Santa Fe'], '1.37/1.11', '19:30 in Colombia = 17 Dec on xGaura');
    assert.equal(xg['Girona v Alavés'], '/', 'not on the list');
    assert.deepEqual(await diffOf(page, 'Crystal Palace'), [
        '+0.40',
        'home',
        'xGdiff = HxG − AxG = 1.45 − 1.05 = +0.40 · advantage Crystal Palace (home)',
    ]);
    const tip = await page.locator('#sched_2026-2027_690 tbody tr').first().locator('.fd-xg-col').first().getAttribute('title');
    assert.match(tip, /^xGaura: Crystal Palace v Sunderland · xG 1\.45–1\.05\nhttps:\/\/www\.xgaura\.com\/match\/9001-/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('reopened: the kept xGaura lists are used, nothing is asked for', async () => {
    const { ctx, mock } = await day16();
    const again = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await settled(again.page);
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
    await settled(page, 400);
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
    const [v, sign, tip] = await diffOf(page, "Inter d'Escaldes");
    assert.deepEqual([v, sign], ['−0.52', 'away'], '1.08 − 1.60: advantage to AGF');
    assert.match(tip, /advantage AGF \(away\)$/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('⚙️ xG: all three columns, HxG · AxG only, xGdiff only, or off (then nothing is asked from xGaura)', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-20T09:00:00' });
    const mock = [
        ['xgaura\\.com/predictions/2026-12-16\\?all=1', DAY16],
        ['xgaura\\.com/predictions/2026-12-17\\?all=1', DAY17],
    ];
    const heads = p => p.$$eval('#sched_2026-2027_690 thead th.fd-xg-col', t => t.map(c => c.getAttribute('data-label')));
    const setShow = async (p, v) => {
        if (!(await p.locator('#fd-saved-list-panel select.fd-xg-show').isVisible())) {
            await p.click('#fd-watchlist-trigger');
            await p.click('#fd-saved-list-panel .fd-panel-header button[title^="Settings"]');
        }
        await p.selectOption('#fd-saved-list-panel select.fd-xg-show', v);
        await settled(p, 400);
    };

    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await xgSettled(page, 2);
    assert.deepEqual(await heads(page), ['HxG', 'AxG', 'xGdiff'], 'default: full');
    await setShow(page, 'basic');
    assert.deepEqual(await heads(page), ['HxG', 'AxG']);
    assert.equal((await xgCells(page))['Crystal Palace v Sunderland'], '1.45/1.05');
    await setShow(page, 'diff');
    assert.deepEqual(await heads(page), ['xGdiff']);
    const palace = page.locator('td.fd-xg-col[data-v="+0.40"]').first();
    assert.equal(await palace.getAttribute('data-sign'), 'home');
    assert.match(await palace.getAttribute('title'), /HxG − AxG = 1\.45 − 1\.05/);
    const again = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await settled(again.page);
    assert.deepEqual(await heads(again.page), ['xGdiff'], 'remembered');
    await again.page.close();
    await setShow(page, 'off');
    assert.equal(await page.locator('.fd-xg-col').count(), 0);
    assert.deepEqual(errors, []);

    // Opened with xG off: nothing asked; switching it on reads the lists then.
    const off = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', {
        mock,
        before: p => gmSet(p, 'fbt_xgSettings', { show: 'off' }),
    });
    await settled(off.page);
    assert.deepEqual(await xgRequests(off.page), []);
    assert.equal(await off.page.locator('.fd-xg-col').count(), 0);
    await off.page.evaluate(() => {
        window.__gm.fbt_xgDays = 'null'; // forget the kept lists, so the switch has to read them
    });
    await setShow(off.page, 'full');
    await xgSettled(off.page, 2);
    assert.deepEqual(await heads(off.page), ['HxG', 'AxG', 'xGdiff']);
    assert.deepEqual(off.errors, []);
    await ctx.close();
});

// ── "Show all N matches": the rest of the list is behind a second address ──
const TODAY17 = fixture('xgaura-today-2026-12-17.html');
const REST = '<div class="more-wrap fm-fxlist" data-src="/today-predictions?part=next" hidden></div>';
const ROW = /<a[^>]*class="[^"]*fm-fx[ "][\s\S]*?<\/a>/g;
// The real list without the games `hidden` picks, and a second part holding only those.
const split = hidden => {
    const out = [];
    const first = TODAY17.replace(ROW, r => (hidden(r) ? (out.push(r), '') : r)).replace('</body>', `${REST}</body>`);
    assert.ok(first.includes(REST));
    return { first, rest: `<section>${out.join('')}</section>`, n: out.length };
};
const EMPTY = '<html><head><title>xGaura</title></head><body></body></html>';
const NEXT = 'https://www.xgaura.com/today-predictions?part=next';
const open17 = async (mock, ctx) => {
    ctx = ctx || (await fbrefContext(browser, { '/en/matches/2026-12-17': 'daily-2026-12-17.html' }, { now: '2026-12-17T14:30:00' }));
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', { mock });
    await page.waitForFunction(() => document.querySelectorAll('td.fd-xg-col[data-v]:not([data-v=""])').length > 0, null, {
        timeout: 12000,
    });
    await settled(page, 400);
    return { ctx, page, errors };
};

test('"Show all": a game missing from the first part is found in the rest, which is then kept', async () => {
    const { first, rest, n } = split(r => /Braga|Crewe/.test(r));
    assert.equal(n, 2);
    const mock = [
        ['xgaura\\.com/today-predictions\\?part=next', rest],
        ['xgaura\\.com/today-predictions', first],
        ['xgaura\\.com/', EMPTY],
    ];
    const { ctx, page, errors } = await open17(mock);
    const xg = await xgCells(page);
    assert.equal(xg['Braga v FK Egnatia'], '1.75/0.67');
    assert.equal(xg['Crewe Alexandra v Salford City FC'], '1.43/1.53');
    assert.equal((await xgRequests(page)).filter(u => u === NEXT).length, 1, 'the rest is asked for once');
    assert.deepEqual(errors, []);

    const again = await open17(mock, ctx);
    assert.ok(!(await xgRequests(again.page)).includes(NEXT), 'kept with the list');
    assert.equal((await xgCells(again.page))['Braga v FK Egnatia'], '1.75/0.67');
    await ctx.close();
});

test('"Show all": no second request when the first part has every game', async () => {
    // FBref's rows of the 16th that fall on the 17th on xGaura are all in that list, which says there is more.
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-20T09:00:00' });
    const only = DAY17.replace('</body>', `${REST}</body>`);
    const mock = [
        ['xgaura\\.com/predictions/2026-12-16\\?all=1', DAY16],
        ['xgaura\\.com/predictions/2026-12-17\\?all=1', only],
        ['part=next', DAY17],
    ];
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', { mock });
    await xgSettled(page, 2);
    await settled(page);
    assert.equal((await xgRequests(page)).length, 2);
    assert.equal((await xgCells(page))['Bucaramanga v Santa Fe'], '1.37/1.11');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('"Show all": when the rest cannot be read, the first part is used and the next visit tries again', async () => {
    const { first, rest } = split(r => /Braga/.test(r));
    const bad = [
        ['xgaura\\.com/today-predictions\\?part=next', EMPTY],
        ['xgaura\\.com/today-predictions', first],
        ['xgaura\\.com/', EMPTY],
    ];
    const { ctx, page } = await open17(bad);
    const xg = await xgCells(page);
    assert.equal(xg['Braga v FK Egnatia'], '/');
    assert.equal(xg['Crewe Alexandra v Salford City FC'], '1.43/1.53');
    assert.ok(await page.locator('td.fd-xg-col[title*="part of xGaura’s list could not be read"]').count());

    const again = await open17([['part=next', rest], ...bad.slice(1)], ctx);
    assert.equal((await xgCells(again.page))['Braga v FK Egnatia'], '1.75/0.67');
    await ctx.close();
});
