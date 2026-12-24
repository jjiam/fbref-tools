// Recent form (R17): team links saved from the day's matches, team pages read on the head-to-head page.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, runScript, gmGet } from './helpers/browser.js';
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
    await page.waitForTimeout(150);
    return { page, errors };
}

const teamRequests = page => {
    const seen = [];
    page.on('request', r => {
        const p = new URL(r.url()).pathname;
        if (p.startsWith('/en/squads/')) seen.push(p);
    });
    return seen;
};

const rowText = (page, i) => page.locator('#fd-form .fd-form-row').nth(i).innerText();

test('Head-to-Head click saves both teams; the head-to-head page shows each team’s last 5', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const daily = await saveLinksFromDaily(ctx);
    const links = await gmGet(daily.page, 'fbt_teamLinks');
    const rec = links['19538871/47c64c55'];
    assert.deepEqual(rec.home, { id: '47c64c55', name: 'Crystal Palace', path: PALACE });
    assert.deepEqual(rec.away, { id: '19538871', name: 'Manchester Utd', path: UNITED });
    assert.equal(rec.utc, 1797188400000);
    assert.deepEqual(daily.errors, []);

    const page = await ctx.newPage();
    const seen = teamRequests(page);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.clock.setFixedTime(new Date(NOW.now));
    await page.goto('https://fbref.com' + MATCHUP);
    await runScript(page);

    await page.locator('#fd-form .fd-form-row:nth-child(3) .fd-fm').first().waitFor({ timeout: 8000 });
    const chips = i => page.$$eval(`#fd-form .fd-form-row:nth-child(${i + 2}) .fd-fm`, c => c.map(x => x.textContent).join(''));
    const venues = i => page.$$eval(`#fd-form .fd-form-row:nth-child(${i + 2}) .fd-form-v`, c => c.map(x => x.textContent).join(''));
    assert.equal(await chips(0), 'LLDDW', 'Palace: Hull L, Chelsea L, Villa D, Jagiellonia D, Man Utd W');
    assert.equal(await venues(0), 'HAAAH');
    assert.equal(await chips(1), 'WDWLL');
    assert.equal(await venues(1), 'HAHHA');
    assert.match(await rowText(page, 0), /Crystal Palace\s*home[\s\S]*W1 D2 L2/);
    assert.match(await rowText(page, 1), /Manchester Utd\s*away[\s\S]*W2 D1 L2/);
    const tip = await page.locator('#fd-form .fd-form-row').nth(1).locator('.fd-fm').nth(2).getAttribute('title');
    assert.match(tip, /2026 · Champions Lg\nHome v Porto · 3–1$/);
    assert.deepEqual(seen, [PALACE, UNITED], 'one request per team');
    // OTHER FIXTURES replaces the small "last 5…" line: the day's matches page for the game's date
    const fixtures = page.locator('#fd-form .fd-form-h a.fd-form-fixtures');
    assert.equal(await fixtures.textContent(), 'Other fixtures');
    assert.equal(await fixtures.innerText(), 'OTHER FIXTURES');
    assert.equal(await fixtures.evaluate(a => getComputedStyle(a).textTransform), 'uppercase');
    assert.equal(await fixtures.getAttribute('href'), 'https://fbref.com/en/matches/' + rec.date);
    assert.match(rec.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(await page.locator('#fd-form > .fd-form-h small').count(), 0);

    const teams = await gmGet(page, 'fbt_teamForm');
    assert.equal(teams['47c64c55'].games.length, 10, 'last 10 played kept');
    assert.equal(teams['47c64c55'].next, 1797449400000, 'next game: EFL Cup v Sunderland');
    assert.equal(teams['19538871'].next, 1797775200000);

    // Reopening: kept results, no requests.
    const again = await open(ctx, 'https://fbref.com' + MATCHUP);
    const seen2 = teamRequests(again.page);
    await again.page.waitForTimeout(300);
    assert.equal(await again.page.locator('#fd-form .fd-fm').count(), 10);
    assert.deepEqual(seen2, []);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('opened without saved links: a note, and nothing is requested', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const page = await ctx.newPage();
    const seen = teamRequests(page);
    await page.close();
    const { page: p2, errors } = await open(ctx, 'https://fbref.com' + MATCHUP);
    const seen2 = teamRequests(p2);
    await p2.waitForTimeout(300);
    assert.match(await p2.locator('#fd-form').innerText(), /Open this page from the day’s matches/);
    assert.deepEqual([...seen, ...seen2], []);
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
    await page.waitForTimeout(150);
    const from = await open(ctx, 'https://fbref.com' + H2H);
    assert.deepEqual(
        (await rows(from.page)).map(r => r.split(' ')[0]),
        ['Sunderland', 'Nottingham'],
    );
    assert.deepEqual(from.errors, []);
    await ctx.close();
});
