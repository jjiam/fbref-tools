// Judging a match before knowing who plays: codes in place of the team names. Only what is shown changes; the script itself
// goes on using the names.
import { codeOf } from './code.js';
import { hidingSettings, isRevealed, saveHidingSettings, saveRevealed } from './hidden-names-store.js';

export const isHiding = () => hidingSettings().on;
export const isHidden = id => isHiding() && !isRevealed(id);

// The eye: shows the names of this match, or hides them again.
export const toggleNames = id => saveRevealed(id, isHidden(id));

export function switchHiding(on) {
    const secret = hidingSettings().secret || crypto.randomUUID();
    saveHidingSettings({ on, secret });
}

// match: { id, date, home, away, notes } → what to show of it: { hidden, home, away, notes }
export function shownNames({ id, date, home, away, notes = '' }) {
    if (!isHidden(id)) return { hidden: false, home, away, notes };
    const { secret } = hidingSettings();
    const [homeCode, awayCode] = [home, away].map(name => codeOf(name, date, secret));
    // "Getafe won on penalty kicks" tells who plays.
    return { hidden: true, home: homeCode, away: awayCode, notes: notes.replaceAll(home, homeCode).replaceAll(away, awayCode) };
}
