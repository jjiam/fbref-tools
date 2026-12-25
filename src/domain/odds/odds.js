// Odds, as the rest of the script uses them. Leagues with games are read from the FBref daily page itself (free); their
// odds are bought per league, kept until played, and reused on every daily page.
import { leagueByKey } from './odds-leagues.js';
import {
    BOOK_NAMES,
    bookOrder,
    clearExceptions,
    exceptAll,
    hasKey,
    isException,
    isTicked,
    leagueForComp,
    leagues,
    saveSettings,
    setEnabled,
    settings,
} from './odds-settings.js';
import { isHeld, league } from './kept-odds.js';
import { findKept, matchFixture } from './find-odds.js';
import { checkTheOddsApi, credits } from './the-odds-api.js';
import { checkOddspapi, opCredits } from './oddspapi.js';
import { costOf, costText, fetchOdds } from './buy-odds.js';

export const Odds = {
    // settings and leagues
    settings,
    saveSettings,
    BOOK_NAMES,
    bookOrder,
    leagues,
    leagueByKey,
    leagueForComp,
    hasKey,
    isTicked,
    isException,
    setEnabled,
    clearExceptions,
    exceptAll,
    // kept odds
    isHeld,
    league,
    matchFixture,
    findKept,
    // buying
    costOf,
    costText,
    fetchOdds,
    credits,
    checkTheOddsApi,
    opCredits,
    checkOddspapi,
};
