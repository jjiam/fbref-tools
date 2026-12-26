// What is kept of xGaura: which columns to show (⚙️ xG), and the lists read lately.
// When a list is read again is decided in xg.js.
import { read, write } from '../../infrastructure/storage/index.js';

export const xgSettings = () => read('xgSettings'); // { show: 'full' | 'basic' | 'diff' | 'off' }
export function saveXgSettings(patch) {
    write('xgSettings', { ...xgSettings(), ...patch });
}

/** The list kept for a day: { at, games, next, from }, or undefined. */
export const keptDay = date => read('xgDays')[date];

export const keepDay = (date, rec) => write('xgDays', { ...read('xgDays'), [date]: rec });
