// Several tabs without a browser: each is a copy of a module (import '…?copy'), all with the same storage, lock and clock.
import { mock } from 'node:test';

// Violentmonkey storage: values are kept as text, as in the browser tests.
export function gmMemory(start = {}) {
    const store = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)]));
    globalThis.GM_getValue = (k, d) => (store.has(k) ? JSON.parse(store.get(k)) : d);
    globalThis.GM_setValue = (k, v) => store.set(k, JSON.stringify(v));
    globalThis.GM_deleteValue = k => store.delete(k);
    globalThis.GM_listValues = () => [...store.keys()];
    return store;
}

// The browser's lock shared by all tabs of a site (navigator.locks), one holder at a time in the order asked.
export function shareLocks() {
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

// Lets promise chains run on while the clock stands still.
export const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
};

// Lets `ms` pass on the stopped clock, in steps.
export async function pass(ms, step = 500) {
    for (let t = 0; t < ms; t += step) {
        await settle();
        mock.timers.tick(step);
    }
    await settle();
}

// Lets the stopped clock run until `promise` has its answer.
export async function soon(promise) {
    let waiting = true;
    const done = () => (waiting = false);
    promise.then(done, done);
    while (waiting) await pass(100, 100);
    return promise;
}

// Puts back what the stand-ins replaced; returns the function to call after each test.
export function keepGlobals() {
    const realFetch = globalThis.fetch;
    const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    return () => {
        mock.timers.reset();
        globalThis.fetch = realFetch;
        if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
    };
}
