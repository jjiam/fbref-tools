// What is kept of xGaura: which columns to show (⚙️ xG), and the lists of the latest days.
// When a list is read again is decided in xg.js.
import { read, write } from '../../infrastructure/storage/index.js';
import { descending } from '../../shared/index.js';

const KEEP_DAYS = 7;

export const xgSettings = () => read('xgSettings'); // { show: 'full' | 'basic' | 'off' }
export function saveXgSettings(patch) {
    write('xgSettings', { ...xgSettings(), ...patch });
}

/** The list kept for a day: { at, games, next, from }, or undefined. */
export const keptDay = date => read('xgDays')[date];

export function keepDay(date, rec) {
    const all = read('xgDays');
    all[date] = rec;
    Object.keys(all)
        .sort(descending)
        .slice(KEEP_DAYS)
        .forEach(d => delete all[d]);
    write('xgDays', all);
}
