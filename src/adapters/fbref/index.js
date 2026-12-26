// What other modules may import from adapters/fbref/ (re-exports only).
export { DAILY_PAGES, FBREF, MATCHUP_PAGES, dateOfDayPath, dayPath, keyFromHref, matchupLinkAt, matchupLinks } from './addresses.js';
export {
    SPARE_COLUMNS,
    compIdOf,
    compNameOf,
    extraCells,
    gameOfMatchupLink,
    gamesToPlay,
    getPageDate,
    headingOf,
    nameCells,
    pageCompetitions,
    readRow,
    scheduleTables,
    starCell,
} from './daily-page.js';
export {
    SWITCHER_LINK,
    blockOf,
    fbrefSwitcher,
    historyDates,
    historyTable,
    makeSwitcher,
    nextGame,
    onSelection,
    readHistory,
    readUpcoming,
    selectedMatches,
    switcherSpot,
    tellingTexts,
} from './matchup-page.js';
export { TEAM_PICTURES, readScorebox } from './scorebox.js';
export { fullNameOfPath, squadIdOf } from './team-links.js';
export { isChallenge, readTeamGames } from './team-page.js';
export { isWomenMatchup, isWomenTable } from './women.js';
