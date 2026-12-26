// ⚙️ Hide team names: codes in place of the names, in the tables and the watchlist (src/domain/hidden-names/).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, settled, fixture, fromOtherTab, gmGet, gmSet } from './helpers/browser.js';
import { codeOf } from '../src/domain/hidden-names/code.js';
import { swapper } from '../src/domain/hidden-names/swap.js';

const DAY = 'https://fbref.com/en/matches/2026-12-17';
const ROUTES = { '/en/matches/2026-12-17': 'daily-2026-12-17.html' };
const NOW = { now: '2026-12-17T14:30:00' };
const MOCK = [
    ['xgaura\\.com/today-predictions', fixture('xgaura-today-2026-12-17.html')],
    ['xgaura\\.com/', '<html></html>'],
];
const ON = { on: true, secret: 'test' };
const code = name => codeOf(name, '2026-12-17', 'test');
const BRAGA = '2026-12-17|Conference League|Braga|FK Egnatia';

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const openHidden = async (more = {}) => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const seed = async page => {
        await gmSet(page, 'fbt_hiddenNames', ON);
        for (const [key, value] of Object.entries(more)) await gmSet(page, key, value);
    };
    const { page, errors } = await open(ctx, DAY, { mock: MOCK, before: seed });
    await settled(page, 900);
    return { ctx, page, errors };
};

// What a visitor sees of a table row's team, venue and star cells: the code, or FBref's text.
const seen = (page, row) =>
    page
        .locator('table.stats_table tbody tr')
        .nth(row)
        .evaluate(tr =>
            ['home_team', 'away_team', 'venue'].map(stat => {
                const cell = tr.querySelector(`[data-stat="${stat}"]`);
                const drawn = getComputedStyle(cell, '::before').content.replaceAll('"', '');
                return drawn === 'none' ? cell.innerText.trim() : drawn;
            }),
        );

// Every team name of the page that can be read somewhere: as text on screen, or by hovering.
const leaks = page =>
    page.evaluate(() => {
        const names = [...document.querySelectorAll('[data-stat="home_team"] a, [data-stat="away_team"] a')].map(a => a.textContent.trim());
        const texts = [];
        const walker = document.createTreeWalker(document.body, window.NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const { parentElement: around, textContent } = walker.currentNode;
            const style = getComputedStyle(around);
            if (around.checkVisibility() && Number.parseFloat(style.fontSize) > 0) texts.push(textContent);
        }
        for (const e of document.querySelectorAll('[title], [aria-label]'))
            if (e.checkVisibility()) texts.push(e.getAttribute('title') || '', e.getAttribute('aria-label') || '');
        return names.filter(name => name && texts.some(text => text.includes(name)));
    });

test('a code: the same all day, another on another day, for another team and in another browser', () => {
    const arsenal = codeOf('Arsenal', '2026-12-17', 'a');
    assert.match(arsenal, /^[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(codeOf('Arsenal', '2026-12-17', 'a'), arsenal);
    const others = [codeOf('Arsenal', '2026-12-18', 'a'), codeOf('Arsenal', '2026-12-17', 'b'), codeOf('Aston Villa', '2026-12-17', 'a')];
    assert.ok(!others.includes(arsenal));
    // A big day: hardly two teams alike.
    const codes = new Set(Array.from({ length: 300 }, (_, i) => codeOf(`Team ${i}`, '2026-12-17', 'a')));
    assert.ok(codes.size >= 298, `${codes.size} of 300`);
});

test('off, as at first: no eye, no code, the names as FBref shows them', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page } = await open(ctx, DAY, { mock: MOCK });
    assert.deepEqual((await seen(page, 0)).slice(1), ['al FK Egnatia', 'Estádio Municipal de Braga']);
    assert.equal(await page.locator('.fd-eye, [data-fd-code]').count(), 0);
    assert.ok((await leaks(page)).length > 50, 'the names can be read');
    await ctx.close();
});

test('on: no team name can be read on the page or by hovering, and the script still knows them all', async () => {
    const { ctx, page, errors } = await openHidden();
    assert.deepEqual(await seen(page, 0), [code('Braga'), code('FK Egnatia'), '–']);
    assert.deepEqual(await leaks(page), []);
    // xG found by the names, and the star saves them.
    assert.equal(await page.locator('td.fd-xg-col').first().getAttribute('data-v'), '1.75');
    await page.locator('.fd-save-btn').first().click();
    assert.deepEqual(
        (await gmGet(page, 'fbt_watchlist')).map(m => [m.id, m.home, m.away]),
        [[BRAGA, 'Braga', 'FK Egnatia']],
    );
    // The cells keep their text (FBref's CSV export).
    assert.match(await page.locator('[data-stat="home_team"][data-fd-code]').first().textContent(), /Braga/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a day that has been played: no name in the notes either', async () => {
    const ctx = await fbrefContext(browser, { '/en/matches/2026-12-16': 'daily-2026-12-16.html' }, NOW);
    const { page } = await open(ctx, 'https://fbref.com/en/matches/2026-12-16', {
        before: async p => {
            await gmSet(p, 'fbt_hiddenNames', ON);
            await p.evaluate(() => {
                const row = document.querySelector('table.stats_table tbody tr');
                const winner = row.querySelector('[data-stat="home_team"] a').textContent;
                row.querySelector('[data-stat="notes"]').prepend(`${winner} won on penalty kicks`);
            });
        },
    });
    assert.deepEqual(await leaks(page), []);
    assert.equal(await page.locator('.fd-hidden-note .fd-eye').count(), 2, 'this note and one of FBref; the eye stays');
    await ctx.close();
});

test('the watchlist: codes, also in FBref’s note; the eye shows the names there and in the table, and hides them again', async () => {
    const { ctx, page, errors } = await openHidden();
    await page.locator('.fd-save-btn').first().click();
    const [saved] = await gmGet(page, 'fbt_watchlist');
    const old = {
        ...saved,
        id: '2026-12-16|Cup|Ajax|Getafe',
        date: '2026-12-16',
        home: 'Ajax',
        away: 'Getafe',
        notes: 'Getafe won on penalty kicks',
    };
    await gmSet(page, 'fbt_watchlist', [saved, old]);
    await page.click('#fd-watchlist-trigger');
    const titles = page.locator('.fd-match-title');
    const hidden = `${code('Braga')} vs ${code('FK Egnatia')}`;
    const getafe = codeOf('Getafe', '2026-12-16', 'test');
    assert.deepEqual(await titles.allTextContents(), [`${codeOf('Ajax', '2026-12-16', 'test')} vs ${getafe}`, hidden]);
    assert.equal(await page.getByText(`${getafe} won on penalty kicks`).count(), 1);
    assert.deepEqual(await leaks(page), []);

    await page.locator('.fd-watch-item .fd-eye').nth(1).click();
    assert.equal(await titles.nth(1).textContent(), 'Braga vs FK Egnatia');
    assert.equal((await seen(page, 0))[1], 'al FK Egnatia');
    assert.match(await page.locator('td.fd-xg-col').first().getAttribute('title'), /Braga v .*Egnatia/);
    assert.deepEqual(Object.keys(await gmGet(page, 'fbt_revealedNames')), [BRAGA]);

    await page.locator('table.stats_table .fd-eye').first().click();
    assert.equal(await titles.nth(1).textContent(), hidden);
    assert.deepEqual(await gmGet(page, 'fbt_revealedNames'), {});
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the switch in ⚙️ works at once, and in the other tabs; the secret stays when it is used again', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page } = await open(ctx, DAY, { mock: MOCK });
    await page.click('#fd-watchlist-trigger');
    await page.click('#fd-saved-list-panel button[title^="Settings"]');
    const box = page.locator('.fd-hide-names');
    await box.check();
    assert.equal((await seen(page, 0))[2], '–');
    const { on, secret } = await gmGet(page, 'fbt_hiddenNames');
    assert.equal(on, true);
    assert.ok(secret.length > 20);

    await box.uncheck();
    assert.equal(await page.locator('.fd-eye, [data-fd-code]').count(), 0);
    await box.check();
    assert.equal((await gmGet(page, 'fbt_hiddenNames')).secret, secret);

    await fromOtherTab(page, 'fbt_hiddenNames', { on: false, secret });
    assert.equal(await page.locator('[data-fd-code]').count(), 0);
    await ctx.close();
});

test('swapping texts: whole words only, the longest first', () => {
    const swap = swapper([
        ['Dundee', 'AAAA'],
        ['Dundee United', 'BBBB'],
        ['Nice', 'CCCC'],
        ['FC (Test)', 'DDDD'],
        ['Eco-Power Stadium', 'EEEE'],
        ['1. FC Köln/II + $&', 'FFFF'],
        ['', 'never'],
    ]);
    assert.equal(swap('Dundee v Dundee United, Dundee’s ground'), 'AAAA v BBBB, AAAA’s ground');
    assert.equal(swap('OGC Nice, Nicely, Venice'), 'OGC CCCC, Nicely, Venice');
    assert.equal(swap('FC (Test) 2–1'), 'DDDD 2–1');
    assert.equal(swap('at Eco-Power Stadium: 1. FC Köln/II + $&!'), 'at EEEE: FFFF!');
    assert.equal(swapper([])('as it is'), 'as it is');
});

// ── Head-to-head pages ──
const GAME = '/en/stathead/matchup/teams/69d84c29/3ae11b52/x';
const PAST = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/x';
const CRESTS = '/en/stathead/matchup/teams/c8ad3091/37fcbb73/x';
const PAGES = {
    [GAME]: 'matchup-braga-egnatia.html',
    [PAST]: 'matchup-helmond-emmen.html',
    [CRESTS]: 'matchup-trabzonspor-kocaelispor.html',
    'https://www.worldfootball.net/match-report/co50/netherlands-eerste-divisie/ma12136399/fc-emmen_helmond-sport/head-to-head/':
        'wf-h2h-emmen-helmond.html',
};
const team = (id, name) => ({ id, name, path: `/en/squads/${id}/${name.replace(' ', '-')}-Stats` });
const played = result => ({ date: '2026-12-10', utc: null, comp: 'League', venue: 'H', result, gf: '1', ga: '0', opp: 'Porto' });
const openGame = async (path, { hidden = true, ctx = null } = {}) => {
    ctx ??= await fbrefContext(browser, PAGES, NOW);
    const at = Date.parse('2026-12-17T13:30:00Z');
    const form = path_ => ({ at, path: path_, games: [...'LWDWW'].map(played), next: null });
    const [home, away] = [team('69d84c29', 'Braga'), team('3ae11b52', 'FK Egnatia')];
    const seed = async page => {
        if (hidden) await gmSet(page, 'fbt_hiddenNames', ON);
        await gmSet(page, 'fbt_teamForm', { [home.id]: form(home.path), [away.id]: form(away.path) });
        const link = { home, away, utc: Date.parse('2026-12-17T20:00:00Z'), date: '2026-12-17', matchId: BRAGA, at };
        await gmSet(page, 'fbt_teamLinks', { '3ae11b52/69d84c29': link });
    };
    const { page, errors } = await open(ctx, `https://fbref.com${path}`, {
        mock: [...MOCK, ['wbsearch', { search: [] }], ['nominatim', []]],
        before: seed,
    });
    await settled(page, 900);
    return { ctx, page, errors };
};

// The words that can be read on the page: on screen, by hovering, and on the browser's tab.
const readable = page =>
    page.evaluate(() => {
        const texts = [document.title];
        for (const e of [document.body, ...document.body.querySelectorAll('*')]) {
            if (/^(SCRIPT|STYLE)$/.test(e.tagName) || !e.checkVisibility({ visibilityProperty: true })) continue;
            if (Number.parseFloat(getComputedStyle(e).fontSize) > 0)
                for (const node of e.childNodes) if (node.nodeType === 3) texts.push(node.data);
            texts.push(getComputedStyle(e, '::before').content, e.getAttribute('title') || '', e.getAttribute('aria-label') || '');
        }
        return texts.join('\n');
    });
const [BRAGA_CODE, EGNATIA_CODE] = [code('Braga'), code('FK Egnatia')];

test('head-to-head: the codes of the matches page, and no name left: heading, tab, table, form, xG, average', async () => {
    const { ctx, page, errors } = await openGame(GAME);
    const words = await readable(page);
    assert.doesNotMatch(words, /Braga|Egnatia|Porto/);
    assert.match(words, new RegExp(`${BRAGA_CODE} vs\\. ${EGNATIA_CODE} Historical Head-to-Head`));
    assert.match(words, new RegExp(`xG ${BRAGA_CODE} vs ${EGNATIA_CODE}`));
    assert.match(words, new RegExp(`advantage ${BRAGA_CODE}`));
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('head-to-head: what is opened later is hidden too: Day Numbers with its results, Astro', async () => {
    const { ctx, page, errors } = await openGame(PAST);
    await page.click('#fd-btn');
    await page.fill('#fd-input', '13');
    await page.click('#fd-analyze-btn');
    await page.locator('.fd-team-card').first().click();
    await page.evaluate(() => {
        document.querySelectorAll('table.stats_table tbody tr').forEach(row => row.classList.add('rowSum'));
        document.querySelector('table.stats_table').classList.add('isolate');
    });
    assert.equal(await page.locator('#fd-spatial').isVisible(), true);
    const names = /Helmond|Emmen|Staalwerken/;
    assert.doesNotMatch(await readable(page), names);
    assert.match(
        await page.locator('#fd-dashboard').textContent(),
        /Comparing Emmen vs Helmond Sport|Comparing Helmond Sport vs Emmen/,
        'still known',
    );
    await page.click('#fd-astro-btn');
    await settled(page, 900);
    assert.doesNotMatch(await readable(page), names);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('head-to-head: the crests in FBref’s scorebox are hidden as well', async () => {
    const { ctx, page } = await openGame(CRESTS);
    assert.doesNotMatch(await readable(page), /Trabzon|Kocaeli/);
    assert.equal(await page.locator('img.teamlogo').first().isVisible(), false);
    await page.locator('#fd-form .fd-eye').click();
    assert.match(await readable(page), /Trabzonspor vs\. Kocaelispor/);
    assert.equal(
        await page
            .locator('img.teamlogo')
            .first()
            .evaluate(img => getComputedStyle(img).visibility),
        'visible',
    );
    await ctx.close();
});

test('head-to-head: the eye brings back exactly the page as it was, and the match is shown on the matches page too', async () => {
    const body = page =>
        page.evaluate(() => {
            const copy = /** @type {Element} */ (document.body.cloneNode(true));
            copy.querySelectorAll('.fd-eye, script').forEach(e => e.remove());
            return copy.innerHTML;
        });
    const placeOf = page => page.locator('table.stats_table').evaluate(t => t.getBoundingClientRect().top);
    const plain = await openGame(GAME, { hidden: false });
    const asItWas = await body(plain.page);
    const place = await placeOf(plain.page);
    await plain.ctx.close();

    const { ctx, page } = await openGame(GAME);
    assert.notEqual(await body(page), asItWas);
    assert.equal(await placeOf(page), place, 'hidden names move nothing up or down');
    await page.locator('#fd-form .fd-eye').click();
    assert.equal(await body(page), asItWas);
    assert.deepEqual(Object.keys(await gmGet(page, 'fbt_revealedNames')), [BRAGA]);
    await page.locator('#fd-form .fd-eye').click();
    assert.doesNotMatch(await readable(page), /Braga|Egnatia/);
    await ctx.close();
});

test('head-to-head, hiding off: nothing is added; switched on in another tab, it works at once', async () => {
    const { ctx, page } = await openGame(GAME, { hidden: false });
    assert.equal(await page.locator('.fd-eye, .fd-cover, [data-fd-shown]').count(), 0);
    await fromOtherTab(page, 'fbt_hiddenNames', ON);
    assert.doesNotMatch(await readable(page), /Braga|Egnatia/);
    await ctx.close();
});

test('head-to-head: every saved page, with names hidden: all parts are there, nothing fails, no name is left', async () => {
    const files = {
        'matchup-braga-egnatia': /Braga|Egnatia/,
        'matchup-helmond-emmen': /Helmond|Emmen|Staalwerken/,
        'matchup-oxford-doncaster': /Oxford|Doncaster|Kassam|Eco-Power/,
        'matchup-oxford-doncaster-women': /Oxford|Doncaster/,
        'matchup-sunderland-forest': /Sunderland|Nottingham|City Ground|Roker/,
        'matchup-trabzonspor-kocaelispor': /Trabzon|Kocaeli/,
    };
    await Promise.all(
        Object.entries(files).map(async ([file, names]) => {
            const ctx = await fbrefContext(browser, { [PAST]: `${file}.html` }, NOW);
            const failures = [];
            const { page, errors } = await open(ctx, `https://fbref.com${PAST}`, {
                mock: [...MOCK, ['wbsearch', { search: [] }], ['nominatim', []]],
                before: async p => {
                    p.on('console', m => m.type() === 'error' && failures.push(m.text()));
                    await gmSet(p, 'fbt_hiddenNames', ON);
                },
            });
            await settled(page, 900);
            await page.click('#fd-btn');
            assert.deepEqual([errors, failures], [[], []], file);
            assert.equal(await page.locator('#fd-xg, .fd-h2h-avg, #fd-form .fd-eye').count(), 3, file);
            assert.doesNotMatch(await readable(page), names, file);
            await ctx.close();
        }),
    );
});
