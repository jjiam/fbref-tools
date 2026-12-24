// ⚙️ Settings → Backup: Export downloads a JSON file; Import restores it after a confirmation.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch, fbrefContext, open, runScript, gmGet, gmSet, gmClear } from './helpers/browser.js';

const URL = 'https://fbref.com/en/matches/2026-12-13';
const ROUTES = { '/en/matches/2026-12-13': 'daily-2026-12-13.html' };
const ID = '2026-12-13|Premier League|Arsenal|Bournemouth';

let browser;
before(async () => {
    browser = await launch();
});
after(async () => {
    await browser.close();
});

async function openSettings(page) {
    await page.click('#fd-watchlist-trigger');
    await page.click('#fd-saved-list-panel .fd-panel-header button[title^="Settings"]');
}

test('export then import restores watchlist, picks, power dates and settings', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'fbref-backup-'));
    const ctx = await fbrefContext(browser, ROUTES, { acceptDownloads: true });
    const { page, errors } = await open(ctx, URL, {
        before: async p => {
            await gmSet(p, 'fbt_oddsSettings', { apiKey: 'secret-key', book: 'marathonbet' });
            await gmSet(p, 'fbt_selectedOdds', { [ID]: 'X' });
            await gmSet(p, 'fbt_powerDates', { 'aaaaaaaa/bbbbbbbb': { powerDate: '12-13', count: 1, savedAt: Date.now() } });
        },
    });
    await page.locator('#sched_2026-2027_9 tbody tr').nth(2).locator('.fd-save-btn').click();

    await openSettings(page);
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Export', exact: true }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'fbref-tools-backup-2026-12-13.json');
    const file = path.join(dir, 'backup.json');
    await download.saveAs(file);
    const backup = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(backup.app, 'fbref-tools');
    assert.equal(backup.data.watchlist[0].id, ID);
    assert.equal(backup.data.oddsSettings.apiKey, 'secret-key');
    assert.match(await page.locator('.fd-settings .fd-ok').textContent(), /keep it private/);

    // Wipe everything, then import.
    await gmClear(page);
    let dialog = '';
    page.on('dialog', d => {
        dialog = d.message();
        d.accept();
    });
    await page.locator('.fd-settings input[type=file]').setInputFiles(file);
    await page.waitForFunction(() => window.__gm.fbt_watchlist && window.__gm.fbt_watchlist !== 'null');
    assert.match(dialog, /1 saved match\(es\), 1 power date\(s\), 1 selected odd\(s\), odds of 0 league\(s\), settings and API keys/);

    assert.equal((await gmGet(page, 'fbt_watchlist'))[0].id, ID);
    assert.deepEqual(await gmGet(page, 'fbt_selectedOdds'), { [ID]: 'X' });
    assert.equal((await gmGet(page, 'fbt_oddsSettings')).book, 'marathonbet');
    assert.equal(await page.locator('#fd-watchlist-trigger .fd-badge').textContent(), '1', 'page refreshed after import');
    assert.equal(await page.locator('.fd-save-btn.saved').count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('import rejects a file that is not a backup, and changes nothing', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'fbref-backup-'));
    const bad = path.join(dir, 'bad.json');
    await writeFile(bad, JSON.stringify({ hello: 'world' }));
    const ctx = await fbrefContext(browser, ROUTES);
    const { page } = await open(ctx, URL, { before: p => gmSet(p, 'fbt_selectedOdds', { a: '1' }) });
    await openSettings(page);
    await page.locator('.fd-settings input[type=file]').setInputFiles(bad);
    await page.waitForSelector('.fd-settings .fd-err');
    assert.match(await page.locator('.fd-settings .fd-err').textContent(), /not an FBref Tools backup/);
    assert.deepEqual(await gmGet(page, 'fbt_selectedOdds'), { a: '1' });
    await ctx.close();
});

// A page with something of everything saved, its settings open.
const beforePurge = async () => {
    const ctx = await fbrefContext(browser, ROUTES);
    const { page, errors } = await open(ctx, URL, {
        api: {},
        before: async p => {
            await gmSet(p, 'fbt_oddsSettings', { apiKey: 'toa', oddspapiKey: 'op', autoFetch: false, disabled: ['soccer_epl'] });
            await gmSet(p, 'fbt_selectedOdds', { [ID]: 'X' });
            await gmSet(p, 'fbt_matchBrowser', { on: true });
        },
    });
    await page.locator('#sched_2026-2027_9 tbody tr').nth(2).locator('.fd-save-btn').click();
    await page.locator('.fd-enable-no').click();
    await openSettings(page);
    return { ctx, page, errors, purge: page.getByRole('button', { name: 'Purge' }) };
};

test('Purge asks first; dismissed, nothing is deleted', async () => {
    const { ctx, page, errors, purge } = await beforePurge();
    const saved = structuredClone(ctx.__gm);
    let question = '';
    page.once('dialog', d => ((question = d.message()), d.dismiss()));
    await purge.click();
    assert.match(question, /Kept: your API keys/);
    assert.match(question, /cannot be undone/);
    assert.deepEqual(ctx.__gm, saved, 'dismissed: nothing deleted');
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Purge accepted: only the API keys are left, and the page starts afresh without buying anything', async () => {
    const { ctx, page, errors, purge } = await beforePurge();
    page.once('dialog', d => d.accept());
    await Promise.all([page.waitForEvent('load'), purge.click()]);
    assert.deepEqual(ctx.__gm, { fbt_oddsSettings: JSON.stringify({ apiKey: 'toa', oddspapiKey: 'op' }) });

    await runScript(page, { api: {} });
    assert.equal(await page.locator('.fd-save-btn.saved').count(), 0);
    assert.ok((await page.locator('#sched_2026-2027_9 .fd-odds-col').count()) > 0, 'no exceptions any more');
    await openSettings(page);
    assert.equal(await page.locator('input[placeholder="The Odds API key"]').inputValue(), 'toa');
    assert.equal(await page.locator('input[placeholder="OddsPapi key"]').inputValue(), 'op');
    assert.equal(await page.locator('#fd-mb').count(), 0, 'match browser off');
    assert.deepEqual(await page.evaluate(() => window.__reqs), []);
    assert.deepEqual(errors, []);
    await ctx.close();
});

test('Export without keys: another file name, and no key in it', async () => {
    const ctx = await fbrefContext(browser, ROUTES, { acceptDownloads: true });
    const { page } = await open(ctx, URL, {
        before: p => gmSet(p, 'fbt_oddsSettings', { apiKey: 'secret-1', oddspapiKey: 'secret-2', book: 'marathonbet' }),
    });
    await openSettings(page);
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Export without keys' }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'fbref-tools-backup-2026-12-13-without-keys.json');
    const file = await readFile(await download.path(), 'utf8');
    assert.equal(JSON.parse(file).data.oddsSettings.book, 'marathonbet');
    assert.doesNotMatch(file, /secret|apiKey/);
    assert.match(await page.locator('.fd-settings .fd-ok').textContent(), /without your API keys/);
    await ctx.close();
});
