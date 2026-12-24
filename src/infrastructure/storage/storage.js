// The one place that knows about Violentmonkey storage. What is saved, and in which shape: items.js.
import { ITEMS } from './items.js';

/** @typedef {keyof typeof ITEMS} ItemName */

const PREFIX = 'fbt_'; // version 2 used "fbref_…"
/** @param {ItemName} name */
export const keyOf = name => PREFIX + name;

// The good part of a value for this item; its default when there is none.
/** @param {ItemName} name @returns {any} */
export const fitting = (name, value) => ITEMS[name].read(value);

/** @param {ItemName} name @returns {any} */
export const read = name => fitting(name, GM_getValue(keyOf(name)));

/** @param {ItemName} name */
export function write(name, value) {
    GM_setValue(keyOf(name), value);
}

// Calls fn(remote) when the item changes (remote = changed in another tab).
/** @param {ItemName} name @param {(remote: boolean) => void} fn */
export function onChange(name, fn) {
    if (typeof GM_addValueChangeListener !== 'function') return;
    GM_addValueChangeListener(keyOf(name), (key, oldValue, newValue, remote) => fn(remote));
}

// ── Starting ──
export const SCHEMA = 2; // the shape of what is saved; 1 = version 2 of the script

// Records the version. The first time version 3 runs, the API keys of version 2 are taken over, and a pause FBref asked
// for. The rest of version 2's storage is left as it is, unread: Purge deletes it, and going back to version 2 finds it.
export function startStorage(version) {
    const { schema, version: before } = read('install');
    if (schema === SCHEMA && before === version) return;
    if (!schema) {
        const old = GM_getValue('fbref_odds_settings') || {};
        const { apiKey, oddspapiKey } = read('oddsSettings');
        write('oddsSettings', {
            ...read('oddsSettings'),
            apiKey: apiKey || old.apiKey || '',
            oddspapiKey: oddspapiKey || old.oddspapiKey || '',
        });
        const { pausedUntil } = GM_getValue('fbref_form_state') || {};
        if (pausedUntil > Date.now()) write('fbrefRequests', { lastAt: 0, pausedUntil });
    }
    GM_deleteValue(PREFIX + 'worldfootballTrip'); // its name until 3.3.0; held for 3 hours at most
    write('install', { schema: SCHEMA, version });
}

// ── Purge ──
// Deletes everything saved, by this version and older ones, except the API keys — and, while it lasts, the pause FBref
// asked for: forgetting that could get the visitor blocked.
export function purge(now = Date.now()) {
    const { apiKey, oddspapiKey } = read('oddsSettings');
    const { pausedUntil } = read('fbrefRequests');
    const kept = {};
    if (apiKey || oddspapiKey) kept[keyOf('oddsSettings')] = { apiKey, oddspapiKey };
    if (pausedUntil > now) kept[keyOf('fbrefRequests')] = { pausedUntil };
    // First what stays, so stopping halfway can't lose it.
    for (const [key, value] of Object.entries(kept)) GM_setValue(key, value);
    for (const key of GM_listValues()) if (!(key in kept)) GM_deleteValue(key);
}
