// ⚙️ Settings → Backup: Export downloads a JSON file; Import restores it after a confirmation.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch, fbrefContext, open, gmGet, gmSet, gmClear } from './helpers/browser.js';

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
            await gmSet(p, 'fbref_odds_settings', { apiKey: 'secret-key', region: 'eu' });
            await gmSet(p, 'fbref_odds_picks', { [ID]: 'X' });
            await gmSet(p, 'fbref_power_dates', { 'aaaaaaaa/bbbbbbbb': { powerDate: '12-13', count: 1, savedAt: Date.now() } });
        },
    });
    await page.locator('#sched_2026-2027_9 tbody tr').nth(2).locator('.fd-save-btn').click();

    await openSettings(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()]);
    assert.equal(download.suggestedFilename(), 'fbref-tools-backup-2026-12-13.json');
    const file = path.join(dir, 'backup.json');
    await download.saveAs(file);
    const backup = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(backup.app, 'fbref-tools');
    assert.equal(backup.data.watchlist[0].id, ID);
    assert.equal(backup.data.oddsSettings.apiKey, 'secret-key');
    assert.equal(backup.data.oddsCache, undefined);
    assert.match(await page.locator('.fd-settings .fd-ok').textContent(), /keep it private/);

    // Wipe everything, then import.
    await gmClear(page);
    let dialog = '';
    page.on('dialog', d => {
        dialog = d.message();
        d.accept();
    });
    await page.locator('.fd-settings input[type=file]').setInputFiles(file);
    await page.waitForFunction(() => window.__gm.fbref_watchlist_registry && window.__gm.fbref_watchlist_registry !== 'null');
    assert.match(dialog, /1 saved match\(es\), 1 power date\(s\), 1 selected odd\(s\), settings/);

    assert.equal((await gmGet(page, 'fbref_watchlist_registry'))[0].id, ID);
    assert.deepEqual(await gmGet(page, 'fbref_odds_picks'), { [ID]: 'X' });
    assert.equal((await gmGet(page, 'fbref_odds_settings')).region, 'eu');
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
    const { page } = await open(ctx, URL, { before: p => gmSet(p, 'fbref_odds_picks', { a: '1' }) });
    await openSettings(page);
    await page.locator('.fd-settings input[type=file]').setInputFiles(bad);
    await page.waitForSelector('.fd-settings .fd-err');
    assert.match(await page.locator('.fd-settings .fd-err').textContent(), /not an FBref Tools backup/);
    assert.deepEqual(await gmGet(page, 'fbref_odds_picks'), { a: '1' });
    await ctx.close();
});
