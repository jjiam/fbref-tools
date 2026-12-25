// The one rule for "is this the same match?" (shared/same-match.js): no browser.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gmMemory } from './helpers/tabs.js';
import { findSameMatch, pairTeams } from '../src/shared/same-match.js';

const KO = Date.parse('2026-12-17T18:00:00Z');
const min = 60e3;
const fixture = (home, away, more = {}) => ({ utc: KO, date: '2026-12-17', home: [home].flat(), away: [away].flat(), ...more });
const game = (home, away, more = {}) => ({ utc: KO, home: [home], away: [away], ...more });
const names = hit => hit && `${hit.candidate.home[0]} – ${hit.candidate.away[0]}${hit.swapped ? ' (swapped)' : ''}`;
const find = (fx, list, opts) => names(findSameMatch(fx, [list].flat(), opts));

test('both teams match: up to 3 hours apart, or within the day when a kick-off is missing', () => {
    const fx = fixture('Braga', 'Porto');
    assert.equal(find(fx, game('S.C. Braga', 'FC Porto', { utc: KO + 180 * min })), 'S.C. Braga – FC Porto');
    assert.equal(find(fx, game('S.C. Braga', 'FC Porto', { utc: KO + 181 * min })), null);
    assert.equal(
        find(fx, game('S.C. Braga', 'FC Porto', { utc: null, near: Date.parse('2026-12-17T12:00:00Z') })),
        'S.C. Braga – FC Porto',
    );
    assert.equal(find(fx, game('S.C. Braga', 'FC Porto', { utc: null, near: Date.parse('2026-12-20T12:00:00Z') })), null);
    assert.equal(find(fx, game('S.C. Braga', 'FC Porto', { utc: KO + 600 * min }), { anyTime: true }), 'S.C. Braga – FC Porto');
});

test('one clear and one loose name are enough at the same kick-off (±5 minutes) only', () => {
    const fx = fixture('Gent', 'K Beerschot VA');
    assert.equal(find(fx, game('Gent', 'Beerschot Wilrijk', { utc: KO + 5 * min })), 'Gent – Beerschot Wilrijk');
    assert.equal(find(fx, game('Gent', 'Beerschot Wilrijk', { utc: KO + 6 * min })), null);
});

test('one clear name alone: only when asked for, and only when a single game fits', () => {
    const fx = fixture('Red Star', 'Trabzonspor');
    const right = game('FK Crvena Zvezda', 'Trabzonspor');
    assert.equal(find(fx, right), null);
    assert.equal(find(fx, right, { oneTeam: true }), 'FK Crvena Zvezda – Trabzonspor');
    assert.equal(find(fx, [right, game('Trabzonspor', 'Rizespor')], { oneTeam: true }), null, 'two games fit: not guessed');
    assert.equal(find(fx, { ...right, utc: KO + 6 * min }, { oneTeam: true }), null);
});

test('teams listed the other way round are recognised', () => {
    assert.equal(find(fixture('Braga', 'Porto'), game('Porto', 'Braga')), 'Porto – Braga (swapped)');
    assert.deepEqual(pairTeams({ home: ['Braga'], away: ['Porto'] }, { home: ['Porto'], away: ['Braga'] }), {
        swapped: true,
        home: 1,
        away: 1,
        lo: 1,
        hi: 1,
    });
});

test('the best of several: names first, then the nearer kick-off', () => {
    const fx = fixture('Manchester City', 'Arsenal');
    assert.equal(find(fx, [game('Manchester United', 'Arsenal'), game('Manchester City', 'Arsenal')]), 'Manchester City – Arsenal');
    const later = game('Manchester City', 'Arsenal', { utc: KO + 60 * min });
    const hit = findSameMatch(fx, [later, game('Manchester City', 'Arsenal')]);
    assert.equal(hit.candidate.utc, KO);
});

test('the best of several does not depend on the order they are listed in', () => {
    const fx = fixture('Manchester City', 'Arsenal');
    const right = game('Manchester City', 'Arsenal');
    const similar = game('Manchester United', 'Arsenal');
    const later = game('Manchester City', 'Arsenal', { utc: KO + 60 * min });
    for (const other of [similar, later])
        for (const list of [
            [right, other],
            [other, right],
        ])
            assert.equal(findSameMatch(fx, list).candidate, right, list.map(c => `${c.home[0]} ${c.utc}`).join(', '));
    assert.equal(find(fx, [later, { ...similar, utc: KO }]), 'Manchester City – Arsenal', 'the names count before the time');
    assert.equal(find(fx, [{ ...similar, utc: KO }, later]), 'Manchester City – Arsenal', 'the names count before the time');
});

test('at the same kick-off, one word in common is enough for the other team', () => {
    const fx = fixture('Real Sociedad', 'Porto');
    assert.equal(find(fx, game('Sociedad San Sebastian Donostia', 'FC Porto')), 'Sociedad San Sebastian Donostia – FC Porto');
    assert.equal(find(fx, game('Boavista', 'FC Porto')), null);
});

test("a women's game is never a men's game with the same teams", () => {
    const women = fixture('Doncaster', 'Oxford United', { women: true });
    const men = game('Doncaster Rovers', 'Oxford United', { women: false });
    assert.equal(find(women, men), null);
    assert.equal(find(women, [men, game('Doncaster Belles', 'Oxford United', { women: true })]), 'Doncaster Belles – Oxford United');
    assert.equal(find(women, { ...men, women: undefined }), 'Doncaster Rovers – Oxford United', 'not known: names decide');
});

test('a name learned on worldfootball counts for odds and xG too', async () => {
    gmMemory();
    const { learnAlias } = await import('../src/shared/team-names.js');
    const { Odds } = await import('../src/domain/odds/odds.js');
    const { findGame } = await import('../src/domain/past-meetings/worldfootball-store.js');
    const utc = Date.now() + 864e5;
    const start = new Date(utc).toISOString();
    const h2h = { home: 2, draw: 3, away: 4 };
    const event = { id: '1', home: 'FK Crvena Zvezda', away: 'Trabzonspor', start, source: '1xBet', h2h };
    GM_setValue('fbt_keptOdds', { soccer_epl: { at: Date.now(), events: [event], dates: [] } });
    const row = { utc, date: start.slice(0, 10), homeNames: ['Red Star'], awayNames: ['Trabzonspor'] };
    const listed = [{ h: 'FK Crvena Zvezda', a: 'Trabzonspor', t: utc, tk: true }];
    assert.equal(Odds.findKept(row), null);
    assert.equal(findGame(row, listed), null);
    learnAlias('Red Star', ['Crvena Zvezda']);
    assert.equal(Odds.findKept(row).source, '1xBet');
    assert.ok(findGame(row, listed));
});

test("kept odds: a women's page doesn't get the men's odds", async () => {
    gmMemory();
    const { Odds } = await import('../src/domain/odds/odds.js');
    const utc = Date.now() + 864e5;
    const h2h = { home: 2, draw: 3, away: 4 };
    const event = { id: '1', home: 'Arsenal', away: 'Chelsea', start: new Date(utc).toISOString(), source: '1xBet', h2h };
    GM_setValue('fbt_keptOdds', { soccer_epl: { at: Date.now(), events: [event], dates: [] } });
    const page = { utc, homeNames: ['Arsenal'], awayNames: ['Chelsea'] };
    assert.equal(Odds.findKept({ ...page, women: true }), null);
    assert.ok(Odds.findKept({ ...page, women: false }));
});

test('odds: one clear team is enough in the game’s own league only, and only when a single game fits', async () => {
    gmMemory();
    const { Odds } = await import('../src/domain/odds/odds.js');
    const utc = Date.now() + 864e5;
    const start = new Date(utc).toISOString();
    const event = (home, away) => ({
        id: home + away,
        home,
        away,
        start,
        source: '1xBet',
        h2h: { home: 2, draw: 3, away: 4 },
    });
    const keep = events => GM_setValue('fbt_keptOdds', { soccer_epl: { at: Date.now(), events, dates: [] } });
    const row = { utc, homeNames: ['Trabzonspor'], awayNames: ['Red Star'], women: false };
    keep([event('FK Crvena Zvezda', 'Trabzonspor')]);
    assert.equal(Odds.findKept(row), null, 'competition not known');
    assert.equal(Odds.findKept({ ...row, compId: '12' }), null, 'another competition');
    const odds = Odds.findKept({ ...row, compId: '9' });
    assert.deepEqual([odds.h2h.home, odds.h2h.away], [4, 2], 'listed the other way round: prices follow the teams');
    assert.ok(Odds.findKept({ ...row, compId: '9', utc: utc + 90 * 60e3 }), 'another kick-off, the same day');
    assert.equal(Odds.findKept({ ...row, compId: '9', utc: utc + 3 * 864e5 }), null, 'another day');
    keep([event('FK Crvena Zvezda', 'Trabzonspor'), event('Trabzonspor', 'Rizespor')]);
    assert.equal(Odds.findKept({ ...row, compId: '9' }), null, 'two games fit: not guessed');
    keep([event('Red Star', 'Trabzonspor'), event('Trabzonspor', 'Rizespor')]);
    assert.ok(Odds.findKept({ ...row, compId: '9' }), 'both teams fit: that game');
    assert.ok(Odds.findKept({ ...row, compId: '12' }), 'both teams fit: any league');
});

test('odds on the head-to-head page: FBref and the odds site differ about the kick-off (Paykan v Sepahan, 13:45 or 14:00)', async () => {
    gmMemory();
    const { Odds } = await import('../src/domain/odds/odds.js');
    const utc = Date.now() + 864e5;
    const event = (id, minutes, home = 'Paykan FC', away = 'Sepahan FC') => {
        const start = new Date(utc + minutes * 60e3).toISOString();
        return { id, home, away, start, source: '1xBet', h2h: { home: 8.2, draw: 4.34, away: 1.32 } };
    };
    const keep = (...events) => GM_setValue('fbt_keptOdds', { op_915: { at: Date.now(), events, dates: [] } });
    const row = { utc, homeNames: ['Paykan'], awayNames: ['Sepahan'], women: false };
    const iran = { ...row, compId: '64' };
    keep(event('1', 15));
    assert.equal(Odds.findKept(iran).h2h.away, 1.32);
    assert.equal(Odds.findKept(row).h2h.away, 1.32, 'competition not known: teams and date are enough');
    keep(event('1', 240));
    assert.ok(Odds.findKept(iran), 'the same teams on the same day: the same game');
    keep(event('1', 3 * 24 * 60));
    assert.equal(Odds.findKept(iran), null, 'three days later: another game');
    keep(event('1', 15, 'Paykan FC', 'Persepolis'));
    assert.ok(Odds.findKept(iran), 'one team only, in its own league: enough');
    assert.equal(Odds.findKept(row), null, 'one team only, league not known: not taken');
});

// Every game on the four saved daily pages, with the odds site saying another kick-off, or FBref none.
test('the head-to-head page shows the same odds as the matches page, for every saved game', async () => {
    const pages = JSON.parse(readFileSync(new URL('./fixtures/readers-2.31.0.json', import.meta.url), 'utf8'));
    const { Odds } = await import('../src/domain/odds/odds.js');
    const { leagueForComp } = await import('../src/domain/odds/odds-leagues.js');
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-13T00:00:00Z') });
    let compared = 0;
    for (const minutes of [0, 15, 60, 240, null]) {
        for (const [file, { pageDate, rows }] of Object.entries(pages)) {
            if (!file.startsWith('daily-')) continue;
            const games = rows.filter(r => r && r.utc && leagueForComp(r.compId));
            const kept = {};
            games.forEach((r, i) => {
                const { key } = leagueForComp(r.compId);
                const start = new Date(r.utc + (minutes || 0) * 60e3).toISOString().replace('.000', '');
                const event = { id: String(i), home: r.homeNames[1], away: r.awayNames[1], start, source: '1xBet' };
                (kept[key] ??= { at: 1, dates: [pageDate], events: [] }).events.push({ ...event, h2h: { home: i + 2, draw: 3, away: 4 } });
            });
            gmMemory({ fbt_keptOdds: kept });
            games.forEach((r, i) => {
                const row = { ...r, women: !!r.record.women, date: pageDate, utc: minutes === null ? null : r.utc };
                const shown = Odds.matchFixture(pageDate, leagueForComp(r.compId).key, row);
                assert.deepEqual(Odds.findKept(row), shown, `${r.id}, ${minutes} minutes`);
                assert.equal(shown && shown.h2h.home, i + 2, `${r.id}, ${minutes} minutes: its own odds`);
                compared++;
            });
        }
    }
    mock.timers.reset();
    assert.ok(compared > 600, String(compared));
});

test('odds found by teams and date: any league, any kick-off, only when a single game fits', async () => {
    gmMemory();
    const { Odds } = await import('../src/domain/odds/odds.js');
    const { keptKickOff } = await import('../src/domain/odds/find-odds.js');
    const event = (home, away, start) => ({ id: home + start, home, away, start, source: '1xBet', h2h: { home: 2, draw: 3, away: 4 } });
    const keep = leagues =>
        GM_setValue(
            'fbt_keptOdds',
            Object.fromEntries(Object.entries(leagues).map(([key, events]) => [key, { at: 7, events, dates: [] }])),
        );
    const forest = {
        date: '2099-12-28',
        utc: null,
        homeNames: ['Sunderland'],
        awayNames: ['Nottingham', 'Nottingham Forest'],
        women: false,
    };
    const at15 = event('Sunderland', 'Nottingham Forest', '2099-12-28T15:00:00Z');
    keep({ soccer_epl: [at15, event('Sunderland', 'Everton', '2099-12-31T15:00:00Z')] });
    assert.ok(Odds.findKept(forest));
    assert.deepEqual(keptKickOff(forest), { utc: Date.parse(at15.start), at: 7 });
    assert.ok(Odds.findKept({ ...forest, utc: Date.parse('2099-12-28T20:00:00Z') }), 'whatever the kick-off');
    assert.equal(Odds.findKept({ ...forest, women: true }), null, 'not on a women’s page');
    assert.equal(Odds.findKept({ ...forest, date: '2099-12-30' }), null, 'another day');
    assert.equal(Odds.findKept({ ...forest, awayNames: ['Fulham'] }), null, 'one team is not enough');
    keep({ soccer_epl: [at15], soccer_fa_cup: [event('Sunderland', 'Nottingham Forest', '2099-12-28T19:00:00Z')] });
    assert.equal(Odds.findKept(forest), null, 'two games fit: not guessed');
    assert.ok(Odds.findKept({ ...forest, compId: '9' }), 'the competition decides');
});

test('a game the odds site doesn’t have never gets the odds of another game of its league', async () => {
    const pages = JSON.parse(readFileSync(new URL('./fixtures/readers-2.31.0.json', import.meta.url), 'utf8'));
    const { Odds } = await import('../src/domain/odds/odds.js');
    const { leagueForComp } = await import('../src/domain/odds/odds-leagues.js');
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-13T00:00:00Z') });
    let tried = 0;
    for (const [file, { pageDate, rows }] of Object.entries(pages)) {
        if (!file.startsWith('daily-')) continue;
        for (const missing of rows.filter(r => r && r.utc && leagueForComp(r.compId))) {
            const { key } = leagueForComp(missing.compId);
            const events = rows
                .filter(r => r && r !== missing && r.utc && r.compId === missing.compId)
                .map(r => ({
                    id: r.id,
                    home: r.homeNames[1],
                    away: r.awayNames[1],
                    start: new Date(r.utc).toISOString(),
                    source: '1xBet',
                    h2h: { home: 2, draw: 3, away: 4 },
                }));
            gmMemory({ fbt_keptOdds: { [key]: { at: 1, dates: [pageDate], events } } });
            assert.equal(Odds.matchFixture(pageDate, key, missing), null, missing.id);
            tried++;
        }
    }
    mock.timers.reset();
    assert.ok(tried > 100, String(tried));
});
