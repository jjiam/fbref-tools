// Recent form (R17): team links saved from the day's matches, team pages read on the head-to-head page.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, runScript, settled, gmGet, gmSet } from './helpers/browser.js';
import { isFresh } from '../src/domain/form/form.js';

const MATCHUP = '/en/stathead/matchup/teams/47c64c55/19538871/Crystal-Palace-vs-Manchester-United-History';
const PALACE = '/en/squads/47c64c55/Crystal-Palace-Stats';
const UNITED = '/en/squads/19538871/Manchester-United-Stats';
const ROUTES = {
    '/en/matches/2026-12-13': 'daily-2026-12-13.html',
    [MATCHUP]: 'matchup-sunderland-forest.html',
    [PALACE]: 'team-crystal-palace.html',
    [UNITED]: 'team-manchester-united.html',
};
const NOW = { now: '2026-12-17T09:00:00' };

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

// Opens the day's matches and clicks the Palace v United Head-to-Head link (staying on the page).
async function saveLinksFromDaily(ctx) {
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-13');
    await page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));
    await page.click(`a[href="${MATCHUP}"]`);
    await settled(page, 400);
    return { page, errors };
}

// The team pages asked for from now on, by any page.
const teamRequests = ctx => {
    const seen = [];
    ctx.on('request', r => {
        const p = new URL(r.url()).pathname;
        if (p.startsWith('/en/squads/')) seen.push(p);
    });
    return seen;
};

const rowText = (page, i) => page.locator('#fd-form .fd-form-row').nth(i).innerText();

test('a Head-to-Head click on the day’s matches saves both teams', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const daily = await saveLinksFromDaily(ctx);
    const links = await gmGet(daily.page, 'fbt_teamLinks');
    const rec = links['19538871/47c64c55'];
    assert.deepEqual(rec.home, { id: '47c64c55', name: 'Crystal Palace', path: PALACE });
    assert.deepEqual(rec.away, { id: '19538871', name: 'Manchester Utd', path: UNITED });
    assert.equal(rec.utc, 1797188400000);
    assert.match(rec.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(daily.errors, []);
    await ctx.close();
});

test('the head-to-head page reads both teams’ pages once and shows their last 5', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    await saveLinksFromDaily(ctx);
    const seen = teamRequests(ctx);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    await page.locator('#fd-form .fd-form-row:nth-child(3) .fd-fm').first().waitFor({ timeout: 8000 });
    const chips = i => page.$$eval(`#fd-form .fd-form-row:nth-child(${i + 2}) .fd-fm`, c => c.map(x => x.textContent).join(''));
    const venues = i => page.$$eval(`#fd-form .fd-form-row:nth-child(${i + 2}) .fd-form-v`, c => c.map(x => x.textContent).join(''));
    assert.equal(await chips(0), 'LLDDW', 'Palace: Hull L, Chelsea L, Villa D, Jagiellonia D, Man Utd W');
    assert.equal(await venues(0), 'HAAAH');
    assert.equal(await chips(1), 'WDWLL');
    assert.equal(await venues(1), 'HAHHA');
    assert.match(await rowText(page, 0), /Crystal Palace\s*home[\s\S]*0\.50$/);
    assert.match(await rowText(page, 1), /Manchester Utd\s*away[\s\S]*0\.40$/);
    const tip = await page.locator('#fd-form .fd-form-row').nth(1).locator('.fd-fm').nth(2).getAttribute('title');
    assert.match(tip, /2026 · Champions Lg\nHome v Porto · 3–1$/);
    assert.deepEqual(seen, [PALACE, UNITED], 'one request per team');
    const teams = await gmGet(page, 'fbt_teamForm');
    assert.equal(teams['47c64c55'].games.length, 10, 'last 10 played kept');
    assert.equal(teams['47c64c55'].next, 1797449400000, 'next game: EFL Cup v Sunderland');
    assert.equal(teams['19538871'].next, 1797775200000);
    assert.deepEqual(errors, []);
    await ctx.close();
});

// Both teams' links, and form read an hour ago.
const withKeptForm = async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const daily = await saveLinksFromDaily(ctx);
    const game = { date: '2026-12-13', utc: null, comp: 'Premier League', venue: 'H', result: 'W', gf: '1', ga: '0', opp: 'Hull City' };
    const read = path => ({ at: Date.parse(NOW.now) - 3600e3, path, games: Array(10).fill(game), next: null });
    await gmSet(daily.page, 'fbt_teamForm', { '47c64c55': read(PALACE), 19538871: read(UNITED) });
    await settled(daily.page, 400);
    return ctx;
};

test('kept results are shown without asking FBref again', async () => {
    const ctx = await withKeptForm();
    const seen = teamRequests(ctx);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    await settled(page);
    assert.equal(await page.locator('#fd-form .fd-fm').count(), 10);
    assert.deepEqual(seen, []);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('OTHER FIXTURES links to the day of the game', async () => {
    const ctx = await withKeptForm();
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    const { date } = (await gmGet(page, 'fbt_teamLinks'))['19538871/47c64c55'];
    // OTHER FIXTURES replaces the small "last 5…" line: the day's matches page for the game's date
    const fixtures = page.locator('#fd-form .fd-form-h a.fd-form-fixtures');
    assert.equal(await fixtures.textContent(), 'Other fixtures');
    assert.equal(await fixtures.innerText(), 'OTHER FIXTURES');
    assert.equal(await fixtures.evaluate(a => getComputedStyle(a).textTransform), 'uppercase');
    assert.equal(await fixtures.getAttribute('href'), 'https://fbref.com/en/matches/' + date);
    assert.equal(await page.locator('#fd-form > .fd-form-h small').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('opened without saved links: a note, and nothing is requested', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const seen = teamRequests(ctx);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    await settled(page);
    assert.match(await page.locator('#fd-form').innerText(), /Open this page from the day’s matches/);
    assert.deepEqual(seen, []);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('FBref refusing a team page pauses further requests', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    await ctx.route('**' + PALACE, route => route.fulfill({ status: 429, body: 'Rate limited' }));
    await saveLinksFromDaily(ctx);
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    await page.locator('#fd-form .fd-form-row').nth(1).locator('.fd-form-err').waitFor({ timeout: 8000 });
    assert.match(await rowText(page, 0), /FBref refused the request/);
    assert.match(await rowText(page, 1), /slow down/, 'second team not asked');
    const st = await gmGet(page, 'fbt_fbrefRequests');
    assert.ok(st.pausedUntil > Date.parse(NOW.now), 'paused');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('two tabs opened together: each team page is asked for once, 3 seconds apart', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    await saveLinksFromDaily(ctx);
    const asked = [];
    ctx.on('request', r => {
        const p = new URL(r.url()).pathname;
        if (p.startsWith('/en/squads/')) asked.push({ p, at: Date.now() });
    });
    // Violentmonkey passes what one tab saves on to the other tabs, a moment later.
    const linkStorage = page =>
        page.evaluate(() => {
            const ch = new BroadcastChannel('test-gm');
            const push = window.__gmPush;
            window.__gmPush = (k, s) => {
                ch.postMessage([k, s]);
                return push(k, s);
            };
            ch.onmessage = e => setTimeout(() => (window.__gm[e.data[0]] = e.data[1]), 200);
        });
    const tabs = await Promise.all([1, 2].map(() => open(ctx, 'https://fbref.com' + MATCHUP, { before: linkStorage })));
    for (const { page, errors } of tabs) {
        await page.locator('#fd-form .fd-form-row').nth(1).locator('.fd-fm').first().waitFor({ timeout: 15000 });
        assert.equal(await page.locator('#fd-form .fd-fm').count(), 10);
        assert.deepEqual(errors, []);
    }
    assert.deepEqual(
        asked.map(x => x.p),
        [PALACE, UNITED],
    );
    assert.ok(asked[1].at - asked[0].at >= 2900, `${asked[1].at - asked[0].at} ms apart`);
    await ctx.close();
});

test('kept form stays fresh until the next game has been played', () => {
    const at = Date.parse('2026-12-17T09:00:00Z');
    const next = Date.parse('2026-12-20T15:00:00Z');
    assert.equal(isFresh({ at, next }, Date.parse('2026-12-20T17:59:00Z')), true);
    assert.equal(isFresh({ at, next }, Date.parse('2026-12-20T18:01:00Z')), false);
    // Next game already past when read (result not posted): 6 hours.
    const late = Date.parse('2026-12-16T19:30:00Z');
    assert.equal(isFresh({ at, next: late }, at + 5 * 3600e3), true);
    assert.equal(isFresh({ at, next: late }, at + 7 * 3600e3), false);
    assert.equal(isFresh({ at, next: null }, at + 7 * 3600e3), false);
    assert.equal(isFresh(null), false);
});

test('head-to-head average: goals per game for each team over the meetings in FBref’s table', async () => {
    const H2H = '/en/stathead/matchup/teams/e4a775cb/8ef52968/Nottingham-Forest-vs-Sunderland-History';
    const ctx = await fbrefContext(browser, { ...ROUTES, [H2H]: 'matchup-sunderland-forest.html' }, NOW);
    const rows = p => p.$$eval('#fd-form .fd-h2h-row', r => r.map(x => x.innerText.replace(/\s+/g, ' ').trim()));

    // Opened directly: the next fixture's home team first. 6 meetings: Nottingham 11 goals, Sunderland 9.
    const direct = await open(ctx, 'https://fbref.com' + H2H);
    assert.deepEqual(await rows(direct.page), ['Sunderland 1.50 goals per game (9 in 6)', 'Nottingham 1.83 goals per game (11 in 6)']);
    assert.match(
        await direct.page.locator('#fd-form .fd-h2h-avg').innerText(),
        /FBref table · 6 meetings[\s\S]*Both teams: 3\.33 goals per game/,
    );
    assert.deepEqual(direct.errors, []);

    // Opened from the day's matches (Sunderland at home): home team first.
    const { page } = await open(ctx, 'https://fbref.com/en/matches/2026-12-13');
    await page.evaluate(() => document.addEventListener('click', e => e.preventDefault()));
    await page.click(`a[href="${H2H}"]`);
    await settled(page, 400);
    const from = await open(ctx, 'https://fbref.com' + H2H);
    assert.deepEqual(
        (await rows(from.page)).map(r => r.split(' ')[0]),
        ['Sunderland', 'Nottingham'],
    );
    assert.deepEqual(from.errors, []);
    await ctx.close();
});

test('the Form score is green for a good run, red for a poor one, grey between, and missing with fewer than 5 results', async () => {
    const ctx = await withKeptForm();
    const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    const scores = page.locator('#fd-form .fd-form-score');
    const colour = i => scores.nth(i).evaluate(n => getComputedStyle(n).color);
    await scores.nth(1).waitFor();
    assert.deepEqual(await scores.allTextContents(), ['1.00', '1.00'], 'ten wins kept');
    assert.equal(await colour(0), 'rgb(26, 127, 55)');

    const kept = await gmGet(page, 'fbt_teamForm');
    const played = results => [...results].map(result => ({ ...kept['47c64c55'].games[0], result }));
    const show = async (home, away) => {
        kept['47c64c55'].games = played(home);
        kept['19538871'].games = played(away);
        await gmSet(page, 'fbt_teamForm', kept);
        await page.evaluate(() => document.getElementById('fd-h2h-boxes').remove());
        await runScript(page);
        await page
            .locator('#fd-form .fd-fm')
            .nth(home.length + away.length - 1)
            .waitFor();
    };
    await show('LWLDL', 'LDWLW');
    assert.deepEqual(await scores.allTextContents(), ['0.28', '0.56']);
    assert.equal(await colour(0), 'rgb(180, 35, 24)');
    assert.equal(await colour(1), 'rgb(92, 92, 92)');
    assert.match(await scores.nth(0).getAttribute('title'), /^Form score: poor\n/);

    await show('WWWW', 'LDWLW');
    assert.deepEqual(await scores.allTextContents(), ['0.56'], 'four results: only the letters');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('the box has the paper of the Day Numbers panel and its line on top', async () => {
    const ctx = await withKeptForm();
    const { page } = await open(ctx, 'https://fbref.com' + MATCHUP);
    await page.click('#fd-btn');
    const look = id =>
        page.locator(id).evaluate(n => {
            const { backgroundColor, backgroundImage, borderTop } = getComputedStyle(n);
            return { backgroundColor, backgroundImage, borderTop };
        });
    assert.deepEqual(await look('#fd-h2h-boxes'), await look('#fd-dashboard'));
    await ctx.close();
});

test('the box starts at the left edge of the Day Numbers panel, at its own size', async () => {
    const ctx = await withKeptForm();
    const page = await ctx.newPage();
    await page.goto('https://fbref.com' + MATCHUP);
    await page.addStyleTag({ content: '.table_wrapper{padding:0 20px}' }); // indented, as on FBref
    await runScript(page);
    await page.click('#fd-btn');
    const place = id => page.locator(id).evaluate(n => [n.getBoundingClientRect().left, n.getBoundingClientRect().width]);
    const [left, width] = await place('#fd-h2h-boxes');
    assert.equal(left, 40, 'the page\u2019s margin and the indent');
    assert.equal(left, (await place('#fd-dashboard'))[0]);
    await page.evaluate(() => document.getElementById('fd-h2h-boxes').style.removeProperty('--fd-shift'));
    assert.deepEqual(await place('#fd-h2h-boxes'), [20, width], 'moved, not resized');
    await ctx.close();
});

// Just after midnight in a time zone ahead of UTC, and in the evening in one behind it, UTC has another date.
for (const [where, tz, now] of [
    ['after midnight in Lagos', 'Africa/Lagos', '2026-12-17T23:30:00Z'],
    ['in the evening in New York', 'America/New_York', '2026-12-19T01:00:00Z'],
])
    test(`today is the visitor's own date: ${where}`, async () => {
        const ctx = await fbrefContext(browser, ROUTES, { now, tz });
        // Leaves these unplayed games on the page, and no others.
        const unplayed = dates => {
            const row = [...document.querySelectorAll('tbody tr')].find(r => !r.querySelector('[data-stat="score"]').textContent.trim());
            for (const date of dates) {
                const copy = /** @type {Element} */ (row.cloneNode(true));
                copy.querySelector('[data-stat="date"]').textContent = date;
                row.before(copy);
            }
            row.remove();
        };
        const fixtures = async dates => {
            const { page, errors } = await open(ctx, 'https://fbref.com' + MATCHUP, { before: p => p.evaluate(unplayed, dates) });
            const href = await page.locator('#fd-form .fd-form-fixtures').getAttribute('href');
            assert.deepEqual(errors, []);
            await page.close();
            return href.split('/').pop();
        };
        assert.equal(await fixtures([]), '2026-12-18', 'no next game: the matches of today');
        const games = ['2026-12-17', '2026-12-18', '2027-04-10']; // yesterday's has no score yet
        assert.equal(await fixtures(games), '2026-12-18', 'the next game is the one of today');
    });
