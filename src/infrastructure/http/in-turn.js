// One at a time across all tabs of the site: the browser gives a named lock to one tab after another.

// A tab keeps its turn this long after its work is done, because what it saved reaches the other tabs a moment later.
const HANDOVER = 500;

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Runs fn when this tab's turn for `name` comes → fn's result. fn should look again at what is saved: another tab may
// just have changed it. (Browsers without locks: runs at once.)
export function inTurn(name, fn) {
    const locks = typeof navigator !== 'undefined' && navigator.locks;
    if (!locks) return Promise.resolve().then(fn);
    return new Promise((resolve, reject) => {
        const hold = async () => {
            await Promise.resolve().then(fn).then(resolve, reject);
            await sleep(HANDOVER);
        };
        locks.request(name, hold).catch(reject);
    });
}
