// Odds settings: keys, the bookmaker, and which leagues may be bought (exceptions).
import { read, write } from '../../infrastructure/storage/index.js';
import { LEAGUES, leagueForComp as anyLeagueForComp, leagueByKey } from './odds-leagues.js';

// The two bookmakers, the same on both providers so prices are uniform: the chosen one is the default, the other
// the fallback for games the default doesn't price.
export const BOOKS = ['1xbet', 'marathonbet'];
export const BOOK_NAMES = { '1xbet': '1xBet', marathonbet: 'Marathonbet' };
export const bookOrder = () => {
    const def = settings().book;
    return [def, ...BOOKS.filter(b => b !== def)];
};

// ── Settings ──
export const settings = () => read('oddsSettings');
export function saveSettings(patch) {
    const next = { ...settings(), ...patch };
    write('oddsSettings', next);
    return next;
}
export const leagues = () => LEAGUES.slice().sort((a, b) => a.name.localeCompare(b.name));
// A league can be bought when its provider's key is set.
export const hasKey = l => !!l && !!(l.provider === 'oddspapi' ? settings().oddspapiKey : settings().apiKey);
// The league for an FBref competition, if its provider's key is set (no key: as if not covered).
export const leagueForComp = compId => {
    const l = anyLeagueForComp(compId);
    return hasKey(l) ? l : null;
};
// Exceptions always apply; women's leagues are exceptions too while "Include women's competitions" is off.
export const isTicked = key => !settings().disabled.includes(key);
export const isException = key => {
    const l = leagueByKey(key);
    return !isTicked(key) || !!(l && l.women && !settings().includeWomen);
};
export function setEnabled(key, on) {
    const off = new Set(settings().disabled);
    if (on) off.delete(key);
    else off.add(key);
    saveSettings({ disabled: [...off] });
}
export const clearExceptions = () => saveSettings({ disabled: [] });
export const exceptAll = () => saveSettings({ disabled: LEAGUES.map(l => l.key) });
