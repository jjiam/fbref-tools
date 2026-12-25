// Older meetings from worldfootball.net: day lists, head-to-head capture, the detour from FBref and back, the merge.
// Fixtures are trimmed copies of the real pages for FC Emmen v Helmond Sport, Monday 14 December 2026.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, follow, runScript, fixture, gmGet } from './helpers/browser.js';
import { mergeHistory } from '../src/domain/past-meetings/history-merge.js';

const WF = 'https://www.worldfootball.net';
const FB_PATH = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const H2H_PATH = '/match-report/co50/netherlands-eerste-divisie/ma12136399/fc-emmen_helmond-sport/head-to-head/';
const ROUTES = {
    [FB_PATH]: 'matchup-helmond-emmen.html',
    [WF + '/matches-today/']: 'wf-today-2026-12-14.html',
    [WF + '/matches-today/dn2026-12-14/']: 'wf-today-2026-12-14.html',
    [WF + H2H_PATH]: 'wf-h2h-emmen-helmond.html',
};
const NOW = '2026-12-14T09:00:00';

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

test('a day list is saved with kick-off times and head-to-head links', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const { page, errors } = await open(ctx, WF + '/matches-today/');
    const days = await gmGet(page, 'fbt_worldfootballDays');
    assert.deepEqual(Object.keys(days), ['2026-12-14']);
    const games = days['2026-12-14'].games;
    assert.equal(games.length, 77);
    const emmen = games.find(g => g.id === '12136399');
    assert.equal(emmen.h, 'FC Emmen');
    assert.equal(emmen.a, 'Helmond Sport');
    assert.equal(emmen.t, Date.parse('2026-12-14T19:00:00Z'));
    assert.equal(emmen.u, '/match-report/co50/netherlands-eerste-divisie/ma12136399/fc-emmen_helmond-sport/');
    assert.match(emmen.c, /Eerste Divisie/);
    // Live games link to the commentary; the saved link is the match itself.
    assert.ok(games.every(g => !/live-commentary/.test(g.u)));
    // A rescheduled game with no time is marked as such.
    assert.equal(games.find(g => g.id === '12166252').tk, false);
    assert.match(await page.locator('#fd-wf-bar').textContent(), /saved 77 games for 14\.12\.2026/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the detour: FBref → worldfootball day list → head-to-head → back, then the merge', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const { page, errors } = await open(ctx, 'https://fbref.com' + FB_PATH);

    // 1. No day list saved yet: the panel links to that day's list on worldfootball.
    await page.click('#fd-btn');
    assert.match(await page.locator('.fd-parsed').textContent(), /Parsed 16 matches\./);
    const find = page.locator('#fd-wf a');
    assert.match(await find.textContent(), /Find Emmen v Helmond Sport on worldfootball \(14\.12\.2026\)/);
    await follow(page, find);

    assert.equal((await gmGet(page, 'fbt_worldfootballDetour')).fbrefUrl, `${FB_PATH}#fbref-tools-dd`, 'where to return to');

    // 2. Day list: saved, and the game is pointed out.
    assert.equal(new URL(page.url()).pathname, '/matches-today/dn2026-12-14/');
    assert.match(await page.locator('#fd-wf-bar').textContent(), /found FC Emmen – Helmond Sport/);
    assert.equal(await page.locator('.fd-wf-target').getAttribute('data-match_id'), '12136399');
    await follow(page, page.getByRole('link', { name: 'Open head-to-head →' }));

    // 3. Head-to-head: all 52 meetings saved, linked to the FBref page.
    assert.equal(new URL(page.url()).pathname, H2H_PATH);
    assert.match(await page.locator('#fd-wf-bar').textContent(), /saved 52 meetings of FC Emmen and Helmond Sport \(1996–2025\)/);
    const hist = await gmGet(page, 'fbt_worldfootballLists');
    const rec = hist['te621/te969'];
    assert.equal(rec.matches.length, 52);
    assert.deepEqual(rec.fbrefPairs, ['01888db1/9eb5fbc7']);
    assert.deepEqual(
        rec.matches.find(m => m.date === '2002-12-13'),
        {
            id: '2014960',
            date: '2002-12-13',
            t: Date.parse('2002-12-13T19:00:00Z'),
            rec: false,
            home: 'te969',
            away: 'te621',
            hg: 3,
            ag: 4,
            comp: 'Eerste Divisie 2002/2003',
        },
    );
    await follow(page, page.getByRole('link', { name: /Back to FBref/ }));

    // 4. Back on FBref: the panel opens by itself with the older meetings added.
    assert.equal(new URL(page.url()).pathname, FB_PATH);
    assert.equal(new URL(page.url()).hash, '', 'return marker removed from the address');
    await page.waitForSelector('#fd-dashboard');
    assert.match(await page.locator('.fd-parsed').textContent(), /Parsed 52 matches \(16 FBref \+ 36 worldfootball\)/);
    assert.equal(await page.locator('#fd-wf input[type=checkbox]').isChecked(), true);
    assert.match(await page.locator('#fd-wf label').getAttribute('title'), /16 of FBref's 16 meetings/);
    assert.equal(await gmGet(page, 'fbt_worldfootballDetour'), null, 'detour finished');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('older meetings count in the analysis, marked WF; unticking the box leaves them out and redoes it', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const wf = await open(ctx, WF + H2H_PATH); // saves the list
    await wf.page.close();
    const { page, errors } = await open(ctx, 'https://fbref.com' + FB_PATH);
    await page.click('#fd-btn');

    // 13 December 2002 (Helmond 3–4 Emmen) exists only on worldfootball: a power date now.
    await page.fill('#fd-input', '13');
    await page.click('#fd-analyze-exact-btn');
    assert.match(await page.locator('#fd-power').textContent(), /Power dates found 1 \(12-13\)/);
    // Every meeting on a 13th is a worldfootball one here (FBref has none), each marked WF.
    assert.deepEqual(await page.$$eval('.fd-hist .fd-date', d => d.map(x => x.textContent)), [
        '2002-12-13',
        '2006-02-13',
        '2006-10-13',
        '2009-02-13',
    ]);
    assert.equal(await page.locator('.fd-hist .fd-src').count(), 4, 'worldfootball rows are marked WF');

    // Turning it off goes back to FBref only and redoes the analysis.
    await page.locator('#fd-wf input[type=checkbox]').uncheck();
    assert.match(await page.locator('.fd-parsed').textContent(), /Parsed 16 matches\./);
    assert.match(await page.locator('.fd-results-area, #fd-results-area').textContent(), /No records found/);
    assert.equal((await gmGet(page, 'fbt_worldfootballSettings')).include, false);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('with the day list saved, the panel links straight to the head-to-head page', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const wf = await open(ctx, WF + '/matches-today/');
    await wf.page.close();
    const { page } = await open(ctx, 'https://fbref.com' + FB_PATH);
    await page.click('#fd-btn');
    const link = page.locator('#fd-wf a');
    assert.equal(await link.textContent(), 'Older matches on worldfootball →');
    assert.equal(await link.getAttribute('href'), WF + H2H_PATH);
    await follow(page, link);
    assert.match(await page.locator('#fd-wf-bar').textContent(), /saved 52 meetings/);
    assert.equal(await page.getByRole('link', { name: /Back to FBref \(Emmen v Helmond Sport\)/ }).count(), 1);
    await ctx.close();
});

test('a list opened without coming from FBref is still found by team names', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const wf = await open(ctx, WF + H2H_PATH);
    assert.match(await wf.page.locator('#fd-wf-bar').textContent(), /used on the FBref head-to-head page/);
    await wf.page.close();
    const { page } = await open(ctx, 'https://fbref.com' + FB_PATH);
    await page.click('#fd-btn');
    assert.match(await page.locator('.fd-parsed').textContent(), /\(16 FBref \+ 36 worldfootball\)/);
    assert.deepEqual((await gmGet(page, 'fbt_worldfootballLists'))['te621/te969'].fbrefPairs, ['01888db1/9eb5fbc7'], 'linked once checked');
    await ctx.close();
});

// Seeds the detour to worldfootball as the FBref panel would (time taken from the page's clock).
const onDetour = p => page => page.evaluate(x => window.GM_setValue('fbt_worldfootballDetour', { ...x, at: Date.now() }), p);

test('Benfica v Braga is recognised as "SL Benfica – S.C. Braga"', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const { page, errors } = await open(ctx, WF + '/matches-today/dn2026-12-14/', {
        before: onDetour({
            fbrefUrl: '/en/stathead/matchup/teams/a77c513e/cb8b86a2/Benfica-vs-Braga-History#fbref-tools-dd',
            pairKey: 'a77c513e/cb8b86a2',
            teams: ['Benfica', 'Braga'],
            homeNames: ['Benfica'],
            awayNames: ['Braga'],
            date: '2026-12-14',
            utc: Date.parse('2026-12-14T20:15:00Z'),
        }),
    });
    assert.match(await page.locator('#fd-wf-bar').textContent(), /found SL Benfica – S\.C\. Braga/);
    assert.equal(await page.locator('.fd-wf-target').getAttribute('data-match_id'), '12223909');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('an unrecognised name: pick the game once, it is remembered', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const detour = onDetour({
        fbrefUrl: '/en/stathead/matchup/teams/aaaaaaaa/bbbbbbbb/x#fbref-tools-dd',
        pairKey: 'aaaaaaaa/bbbbbbbb',
        teams: ['Hull City', 'Totnm'],
        homeNames: ['Hull City'],
        awayNames: ['Totnm'],
        date: '2026-12-14',
        utc: Date.parse('2026-12-14T20:00:00Z'),
    });
    const { page } = await open(ctx, WF + '/matches-today/dn2026-12-14/', { before: detour });
    const bar = page.locator('#fd-wf-bar');
    assert.match(await bar.textContent(), /Couldn't recognise Hull City v Totnm/);
    const picks = bar.locator('.fd-wf-pick');
    assert.match(await picks.first().textContent(), /^Hull City – Tottenham Hotspur/);
    assert.ok(await bar.getByText(/RCD Espanyol – Celta de Vigo/).count(), 'other games at that kick-off offered');

    await Promise.all([page.waitForNavigation(), picks.first().click()]);
    assert.equal(
        new URL(page.url()).pathname,
        '/match-report/co91/england-premier-league/ma12153583/hull-city_tottenham-hotspur/head-to-head/',
    );
    assert.deepEqual(JSON.parse(ctx.__gm.fbt_teamNames), { 'hull city': ['Hull City'], totnm: ['Tottenham Hotspur', 'Tottenham'] });
    assert.equal(JSON.parse(ctx.__gm.fbt_worldfootballDetour).wfMatchId, '12153583');

    // Next time the same name is found without asking.
    const again = await open(ctx, WF + '/matches-today/dn2026-12-14/', { before: detour });
    assert.match(await again.page.locator('#fd-wf-bar').textContent(), /found Hull City – Tottenham Hotspur/);
    await ctx.close();
});

test('a picked game that worldfootball lists the other way round: each name is remembered for its own team', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const detour = onDetour({
        fbrefUrl: '/en/stathead/matchup/teams/aaaaaaaa/bbbbbbbb/x#fbref-tools-dd',
        pairKey: 'aaaaaaaa/bbbbbbbb',
        teams: ['Totnm', 'Hull City'],
        homeNames: ['Totnm'],
        awayNames: ['Hull City'],
        date: '2026-12-14',
        utc: Date.parse('2026-12-14T20:00:00Z'),
    });
    const { page } = await open(ctx, WF + '/matches-today/dn2026-12-14/', { before: detour });
    const pick = page.locator('#fd-wf-bar .fd-wf-pick', { hasText: 'Hull City – Tottenham Hotspur' });
    await Promise.all([page.waitForNavigation(), pick.click()]);
    assert.deepEqual(JSON.parse(ctx.__gm.fbt_teamNames), { totnm: ['Tottenham Hotspur', 'Tottenham'], 'hull city': ['Hull City'] });
    await ctx.close();
});

test('no game to offer: the days before and after, and the way back', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const detour = onDetour({
        fbrefUrl: '/en/stathead/matchup/teams/aaaaaaaa/bbbbbbbb/x#fbref-tools-dd',
        pairKey: 'aaaaaaaa/bbbbbbbb',
        teams: ['Qqqq', 'Zzzz'],
        homeNames: ['Qqqq'],
        awayNames: ['Zzzz'],
        date: '2026-12-14',
        utc: Date.parse('2026-12-14T03:00:00Z'),
    });
    const { page, errors } = await open(ctx, WF + '/matches-today/dn2026-12-14/', { before: detour });
    const bar = page.locator('#fd-wf-bar');
    assert.match(await bar.textContent(), /Couldn't recognise Qqqq v Zzzz in the 14\.12\.2026 list\./);
    assert.equal(await bar.locator('.fd-wf-pick').count(), 0);
    const links = await bar.locator('a').evaluateAll(all => all.map(a => [a.textContent, a.getAttribute('href')]));
    assert.deepEqual(links, [
        ['Try 13.12.2026', '/matches-today/dn2026-12-13/'],
        ['Try 15.12.2026', '/matches-today/dn2026-12-15/'],
        ['← Back to FBref (Qqqq v Zzzz)', 'https://fbref.com/en/stathead/matchup/teams/aaaaaaaa/bbbbbbbb/x#fbref-tools-dd'],
    ]);
    assert.deepEqual(errors, []);
    await ctx.close();
});

// worldfootball's head-to-head page can call the teams quite differently than its own day list does (Nassaji v Sanat Naft:
// "FC Nassaji Mazandaran – Sanat Naft FC" in the list, "Mazandaran" and "Naft Abadan" there).
const otherNames = async (ctx, path = H2H_PATH) => {
    const body = fixture('wf-h2h-emmen-helmond.html').replaceAll('>FC Emmen<', '>Drenthe<').replaceAll('>Helmond Sport<', '>Peelstad<');
    await ctx.route(WF + path, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }));
};
const pairsOf = async page => (await gmGet(page, 'fbt_worldfootballLists'))['te621/te969'].fbrefPairs;

test('a game found in the day list is the same game on its head-to-head page, whatever the names there', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    await otherNames(ctx);
    const { page, errors } = await open(ctx, 'https://fbref.com' + FB_PATH);
    await page.click('#fd-btn');
    await follow(page, page.locator('#fd-wf a')); // no day list saved yet: to that day's list
    await follow(page, page.getByRole('link', { name: 'Open head-to-head →' }));
    assert.match(await page.locator('#fd-wf-bar').textContent(), /saved 52 meetings of Drenthe and Peelstad/);
    assert.deepEqual(await pairsOf(page), ['01888db1/9eb5fbc7']);
    await follow(page, page.getByRole('link', { name: '← Back to FBref (Emmen v Helmond Sport)' }));
    assert.match(await page.locator('.fd-parsed').textContent(), /Parsed 52 matches \(16 FBref \+ 36 worldfootball\)/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a head-to-head page found by hand, with other names: back to FBref, with or without its meetings', async () => {
    for (const [button, linked, parsed] of /** @type {[string, string[], RegExp][]} */ ([
        ['Yes, use them there', ['01888db1/9eb5fbc7'], /16 FBref \+ 36 worldfootball/],
        ['← Back to FBref (Emmen v Helmond Sport)', [], /Parsed 16 matches\./],
    ])) {
        const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
        await otherNames(ctx);
        const { page, errors } = await open(ctx, 'https://fbref.com' + FB_PATH);
        await page.click('#fd-btn');
        await page.locator('#fd-wf a').click();
        await page.waitForURL(/matches-today/);
        await page.goto(WF + H2H_PATH); // not through the script's buttons
        await runScript(page);
        const bar = page.locator('#fd-wf-bar');
        assert.match(await bar.textContent(), /Is this Emmen v Helmond Sport, the game you came from\?/);
        assert.deepEqual(await pairsOf(page), [], 'not linked before you say so');
        await follow(page, bar.getByText(button));
        assert.equal(new URL(page.url()).pathname, FB_PATH);
        assert.deepEqual(await pairsOf(page), linked, button);
        assert.match(await page.locator('.fd-parsed').textContent(), parsed);
        assert.deepEqual(errors, []);
        await ctx.close();
    }
});

test('FBref knows no next game: the way back is offered on worldfootball all the same', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: NOW });
    const detour = onDetour({ fbrefUrl: `${FB_PATH}#fbref-tools-dd`, pairKey: '01888db1/9eb5fbc7', teams: [], date: null, utc: null });
    const { page } = await open(ctx, WF + '/matches-today/', { before: detour });
    assert.equal(await page.getByRole('link', { name: '← Back to FBref' }).count(), 1);
    await page.goto(WF + H2H_PATH);
    await runScript(page);
    assert.match(await page.locator('#fd-wf-bar').textContent(), /Are these the two teams you came from\?/);
    await follow(page, page.getByText('Yes, use them there'));
    assert.match(await page.locator('.fd-parsed').textContent(), /16 FBref \+ 36 worldfootball/);
    await ctx.close();
});

// ── A saved list that fails the check: reviewed by hand ──
const FIRST = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const PAIR = '3ae11b52/69d84c29';
// FBref has no meeting of these two yet. names: what worldfootball calls them.
const saved = (names, extra = {}) =>
    JSON.stringify({
        'te1/te2': {
            teams: [
                { id: 'te1', name: names[0] },
                { id: 'te2', name: names[1] },
            ],
            matches: [
                { id: '1', date: '2009-08-20', home: 'te1', away: 'te2', hg: 3, ag: 1, comp: 'Europa League' },
                { id: '2', date: '2009-08-27', home: 'te2', away: 'te1', hg: 0, ag: 0, comp: 'Europa League' },
            ],
            at: Date.parse('2026-12-14T08:00:00Z'),
            url: H2H_PATH,
            fbrefPairs: [PAIR],
            ...extra,
        },
    });
const firstMeeting = async (names, extra) => {
    const ctx = await fbrefContext(browser, { [FIRST]: 'matchup-braga-egnatia.html' }, { now: NOW });
    ctx.__gm.fbt_worldfootballLists = saved(names, extra);
    const { page, errors } = await open(ctx, 'https://fbref.com' + FIRST);
    await page.click('#fd-btn');
    return { ctx, page, errors };
};
const parsed = page => page.locator('.fd-parsed').textContent();

test('no meeting on FBref yet: the teams are named and the right list is used without asking', async () => {
    const { ctx, page, errors } = await firstMeeting(['SC Braga', 'KF Egnatia']);
    const text = await parsed(page);
    assert.match(text, /Parsed 2 matches \(0 FBref \+ 2 worldfootball\)/);
    assert.match(text, /Comparing Braga vs FK Egnatia/);
    assert.equal(await page.locator('.fd-review').count(), 0);
    // The averages show the worldfootball figure, with nothing in FBref's column.
    const rows = await page.$$eval('#fd-form .fd-h2h-row', r => r.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(rows, ['Braga – no meetings on FBref 1.50(3 in 2)', 'FK Egnatia – no meetings on FBref 0.50(1 in 2)']);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a list that fails the check is shown; Accept merges it, undo brings the review back', async () => {
    const { ctx, page, errors } = await firstMeeting(['Arsenal Clube', 'Rrogozhine 1934']);
    assert.match(await parsed(page), /Parsed 0 matches\./);
    const review = page.locator('.fd-review');
    assert.match(await review.textContent(), /Team names don't match: worldfootball has Arsenal Clube and Rrogozhine 1934/);
    assert.deepEqual(await review.locator('.fd-date').allTextContents(), ['2009-08-27', '2009-08-20']);
    assert.equal(await page.locator('#fd-form .fd-h2h-new').count(), 0, 'not counted before a decision');

    await review.getByRole('button', { name: 'Accept 2 meetings' }).click();
    assert.equal(await review.count(), 0);
    assert.match(await parsed(page), /Parsed 2 matches \(0 FBref \+ 2 worldfootball\)/);
    assert.equal(await page.locator('#fd-form .fd-h2h-new').count(), 2, 'the averages follow');

    // Remembered on the next visit.
    const again = await open(ctx, 'https://fbref.com' + FIRST);
    await again.page.click('#fd-btn');
    assert.match(await parsed(again.page), /Parsed 2 matches/);
    assert.match(await again.page.locator('#fd-wf').textContent(), /accepted by you/);
    await again.page.getByRole('button', { name: 'undo' }).click();
    assert.equal(await again.page.locator('.fd-review').count(), 1);
    assert.match(await parsed(again.page), /Parsed 0 matches\./);
    assert.deepEqual([...errors, ...again.errors], []);
    await ctx.close();
});

test('review: swapping the teams changes whose wins they are', async () => {
    const { ctx, page } = await firstMeeting(['Arsenal Clube', 'Rrogozhine 1934']);
    const pairs = page.locator('.fd-review-pairs');
    const paired = await pairs.textContent();
    await page.getByRole('button', { name: '⇄ swap' }).click();
    assert.notEqual(await pairs.textContent(), paired);
    const te1 = (await pairs.textContent()).match(/Arsenal Clube = (.+?) ·/)[1];
    await page.getByRole('button', { name: /^Accept/ }).click();
    await page.fill('#fd-input', '20');
    await page.click('#fd-analyze-exact-btn');
    const card = page.locator('.fd-team-card', { hasText: te1 });
    assert.match(await card.textContent(), /1 Wins/);
    await ctx.close();
});

test('review: Reject discards the saved list and offers worldfootball again', async () => {
    const { ctx, page, errors } = await firstMeeting(['Arsenal Clube', 'Rrogozhine 1934']);
    await page.getByRole('button', { name: 'Reject' }).click();
    assert.equal(await page.locator('.fd-review').count(), 0);
    assert.deepEqual(await gmGet(page, 'fbt_worldfootballLists'), {});
    assert.match(await parsed(page), /Parsed 0 matches\./);
    assert.match(await page.locator('#fd-wf a').textContent(), /on worldfootball/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('mergeHistory: a low overlap needs your acceptance, and FBref keeps the meetings both have', () => {
    const fb = [
        { dateStr: '2020-01-01', home: 'A', away: 'B', score: '1–0' },
        { dateStr: '2021-01-01', home: 'B', away: 'A', score: '2–2' },
    ];
    const wf = {
        teams: [
            { id: 'x', name: 'A' },
            { id: 'y', name: 'B' },
        ],
        matches: [
            { date: '2020-01-01', home: 'x', away: 'y', hg: 1, ag: 0 },
            { date: '2010-01-01', home: 'y', away: 'x', hg: 4, ag: 0 },
        ],
    };
    const no = mergeHistory(fb, wf, ['A', 'B']);
    assert.equal(no.ok, false);
    assert.deepEqual(no.added, []);
    const yes = mergeHistory(fb, wf, ['A', 'B'], { accepted: { x: 'A', y: 'B' } });
    assert.equal(yes.ok && yes.byHand, true);
    assert.deepEqual(
        yes.added.map(m => [m.dateStr, m.home, m.score]),
        [['2010-01-01', 'B', '4–0']],
    );
    // Accepted under other names: asked again instead of guessing.
    assert.equal(mergeHistory(fb, wf, ['A', 'B'], { accepted: { x: 'A', y: 'C' } }).ok, false);
});
