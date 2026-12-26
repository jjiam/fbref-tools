// What hidden team names keep: the switch with its secret number, and the matches whose names you chose to see.
import { read, write } from '../../infrastructure/storage/index.js';

export const hidingSettings = () => read('hiddenNames');
export const saveHidingSettings = settings => write('hiddenNames', { ...hidingSettings(), ...settings });

// id: a match, as in the watchlist
export const isRevealed = id => id in read('revealedNames');
export function saveRevealed(id, revealed) {
    const all = { ...read('revealedNames') };
    if (revealed) all[id] = Date.now();
    else delete all[id];
    write('revealedNames', all);
}
