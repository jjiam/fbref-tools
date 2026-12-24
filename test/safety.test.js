// Behaviour the refactor must not change (docs/refactor.md): request spacing towards FBref and saved data.
// No browser: time, storage and requests are stand-ins.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { pausedUntil } from '../src/domain/form/form-store.js';
import { gmMemory, shareLocks, settle, pass, keepGlobals } from './helpers/tabs.js';

const NOW = Date.parse('2026-12-17T09:00:00Z');
const PALACE = { id: '47c64c55', name: 'Crystal Palace', path: '/en/squads/47c64c55/Crystal-Palace-Stats' };
const UNITED = { id: '19538871', name: 'Manchester Utd', path: '/en/squads/19538871/Manchester-United-Stats' };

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
test.afterEach(keepGlobals());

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
    store.set('fbt_fbrefRequests', JSON.stringify({ lastAt: NOW - 1000 }));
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
        const { asked, ask } = await formAt(`pause-${name.replace(' ', '-')}`, () => answer);
        assert.equal(await ask(PALACE), 'refused');
        assert.equal(pausedUntil(), NOW + 3600e3);

        mock.timers.tick(3600e3 - 1);
        assert.equal(await ask(UNITED), 'paused');
        assert.equal(asked.length, 1, 'still paused one moment before the hour');

        mock.timers.tick(1);
        assert.equal(await ask(UNITED), 'refused');
        assert.equal(asked.length, 2, 'asked again after the hour');
    });
}

test('FBref does not answer: given up after 20 seconds, and the next tab gets its turn', async () => {
    const { asked, ask } = await tabsAt('hang', 2, () => ({ status: 500 }));
    const answer = globalThis.fetch;
    globalThis.fetch = (path, { signal }) => {
        if (path !== PALACE.path) return answer(path);
        return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
    };
    const both = Promise.all([ask(0, PALACE), ask(1, UNITED)]);
    await pass(19500);
    assert.deepEqual(asked, [], 'the second tab waits');
    await pass(1500);
    assert.deepEqual(asked, [{ path: UNITED.path, at: 20500 }]);
    assert.deepEqual(await both, ['failed', 'failed']);
});

test('FBref refuses or fails while older results are kept: those are used, with the reason', async () => {
    const older = { at: NOW - 24 * 3600e3, path: PALACE.path, games: [{ date: '2026-12-13', result: 'W' }], next: null };
    for (const [status, kind] of [
        [429, 'refused'],
        [500, 'failed'],
    ]) {
        const { form, store, asked } = await formAt(`older-${status}`, () => ({ status }));
        store.set('fbt_teamForm', JSON.stringify({ [PALACE.id]: older }));
        const got = await form.formOf(PALACE);
        assert.equal(asked.length, 1, 'too old, so FBref was asked');
        assert.deepEqual([got.rec, got.kept, got.stale.kind], [older, true, kind]);
        assert.deepEqual(JSON.parse(store.get('fbt_teamForm'))[PALACE.id], older, 'still kept');
        mock.timers.reset();
    }
});

test('FBref team pages: tabs waiting together take turns, 3 seconds apart', async () => {
    const { store, asked, ask } = await tabsAt('turns', 3, () => ({ status: 500 }));
    store.set('fbt_fbrefRequests', JSON.stringify({ lastAt: NOW - 1000 }));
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
        store.set('fbt_teamForm', JSON.stringify({ [PALACE.id]: { at: NOW, path: PALACE.path, games: [], next: NOW + 864e5 } }));
        return { status: 500 };
    });
    const both = Promise.all([ask(0, PALACE), ask(1, PALACE)]);
    await pass(8000);
    await both;
    assert.equal(asked.length, 1);
});
