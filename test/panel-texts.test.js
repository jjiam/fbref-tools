// What the panels say and decide, without a page: DD, the worldfootball line, the watchlist, credits, Astro's coordinates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { meeting } from '../src/domain/past-meetings/meeting.js';
import { analyze } from '../src/domain/day-numbers/analysis.js';
import { adviceText, badgeText, errorText, powerText, sourceText, sumText } from '../src/domain/day-numbers/texts.js';
import { detailsHTML, resultsHTML, shellHTML } from '../src/domain/day-numbers/draw.js';
import { checkText } from '../src/domain/past-meetings/worldfootball-ui/line.js';
import { resultText, sortMatches } from '../src/domain/watchlist/saved-matches.js';
import { creditsText } from '../src/domain/odds/odds-ui/settings-section.js';
import { readCoordinates } from '../src/astro/geo.js';

const met = (dateStr, home, score, away, more = {}) => ({ ...meeting({ dateStr, home, away, score, venue: '' }), ...more });

test('DD: how a day number is written', () => {
    assert.equal(sumText({ dd: 28, sum: 10, root: 1 }), '2+8 = 10 → 1');
    assert.equal(sumText({ dd: 5, sum: 5, root: 5 }), '5 = 5');
    assert.equal(badgeText({ sum: 11, root: 2 }), '[DD:11→2]');
    assert.equal(badgeText({ sum: 5, root: 5 }), '[DD:5]');
    assert.match(errorText('not a number'), /enter a day number/);
    assert.match(errorText('out of range'), /between 1 and 31/);
});

test('DD: the advice names the first team, its rate, and the days looked at', () => {
    const say = (kind, rate, mode) => adviceText({ mode, day: { dd: 17 }, verdict: { kind, rate } }, 'Roma');
    assert.equal(say('edge', 66.666, 'exact'), 'Roma has a strong historical edge on exact day 17 (66.7% win rate).');
    assert.equal(say('struggles', 50, 'family'), 'Roma historically struggles on days with this reduced DD sum (50.0% loss rate).');
    assert.equal(say('mixed', null, 'exact'), 'Roma has mixed results on exact day 17.');
    assert.equal(adviceText({ mode: 'exact', day: { dd: 17 }, verdict: null }, 'Roma'), '');
});

test('DD: where the meetings come from, and the power dates found', () => {
    assert.equal(sourceText({ fbref: [1, 2], meetings: [1, 2] }), '');
    assert.equal(sourceText({ fbref: [1, 2], meetings: [1, 2, 3] }), ' (2 FBref + 1 worldfootball)');
    assert.match(powerText({ label: '12-17', hits: [] }, 17), /^No matches on 12-17/);
    const hits = [met('2019-12-17', 'Roma', '2–1', 'Lazio')];
    assert.equal(
        powerText({ label: '12-17', hits }, 17),
        'Power date 12-17:\n2019-12-17  Roma 2–1 Lazio\nSaved: matching watchlist entries get ⚡.',
    );
});

test('DD: the results show both teams and every meeting; names from other sites cannot add markup', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const teams = ['Roma', evil];
    const list = [
        met('2019-12-17', 'Roma', '2–1', evil),
        met('1990-03-17', evil, '0–0', 'Roma', { source: 'wf', comp: '"Cup"<b>' }),
        met('2020-01-05', 'Roma', '1–0', evil),
    ];
    const options = { input: '17<b>', teams, colors: ['#111', '#222'] };
    const result = analyze(list, teams, 17, 'exact');
    const html =
        resultsHTML(result, options) + detailsHTML('B', evil, result.records[1]) + shellHTML({ teams, fbref: list, meetings: list });
    assert.match(html, /2 total matches/);
    assert.ok(html.indexOf('1990-03-17') < html.indexOf('2019-12-17'), 'oldest first');
    assert.match(html, /<span class="fd-src">WF<\/span>/, 'an older meeting without a venue is marked');
    assert.doesNotMatch(html, /<img|<b>/);
    assert.match(resultsHTML(analyze(list, teams, 9, 'exact'), options), /No records found/);
});

test('worldfootball: how the saved list was checked', () => {
    const overlap = { checked: 10, found: 9, disagree: 1 };
    assert.equal(checkText({ byHand: true, reason: 'Only 1 of 9.', overlap }), 'Accepted by you. Only 1 of 9.');
    assert.equal(
        checkText({ byHand: false, overlap }),
        "Checked: 9 of FBref's 10 meetings in the same period match worldfootball; 1 differ (FBref's kept).",
    );
    assert.doesNotMatch(checkText({ byHand: false, overlap: { ...overlap, disagree: 0 } }), /differ/);
    assert.match(checkText({ byHand: false, overlap: { checked: 0 } }), /matched by team names/);
});

test('watchlist: the order, and what is known of a result', () => {
    const m = (date, time, comp, home) => ({ date, time, comp, home });
    const sorted = [
        m('2026-12-13', '15:00', 'A', 'Y'),
        m('2026-12-13', '15:00', 'A', 'X'),
        m('2026-12-13', '12:00', 'B', 'Z'),
        m('2026-12-12', '20:00', 'C', 'W'),
        {},
    ];
    assert.deepEqual(
        sortMatches(sorted).map(x => x.home),
        [undefined, 'W', 'Z', 'X', 'Y'],
    );
    const today = '2026-12-13';
    assert.equal(resultText({ score: '2–1', notes: 'Extra time' }, today), 'Score: 2–1 · Extra time');
    assert.equal(resultText({ notes: 'Postponed', date: '2026-12-01' }, today), 'Postponed');
    assert.match(resultText({ date: '2026-12-12' }, today), /^No result recorded/);
    assert.equal(resultText({ date: today }, today), null);
});

test('⚙️: the credits line', () => {
    assert.equal(creditsText('OddsPapi', null, 'shown after Save.'), 'OddsPapi · shown after Save.');
    assert.match(creditsText('OddsPapi', { remaining: 248, used: 2, at: 0 }, ''), /^OddsPapi · Credits left: 248 \(used 2\) · \S/);
});

test('Astro: coordinates as typed', () => {
    assert.deepEqual(readCoordinates('53,5', ' -1.25 '), { lat: 53.5, lon: -1.25 });
    assert.deepEqual(readCoordinates('0', '0'), { lat: 0, lon: 0 });
    for (const [lat, lon] of [
        ['', '1'],
        ['1', ' '],
        ['x', '1'],
        ['91', '0'],
        ['0', '-181'],
        ['Infinity', '0'],
    ])
        assert.equal(readCoordinates(lat, lon), null, `${lat} / ${lon}`);
});
