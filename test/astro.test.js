// Astro tab: the next game's local kick-off, UTC offset, UTC time and location, with a manual fix.
// Pages are trimmed copies of FBref's real head-to-head pages. Wikidata is a stand-in (test coordinates).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, gmGet, gmSet } from './helpers/browser.js';
import { nextGame } from '../src/adapters/fbref/matchup-page.js';
import { kickOffTimes } from '../src/shared/kick-offs.js';

const OXF = '/en/stathead/matchup/teams/604617a2/03d10d77/Oxford-United-vs-Doncaster-Rovers-History';
const FOREST = '/en/stathead/matchup/teams/8ef52968/e4a775cb/Sunderland-vs-Nottingham-Forest-History';
const HEL = '/en/stathead/matchup/teams/9eb5fbc7/01888db1/Helmond-Sport-vs-Emmen-History';
const ROUTES = { [OXF]: 'matchup-oxford-doncaster.html', [HEL]: 'matchup-helmond-emmen.html' };

const team = (label, ground, names, lon, lat) => ({
    results: {
        bindings: [
            {
                team: { value: 'http://www.wikidata.org/entity/Q1' },
                teamLabel: { value: label },
                ground: { value: 'http://www.wikidata.org/entity/Q2' },
                groundLabel: { value: ground },
                coord: { value: `Point(${lon} ${lat})` },
                names: { value: names },
            },
        ],
    },
});
const MOCK = [
    ['P8642 "03d10d77"', team('Doncaster Rovers', 'Eco-Power Stadium', 'Eco-Power Stadium|Keepmoat Stadium', -1.1139, 53.5096)],
    ['P8642 "01888db1"', team('FC Emmen', 'De Oude Meerdijk', 'De Oude Meerdijk', 6.9047, 52.7791)],
    ['wbsearchentities', { search: [] }],
    ['nominatim', []],
];

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const field = (page, name) => page.locator(`#fd-astro dt:text-is("${name}") + dd`);

test('the next game is the earliest unplayed fixture from today', () => {
    const up = [{ date: '2026-12-15' }, { date: '2027-04-13' }];
    assert.equal(nextGame(up, '2026-12-14').date, '2026-12-15');
    assert.equal(nextGame(up, '2026-12-16').date, '2027-04-13');
    assert.equal(nextGame([{ date: '2026-12-14' }], '2026-12-14').date, '2026-12-14', 'today counts');
    assert.equal(nextGame([{ date: '2026-11-01' }], '2026-12-14').date, '2026-11-01', 'only a past one: use it');
    assert.equal(nextGame([], '2026-12-14'), null);
});

// Doncaster v Oxford United, with the Astro tab open and its place found.
const doncaster = async (routes = {}) => {
    const ctx = await fbrefContext(browser, { ...ROUTES, ...routes }, { now: '2026-12-14T12:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com' + OXF, { mock: MOCK });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    return { ctx, page, errors };
};

test('Astro tab: Doncaster v Oxford United, 19:45 venue time, UTC±0', async () => {
    const { ctx, page, errors } = await doncaster();

    // The tab sits right after "Analyze".
    assert.deepEqual(await page.$$eval('.filter > div', d => d.map(x => x.textContent.trim())), [
        'All Matches',
        'Oxford United',
        'Draws',
        'Doncaster Rovers',
        'Analyze',
        'Astro',
    ]);

    assert.equal(await field(page, 'Game').textContent(), 'Doncaster v Oxford United');
    assert.equal(await field(page, 'Competition').textContent(), 'League One');
    assert.equal(await field(page, 'Date').textContent(), 'Tue 15 Dec 2026 (2026-12-15)');
    assert.equal(await field(page, 'Venue').textContent(), 'Eco-Power Stadium');
    assert.equal(await field(page, 'Local kick-off').textContent(), '19:45 venue time');
    assert.equal(await field(page, 'UTC offset').textContent(), 'UTC±0 at the venue that day');
    assert.equal(await field(page, 'Kick-off (UTC)').textContent(), '2026-12-15 19:45 UTC');
    assert.match(
        await field(page, 'Location').textContent(),
        /^53\.5096, -1\.1139 sure map ↗Wikidata: Eco-Power Stadium, home ground of Doncaster Rovers/,
    );
    assert.equal(await page.inputValue('#fd-astro input[aria-label=Latitude]'), '53.5096');

    assert.deepEqual(errors, []);
    await ctx.close();
});

test('a place corrected by hand is used and kept, until the looked-up one is asked for again', async () => {
    const { ctx, page, errors } = await doncaster();
    await page.fill('#fd-astro input[aria-label=Latitude]', '53.51');
    await page.fill('#fd-astro input[aria-label=Longitude]', '-1.115');
    await page.click('#fd-astro button:text("Save")');
    await page.waitForFunction(() => /Your fix/.test(document.querySelector('#fd-astro .fa-place').textContent));
    assert.match(await field(page, 'Location').textContent(), /^53\.5100, -1\.1150 sure/);
    assert.deepEqual(Object.keys(await gmGet(page, 'fbt_venueFixes')), ['eco-power stadium']);

    await page.click('#fd-astro button:text("Use looked-up")');
    await page.waitForFunction(() => /home ground of Doncaster/.test(document.querySelector('#fd-astro .fa-place').textContent));
    assert.deepEqual(await gmGet(page, 'fbt_venueFixes'), {});
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('coordinates that cannot be are refused', async () => {
    const { ctx, page, errors } = await doncaster();
    await page.fill('#fd-astro input[aria-label=Latitude]', '123');
    await page.click('#fd-astro button:text("Save")');
    assert.match(await page.locator('#fd-astro .fa-msg').textContent(), /latitude \(−90 to 90\)/);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Astro tab: one unplayed row today (Emmen, UTC+1); later the other one', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T09:00:00' });
    const { page } = await open(ctx, 'https://fbref.com' + HEL, { mock: MOCK });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    assert.equal(await field(page, 'Game').textContent(), 'Emmen v Helmond Sport');
    assert.equal(await field(page, 'Local kick-off').textContent(), '20:00 venue time');
    assert.equal(await field(page, 'UTC offset').textContent(), 'UTC+1 at the venue that day');
    assert.equal(await field(page, 'Kick-off (UTC)').textContent(), '2026-12-14 19:00 UTC');
    await ctx.close();

    const later = await fbrefContext(browser, ROUTES, { now: '2026-12-20T09:00:00' });
    const p2 = (await open(later, 'https://fbref.com' + HEL, { mock: MOCK })).page;
    await p2.click('#fd-astro-btn');
    assert.equal(await field(p2, 'Game').textContent(), 'Helmond Sport v Emmen');
    assert.equal(await field(p2, 'Date').textContent(), 'Fri 5 Feb 2027 (2027-02-05)');
    await later.close();
});

const SWE = 'https://cdn.jsdelivr.net/npm/@swisseph/browser@1.6.0/dist/';

// The board of Doncaster v Oxford United, opened with Continue →. Boxes: table for T, table for T60, aspects.
const board = async () => {
    const at = await doncaster({ [SWE + 'swisseph-browser.js']: 'fake-swisseph-browser.js' });
    await at.page.click('#fd-astro button:text("Continue →")');
    await at.page.waitForSelector('#fd-astro .fa-board');
    return { ...at, shown: at.page.locator('#fd-astro .fa-page:not([hidden])') };
};
const cellsOf = rows => rows.evaluateAll(r => r.map(x => [...x.cells].map(c => c.textContent)));

test('Continue: what the ephemeris is asked for', async () => {
    const { ctx, page, errors, shown } = await board();
    // What was sent: T and T60 as UTC dates (the package's dateToJulianDay), the coordinates in the boxes, whole signs.
    const swe = await page.evaluate(() => window.__swe);
    assert.equal(swe.wasmPath, SWE + 'swisseph.wasm');
    assert.deepEqual(swe.jd, ['2026-12-15T19:45:00.000Z', '2026-12-15T20:45:00.000Z']);
    assert.deepEqual(
        swe.houses.map(h => h.slice(1)),
        [
            [53.5096, -1.1139, 'W'],
            [53.5096, -1.1139, 'W'],
        ],
    );
    // The Swiss Ephemeris data files are loaded and used (SwissEphemeris | Speed), and the page says so.
    assert.equal(swe.files, true);
    assert.equal(swe.flags, 2 | 256);
    assert.match(await shown.locator('> .fa-muted').textContent(), /@swisseph\/browser 1\.6\.0 · Swiss Ephemeris files \(JPL-based\)$/);

    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the board: two Tables of Significators (T, T60) and the aspects', async () => {
    const { ctx, page, errors } = await board();
    const boxes = page.locator('#fd-astro .fa-board > .fa-box');
    assert.equal(await boxes.count(), 3);
    assert.deepEqual(await boxes.locator('.fa-box-title').allTextContents(), [
        'Table of Significators — T (Inception)',
        'Table of Significators — T60 (Inception + 60 minutes)',
        'Significator Aspects — Longitudinal (T, T60)',
    ]);
    const table = i => cellsOf(boxes.nth(i).locator('tbody tr'));
    assert.deepEqual(await boxes.nth(0).locator('th').allTextContents(), ['House', 'Designate', 'Planets', 'Ruler']);
    // Time and Ascendant under each table; no explanation line under the aspects title.
    assert.match(await boxes.nth(0).locator('.fa-box-foot').textContent(), /^19:45 UTC · Ascendant .+ 25°30′ Leo$/);
    assert.equal(await boxes.nth(2).locator('.fa-box-sub, .fa-box-foot').count(), 0);
    assert.deepEqual(await table(0), [
        ['1', 'Doncaster Rovers', '—', 'Sun, 5th'],
        ['7', 'Oxford United', 'Venus', 'Saturn, 9th'],
        ['2', 'Doncaster Rovers resources', '—', 'Mercury, 5th'],
        ['8', 'Oxford United resources', '—', 'Jupiterᴿ, 12th'],
        ['10', 'Referee', 'Moon', 'Venus, 7th'],
        ['4', 'Pitch', '—', 'Mars, 3rd'],
    ]);
    assert.equal((await table(1))[0][3], 'Mercury, 4th', 'T60: Ascendant in Virgo');
    assert.deepEqual(await boxes.nth(2).locator('th').allTextContents(), ['Significator', 'Aspect', 'Orb T', 'Orb T60']);
    const asp = await table(2);
    assert.deepEqual(asp.slice(0, 2), [
        ['Mercury', 'Mercury Sextile Mars (A)', '0.01', '—'],
        ['Mercury', 'Mercury Sextile Mars (S)', '—', '0.00'],
    ]);
    assert.deepEqual(asp[2].slice(0, 3), ['Venus', 'Moon Square Venus (S)', '0.48']);

    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the board’s positions, folded away: the planets plus ASC, MC, DSC and IC; Back returns', async () => {
    const { ctx, page, errors, shown } = await board();
    assert.equal(await shown.locator('details.fa-details').getAttribute('open'), null);
    const points = await page.$$eval('#fd-astro .fa-page:not([hidden]) details.fa-details table', t =>
        t.map(x => [...x.querySelectorAll('tbody tr')].map(r => r.cells[0].textContent)),
    );
    assert.deepEqual(points[0], ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'ASC', 'MC', 'DSC', 'IC']);
    const dsc = await page.$eval('#fd-astro .fa-page:not([hidden]) details.fa-details table', t =>
        [...t.querySelectorAll('tbody tr')].slice(7).map(x => [...x.cells].map(c => c.textContent.replace(/\uFE0E/g, ''))),
    );
    const [asc, mc, dscLon, ic] = dsc.map(r => parseFloat(r[1]));
    assert.ok(Math.abs(asc - 145.5) < 0.01 && Math.abs(mc - 50.25) < 0.01);
    assert.ok(Math.abs(dscLon - asc - 180) < 1e-3 && Math.abs(ic - mc - 180) < 1e-3, 'DSC = ASC + 180°, IC = MC + 180°');
    assert.deepEqual(
        dsc.map(r => r[5]),
        ['1', '10', '7', '4'],
    );

    await page.click('#fd-astro button:text("← Back")');
    assert.equal(await page.locator('#fd-astro .fa-place').isVisible(), true);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Sripati →: the same charts with houses rebuilt from ASC and MC; Back returns to the board', async () => {
    const { ctx, page, errors, shown: sr } = await board();
    await page.click('#fd-astro button:text("Sripati →")');
    assert.deepEqual(await sr.locator('.fa-board > .fa-box .fa-box-title').allTextContents(), [
        'Sripati Table of Significators — T (Inception)',
        'Sripati Table of Significators — T60 (Inception + 60 minutes)',
        'Significator Aspects — Longitudinal (T, T60)',
    ]);
    assert.deepEqual(await sr.locator('.fa-board > .fa-box').first().locator('th').allTextContents(), [
        'House',
        'Designate',
        'Planets',
        'Ruler',
    ]);
    const srRows = await cellsOf(sr.locator('.fa-board > .fa-box').first().locator('tbody tr'));
    assert.deepEqual(
        srRows.map(r => r[0]),
        ['1', '7', '2', '8', '10', '4'],
    );
    assert.match(srRows[0][3], /^\w+[ᴿˢ]?, \d+(st|nd|rd|th) \(\d+%\)$/);
    // Positions (folded): the twelve house frames; midpoints of houses 1 and 10 are the Ascendant and the MC.
    assert.equal(await sr.locator('details.fa-details summary').textContent(), 'Positions');
    const frame = await cellsOf(sr.locator('details.fa-details table').first().locator('tbody tr'));
    assert.equal(frame.length, 12);
    assert.equal(frame[0][2], 'Leo 25°30′', 'midpoint of house 1 = the Ascendant');
    assert.equal(frame[9][2], 'Taurus 20°15′', 'midpoint of house 10 = the MC');
    await sr.locator('button:text("← Back")').click();
    assert.equal(
        await page.locator('#fd-astro .fa-page:not([hidden]) .fa-box-title').first().textContent(),
        'Table of Significators — T (Inception)',
    );
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Continue: without the data files it falls back to Moshier and says so', async () => {
    const ctx = await fbrefContext(
        browser,
        { ...ROUTES, [SWE + 'swisseph-browser.js']: 'fake-swisseph-browser.js' },
        { now: '2026-12-14T12:00:00' },
    );
    const { page } = await open(ctx, 'https://fbref.com' + OXF, {
        mock: MOCK,
        before: p =>
            p.evaluate(() => {
                window.__sweNoFiles = true;
            }),
    });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-board');
    assert.equal(await page.evaluate(() => window.__swe.flags), 4 | 256);
    assert.match(await page.locator('#fd-astro .fa-page:not([hidden]) > .fa-muted').textContent(), /· Moshier$/);
    await ctx.close();
});

test("Continue: a clear message when the library can't be loaded", async () => {
    const ctx = await fbrefContext(browser, ROUTES, { now: '2026-12-14T12:00:00' });
    const { page } = await open(ctx, 'https://fbref.com' + OXF, { mock: MOCK });
    await page.click('#fd-astro-btn');
    await page.waitForSelector('#fd-astro .fa-place strong');
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-status.fa-err');
    assert.match(await page.locator('#fd-astro .fa-status').textContent(), /Couldn't load or run the Swiss Ephemeris.*cdn\.jsdelivr\.net/);
    await ctx.close();
});

const KO = Date.parse('2026-12-15T19:45:00Z');
// Kept already: xGaura's list and the league's odds, with these kick-offs (minutes after FBref's).
const kept = (xgaura, odds) => async p => {
    const names = { home: 'Doncaster Rovers', away: 'Oxford United' };
    const start = new Date(KO + odds * 60e3).toISOString();
    const event = { id: '1', ...names, start, source: '1xBet', h2h: { home: 2, draw: 3, away: 4 } };
    await gmSet(p, 'fbt_oddsSettings', { apiKey: 'k' });
    await gmSet(p, 'fbt_keptOdds', { soccer_england_league1: { at: 1, dates: ['2026-12-15'], events: [event] } });
    const game = { id: '7', path: '/m', h: names.home, a: names.away, xh: 1, xa: 1, t: KO + xgaura * 60e3, p: [], o25: null, btts: null };
    await gmSet(p, 'fbt_xgDays', { '2026-12-15': { at: Date.parse('2026-12-14T12:00:00'), from: 'x', games: [game], next: null } });
    await gmSet(p, 'fbt_xgSettings', { show: 'off' });
};

const chartOf = async page => {
    await page.click('#fd-astro button:text("Continue →")');
    await page.waitForSelector('#fd-astro .fa-page:not([hidden]) .fa-board');
    const text = await page.locator('#fd-astro .fa-page:not([hidden]) > .fa-muted').innerText();
    await page.click('#fd-astro .fa-page:not([hidden]) button:text("← Back")');
    return [text, (await page.evaluate(() => window.__swe.jd)).slice(-2)];
};
const openAstro = async (path, seed) => {
    const routes = { ...ROUTES, [FOREST]: 'matchup-sunderland-forest.html', [SWE + 'swisseph-browser.js']: 'fake-swisseph-browser.js' };
    const ctx = await fbrefContext(browser, routes, { now: '2026-12-14T12:00:00' });
    const { page, errors } = await open(ctx, 'https://fbref.com' + path, { mock: MOCK, before: seed });
    await page.click('#fd-astro-btn');
    await page.waitForFunction(() => !/Looking up/.test(document.querySelector('#fd-astro .fa-place').textContent));
    return { ctx, page, errors, warning: page.locator('#fd-astro .fa-kick-off') };
};

test('the sites disagree about the kick-off: a warning; the chart uses the odds site’s time unless you choose another', async () => {
    const { ctx, page, errors, warning } = await openAstro(OXF, kept(15, 15));
    assert.match(await warning.innerText(), /Kick-off differs/);
    const options = await warning.locator('label').allTextContents();
    assert.equal(options.length, 2);
    assert.match(options[0], /00.* odds site \(fetched .* ago\), xGaura$/);
    assert.match(options[1], /45.* FBref$/);
    const [odds, first] = await chartOf(page);
    assert.match(odds, /^T = 2026-12-15 20:00 UTC \(kick-off according to odds site .*, xGaura\)/);
    assert.deepEqual(first, ['2026-12-15T20:00:00.000Z', '2026-12-15T21:00:00.000Z']);
    await warning.locator('input').nth(1).check();
    const [fbref, second] = await chartOf(page);
    assert.match(fbref, /^T = 2026-12-15 19:45 UTC \(kick-off according to FBref\)/);
    assert.deepEqual(second, ['2026-12-15T19:45:00.000Z', '2026-12-15T20:45:00.000Z']);
    assert.equal(await field(page, 'Kick-off (UTC)').textContent(), '2026-12-15 19:45 UTC', 'what FBref says stays');
    assert.deepEqual(await page.evaluate(() => [window.__reqs.filter(r => /odds/.test(r.host)), window.__xgReqs || []]), [[], []]);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the sites agree about the kick-off, or only FBref says one: no warning', async () => {
    for (const seed of [kept(0, 0), undefined]) {
        const { ctx, page, warning } = await openAstro(OXF, seed);
        assert.equal(await warning.count(), 0);
        assert.match((await chartOf(page))[0], /19:45 UTC \(kick-off\)/);
        await ctx.close();
    }
});

// Sunderland v Nottingham Forest, 28 December: FBref gives neither a kick-off nor a competition on this page.
test('no kick-off on FBref: the odds site’s is used, and the tab says so; without odds there is nothing to calculate', async () => {
    const start = '2026-12-28T15:00:00Z';
    const { ctx, page, errors, warning } = await openAstro(FOREST, async p => {
        const event = {
            id: '1',
            home: 'Sunderland',
            away: 'Nottingham Forest',
            start,
            source: '1xBet',
            h2h: { home: 2, draw: 3, away: 4 },
        };
        await gmSet(p, 'fbt_keptOdds', { soccer_epl: { at: 1, dates: [], events: [event] } });
        await gmSet(p, 'fbt_xgSettings', { show: 'off' });
    });
    assert.match(await warning.innerText(), /FBref has no kick-off time yet/);
    await page.fill('#fd-astro input[aria-label=Latitude]', '54.9');
    await page.fill('#fd-astro input[aria-label=Longitude]', '-1.4');
    assert.deepEqual((await chartOf(page))[1][0], '2026-12-28T15:00:00.000Z');
    assert.deepEqual(errors, []);
    await ctx.close();

    const bare = await openAstro(FOREST, p => gmSet(p, 'fbt_xgSettings', { show: 'off' }));
    assert.equal(await bare.warning.count(), 0);
    await bare.page.click('#fd-astro button:text("Continue →")');
    assert.match(await bare.page.locator('#fd-astro .fa-msg').textContent(), /No kick-off time on FBref yet/);
    await bare.ctx.close();
});

test('kick-off times: the most trusted first, sites that agree together, seconds ignored, missing ones left out', () => {
    const min = 60e3;
    const said = [
        { source: 'odds', utc: KO },
        { source: 'FBref', utc: KO - 15 * min },
        { source: 'x', utc: KO + 30e3 },
        { source: 'none', utc: null },
    ];
    assert.deepEqual(kickOffTimes(said), [
        { utc: KO, sources: ['odds', 'x'] },
        { utc: KO - 15 * min, sources: ['FBref'] },
    ]);
    assert.deepEqual(kickOffTimes([]), []);
});
