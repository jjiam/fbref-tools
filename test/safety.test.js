// Behaviour the refactor must not change (docs/refactor.md): request spacing towards FBref and saved data.
// No browser: time, storage and requests are stand-ins.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const NOW = Date.parse('2026-12-17T09:00:00Z');
const PALACE = { id: '47c64c55', name: 'Crystal Palace', path: '/en/squads/47c64c55/Crystal-Palace-Stats' };
const UNITED = { id: '19538871', name: 'Manchester Utd', path: '/en/squads/19538871/Manchester-United-Stats' };

// Violentmonkey storage: values are kept as text, as in the browser tests.
function gmMemory(start = {}) {
    const store = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)]));
    globalThis.GM_getValue = (k, d) => (store.has(k) ? JSON.parse(store.get(k)) : d);
    globalThis.GM_setValue = (k, v) => store.set(k, JSON.stringify(v));
    return store;
}

// Lets promise chains run on while the clock stands still.
const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
};

// Fresh copy of the form module, a stopped clock, and a stand-in for FBref that notes each request.
async function formAt(copy, answer) {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: NOW });
    const store = gmMemory();
    const asked = [];
    globalThis.fetch = async path => {
        asked.push({ path, at: Date.now() - NOW });
        const { status, body = '' } = answer(path);
        return { status, ok: status >= 200 && status < 300, text: async () => body };
    };
    const form = await import(`../src/domain/form/form.js?${copy}`);
    const ask = team =>
        form.formOf(team).then(
            () => 'read',
            err => err.kind,
        );
    return { form, store, asked, ask };
}

// The browser's lock shared by all tabs of a site (navigator.locks), one holder at a time in the order asked.
function shareLocks() {
    const queue = new Map();
    const request = (name, fn) => {
        const run = (queue.get(name) || Promise.resolve()).then(fn);
        queue.set(
            name,
            run.catch(() => {}),
        );
        return run;
    };
    Object.defineProperty(globalThis, 'navigator', { value: { locks: { request } }, configurable: true });
}

// Several tabs: a copy of the form module each, with the same clock, storage, lock and FBref.
async function tabsAt(copy, n, answer) {
    shareLocks();
    const first = await formAt(`${copy}-0`, answer);
    const forms = [first.form];
    for (let i = 1; i < n; i++) forms.push(await import(`../src/domain/form/form.js?${copy}-${i}`));
    const ask = (tab, team) =>
        forms[tab].formOf(team).then(
            r => (r.kept ? 'kept' : 'read'),
            err => err.kind,
        );
    return { ...first, ask };
}
const team = id => ({ id, name: id, path: `/en/squads/${id}/X-Stats` });
async function pass(ms) {
    for (let t = 0; t < ms; t += 500) {
        await settle();
        mock.timers.tick(500);
    }
    await settle();
}

const realFetch = globalThis.fetch;
const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
test.afterEach(() => {
    mock.timers.reset();
    globalThis.fetch = realFetch;
    if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
});

test('FBref team pages: the second request waits until 3 seconds after the first', async () => {
    const { asked, ask } = await formAt('gap', () => ({ status: 500 }));
    const both = Promise.all([ask(PALACE), ask(UNITED)]);
    await settle();
    assert.deepEqual(asked, [{ path: PALACE.path, at: 0 }]);
    mock.timers.tick(2999);
    await settle();
    assert.equal(asked.length, 1, 'nothing before 3 s');
    mock.timers.tick(1);
    await settle();
    assert.deepEqual(asked[1], { path: UNITED.path, at: 3000 });
    assert.deepEqual(await both, ['failed', 'failed']);
});

test('FBref team pages: a request made by another tab counts for the 3 seconds', async () => {
    const { store, asked, ask } = await formAt('tabs', () => ({ status: 500 }));
    store.set('fbref_form_state', JSON.stringify({ lastAt: NOW - 1000 }));
    const one = ask(PALACE);
    await settle();
    mock.timers.tick(1999);
    await settle();
    assert.equal(asked.length, 0);
    mock.timers.tick(1);
    await settle();
    assert.equal(asked.length, 1);
    await one;
});

for (const [name, answer] of [
    ['403', { status: 403 }],
    ['429', { status: 429 }],
    ['503', { status: 503 }],
    ['browser check', { status: 200, body: '<title>Just a moment...</title>' }],
]) {
    test(`FBref refuses (${name}): nothing is asked for exactly one hour`, async () => {
        const { form, asked, ask } = await formAt(`pause-${name.replace(' ', '-')}`, () => answer);
        assert.equal(await ask(PALACE), 'refused');
        assert.equal(form.pausedUntil(), NOW + 3600e3);

        mock.timers.tick(3600e3 - 1);
        assert.equal(await ask(UNITED), 'paused');
        assert.equal(asked.length, 1, 'still paused one moment before the hour');

        mock.timers.tick(1);
        assert.equal(await ask(UNITED), 'refused');
        assert.equal(asked.length, 2, 'asked again after the hour');
    });
}

test('FBref team pages: tabs waiting together take turns, 3 seconds apart', async () => {
    const { store, asked, ask } = await tabsAt('turns', 3, () => ({ status: 500 }));
    store.set('fbref_form_state', JSON.stringify({ lastAt: NOW - 1000 }));
    const all = Promise.all([0, 1, 2].flatMap(i => [ask(i, team(`a${i}`)), ask(i, team(`b${i}`))]));
    await pass(20000);
    await all;
    assert.deepEqual(
        asked.map(x => x.at),
        [2000, 5000, 8000, 11000, 14000, 17000],
    );
});

test('FBref team pages: a refusal in one tab stops the tabs waiting behind it', async () => {
    const { asked, ask } = await tabsAt('stop', 3, () => ({ status: 429 }));
    const all = Promise.all([0, 1, 2].map(i => ask(i, team(`c${i}`))));
    await pass(10000);
    assert.deepEqual(await all, ['refused', 'paused', 'paused']);
    assert.equal(asked.length, 1);
});

test('FBref team pages: a team another tab has just read is not asked for again', async () => {
    const { store, asked, ask } = await tabsAt('same', 2, () => {
        store.set('fbref_form_teams', JSON.stringify({ [PALACE.id]: { at: NOW, path: PALACE.path, games: [], next: NOW + 864e5 } }));
        return { status: 500 };
    });
    const both = Promise.all([ask(0, PALACE), ask(1, PALACE)]);
    await pass(8000);
    await both;
    assert.equal(asked.length, 1);
});

// test/fixtures/storage-2.26.0.json: every key 2.26.0 stores, as { "<storage key>": value }.
// test/fixtures/backup-2.26.0.json: the backup file 2.26.0 makes from it. Neither may be edited to make a test pass:
// they stand for what users have saved.
const read = name => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

test('storage keys are the ones 2.26.0 used', async () => {
    const { KEYS } = await import('../src/infrastructure/storage/storage.js');
    assert.deepEqual(Object.values(KEYS).sort(), Object.keys(JSON.parse(read('storage-2.26.0.json'))).sort());
});

test('backup: the file is byte for byte the one 2.26.0 made', async () => {
    mock.timers.enable({ apis: ['Date'], now: NOW });
    gmMemory(JSON.parse(read('storage-2.26.0.json')));
    const { exportData } = await import('../src/infrastructure/storage/storage.js');
    assert.equal(`${JSON.stringify(exportData('2.26.0'), null, 2)}\n`, read('backup-2.26.0.json'));
});

test('backup: a 2.26.0 file restores everything in it, and touches nothing else', async () => {
    const saved = JSON.parse(read('storage-2.26.0.json'));
    const { importData } = await import('../src/infrastructure/storage/storage.js');
    const store = gmMemory({ fbref_odds_leagues: { kept: true } });
    importData(JSON.parse(read('backup-2.26.0.json')));
    const notBackedUp = [
        'fbref_odds_cache',
        'fbref_odds_leagues',
        'fbref_odds_credits',
        'fbref_oddspapi_credits',
        'fbref_tools_meta',
        'fbref_wf_days',
        'fbref_wf_pending',
        'fbref_geo_teams',
        'fbref_geo_venues',
        'fbref_form_links',
        'fbref_form_teams',
        'fbref_form_state',
        'fbref_match_browser',
        'fbref_xg_days',
    ];
    const expected = Object.fromEntries(Object.entries(saved).filter(([k]) => !notBackedUp.includes(k)));
    const now = Object.fromEntries([...store].map(([k, v]) => [k, JSON.parse(v)]));
    assert.deepEqual(now, { ...expected, fbref_odds_leagues: { kept: true } });
});
