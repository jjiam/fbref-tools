// The backup file: what goes in, what comes out, and what a file must be. No page here.
import { SCHEMA, fitting, read, write } from '../infrastructure/storage/index.js';
import { addKeptOdds } from '../domain/odds/index.js';

// Left out: credit counts (out of date at once), and what is read again from other sites.
/** @type {any[]} names of items (infrastructure/storage/items.js) */
export const BACKED_UP = [
    'watchlist',
    'selectedOdds',
    'powerDates',
    'oddsSettings',
    'keptOdds',
    'xgSettings',
    'worldfootballSettings',
    'worldfootballLists',
    'teamNames',
    'placeSettings',
    'venueFixes',
];

// withKeys false: without the API keys, for sharing.
export function exportData(version, { withKeys = true } = {}) {
    const data = Object.fromEntries(BACKED_UP.map(name => [name, read(name)]));
    if (!withKeys) {
        delete data.oddsSettings.apiKey;
        delete data.oddsSettings.oddspapiKey;
    }
    return { app: 'fbref-tools', schema: SCHEMA, version, exportedAt: new Date().toISOString(), data };
}

// The items in the file that are of the right kind, with their damaged parts left out.
const itemsIn = data =>
    BACKED_UP.flatMap(name => {
        const value = data[name];
        const good = fitting(name, value);
        const sameKind = !!value && typeof value === 'object' && Array.isArray(value) === Array.isArray(good);
        return sameKind ? [[name, good]] : [];
    });

// Checks a file and returns a short summary, or throws with a readable reason.
export function checkBackup(backup) {
    if (!backup || backup.app !== 'fbref-tools' || !backup.data || typeof backup.data !== 'object')
        throw new Error('This is not an FBref Tools backup file.');
    if (backup.schema > SCHEMA) throw new Error('This backup is from a newer version. Update the script first.');
    if (backup.schema !== SCHEMA) throw new Error('This backup was made before version 3.0.0 and can no longer be restored.');
    const items = Object.fromEntries(itemsIn(backup.data));
    const count = name => Object.keys(items[name] || {}).length;
    return {
        matches: count('watchlist'),
        selectedOdds: count('selectedOdds'),
        powerDates: count('powerDates'),
        leagues: count('keptOdds'),
        hasKeys: !!items.oddsSettings && !!(items.oddsSettings.apiKey || items.oddsSettings.oddspapiKey),
        exportedAt: typeof backup.exportedAt === 'string' ? backup.exportedAt : '',
    };
}

// Replaces what is saved by what is in the file, with two exceptions: fetched odds are added to those here (they were
// paid for), and API keys stay when the file has none.
export function importData(backup) {
    checkBackup(backup);
    for (const [name, value] of itemsIn(backup.data)) {
        if (name === 'keptOdds') addKeptOdds(value);
        else if (name === 'oddsSettings') {
            const { apiKey, oddspapiKey } = read(name);
            write(name, { ...value, apiKey: value.apiKey || apiKey, oddspapiKey: value.oddspapiKey || oddspapiKey });
        } else write(name, value);
    }
}
