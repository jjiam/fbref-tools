// Head-to-head page: older meetings from worldfootball counted beside FBref's own numbers (scorebox + average).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, fixture } from './helpers/browser.js';
import { meeting } from '../src/domain/past-meetings/meeting.js';
import { tally } from '../src/domain/meetings-summary/tally.js';

const PATH = '/en/stathead/matchup/teams/c8ad3091/37fcbb73/Trabzonspor-vs-Kocaelispor-History';
const ROUTES = { [PATH]: 'matchup-trabzonspor-kocaelispor.html' };
const NOW = { now: '2026-12-22T09:00:00' };

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const m = (id, date, home, away, hg, ag) => ({ id, date, home, away, hg, ag, comp: 'Süper Lig' });
// FBref has the last two meetings (18 Jan 2026 Kocaelispor 1–2, 11 Aug 2025 Trabzonspor 1–0); worldfootball adds three older ones.
const SAVED = matches => ({
    te1te2: {
        teams: [
            { id: 'te1', name: 'Trabzonspor' },
            { id: 'te2', name: 'Kocaelispor' },
        ],
        matches,
        at: Date.parse('2026-12-21T10:00:00Z'),
        url: '/x/',
        fbrefPairs: ['37fcbb73/c8ad3091'],
    },
});
const GOOD = [
    m('1', '2026-01-18', 'te2', 'te1', 1, 2),
    m('2', '2025-08-11', 'te1', 'te2', 1, 0),
    m('3', '2011-03-05', 'te1', 'te2', 1, 1),
    m('4', '2010-11-07', 'te1', 'te2', 3, 1),
    m('5', '2010-05-02', 'te2', 'te1', 1, 0),
];
const seeded = async list => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    if (list) ctx.__gm.fbt_worldfootballLists = JSON.stringify(SAVED(list));
    return ctx;
};
const side = (page, n) => page.$$eval(`#sb_team_${n} .fd-sb-new`, s => s.map(x => x.textContent));

test('tally: wins, draws, losses and goals over meetings', () => {
    const t = tally(
        [
            { home: 'A', away: 'B', score: '2–1' },
            { home: 'B', away: 'A', score: '0-0' },
            { home: 'B', away: 'A', score: '3–1' },
            { home: 'A', away: 'C', score: '5–0' }, // another team: skipped
            { home: 'A', away: 'B', score: '' }, // no score: skipped
        ].map(x => meeting({ dateStr: '2020-01-01', ...x })),
        ['A', 'B'],
    );
    assert.deepEqual(t, {
        games: 3,
        teams: [
            { name: 'A', w: 1, d: 1, l: 1, goals: 3 },
            { name: 'B', w: 1, d: 1, l: 1, goals: 4 },
        ],
    });
});

test('saved worldfootball meetings are counted beside FBref’s numbers, which stay', async () => {
    const ctx = await seeded(GOOD);
    const { page, errors } = await open(ctx, 'https://fbref.com' + PATH);

    // FBref's own text is untouched.
    assert.deepEqual(await page.$$eval('#sb_team_0 .fd-sb-line', l => l.map(x => x.firstChild.textContent)), [
        '2 wins',
        '0 draws',
        '0 losses',
        '3 goals',
    ]);
    // 2 FBref meetings + 3 older: Trabzonspor 3-1-1, 7 goals; Kocaelispor 1-1-3, 4 goals.
    assert.deepEqual(await side(page, 0), ['3 wins', '1 draw', '1 loss', '7 goals']);
    assert.deepEqual(await side(page, 1), ['1 win', '1 draw', '3 losses', '4 goals']);
    assert.match(await page.locator('.fd-sb-note').textContent(), /plus 3 older meetings from worldfootball \(saved/);

    // The average block: FBref's column stays, the new one is beside it.
    const rows = await page.$$eval('#fd-form .fd-h2h-row', r => r.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(rows, [
        'Kocaelispor 0.50 goals per game (1 in 2) 0.80(4 in 5)', // table order: this page was not opened from a game
        'Trabzonspor 1.50 goals per game (3 in 2) 1.40(7 in 5)',
    ]);
    const head = await page.locator('#fd-form .fd-h2h-h').innerText();
    assert.match(head, /FBref table · 2 meetings/);
    assert.match(head, /with worldfootball · 5 meetings/);
    assert.match(await page.locator('#fd-form .fd-h2h-avg').innerText(), /Both teams: 2\.00 goals per game\. · with worldfootball: 2\.20/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('unticking "include older matches" takes the new numbers away; ticking brings them back', async () => {
    const ctx = await seeded(GOOD);
    const { page } = await open(ctx, 'https://fbref.com' + PATH);
    const off = on =>
        page.evaluate(include => {
            window.GM_setValue('fbt_worldfootballSettings', { include });
            document.dispatchEvent(new window.Event('fbref-tools:wf-changed'));
        }, on);
    await off(false);
    assert.equal(await page.locator('.fd-sb-new, .fd-sb-note, .fd-h2h-new, .fd-h2h-newhead').count(), 0);
    assert.deepEqual(await page.$$eval('#sb_team_0 > div', d => d.slice(1).map(x => x.textContent)), [
        '2 wins',
        '0 draws',
        '0 losses',
        '3 goals',
    ]);
    await off(true);
    assert.deepEqual(await side(page, 0), ['3 wins', '1 draw', '1 loss', '7 goals']);
    assert.equal(await page.locator('#fd-form .fd-h2h-new').count(), 2);
    await ctx.close();
});

test('nothing saved, or a saved list that does not check out: nothing changes', async () => {
    const none = await seeded(null);
    const a = await open(none, 'https://fbref.com' + PATH);
    assert.equal(await a.page.locator('.fd-sb-new, .fd-h2h-new').count(), 0);
    await none.close();

    // None of FBref's meetings are in the list: not used.
    const wrong = await seeded([m('3', '2011-03-05', 'te1', 'te2', 1, 1), m('4', '2010-11-07', 'te1', 'te2', 3, 1)]);
    const b = await open(wrong, 'https://fbref.com' + PATH);
    assert.equal(await b.page.locator('.fd-sb-new, .fd-h2h-new').count(), 0);
    assert.deepEqual(await b.page.$$eval('#sb_team_1 > div', d => d.slice(1).map(x => x.textContent)), [
        '0 wins',
        '0 draws',
        '2 losses',
        '1 goal',
    ]);
    await wrong.close();

    // The list holds nothing FBref lacks: nothing to add.
    const same = await seeded(GOOD.slice(0, 2));
    const c = await open(same, 'https://fbref.com' + PATH);
    assert.equal(await c.page.locator('.fd-sb-new, .fd-h2h-new').count(), 0);
    await same.close();
});

test('FBref has no meeting: worldfootball’s counts stand in the side column, FBref’s stays empty', async () => {
    const ctx = await seeded(GOOD);
    // The same page as FBref draws it for two teams that never met: names only in the scorebox, no played row.
    await ctx.route('https://fbref.com' + PATH, route => {
        const html = fixture('matchup-trabzonspor-kocaelispor.html')
            .replace(/<div>\d+ (wins?|draws?|loss(es)?|goals?)<\/div>/g, '')
            .replace(/(<td[^>]*data-stat="score"[^>]*>)[\s\S]*?<\/td>/g, '$1</td>');
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    });
    const { page, errors } = await open(ctx, 'https://fbref.com' + PATH);
    // All 5 saved meetings: Trabzonspor 3-1-1, 7 goals; Kocaelispor 1-1-3, 4 goals.
    assert.deepEqual(await side(page, 0), ['3 wins', '1 draw', '1 loss', '7 goals']);
    assert.deepEqual(await side(page, 1), ['1 win', '1 draw', '3 losses', '4 goals']);
    assert.match(await page.locator('.fd-sb-note').textContent(), /5 meetings from worldfootball, FBref has none/);
    // FBref's own column is left blank, and the figures sit to its right, as on pages where FBref has counts.
    assert.deepEqual(await page.$$eval('#sb_team_0 .fd-sb-own', l => l.map(x => x.firstChild.textContent.trim())), ['', '', '', '']);
    const [line, fig] = await page.$eval('#sb_team_0 .fd-sb-own', l =>
        [l, l.querySelector('.fd-sb-new')].map(x => x.getBoundingClientRect().toJSON()),
    );
    assert.equal(Math.round(fig.left - (line.left + line.width / 2)), 64);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

    const set = include =>
        page.evaluate(on => {
            window.GM_setValue('fbt_worldfootballSettings', { include: on });
            document.dispatchEvent(new window.Event('fbref-tools:wf-changed'));
        }, include);
    await set(false);
    assert.equal(await page.locator('.fd-sb-own, .fd-sb-note').count(), 0);
    await set(true);
    assert.equal(await page.locator('.fd-sb-own').count(), 8, 'four lines per team, drawn once');
    assert.deepEqual(errors, []);
    await ctx.close();
});
