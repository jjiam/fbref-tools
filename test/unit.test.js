// Fast tests of the pure parts (no browser). Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';

import { reduceToRoot, getDDDigitSum, getMatchingDDs, powerLabel } from '../src/domain/dd/numbers.js';
import { similarity, bestSimilarity, norm } from '../src/shared/team-match.js';
import { summarize, dutch } from '../src/domain/odds/odds-summary.js';
import { LEAGUES, leagueForComp } from '../src/domain/odds/odds-leagues.js';
import { Power } from '../src/domain/dd/power-store.js';
import { keyFromHref } from '../src/adapters/fbref/addresses.js';
import { pairKey } from '../src/shared/pair-key.js';

// Minimal Violentmonkey storage for the modules that read it.
function gmMemory() {
    const store = new Map();
    globalThis.GM_getValue = (k, d) => (store.has(k) ? structuredClone(store.get(k)) : d);
    globalThis.GM_setValue = (k, v) => store.set(k, structuredClone(v));
    return store;
}

test('DD digit sums reduce fully', () => {
    assert.equal(reduceToRoot(getDDDigitSum('28')), 1);
    assert.equal(reduceToRoot(getDDDigitSum('29')), 2);
    assert.equal(getDDDigitSum('23'), 5);
    assert.equal(getDDDigitSum('x'), null);
    assert.deepEqual(getMatchingDDs(5), [5, 14, 23]);
    assert.deepEqual(getMatchingDDs(1), [1, 10, 19, 28]);
    assert.deepEqual(getMatchingDDs(2), [2, 11, 20, 29]);
    assert.equal(powerLabel(11, 3), '12-03');
});

test('team names match across FBref and The Odds API', () => {
    assert.ok(similarity('Manchester Utd', 'Manchester United') >= 0.99);
    assert.ok(similarity("Nott'ham Forest", 'Nottingham Forest') >= 0.99);
    // A short name inside the full one counts.
    assert.ok(similarity('Brighton', 'Brighton and Hove Albion') >= 0.6);
    assert.ok(bestSimilarity(['Brighton', 'Brighton and Hove Albion'], 'Brighton and Hove Albion') >= 0.99);
    assert.ok(similarity('Atlético Madrid', 'Atletico Madrid') >= 0.99, 'accents are ignored');
    assert.ok(similarity('Arsenal', 'Chelsea') < 0.6);
    assert.deepEqual(norm('FC Bayern München'), ['bayern', 'munich']);
});

test('double chance is the dutched 1X2 price', () => {
    assert.equal(+dutch(2, 2).toFixed(4), 1);
    const ev = {
        id: 'e',
        home_team: 'A',
        away_team: 'B',
        commence_time: 't',
        bookmakers: [
            {
                key: 'book',
                title: 'Book',
                markets: [
                    {
                        key: 'h2h',
                        outcomes: [
                            { name: 'A', price: 2 },
                            { name: 'B', price: 4 },
                            { name: 'Draw', price: 4 },
                        ],
                    },
                ],
            },
        ],
    };
    const s = summarize(ev, ['book']);
    assert.equal(s.h2h.home, 2);
    assert.equal(s.dc.homeDraw, 1.33);
    assert.equal(s.dc.drawAway, 2);
    assert.equal(s.source, 'Book');
});

test('league list: unique ids, left-out competitions stay out', () => {
    const ids = LEAGUES.map(l => l.fb);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(LEAGUES.map(l => l.key)).size, LEAGUES.length);
    // Second tiers left out on purpose (Frauen-Bundesliga 183 and A-League Men 65 came back in 2.13.2).
    for (const removed of ['33', '18', '17']) assert.equal(leagueForComp(removed), null, `FBref ${removed} must not be fetched`);
    assert.equal(leagueForComp(9).key, 'soccer_epl');
    assert.equal(leagueForComp('56').key, 'soccer_austria_bundesliga');
});

test('power dates: keyed by sorted team ids, expire after 5 days', () => {
    gmMemory();
    const k = keyFromHref('/en/stathead/matchup/teams/e4a775cb/8ef52968/Nottingham-Forest-vs-Sunderland-History');
    assert.equal(k, pairKey('8ef52968', 'e4a775cb'));
    Power.set(k, { url: '/x', powerDate: '12-13', count: 1, savedAt: Date.now() });
    assert.equal(Power.get(k).powerDate, '12-13');
    Power.set('old/old', { url: '/x', powerDate: '12-13', count: 1, savedAt: Date.now() - 6 * 864e5 });
    assert.equal(Power.get('old/old'), null);
});

test('history merge: adds only missing meetings, and refuses a list for other teams', async () => {
    const { mergeHistory } = await import('../src/domain/history/history-merge.js');
    const fb = [
        { dateStr: '2025-12-12', home: 'Emmen', away: 'Helmond Sport', score: '4–1' },
        { dateStr: '2025-08-22', home: 'Helmond Sport', away: 'Emmen', score: '2–0' },
    ];
    const teams = [
        { id: 'te621', name: 'FC Emmen' },
        { id: 'te969', name: 'Helmond Sport' },
    ];
    const wf = {
        teams,
        matches: [
            { date: '2025-12-12', home: 'te621', away: 'te969', hg: 4, ag: 1 },
            { date: '2025-08-23', home: 'te969', away: 'te621', hg: 2, ag: 0 }, // a day apart: same meeting
            { date: '2002-12-13', home: 'te969', away: 'te621', hg: 3, ag: 4, comp: 'Eerste Divisie 2002/2003' },
        ],
    };
    const m = mergeHistory(fb, wf, ['Helmond Sport', 'Emmen']);
    assert.equal(m.ok, true);
    assert.deepEqual(m.overlap, { checked: 2, found: 2, disagree: 0 });
    assert.deepEqual(m.added, [
        {
            dateStr: '2002-12-13',
            home: 'Helmond Sport',
            away: 'Emmen',
            score: '3–4',
            venue: '',
            comp: 'Eerste Divisie 2002/2003',
            source: 'wf',
        },
    ]);

    // Same teams, but none of FBref's meetings are in it: not used.
    const wrong = {
        teams,
        matches: [
            { date: '2025-12-12', home: 'te621', away: 'te969', hg: 0, ag: 0 },
            { date: '2001-01-01', home: 'te621', away: 'te969', hg: 1, ag: 0 },
        ],
    };
    assert.equal(mergeHistory(fb, wrong, ['Helmond Sport', 'Emmen']).ok, false);

    // Nothing to compare and different names: not used.
    const other = {
        teams: [
            { id: 'te1', name: 'Ajax' },
            { id: 'te2', name: 'PSV' },
        ],
        matches: [{ date: '2030-01-01', home: 'te1', away: 'te2', hg: 1, ag: 0 }],
    };
    assert.match(mergeHistory(fb, other, ['Helmond Sport', 'Emmen']).reason, /names don't match/);
});

// Meetings of FBref (dates, home, away, score) and the same ones as worldfootball could list them: [home, away, goals].
const scoreCheck = async (rows, teams = ['Emmen', 'Helmond Sport']) => {
    const { mergeHistory } = await import('../src/domain/history/history-merge.js');
    const fb = rows.map(([home, away, score], i) => ({ dateStr: `202${i}-03-01`, home, away, score }));
    const matches = rows.map(([, , , [home, away, hg, ag]], i) => ({ date: `202${i}-03-01`, home, away, hg, ag }));
    const wfTeams = ['te1', 'te2'].map(id => ({ id, name: 'Unknown' }));
    return mergeHistory(fb, { teams: wfTeams, matches }, teams);
};

test('history merge: a meeting counts as found only with the same home team and the same goals of both', async () => {
    const [E, H] = ['Emmen', 'Helmond Sport'];
    const same = [E, H, '2–1', ['te1', 'te2', 2, 1]];
    const wrong = [
        [E, H, '2–1', ['te1', 'te2', 3, 1]], // the home team's goals
        [E, H, '2–1', ['te1', 'te2', 2, 0]], // the away team's goals
        [E, H, '1–1', ['te2', 'te1', 1, 1]], // home and away
        [E, H, '', ['te1', 'te2', 1, 0]], // no score on FBref
    ];
    for (const row of wrong) {
        const m = await scoreCheck([same, same, row]);
        assert.deepEqual(m.overlap, { checked: 3, found: 2, disagree: 1 }, JSON.stringify(row));
        assert.equal(m.ok, true, '2 of 3 is enough');
    }
    const half = await scoreCheck([same, same, wrong[0], wrong[1]]);
    assert.equal(half.ok, false, '2 of 4 is not');
    assert.match(half.reason, /^Only 2 of FBref's 4 meetings since 2020-03-01/);
});

test('history merge: a list that fails the check counts only when accepted for these two teams', async () => {
    const { mergeHistory } = await import('../src/domain/history/history-merge.js');
    const teams = [
        { id: 'te1', name: 'Ajax' },
        { id: 'te2', name: 'PSV' },
    ];
    const wf = { teams, matches: [{ date: '2003-01-01', home: 'te1', away: 'te2', hg: 1, ag: 0 }] };
    const merge = accepted => mergeHistory([], wf, ['Emmen', 'Helmond Sport'], { accepted });
    const yes = merge({ te1: 'Helmond Sport', te2: 'Emmen' });
    assert.deepEqual([yes.ok, yes.byHand, yes.added[0].home], [true, true, 'Helmond Sport']);
    for (const other of [null, { te1: 'Emmen', te2: 'Volendam' }, { te1: 'Volendam', te2: 'Helmond Sport' }]) {
        const no = merge(other);
        assert.deepEqual([no.ok, no.byHand, no.added], [false, false, []], JSON.stringify(other));
    }
});

test('history merge: the scores decide which team is which when the names do not tell', async () => {
    const rows = [
        ['Emmen', 'Helmond Sport', '2–1', ['te1', 'te2', 2, 1]],
        ['Helmond Sport', 'Emmen', '0–3', ['te2', 'te1', 0, 3]],
    ];
    const names = { te1: 'Emmen', te2: 'Helmond Sport' };
    assert.deepEqual((await scoreCheck(rows, ['Emmen', 'Helmond Sport'])).names, names);
    assert.deepEqual((await scoreCheck(rows, ['Helmond Sport', 'Emmen'])).names, names);
});

test('finding an FBref fixture in a worldfootball day list', async () => {
    gmMemory();
    const { findGame } = await import('../src/domain/history/worldfootball-store.js');
    const t = Date.parse('2026-12-14T19:00:00Z');
    const games = [
        { id: '1', t, tk: true, h: 'FC Volendam', a: 'FC Eindhoven', hs: 'FC Volendam', as: 'FC Eindhoven' },
        { id: '2', t, tk: true, h: 'FC Emmen', a: 'Helmond Sport', hs: 'FC Emmen', as: 'Helmond Sport' },
        { id: '3', t: t + 7 * 864e5, tk: true, h: 'Helmond Sport', a: 'FC Emmen', hs: 'Helmond Sport', as: 'FC Emmen' },
    ];
    const fx = { date: '2026-12-14', utc: t, homeNames: ['Emmen'], awayNames: ['Helmond Sport'] };
    assert.equal(findGame(fx, games).id, '2');
    assert.equal(findGame({ ...fx, homeNames: ['Helmond Sport'], awayNames: ['Emmen'] }, games).id, '2', 'either way round');
    assert.equal(findGame({ ...fx, utc: t + 5 * 3600e3 }, games), null, 'kick-off 5 hours apart is another game');
    assert.equal(findGame({ ...fx, utc: null }, games).id, '2', 'no time: same day');
});

test('names with dotted initials and club prefixes', () => {
    assert.deepEqual(norm('S.C. Braga'), ['braga']);
    assert.deepEqual(norm('S.C Braga'), ['braga']);
    assert.deepEqual(norm('A.C. Milan'), ['milan']);
    assert.deepEqual(norm('SL Benfica'), ['benfica']);
    assert.equal(similarity('Braga', 'S.C. Braga'), 1);
    assert.equal(similarity('Lazio', 'S.S. Lazio'), 1);
    // A short name inside a long one counts as a match …
    assert.ok(similarity('Braga', 'Sporting Clube de Braga') >= 0.8);
    // … but different clubs of one city still don't.
    assert.ok(similarity('Manchester Utd', 'Manchester City') < 0.6);
    assert.ok(similarity('Real Madrid', 'Real Sociedad') < 0.6);
    assert.equal(similarity('Sporting CP', 'S.C. Braga'), 0);
});

test('worldfootball lookup: Benfica v Braga, same-kick-off rule, learned names', async () => {
    gmMemory();
    const { findGame, candidateGames } = await import('../src/domain/history/worldfootball-store.js');
    const { learnAlias } = await import('../src/shared/team-names.js');
    const at = iso => Date.parse(iso);
    const games = [
        { id: '12223909', t: at('2026-12-14T20:15:00Z'), tk: true, h: 'SL Benfica', a: 'S.C. Braga', hs: 'Benfica', as: 'S.C. Braga' },
        {
            id: '12427001',
            t: at('2026-12-14T19:00:00Z'),
            tk: true,
            h: 'Chelsea FC U21',
            a: 'Wolverhampton Wanderers U21',
            hs: 'Chelsea FC U21',
            as: 'Wolverhamp. U21',
        },
        {
            id: '12427019',
            t: at('2026-12-14T19:00:00Z'),
            tk: true,
            h: 'West Bromwich Albion U21',
            a: 'Brighton & Hove Albion U21',
            hs: 'West Brom U21',
            as: 'Brighton U21',
        },
        {
            id: '12153583',
            t: at('2026-12-14T20:00:00Z'),
            tk: true,
            h: 'Hull City',
            a: 'Tottenham Hotspur',
            hs: 'Hull City',
            as: 'Tottenham',
        },
        {
            id: '12188251',
            t: at('2026-12-14T20:00:00Z'),
            tk: true,
            h: 'RCD Espanyol',
            a: 'Celta de Vigo',
            hs: 'RCD Espanyol',
            as: 'Celta de Vigo',
        },
    ];
    const fx = (home, away, utc) => ({ date: '2026-12-14', utc: at(utc), homeNames: [home], awayNames: [away] });

    assert.equal(findGame(fx('Benfica', 'Braga', '2026-12-14T20:15:00Z'), games).id, '12223909');

    // "Wolves U21" only loosely matches, but Chelsea is clear and the kick-off is the same minute.
    assert.equal(findGame(fx('Chelsea U21', 'Wolves U21', '2026-12-14T19:00:00Z'), games).id, '12427001');
    assert.equal(findGame(fx('Chelsea U21', 'Wolves U21', '2026-12-14T21:00:00Z'), games), null, 'loose name needs the same kick-off');

    // Unknown name: offered among the games at that kick-off, best first; after a pick it is found.
    const odd = fx('Hull City', 'Totnm', '2026-12-14T20:00:00Z');
    assert.equal(findGame(odd, games), null);
    const offered = candidateGames(odd, games).map(g => g.id);
    assert.equal(offered[0], '12153583', 'the game with a matching team first');
    assert.deepEqual([...offered].sort(), ['12153583', '12188251', '12223909'], 'kick-offs within 15 minutes');
    learnAlias('Totnm', ['Tottenham Hotspur', 'Tottenham']);
    assert.equal(findGame(odd, games).id, '12153583');
});

test('zodiac helpers: sign and degree, whole-sign house from the cusps', async () => {
    const { signOf, houseFromCusps } = await import('../src/astro/zodiac.js');
    assert.equal(signOf(262.84).text, '22°50′ Sagittarius');
    assert.equal(signOf(0).text, '0°00′ Aries');
    assert.equal(signOf(359.9999).text, '0°00′ Aries', 'rounds up into the next sign');
    assert.equal(signOf(-10).name, 'Pisces');
    // Whole-sign cusps with the Ascendant in Leo: Leo = 1st house, Sagittarius = 5th, Taurus = 10th, Cancer = 12th.
    const cusps = [0, 120, 150, 180, 210, 240, 270, 300, 330, 0, 30, 60, 90];
    assert.equal(houseFromCusps(145.5, cusps), 1);
    assert.equal(houseFromCusps(262.84, cusps), 5);
    assert.equal(houseFromCusps(31.5, cusps), 10);
    assert.equal(houseFromCusps(110.9, cusps), 12);
});

test("women's teams: FBref short names match the odds feed's 'Women' names; ø, ł, ß fold to plain letters", () => {
    assert.equal(leagueForComp('181')?.key, 'soccer_uefa_champs_league_women');
    for (const [fbref, feed] of [
        ['Manchester City', 'Manchester City Women'],
        ['Arsenal', 'Arsenal Women'],
        ['HB Køge', 'HB Koge Women'],
        ['Internazionale', 'Inter Milan Women'],
        ['BK Häcken', 'BK Hacken Women'],
    ])
        assert.equal(similarity(fbref, feed), 1, `${fbref} ~ ${feed}`);
    assert.deepEqual(norm('ŁKS Łódź'), ['lks', 'lodz']);
    assert.deepEqual(norm('FC Gießen'), ['giessen']);
});

test('R15 leagues: FBref competitions mapped to their odds league (A-Liga via OddsPapi, marked women)', () => {
    const want = {
        514: 'soccer_fa_cup',
        521: 'soccer_germany_dfb_pokal',
        183: 'soccer_germany_bundesliga_women',
        24: 'soccer_brazil_campeonato',
        21: 'soccer_argentina_primera_division',
        29: 'soccer_sweden_allsvenskan',
        55: 'soccer_korea_kleague1',
        14: 'soccer_conmebol_copa_libertadores',
        62: 'soccer_china_superleague',
        50: 'soccer_denmark_superliga',
        43: 'soccer_finland_veikkausliiga',
        30: 'soccer_russia_premier_league',
        65: 'soccer_australia_aleague',
        1: 'soccer_fifa_world_cup',
        106: 'soccer_fifa_world_cup_womens',
        676: 'soccer_uefa_european_championship',
        685: 'soccer_conmebol_copa_america',
        681: 'soccer_concacaf_gold_cup',
        656: 'soccer_africa_cup_of_nations',
        340: 'op_14193',
    };
    for (const [fb, key] of Object.entries(want)) assert.equal(leagueForComp(fb)?.key, key, `FBref ${fb}`);
    assert.equal(leagueForComp('340').women, true);
    assert.equal(leagueForComp('693'), null, 'Coupe de la Ligue: abolished in 2020');
});

test('names equal once spaces and hyphens are dropped are the same team', () => {
    assert.equal(similarity('HamKam', 'Ham-Kam'), 1);
    assert.equal(similarity('Bodø/Glimt', 'Bodo Glimt'), 1);
    assert.ok(similarity('Red Star', 'FK Crvena Zvezda') < 0.4, 'still unrelated by name');
});

test('texts are sorted character by character, whatever the language', async () => {
    const { ascending, descending } = await import('../src/shared/order.js');
    const mixed = ['b', 'a', 'B', 'é', 'z', '10', '9', 'a'];
    assert.deepEqual([...mixed].sort(ascending), ['10', '9', 'B', 'a', 'a', 'b', 'z', 'é']);
    assert.deepEqual([...mixed].sort(descending), ['é', 'z', 'b', 'a', 'a', 'B', '9', '10']);
    assert.deepEqual(['2026-12-09', '2027-01-01', '2026-12-10'].sort(descending), ['2027-01-01', '2026-12-10', '2026-12-09']);
});
