// Match history as data (domain/past-meetings) and the Day Numbers analysis (domain/day-numbers): no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { meeting } from '../src/domain/past-meetings/meeting.js';
import {
    exactNumbers,
    familyNumbers,
    powerNumbers,
    powerDate,
    dayNumber,
    readDay,
    teamRecord,
    verdict,
    analyze,
    lastMeetings,
    spatial,
} from '../src/domain/day-numbers/analysis.js';
import { formScore } from '../src/domain/form/form-score.js';
import { goalAverages } from '../src/domain/meetings-summary/average.js';

const list = [
    ['2019-12-17', 'A', 'B', '2–1'],
    ['2020-03-08', 'B', 'A', '0–0'],
    ['2018-12-26', 'B', 'A', '3–1'],
    ['2021-05-17', 'A', 'B', '1–0'],
    ['2022-12-05', 'A', 'B', '4–4'],
].map(([dateStr, home, away, score]) => meeting({ dateStr, home, away, score }));
const dates = ms => ms.map(m => m.dateStr);

test('a meeting is plain data: date, teams, goals, winner; nothing about DD, no page elements', () => {
    assert.deepEqual(meeting({ dateStr: '2019-12-05', home: 'A', away: 'B', score: '2–1', venue: 'Town Ground' }), {
        dateStr: '2019-12-05',
        day: 5,
        month: 11,
        time: new Date(2019, 11, 5).getTime(),
        home: 'A',
        away: 'B',
        score: '2–1',
        goals: [2, 1],
        winner: 'A',
        venue: 'Town Ground',
        comp: '',
        source: 'fbref',
    });
    assert.equal(meeting({ dateStr: '2019-12-05', home: 'A', away: 'B', score: '0-3' }).winner, 'B');
    assert.equal(meeting({ dateStr: '2019-12-05', home: 'A', away: 'B', score: 'n–a' }).goals, null);
    assert.equal(meeting({ dateStr: '', home: 'A', away: 'B', score: '1–0' }), null, 'no day in the date');
});

test('exact numbers: that day of the month, any month', () => {
    assert.deepEqual(dates(exactNumbers(list, 17)), ['2019-12-17', '2021-05-17']);
    assert.deepEqual(exactNumbers(list, 1), []);
});

test('family numbers: days with the same reduced digit sum', () => {
    assert.deepEqual(dayNumber(17), { dd: 17, sum: 8, root: 8, family: [8, 17, 26] });
    assert.deepEqual(dayNumber(29), { dd: 29, sum: 11, root: 2, family: [2, 11, 20, 29] });
    assert.deepEqual(dates(familyNumbers(list, 17)), ['2019-12-17', '2020-03-08', '2018-12-26', '2021-05-17']);
    assert.deepEqual(dates(familyNumbers(list, 14)), ['2022-12-05']);
});

test('power numbers: that day of this month, any year; saved only when there are some', () => {
    assert.deepEqual(dates(powerNumbers(list, 17, 11)), ['2019-12-17']);
    assert.deepEqual(powerDate(list, 17, 11).record, { count: 1, dates: ['2019-12-17'] });
    assert.equal(powerDate(list, 17, 11).label, '12-17');
    assert.equal(powerDate(list, 8, 11).record, null);
});

test('what may be typed: a day 1–31', () => {
    assert.deepEqual(readDay('7'), { dd: 7 });
    assert.deepEqual(readDay('07'), { dd: 7 });
    assert.deepEqual(
        ['', 'x', '1.5', '123'].map(x => readDay(x).error),
        Array(4).fill('not a number'),
    );
    assert.deepEqual(
        ['0', '32'].map(x => readDay(x).error),
        Array(2).fill('out of range'),
    );
});

test('verdict: an edge or a struggle needs more than 10 points between win and loss rate', () => {
    const rec = (w, d, l) => ({ count: w + d + l, wins: Array(w), draws: Array(d), losses: Array(l) });
    assert.deepEqual(verdict(rec(3, 0, 1)), { kind: 'edge', rate: 75 });
    assert.deepEqual(verdict(rec(1, 0, 3)), { kind: 'struggles', rate: 75 });
    assert.equal(verdict(rec(3, 5, 2)).kind, 'mixed', 'exactly 10 points apart');
    assert.equal(verdict(rec(0, 2, 0)).kind, 'mixed');
    assert.equal(verdict(rec(0, 0, 0)), null);
});

test('analysis: oldest first, both teams’ records, the first team’s verdict', () => {
    const r = analyze(list, ['A', 'B'], 17, 'family');
    assert.deepEqual(dates(r.meetings), ['2018-12-26', '2019-12-17', '2020-03-08', '2021-05-17']);
    assert.deepEqual([r.records[0].wins.length, r.records[0].draws.length, r.records[0].losses.length], [2, 1, 1]);
    assert.deepEqual(r.records[1].wins, [{ date: '2018-12-26', opp: 'A', score: '3–1' }]);
    assert.deepEqual(r.verdict, { kind: 'edge', rate: 50 });
    assert.equal(teamRecord(list, 'C').count, 0);
});

test('goal averages leave out meetings without a plain score', () => {
    const odd = meeting({ dateStr: '2017-01-01', home: 'A', away: 'B', score: '(4) 1–1 (3)' });
    assert.deepEqual(goalAverages([list[0], odd]), {
        games: 1,
        teams: [
            { name: 'A', goals: 2, avg: 2 },
            { name: 'B', goals: 1, avg: 1 },
        ],
    });
});

test('history knows nothing about the features that use it', () => {
    const src = f => readFileSync(new URL(`../src/domain/past-meetings/${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const f of ['meeting.js', 'match-history.js', 'history-merge.js', 'worldfootball-store.js'])
        assert.doesNotMatch(src(f), /digit|ddSum|ddRoot|power|dateCell|querySelector|advice/i, f);
});

test('a meeting has goals only when the score is two numbers', async () => {
    const { meeting: read } = await import('../src/domain/past-meetings/meeting.js');
    const goals = score => read({ dateStr: '2020-01-13', home: 'A', away: 'B', score }).goals;
    assert.deepEqual(['2–1', '0-0', '10—2'].map(goals), [[2, 1], [0, 0], [10, 2]]); // prettier-ignore
    assert.deepEqual(['', '2', '2–', '–1', 'Awarded', null].map(goals), [null, null, null, null, null, null]);
});

test('Spatial: the wins of each team and the draws, as counts and weighted, whatever the order they come in', () => {
    // Newest first: 2022 draw, 2021 A, 2020 draw, 2019 A, 2018 B → 0.28, 0.24, 0.20, 0.16, 0.12.
    const all = { count: 5, wins: [2, 1], draws: 2, weighted: { wins: [40, 12], draws: 48 } };
    assert.deepEqual(spatial(list, ['A', 'B']), all);
    assert.deepEqual(spatial([...list].reverse(), ['A', 'B']), all);
    assert.deepEqual(spatial(list.slice(2, 3), ['A', 'B']), { count: 1, wins: [0, 1], draws: 0, weighted: { wins: [0, 100], draws: 0 } });
    // Two: the newer counts 7, the older 3.
    assert.deepEqual(spatial(list.slice(2, 4), ['A', 'B']).weighted, { wins: [70, 30], draws: 0 });
    assert.deepEqual(spatial([], ['A', 'B']), { count: 0, wins: [0, 0], draws: 0, weighted: null });
});

test('Spatial: weighted for five as the Form score weights them', () => {
    const results = { A: 'W', B: 'L', Draw: 'D' };
    const oldestFirst = [...list].sort((a, b) => a.time - b.time);
    const { wins, draws } = spatial(list, ['A', 'B']).weighted;
    assert.equal(formScore(oldestFirst.map(m => results[m.winner])), (wins[0] + draws / 2) / 100);
});

test('Spatial any: the last 5 meetings, newest first; all of them when there are fewer', () => {
    const more = [...list, meeting({ dateStr: '1999-01-01', home: 'A', away: 'B', score: '1–0' })];
    assert.deepEqual(dates(lastMeetings(more)), ['2022-12-05', '2021-05-17', '2020-03-08', '2019-12-17', '2018-12-26']);
    assert.equal(lastMeetings(list.slice(0, 2)).length, 2);
});
