// What other modules may import from domain/past-meetings/ (re-exports only).
export { historyChanged, matchHistory, onHistoryChange, settleWorldfootballDetour } from './match-history.js';
export {
    candidateGames,
    findGame,
    currentWorldfootballDetour,
    saveDay,
    saveHistory,
    saveWorldfootballDetour,
} from './worldfootball-store.js';
export { meeting } from './meeting.js';
export { WORLDFOOTBALL_DAY_PAGES, WORLDFOOTBALL_H2H_PAGES, readDayPage, readH2HPage } from './worldfootball.js';
export { RETURN_HASH, worldfootballLine } from './worldfootball-ui/line.js';
export { worldfootballStyles } from './worldfootball-ui/styles.js';
