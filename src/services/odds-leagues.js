import { WOMEN_COMPS } from '../fbref/women.js';

// FBref competition ID (from table ids "sched_<season>_<id>") → The Odds API league key.
// IDs checked against FBref daily pages of 2026-12-13 and 2027-01-19, except those marked (unverified).
// To add or remove a league, edit this list only.
export const LEAGUES = [
    [9, 'soccer_epl', 'Premier League'],
    [10, 'soccer_efl_champ', 'Championship'],
    [15, 'soccer_england_league1', 'League One'],
    [16, 'soccer_england_league2', 'League Two'],
    [690, 'soccer_england_efl_cup', 'EFL Cup'],
    // Spain: La Liga (12) only among the leagues; Segunda División (17) left out on purpose.
    [12, 'soccer_spain_la_liga', 'La Liga'],
    [569, 'soccer_spain_copa_del_rey', 'Copa del Rey'],
    // Of the "Bundesliga" competitions only Germany's (20) and Austria's (56) are fetched;
    // 2. Bundesliga (33) and Frauen-Bundesliga (183) are left out on purpose.
    [20, 'soccer_germany_bundesliga', 'Bundesliga'],
    [59, 'soccer_germany_liga3', '3. Liga'],
    // Italy: Serie A (11) only; Serie B (18) left out on purpose.
    [11, 'soccer_italy_serie_a', 'Serie A'],
    [529, 'soccer_italy_coppa_italia', 'Coppa Italia'],
    [13, 'soccer_france_ligue_one', 'Ligue 1'],
    [60, 'soccer_france_ligue_two', 'Ligue 2'], // 60 (unverified)
    [518, 'soccer_france_coupe_de_france', 'Coupe de France'],
    [23, 'soccer_netherlands_eredivisie', 'Eredivisie'],
    [32, 'soccer_portugal_primeira_liga', 'Primeira Liga'],
    [40, 'soccer_spl', 'Scottish Premiership'],
    [37, 'soccer_belgium_first_div', 'Belgian Pro League'],
    [26, 'soccer_turkey_super_league', 'Süper Lig'],
    [27, 'soccer_greece_super_league', 'Super League Greece'],
    [56, 'soccer_austria_bundesliga', 'Austrian Bundesliga'],
    [57, 'soccer_switzerland_superleague', 'Swiss Super League'],
    [36, 'soccer_poland_ekstraklasa', 'Ekstraklasa'],
    [28, 'soccer_norway_eliteserien', 'Eliteserien'],
    [8, 'soccer_uefa_champs_league', 'Champions League'],
    [181, 'soccer_uefa_champs_league_women', 'Champions League (Women)'],
    [19, 'soccer_uefa_europa_league', 'Europa League'], // (unverified)
    [882, 'soccer_uefa_europa_conference_league', 'Conference League'], // (unverified)
    [677, 'soccer_uefa_nations_league', 'UEFA Nations League'],
    [22, 'soccer_usa_mls', 'MLS'],
    [31, 'soccer_mexico_ligamx', 'Liga MX'],
    [35, 'soccer_chile_campeonato', 'Chilean Liga de Primera'],
    [70, 'soccer_saudi_arabia_pro_league', 'Saudi Pro League'],
    // A-League Men (65) left out on purpose.
    [25, 'soccer_japan_j_league', 'J1 League'],
].map(([fb, key, name]) => ({ fb: String(fb), key: String(key), name: String(name), women: WOMEN_COMPS.has(String(fb)) }));

const BY_FB = new Map(LEAGUES.map(l => [l.fb, l]));

export const leagueForComp = compId => BY_FB.get(String(compId)) || null;
export const leagueByKey = key => LEAGUES.find(l => l.key === key) || null;
