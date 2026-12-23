// What other modules may import from domain/history/ (re-exports only).
export { tally } from './h2h-tally.js';
export { olderFor } from './older-meetings.js';
export {
    acceptHistory,
    candidateGames,
    clearPending,
    discardHistory,
    findGame,
    getPending,
    learnAlias,
    linkHistory,
    saveDay,
    saveHistory,
    saveWfSettings,
    setPending,
    withAliases,
} from './wf-store.js';
export { WF_DAY_PAGES, WF_H2H_PAGES, WF_ORIGIN, readDayPage, readH2HPage } from './worldfootball.js';
