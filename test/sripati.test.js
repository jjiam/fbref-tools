// Sripati houses: midpoints and junctions from ASC and MC, planet placement and strength, the table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sripatiFrame, placeIn, signDegree, sripatiTable } from '../src/services/sripati.js';

const ASC = 120 + 13 + 7 / 60; // Leo 13°07′
const MC = 20 + 20 / 60; //       Aries 20°20′

test('self-check: house 1 runs Cancer 24°19′ to Leo 24°19′, house 10 starts at Aries 9°08′', () => {
    const f = sripatiFrame(ASC, MC);
    assert.equal(signDegree(f[0].start), 'Cancer 24°19′');
    assert.equal(signDegree(f[0].end), 'Leo 24°19′');
    assert.equal(signDegree(f[9].start), 'Aries 9°08′');
    assert.equal(signDegree(f[0].mid), 'Leo 13°07′');
    assert.equal(signDegree(f[9].mid), 'Aries 20°20′');
    // Every house ends where the next begins, and the twelve go once round the circle.
    f.forEach((h, i) => assert.equal(h.end, f[(i + 1) % 12].start));
});

test('placing a planet: strength rises to 100% at the midpoint; under 5% is sandhi; a house is open at its end', () => {
    const f = sripatiFrame(ASC, MC);
    assert.deepEqual(placeIn(f, ASC), { house: 1, strength: 1, sandhi: false });
    const nearStart = placeIn(f, f[0].start + 0.2);
    assert.equal(nearStart.house, 1);
    assert.equal(nearStart.sandhi, true);
    assert.equal(placeIn(f, f[0].end).house, 2, 'exactly on the closing junction belongs to the next house');
    assert.ok(Math.abs(placeIn(f, (f[6].mid + f[6].end) / 2).strength - 0.5) < 1e-9, 'halfway between midpoint and end = 50%');
});

test('Sripati Table of Significators: ruler of the midpoint sign, its house and strength', () => {
    const p = (name, lon, speed = 1) => ({ name, lon, speed, retro: speed < 0 });
    const chart = {
        asc: ASC,
        mc: MC,
        planets: [
            p('Sun', ASC),
            p('Moon', 114.5, 13),
            p('Mercury', 160),
            p('Venus', 250),
            p('Mars', MC),
            p('Jupiter', 345, -0.05),
            p('Saturn', 316, 0.03),
        ],
    };
    const { rows, frame } = sripatiTable(chart, { teamA: 'Dunfermline Athletic', teamB: 'Greenock Morton' });
    assert.equal(frame.length, 12);
    assert.deepEqual(
        rows.map(r => [r.house, r.designate, r.midpoint, r.planets.map(x => x.text).join('; ') || '—', r.ruler.text]),
        [
            [1, 'Dunfermline Athletic', 'Leo 13°07′', 'Sun (100%); Moon (1%, sandhi)', 'Sun, 1st (100%)'],
            [7, 'Greenock Morton', 'Aquarius 13°07′', 'Saturn (74%)', 'Saturn, 7th (74%)'],
            [2, 'Dunfermline Athletic resources', 'Virgo 5°31′', 'Mercury (60%)', 'Mercury, 2nd (60%)'],
            [8, 'Greenock Morton resources', 'Pisces 5°31′', 'Jupiter (15%)', 'Jupiterᴿ, 8th (15%)'],
            [10, 'Referee', 'Aries 20°20′', 'Mars (100%)', 'Mars, 10th (100%)'],
            [4, 'Pitch', 'Libra 20°20′', '—', 'Venus, 5th (36%)'],
        ],
    );
});
