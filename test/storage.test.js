// What the script saves (infrastructure/storage) and the backup file (pages/backup.js): no browser.
// fixtures/storage-3.0.0.json: every item version 3.0.0 saves; backup-3.0.0.json: the backup it makes of them. They stand
// for what users have: don't edit them to make a test pass. storage-2.26.0.json: what version 2 left behind.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gmMemory, keepGlobals } from './helpers/tabs.js';
import { ITEMS } from '../src/infrastructure/storage/items.js';
import { keyOf, purge, read, startStorage, write } from '../src/infrastructure/storage/storage.js';
import { BACKED_UP, checkBackup, exportData, importData } from '../src/pages/backup.js';

const NOW = Date.parse('2026-12-20T09:00:00Z');
const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const { worldfootballTrip, ...SAME } = fixture('storage-3.0.0.json');
const SAVED = {
    ...SAME,
    worldfootballDetour: worldfootballTrip, // renamed in 3.3.0
    hiddenNames: { on: true, secret: 'secret' }, // new in 3.6.0
    revealedNames: { '2026-12-26|Premier League|Crystal Palace|Manchester Utd': 1 },
};
const BACKUP = fixture('backup-3.0.0.json');
const GUIDE = readFileSync(new URL('../docs/guide.md', import.meta.url), 'utf8');
const names = /** @type {any[]} */ (Object.keys(ITEMS));
const all = () => Object.fromEntries(names.map(name => [name, read(name)]));
const items = saved =>
    gmMemory(Object.fromEntries(Object.entries(saved).map(([name, value]) => [keyOf(/** @type {any} */ (name)), value])));

test.beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
const restore = keepGlobals();
test.afterEach(restore);

// ── Reading ──
test('what is saved comes back whole, item by item', () => {
    assert.deepEqual(Object.keys(SAVED).sort(), [...names].sort(), 'the example has every item');
    items(SAVED);
    assert.deepEqual(all(), SAVED);
});

test('nothing saved (a new computer): every item has its default', () => {
    gmMemory();
    const { oddsSettings, xgSettings, watchlist, keptOdds, oddsCredits } = all();
    assert.deepEqual(oddsSettings, {
        enabled: true,
        autoFetch: false,
        apiKey: '',
        oddspapiKey: '',
        book: '1xbet',
        disabled: [],
        allLeagues: true,
        includeWomen: true,
    });
    assert.deepEqual([xgSettings, watchlist, keptOdds, oddsCredits], [{ show: 'full' }, [], {}, null]);
    read('oddsSettings').disabled.push('x');
    assert.deepEqual(read('oddsSettings').disabled, [], 'a default is not shared');
});

// Every value in the example, one at a time, replaced by something it must not be.
function* damaged(value, path = []) {
    for (const wrong of [null, 7, 'text', [], {}, [null], { x: null }]) yield [path, wrong];
    if (value && typeof value === 'object') for (const key of Object.keys(value)) yield* damaged(value[key], [...path, key]);
}
const replaced = (value, [key, ...rest], wrong) => {
    if (key === undefined) return wrong;
    const copy = Array.isArray(value) ? [...value] : { ...value };
    copy[key] = replaced(value[key], rest, wrong);
    return copy;
};

test('damaged data: what is read always has the right shape, and other items are not touched', () => {
    let tried = 0;
    for (const name of names) {
        const kind = value => (Array.isArray(value) ? 'list' : value === null ? 'none' : typeof value);
        for (const [path, wrong] of damaged(SAVED[name])) {
            const value = ITEMS[name].read(replaced(SAVED[name], path, wrong));
            assert.ok([kind(SAVED[name]), 'none'].includes(kind(value)), `${name} ${path.join('.')}`);
            assert.deepEqual(ITEMS[name].read(value), value, 'reading twice changes nothing');
            tried++;
        }
    }
    assert.ok(tried > 1000, String(tried));
});

test('damaged data: only the bad entry, field or game is lost', () => {
    const good = { id: 'b' };
    items({
        ...SAVED,
        watchlist: [null, { id: 5 }, good, { id: 'c', home: 'A', away: null, odds: { h2h: 1 }, power: 'x' }],
        oddsSettings: { apiKey: 'k', disabled: null, book: 'other', enabled: 'yes', unknown: 1 },
        keptOdds: {
            soccer_epl: { at: 1, dates: [], events: [{ home: null }, { home: 'A', away: 'B', start: '', source: '1xBet' }] },
            soccer_spl: 'x',
        },
    });
    assert.deepEqual(read('watchlist'), [good, { id: 'c', home: 'A' }], 'a match with damaged odds stays, without them');
    const { apiKey, disabled, book, enabled, unknown } = read('oddsSettings');
    assert.deepEqual([apiKey, disabled, book, enabled, unknown], ['k', [], '1xbet', true, undefined]);
    assert.deepEqual(Object.keys(read('keptOdds')), ['soccer_epl']);
    assert.equal(read('keptOdds').soccer_epl.events.length, 1);
    assert.deepEqual(read('teamNames'), SAVED.teamNames);
});

// ── How long it is kept ──
const DAY = 864e5;
// docs/guide.md, "Storage keys": | `fbt_<item>` | holds | kept | in the backup | file (compared by npm run lint) |
const OVERVIEW = [...GUIDE.matchAll(/^\| `fbt_(\w+)` \|(.*)\|$/gm)].map(([, name, rest]) => {
    const [, kept, backup] = rest.split('|').map(cell => cell.trim());
    return { name, kept, backup };
});

test('the guide lists every item, and whether it is in the backup', () => {
    assert.deepEqual(OVERVIEW.map(o => o.name).sort(), [...names].sort());
    for (const { name, backup } of OVERVIEW) assert.equal(backup, BACKED_UP.includes(name) ? 'yes' : 'no', name);
});

test('what the guide says is kept for 5 days is left out after that; the rest stays', () => {
    for (const { name, kept } of OVERVIEW) {
        items(SAVED);
        mock.timers.setTime(Date.parse('2027-02-01T00:00:00Z'));
        const gone = Array.isArray(SAVED[name]) ? [] : {};
        assert.deepEqual(read(/** @type {any} */ (name)), /^5 days/.test(kept) ? gone : SAVED[name], name);
        mock.timers.setTime(NOW);
    }
});

test('5 days to the moment: since it was read or found, since kick-off, and since the end of the match day', () => {
    const at = NOW - 5 * DAY;
    const saved = age => ({ ...SAVED.xgDays['2026-12-26'], at: at + age });
    items({ xgDays: { young: saved(0), old: saved(-1) } });
    assert.deepEqual(Object.keys(read('xgDays')), ['young']);

    const game = (id, start) => ({ id, home: 'A', away: 'B', start: new Date(start).toISOString(), source: '1xBet' });
    items({
        keptOdds: {
            epl: { at: 1, dates: ['2026-12-14', '2026-12-15'], events: [game('young', at + 1000), game('old', at - 1000)] },
            over: { at: 1, dates: ['2026-12-14'], events: [game('old', at - 1000)] },
        },
    });
    const { epl, over } = read('keptOdds');
    assert.deepEqual([epl.dates, epl.events.map(e => e.id), over], [['2026-12-15'], ['young'], undefined]);

    items({ selectedOdds: { '2026-12-14|X|A|B': '1', '2026-12-15|X|A|B': 'X', 'no date': '2' } });
    assert.deepEqual(read('selectedOdds'), { '2026-12-15|X|A|B': 'X', 'no date': '2' });
});

test('the watchlist: a match goes 5 days after it was played; one far ahead stays, and so does one without a date', () => {
    const match = date => ({ id: `${date}|X|A|B`, home: 'A', away: 'B' });
    const [gone, last, today, far, undated] = ['2026-12-14', '2026-12-15', '2026-12-20', '2028-06-30', 'no date'].map(match);
    items({ watchlist: [far, gone, undated, last, today] });
    assert.deepEqual(read('watchlist'), [far, undated, last, today], 'in the order they were saved');
    mock.timers.setTime(Date.parse('2028-07-05T23:59:00Z'));
    assert.deepEqual(read('watchlist'), [far, undated]);
    mock.timers.setTime(Date.parse('2028-07-06T00:01:00Z'));
    assert.deepEqual(read('watchlist'), [undated]);
});

test('worldfootball day lists: gone 5 days after that day, whenever they were read; coming days stay', () => {
    const list = { at: 1, games: [] };
    items({ worldfootballDays: { '2026-12-14': list, '2026-12-15': list, '2026-12-20': list, '2027-03-01': list } });
    assert.deepEqual(Object.keys(read('worldfootballDays')), ['2026-12-15', '2026-12-20', '2027-03-01']);
});

// ── Starting ──
test('first start after version 2: its API keys are taken over; the rest is left as it is, unread', () => {
    const old = fixture('storage-2.26.0.json');
    const store = gmMemory(old);
    startStorage('3.0.0');
    const { apiKey, oddspapiKey, book, disabled } = read('oddsSettings');
    assert.deepEqual([apiKey, oddspapiKey], [old.fbref_odds_settings.apiKey, old.fbref_odds_settings.oddspapiKey]);
    assert.deepEqual([book, disabled, read('watchlist')], ['1xbet', [], []]);
    for (const [key, value] of Object.entries(old)) assert.deepEqual(JSON.parse(store.get(key)), value, key);
    assert.deepEqual(read('install'), { schema: 2, version: '3.0.0' });
});

test('after a purge by 2.36.0 only the keys are there: they are taken over, once', () => {
    gmMemory({ fbref_odds_settings: { apiKey: 'a', oddspapiKey: '' } });
    startStorage('3.0.0');
    write('oddsSettings', { ...read('oddsSettings'), apiKey: '' });
    startStorage('3.0.1');
    assert.equal(read('oddsSettings').apiKey, '', 'a key you removed does not come back');
    assert.equal(read('install').version, '3.0.1');
});

test('an update removes the detour note saved under its old name, and nothing else', () => {
    const store = items({ ...SAVED, worldfootballTrip });
    startStorage('3.3.0');
    assert.equal(store.has('fbt_worldfootballTrip'), false);
    assert.deepEqual(all(), { ...SAVED, install: { schema: 2, version: '3.3.0' } });
});

test('a pause FBref asked version 2 for is respected', () => {
    gmMemory({ fbref_form_state: { lastAt: 1, pausedUntil: NOW + 5 } });
    startStorage('3.0.0');
    assert.equal(read('fbrefRequests').pausedUntil, NOW + 5);
    gmMemory({ fbref_form_state: { lastAt: 1, pausedUntil: NOW } });
    startStorage('3.0.0');
    assert.equal(read('fbrefRequests').pausedUntil, 0);
});

// ── Purge ──
test('purge: everything of this version and older ones goes; the API keys stay, and a pause while it lasts', () => {
    const start = { ...fixture('storage-2.26.0.json'), ...Object.fromEntries(names.map(n => [keyOf(n), SAVED[n]])) };
    const store = gmMemory(start);
    purge(NOW);
    const { apiKey, oddspapiKey } = SAVED.oddsSettings;
    assert.deepEqual([...store], [[keyOf('oddsSettings'), JSON.stringify({ apiKey, oddspapiKey })]]);
    startStorage('3.0.0');
    assert.equal(read('oddsSettings').apiKey, apiKey);
    const paused = gmMemory({ ...start, [keyOf('fbrefRequests')]: { lastAt: 1, pausedUntil: NOW + 5 } });
    purge(NOW);
    assert.deepEqual([...paused.keys()].sort(), [keyOf('fbrefRequests'), keyOf('oddsSettings')].sort());
});

test('purge: the keys are safe when it stops halfway', () => {
    const store = items(SAVED);
    globalThis.GM_deleteValue = () => {
        throw new Error('storage error');
    };
    assert.throws(() => purge(NOW), /storage error/);
    assert.equal(JSON.parse(store.get(keyOf('oddsSettings'))).apiKey, SAVED.oddsSettings.apiKey);
});

// ── Backup ──
test('backup: the file is the one version 3.0.0 made', () => {
    items(SAVED);
    assert.deepEqual(JSON.parse(JSON.stringify(exportData('3.0.0'))), { ...BACKUP, exportedAt: new Date(NOW).toISOString() });
});

test('backup: restored on a new computer, everything in it is back', () => {
    gmMemory();
    importData(structuredClone(BACKUP));
    for (const name of Object.keys(BACKUP.data)) assert.deepEqual(read(/** @type {any} */ (name)), SAVED[name], name);
    assert.deepEqual(checkBackup(BACKUP), {
        matches: 1,
        selectedOdds: 1,
        powerDates: 1,
        leagues: 1,
        hasKeys: true,
        exportedAt: BACKUP.exportedAt,
    });
});

test('backup without keys: none in the file, and yours stay when it is restored', () => {
    items(SAVED);
    const file = exportData('3.0.0', { withKeys: false });
    const { apiKey, oddspapiKey } = SAVED.oddsSettings;
    assert.ok(!JSON.stringify(file).includes(apiKey) && !JSON.stringify(file).includes(oddspapiKey));
    assert.equal(checkBackup(file).hasKeys, false);
    items({ oddsSettings: { apiKey: 'mine', oddspapiKey: 'mine too' } });
    importData(file);
    assert.deepEqual([read('oddsSettings').apiKey, read('oddsSettings').oddspapiKey], ['mine', 'mine too']);
    assert.equal(read('oddsSettings').book, SAVED.oddsSettings.book);
});

test('backup: fetched odds join those here — newer prices win, and nothing bought is lost', () => {
    const game = (id, home, start = '2026-12-26T15:00:00Z') => ({
        id,
        home,
        away: 'X',
        start,
        source: '1xBet',
        h2h: { home: 2, draw: 3, away: 4 },
    });
    const league = (at, events, dates = []) => ({ at, events, dates });
    items({
        keptOdds: { epl: league(200, [game('1', 'new'), game('2', 'only here')], ['2026-12-26']), here: league(1, [game('9', 'here')]) },
    });
    const old = '2026-12-01T15:00:00Z';
    const file = {
        epl: league(100, [game('1', 'old'), game('3', 'only in file'), game('4', 'played long ago', old)], ['2026-12-27']),
        there: league(5, [game('8', 'there')]),
    };
    importData({ ...BACKUP, data: { keptOdds: file } });
    const kept = read('keptOdds');
    assert.deepEqual(
        kept.epl.events.map(e => e.home),
        ['new', 'only here', 'only in file'],
    );
    assert.deepEqual([kept.epl.at, kept.epl.dates], [200, ['2026-12-26', '2026-12-27']]);
    assert.deepEqual(Object.keys(kept).sort(), ['epl', 'here', 'there']);
    importData({ ...BACKUP, data: { keptOdds: { epl: league(300, [game('1', 'newest')]) } } });
    assert.equal(read('keptOdds').epl.events[0].home, 'newest');
    assert.equal(read('keptOdds').epl.events.length, 3);
});

test('backup: a wrong or older file is refused with the reason; damaged parts change nothing', () => {
    const store = items(SAVED);
    const before = JSON.stringify([...store]);
    for (const [file, why] of /** @type {[any, RegExp][]} */ ([
        [null, /not an FBref Tools backup/],
        [{ hello: 1 }, /not an FBref Tools backup/],
        [{ ...BACKUP, data: null }, /not an FBref Tools backup/],
        [{ ...BACKUP, schema: 99 }, /newer version/],
        [fixture('backup-2.26.0.json'), /before version 3\.0\.0/],
    ]))
        assert.throws(() => importData(file), why);
    importData({ ...BACKUP, data: { watchlist: 'x', selectedOdds: null, oddsSettings: [], unknown: {} } });
    assert.equal(JSON.stringify([...store]), before);
});
