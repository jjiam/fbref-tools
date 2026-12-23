// Odds settings: keys, the bookmaker, and which leagues may be bought (exceptions).
import { KEYS, readObj, write } from '../../infrastructure/storage/index.js';
import { LEAGUES, leagueForComp as anyLeagueForComp, leagueByKey } from './odds-leagues.js';

// The two bookmakers, the same on both providers so prices are uniform: the chosen one is the default, the other
// the fallback for games the default doesn't price.
export const BOOKS = ['1xbet', 'marathonbet'];
export const BOOK_NAMES = { '1xbet': '1xBet', marathonbet: 'Marathonbet' };
export const bookOrder = () => {
    const def = BOOKS.includes(settings().book) ? settings().book : '1xbet';
    return [def, ...BOOKS.filter(b => b !== def)];
};

// ── Settings ──
export function settings() {
    const saved = readObj(KEYS.oddsSettings, {});
    return {
        enabled: true,
        autoFetch: false,
        apiKey: '',
        // Bookmaker for both providers: '1xbet' or 'marathonbet' (the other is the fallback).
        book: '1xbet',
        // Exceptions: leagues never fetched, whatever the switches say.
        disabled: [],
        // "All leagues on the page": Fetch odds covers every covered league on the page (exceptions aside).
        // Off: leagues are bought one at a time with the Odds button on their headings.
        allLeagues: true,
        // Women's competitions (e.g. the Women's Champions League) are fetched too, unless switched off.
        includeWomen: true,
        // OddsPapi key (kept in Violentmonkey only).
        oddspapiKey: '',
        ...saved,
        // 2.13.0 kept one choice per provider; 2.13.1 has one for both (Marathonbet only if it was chosen first).
        ...(saved.book ? {} : { book: saved.bookmaker === 'marathonbet' ? 'marathonbet' : '1xbet' }),
    };
}
// Keys of earlier versions, no longer used: region (≤ 2.12), per-provider bookmakers (2.13.0).
const OLD_KEYS = ['region', 'bookmaker', 'bookmakerFallback', 'oddspapiBookmaker', 'oddspapiFallback', 'books213'];
export function saveSettings(patch) {
    const next = { ...settings(), ...patch };
    OLD_KEYS.forEach(k => delete next[k]);
    write(KEYS.oddsSettings, next);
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
