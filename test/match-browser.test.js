// R42: match browser: Head-to-Head links on the day's matches page open in a second tab (two pages here),
// and the page notices when the two sides are on screen together (Split View).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fbrefContext, open, runScript, gmGet } from './helpers/browser.js';
import { splitState, isAllowedTarget, withTag } from '../src/match-browser/match-browser.js';

const MATCHUP = '/en/stathead/matchup/teams/69d84c29/3ae11b52/Braga-vs-FK-Egnatia-History';
const ROUTES = {
    '/en/matches/2026-12-17': 'daily-2026-12-17.html',
    '/en/matches/': 'daily-2026-12-17.html',
    '/en/matches/2026-12-18': 'daily-2026-12-17.html',
    [MATCHUP]: 'matchup-braga-egnatia.html',
    'https://www.worldfootball.net/matches-today/': 'daily-2026-12-17.html',
};
const NOW = { now: '2026-12-17T14:30:00' };
const LINK = `a[href^="${MATCHUP}"]`;

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

const hide = (page, hidden = true) =>
    page.evaluate(
        h => Object.defineProperty(document, 'visibilityState', { get: () => (h ? 'hidden' : 'visible'), configurable: true }),
        hidden,
    );

// Records whether the script already stopped a click, then stops it so the test page stays put.
const watchClicks = page =>
    page.evaluate(() => {
        window.__seen = [];
        document.addEventListener('click', e => {
            window.__seen.push(e.defaultPrevented);
            e.preventDefault();
        });
    });

async function pair({ on = true, viewerHidden = false } = {}) {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const viewer = await open(ctx, 'https://fbref.com/en/matches/#match-browser');
    if (viewerHidden) await hide(viewer.page);
    const opener = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', {
        before: on ? p => p.evaluate(() => window.GM_setValue('fbt_matchBrowser', { on: true })) : undefined,
    });
    await watchClicks(opener.page);
    return { ctx, viewer, opener };
}

test('the logic: split needs both sides on screen; only head-to-head pages are loaded', () => {
    assert.equal(splitState(true, null), 'none');
    assert.equal(splitState(true, { visible: false }), 'hidden');
    assert.equal(splitState(false, { visible: true }), 'hidden');
    assert.equal(splitState(true, { visible: true }), 'split');
    assert.equal(isAllowedTarget(`https://fbref.com${MATCHUP}`), true);
    assert.equal(isAllowedTarget('https://fbref.com/en/squads/69d84c29/Braga-Stats'), false);
    assert.equal(isAllowedTarget(`https://evil.example${MATCHUP}`), false);
    assert.equal(isAllowedTarget('javascript:alert(1)'), false);
    assert.ok(withTag(`https://fbref.com${MATCHUP}`).endsWith('#match-browser'));
});

test('the second tab’s first page is a plain note, with no watchlist', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/#match-browser');
    assert.match(await page.locator('#fd-mb-placeholder').innerText(), /Match browser/);
    assert.equal(await page.locator('#fd-watchlist-trigger').count(), 0);
    assert.equal(await page.title(), '⇆ Match browser');
    assert.deepEqual(errors, []);
});

test('the ⇆ button turns it on: the second tab is opened in the background and the steps are shown', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const { page, errors } = await open(ctx, 'https://fbref.com/en/matches/2026-12-17');
    await page.click('#fd-watchlist-trigger');
    await page.click('.fd-panel-header button[title^="Match browser"]');
    const tabs = await page.evaluate(() => window.__tabs);
    assert.equal(tabs.length, 1);
    assert.equal(tabs[0].u, 'https://fbref.com/en/matches/#match-browser');
    assert.deepEqual(tabs[0].o, { active: false, insert: true });
    assert.match(await page.locator('#fd-mb').innerText(), /open Split View/i);
    assert.deepEqual(await gmGet(page, 'fbt_matchBrowser'), { on: true });
    assert.equal(await page.locator('.fd-panel-header button.fd-mb-on').count(), 1);
    assert.deepEqual(errors, []);
});

test('the steps stay while the second tab is in the background and go away once both sides are visible', async () => {
    const { viewer, opener } = await pair({ viewerHidden: true });
    const box = opener.page.locator('#fd-mb');
    await opener.page.waitForFunction(() => /second tab: hidden/.test(document.querySelector('#fd-mb')?.textContent || ''), null, {
        timeout: 8000,
    });
    assert.equal(await box.getAttribute('data-mode'), 'prompt');
    await hide(viewer.page, false);
    await opener.page.waitForFunction(() => document.querySelector('#fd-mb')?.dataset.mode === 'chip', null, { timeout: 8000 });
    const chip = await box.innerText();
    assert.match(chip, /Match browser · split/);
    assert.match(chip, /second tab: visible, \d+ px/);
    // the split ends: only the chip says so, the steps come back with the next click
    await hide(viewer.page);
    await opener.page.waitForFunction(() => /not split/.test(document.querySelector('#fd-mb')?.textContent || ''), null, { timeout: 8000 });
    assert.equal(await box.getAttribute('data-mode'), 'chip');
    assert.deepEqual([...viewer.errors, ...opener.errors], []);
});

test('Continue without split hides the steps; the links still go to the second tab', async () => {
    const { viewer, opener } = await pair({ viewerHidden: true });
    await opener.page.locator('#fd-mb button', { hasText: 'Continue without split' }).click();
    assert.equal(await opener.page.locator('#fd-mb').getAttribute('data-mode'), 'chip');
    await opener.page.locator(LINK).first().click();
    await viewer.page.waitForURL(/matchup\/teams\/69d84c29\/3ae11b52/);
    assert.equal(await opener.page.locator('#fd-mb').getAttribute('data-mode'), 'chip', 'not asked again');
});

test('a click loads the head-to-head page in the second tab; the matches page stays and marks the row', async () => {
    const { viewer, opener } = await pair();
    await opener.page.waitForFunction(() => document.querySelector('#fd-mb'), null, { timeout: 8000 });
    await opener.page.locator(LINK).first().click();
    await viewer.page.waitForURL(/matchup\/teams\/69d84c29\/3ae11b52/);
    assert.equal(opener.page.url(), 'https://fbref.com/en/matches/2026-12-17');
    assert.deepEqual(await opener.page.evaluate(() => window.__seen), [true]);
    assert.equal(await opener.page.evaluate(() => window.__tabs?.length || 0), 0, 'no extra tab: the second tab answered');
    // the second tab runs the script on the new page and tells which game it shows
    await runScript(viewer.page);
    await opener.page.waitForSelector('tr.fd-mb-row');
    assert.match(await opener.page.locator('tr.fd-mb-row').innerText(), /Braga/);
    assert.equal(await opener.page.locator('tr.fd-mb-row').count(), 1);
    // a second click on another game moves the mark
    assert.equal(await viewer.page.evaluate(() => window.name), 'fbref-match-browser');
    assert.deepEqual([...viewer.errors, ...opener.errors], []);
});

test('Ctrl, Shift, Alt and middle clicks are left alone', async () => {
    const { opener } = await pair();
    const link = opener.page.locator(LINK).first();
    for (const modifiers of [['Control'], ['Shift'], ['Alt'], ['Meta']]) await link.click({ modifiers });
    await link.click({ button: 'middle' });
    assert.deepEqual(await opener.page.evaluate(() => window.__seen), [false, false, false, false]);
});

test('no second tab answers: the link is opened in a new background tab', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const opener = await open(ctx, 'https://fbref.com/en/matches/2026-12-17', {
        before: p => p.evaluate(() => window.GM_setValue('fbt_matchBrowser', { on: true })),
    });
    await watchClicks(opener.page);
    await opener.page.locator(LINK).first().click();
    await opener.page.waitForFunction(() => window.__tabs && window.__tabs.length === 1, null, { timeout: 5000 });
    const [tab] = await opener.page.evaluate(() => window.__tabs);
    assert.equal(tab.u, `https://fbref.com${MATCHUP}#match-browser`);
    assert.match(await opener.page.locator('#fd-mb').innerText(), /opening|Open the tab again/);
});

test('turned off: clicks go their own way and the message is gone', async () => {
    const { opener } = await pair();
    await opener.page.waitForSelector('#fd-mb:not([hidden])');
    await opener.page
        .locator('#fd-mb button', { hasText: /Turn off|✕/ })
        .first()
        .click();
    assert.equal(await opener.page.locator('#fd-mb').isHidden(), true);
    assert.deepEqual(await gmGet(opener.page, 'fbt_matchBrowser'), { on: false });
    await opener.page.evaluate(() => (window.__seen = []));
    await opener.page.locator(LINK).first().click();
    assert.deepEqual(await opener.page.evaluate(() => window.__seen), [false]);
});

test('while on, Score, Attendance, Referee, Wk and Round are hidden to make room; ☆ and the other columns stay', async () => {
    const { opener } = await pair();
    const shown = stat => opener.page.locator(`table th[data-stat="${stat}"]`).first().isVisible();
    for (const stat of ['score', 'attendance', 'referee', 'gameweek', 'round']) assert.equal(await shown(stat), false, stat);
    for (const stat of ['home_team', 'away_team', 'start_time', 'venue']) assert.equal(await shown(stat), true, stat);
    assert.ok(await opener.page.locator('.fd-save-btn').first().isVisible(), 'the star is still there');
    await opener.page
        .locator('#fd-mb button', { hasText: /Turn off|✕/ })
        .first()
        .click();
    for (const stat of ['score', 'attendance', 'referee', 'gameweek', 'round']) assert.equal(await shown(stat), true, `${stat} back`);
});

test('a trip to worldfootball and back: the matches page says the tab is away, then the tab is found again', async () => {
    const { viewer, opener } = await pair();
    const chip = () => opener.page.evaluate(() => document.querySelector('#fd-mb')?.textContent || '');
    await opener.page.waitForFunction(() => /second tab: visible/.test(document.querySelector('#fd-mb')?.textContent || ''), null, {
        timeout: 8000,
    });
    await viewer.page.goto('https://www.worldfootball.net/matches-today/');
    // the test pages have a fixed clock: move the matches page's on, so the silent tab counts as gone
    await opener.page.clock.setFixedTime(new Date('2026-12-17T14:30:10'));
    await opener.page.waitForFunction(() => /away on another site/.test(document.querySelector('#fd-mb')?.textContent || ''), null, {
        timeout: 12000,
    });
    assert.doesNotMatch(await chip(), /not found/);
    // a click while it is away neither opens a new tab nor leaves the page
    await opener.page.evaluate(() => (window.__seen = []));
    await opener.page.locator(LINK).first().click();
    assert.match(await chip(), /use ← Back to FBref there first/);
    assert.equal(await opener.page.evaluate(() => window.__tabs?.length || 0), 0);
    assert.equal(opener.page.url(), 'https://fbref.com/en/matches/2026-12-17');
    // back on FBref without the mark and without window.name (Firefox clears it): the tab is still the viewer
    await viewer.page.addInitScript(() => {
        window.name = '';
    });
    await viewer.page.goto(`https://fbref.com${MATCHUP}`);
    await runScript(viewer.page);
    await opener.page.waitForFunction(
        () => /second tab: (visible|hidden)/.test(document.querySelector('#fd-mb')?.textContent || ''),
        null,
        { timeout: 8000 },
    );
    assert.doesNotMatch(await chip(), /away|not found/);
    await opener.page.waitForFunction(() => !/use ← Back/.test(document.querySelector('#fd-mb')?.textContent || ''), null, {
        timeout: 8000,
    });
    await opener.page.locator('a[href^="/en/stathead/matchup/teams/7848bd64/19c3f8c4"]').first().click();
    await viewer.page.waitForURL(/7848bd64\/19c3f8c4/);
    assert.equal(await opener.page.evaluate(() => window.__tabs?.length || 0), 0, 'no new tab: the old one answered');
    assert.deepEqual([...viewer.errors, ...opener.errors], []);
});

test('OTHER FIXTURES in the second tab shows that day on the matches page; the second tab stays', async () => {
    const { viewer, opener } = await pair();
    await opener.page.waitForFunction(() => /second tab: visible/.test(document.querySelector('#fd-mb')?.textContent || ''), null, {
        timeout: 8000,
    });
    await opener.page.locator(LINK).first().click();
    await viewer.page.waitForURL(/matchup\/teams\/69d84c29\/3ae11b52/);
    await runScript(viewer.page);
    const link = viewer.page.locator('a.fd-form-fixtures');
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), 'https://fbref.com/en/matches/2026-12-17');
    await link.evaluate(a => a.setAttribute('href', 'https://fbref.com/en/matches/2026-12-18'));
    await link.click();
    await opener.page.waitForURL('https://fbref.com/en/matches/2026-12-18');
    assert.match(viewer.page.url(), /matchup\/teams\/69d84c29/, 'the second tab did not move');
});

test('OTHER FIXTURES with no matches page listening: the second tab goes to the day itself and does not act as a second matches page', async () => {
    const ctx = await fbrefContext(browser, ROUTES, NOW);
    const viewer = await open(ctx, 'https://fbref.com/en/matches/#match-browser');
    await viewer.page.goto(`https://fbref.com${MATCHUP}`);
    await runScript(viewer.page);
    const link = viewer.page.locator('a.fd-form-fixtures');
    await link.waitFor();
    await link.click();
    await viewer.page.waitForURL(/\/en\/matches\/\d{4}-\d{2}-\d{2}$/);
    await runScript(viewer.page);
    await viewer.page.locator('#fd-watchlist-trigger').waitFor();
    assert.equal(await viewer.page.locator('#fd-mb').count(), 0, 'no match browser chip in the second tab');
    assert.deepEqual(viewer.errors, []);
});
