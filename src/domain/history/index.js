// What other modules may import from domain/history/ (re-exports only).
export { historyChanged, matchHistory, onHistoryChange, settleTrip } from './match-history.js';
export { candidateGames, findGame, getPending, saveDay, saveHistory, setPending } from './wf-store.js';
export { WF_DAY_PAGES, WF_H2H_PAGES, readDayPage, readH2HPage } from './worldfootball.js';
export { RETURN_HASH, worldfootballLine } from './worldfootball-ui/line.js';
export { worldfootballStyles } from './worldfootball-ui/styles.js';
