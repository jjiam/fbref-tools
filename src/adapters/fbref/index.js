// What other modules may import from adapters/fbref/ (re-exports only).
export { compIdOf, compNames, getPageDate, markWomenHeading, pageCompetitions, readRow, scheduleTables, starCell } from './daily-page.js';
export {
    MATCHUP_PAGES,
    SWITCHER,
    fbrefSwitcher,
    historyTable,
    historyDates,
    nextGame,
    readHistory,
    readUpcoming,
    switcherSpot,
} from './matchup-page.js';
export { squadIdOf } from './team-links.js';
export { WOMEN_COMPS, isWomenMatchup, isWomenTable, womenBadge, womenLabel } from './women.js';
