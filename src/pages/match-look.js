// What is known about a match now, for the watchlist: its power date (from the head-to-head page) and its kept odds.
import { Power } from '../domain/day-numbers/index.js';
import { oddsForInfo } from '../domain/odds/index.js';

export function look(info) {
    const p = Power.get(info.h2hKey);
    return { power: p && { date: p.powerDate, count: p.count, url: p.url }, odds: oddsForInfo(info) };
}
