import { WOMEN_COMPS } from '../../adapters/fbref/index.js';

// The Odds API leagues first, then OddsPapi for what it lacks (one provider per FBref competition).
// FBref competition ID (from table ids "sched_<season>_<id>") → The Odds API league key.
// IDs checked against FBref daily pages of 2026-12-13 and 2027-01-19, except those marked (unverified).
// To add or remove a league, edit this list only.
export const LEAGUES = [
    [9, 'soccer_epl', 'Premier League'],
    [10, 'soccer_efl_champ', 'Championship'],
    [15, 'soccer_england_league1', 'League One'],
    [16, 'soccer_england_league2', 'League Two'],
    [690, 'soccer_england_efl_cup', 'EFL Cup'],
    [514, 'soccer_fa_cup', 'FA Cup'],
    // Spain: La Liga (12) only among the leagues; Segunda División (17) left out on purpose.
    [12, 'soccer_spain_la_liga', 'La Liga'],
    [569, 'soccer_spain_copa_del_rey', 'Copa del Rey'],
    // 2. Bundesliga (33) left out on purpose.
    [20, 'soccer_germany_bundesliga', 'Bundesliga'],
    [521, 'soccer_germany_dfb_pokal', 'DFB-Pokal'],
    [183, 'soccer_germany_bundesliga_women', 'Frauen-Bundesliga'],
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
    [29, 'soccer_sweden_allsvenskan', 'Allsvenskan'],
    [50, 'soccer_denmark_superliga', 'Danish Superliga'],
    [43, 'soccer_finland_veikkausliiga', 'Veikkausliiga'],
    [30, 'soccer_russia_premier_league', 'Russian Premier League'],
    [8, 'soccer_uefa_champs_league', 'Champions League'],
    [181, 'soccer_uefa_champs_league_women', 'Champions League (Women)'],
    [19, 'soccer_uefa_europa_league', 'Europa League'], // (unverified)
    [882, 'soccer_uefa_europa_conference_league', 'Conference League'], // (unverified)
    [677, 'soccer_uefa_nations_league', 'UEFA Nations League'],
    [22, 'soccer_usa_mls', 'MLS'],
    [31, 'soccer_mexico_ligamx', 'Liga MX'],
    [35, 'soccer_chile_campeonato', 'Chilean Liga de Primera'],
    [24, 'soccer_brazil_campeonato', 'Brazil Série A'],
    [21, 'soccer_argentina_primera_division', 'Argentina Liga Profesional'],
    [14, 'soccer_conmebol_copa_libertadores', 'Copa Libertadores'],
    [70, 'soccer_saudi_arabia_pro_league', 'Saudi Pro League'],
    [65, 'soccer_australia_aleague', 'A-League Men'],
    [25, 'soccer_japan_j_league', 'J1 League'],
    [55, 'soccer_korea_kleague1', 'K League 1'],
    [62, 'soccer_china_superleague', 'Chinese Super League'],
    // National-team tournaments (no games until each one is played).
    [1, 'soccer_fifa_world_cup', 'FIFA World Cup'],
    [106, 'soccer_fifa_world_cup_womens', "Women's World Cup"],
    [676, 'soccer_uefa_european_championship', 'UEFA Euro'],
    [685, 'soccer_conmebol_copa_america', 'Copa América'],
    [681, 'soccer_concacaf_gold_cup', 'CONCACAF Gold Cup'],
    [656, 'soccer_africa_cup_of_nations', 'Africa Cup of Nations'],
].map(([fb, key, name]) => ({
    fb: String(fb),
    key: String(key),
    name: String(name),
    women: WOMEN_COMPS.has(String(fb)),
    provider: 'theoddsapi',
}));

// FBref competitions The Odds API doesn't cover → OddsPapi tournament ID (from /v4/tournaments?sportId=10,
// 15 Dec 2026; see docs/oddspapi.md). Keys are "op_<tournament id>".
const ODDSPAPI = [
    [63, 170, 'Croatia HNL'],
    [66, 172, 'Czech First League'],
    [46, 187, 'Hungary NB I'],
    [47, 152, 'Romania Liga I'],
    [54, 210, 'Serbia SuperLiga'],
    [39, 218, 'Ukrainian Premier League'],
    [67, 247, 'Bulgarian First League'],
    [69, 9, 'Challenger Pro League'],
    [51, 131, 'Eerste Divisie'],
    [41, 241, 'Colombia Primera A'],
    [58, 240, 'Ecuador Liga Pro'],
    [44, 406, 'Peru Liga 1'],
    [61, 693, 'Paraguay División de Honor'],
    [74, 866, 'Bolivia División Profesional'],
    [45, 278, 'Uruguay Liga AUF'],
    [105, 231, 'Venezuela Primera División'],
    [905, 28538, 'Argentina Copa de la Liga'],
    [211, 28432, 'Canadian Premier League'],
    [577, 495, 'US Open Cup'],
    [82, 1900, 'Indian Super League'],
    [64, 915, 'Persian Gulf Pro League'],
    [52, 358, 'South African Premiership'],
    [664, 246, 'AFC Asian Cup'],
    [189, 1044, "Women's Super League"],
    [230, 1127, 'Liga F (Women)'],
    [193, 1139, 'Première Ligue (Women)'],
    [208, 20808, 'Serie A (Women)'],
    [520, 686, 'DFB-Pokal Frauen'],
    [196, 1894, 'A-League Women'],
    [286, 14197, 'ÖFB Frauen-Bundesliga'],
    [296, 2268, "Belgian Women's Super League"],
    [195, 2270, 'Vrouwen Eredivisie (Women)'],
    [893, 34590, 'WE League (Women)'],
    [206, 15091, 'Brazil Série A1 (Women)'],
    [185, 201, 'Toppserien (Women)'],
    [187, 214, 'Damallsvenskan (Women)'],
    [894, 29918, "Swiss Women's Super League"],
    [182, 1690, 'NWSL (Women)'],
    [884, 33115, 'NWSL Fall Series (Women)'],
    [162, 477, "Women's Euro"],
    [180, 437, 'Olympics (Women)'],
    [158, 36571, 'Copa América Femenina'],
    [156, 14604, "Women's AFCON"],
    [157, 1954, 'CONCACAF W Championship (Women)'],
    [161, 1692, "AFC Women's Asian Cup"],
    [340, 14193, 'A-Liga (Women)'],
].map(([fb, tid, name]) => ({
    fb: String(fb),
    key: `op_${tid}`,
    tid: Number(tid),
    name: String(name),
    women: WOMEN_COMPS.has(String(fb)),
    provider: 'oddspapi',
}));
LEAGUES.push(...ODDSPAPI);

const BY_FB = new Map(LEAGUES.map(l => [l.fb, l]));

export const leagueForComp = compId => BY_FB.get(String(compId)) || null;
export const leagueByKey = key => LEAGUES.find(l => l.key === key) || null;
