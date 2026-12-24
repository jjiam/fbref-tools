// Tables of Significators and Significator Aspects (houses 1, 7, 2, 8, 10, 4; T and T60).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    significatorTable,
    significatorOrder,
    aspectsOf,
    mergeAspects,
    formatOrb,
    ordinal,
    isStationary,
} from '../src/astro/significators.js';
import { houseFromCusps } from '../src/astro/zodiac.js';

// A chart like the ephemeris service returns: whole-sign cusps (as calculateHouses gives them) from the Ascendant.
const wholeSignCusps = asc => [0, ...Array.from({ length: 12 }, (_, i) => (Math.floor(asc / 30) * 30 + i * 30) % 360)];
const chart = (asc, list) => {
    const cusps = wholeSignCusps(asc);
    return {
        asc,
        mc: 0,
        cusps,
        planets: list.map(([name, lon, speed]) => ({ name, lon, speed, retro: speed < 0, house: houseFromCusps(lon, cusps) })),
    };
};
const at = h =>
    [
        ['Sun', 262.84 + h / 24],
        ['Moon', 31.5 + (13.2 * h) / 24],
        ['Mercury', 250.1 + h / 24],
        ['Venus', 300.7 + h / 24],
        ['Mars', 190.11 + (0.6 * h) / 24],
        ['Jupiter', 110.9 - (0.05 * h) / 24],
        ['Saturn', 15.3 + (0.03 * h) / 24],
    ].map(([n, l], i) => [n, l, [1, 13.2, 1, 1, 0.6, -0.05, 0.03][i]]);
const T = chart(145.5, at(0)); // Ascendant Leo
const T60 = chart(145.5 + 15.04, at(1)); // an hour later: Ascendant Virgo
const names = { teamA: 'Hull City', teamB: 'Tottenham Hotspur' };

test('formatting', () => {
    assert.equal(formatOrb(0.1833), '0.11');
    assert.equal(formatOrb(2.9999), '3.00');
    assert.equal(formatOrb(0.8), '0.48');
    assert.deepEqual([1, 2, 3, 4, 5, 11, 12, 13, 21].map(ordinal), ['1st', '2nd', '3rd', '4th', '5th', '11th', '12th', '13th', '21st']);
    assert.equal(isStationary({ name: 'Saturn', speed: 0.001 }), true);
    assert.equal(isStationary({ name: 'Moon', speed: 0 }), false);
});

test('Table of Significators — T: houses 1, 7, 2, 8, 10, 4 with ruler and its house', () => {
    const rows = significatorTable(T, names);
    assert.deepEqual(
        rows.map(r => [r.house, r.designate, r.planets.join('; ') || '—', r.ruler.text]),
        [
            [1, 'Hull City', '—', 'Sun, 5th'],
            [7, 'Tottenham Hotspur', 'Venus', 'Saturn, 9th'],
            [2, 'Hull City resources', '—', 'Mercury, 5th'],
            [8, 'Tottenham Hotspur resources', '—', 'Jupiterᴿ, 12th'],
            [10, 'Referee', 'Moon', 'Venus, 7th'],
            [4, 'Pitch', '—', 'Mars, 3rd'],
        ],
    );
    assert.deepEqual(significatorOrder(rows), ['Sun', 'Saturn', 'Mercury', 'Jupiter', 'Venus', 'Mars']);
});

test('Table of Significators — T60: the Ascendant moved into Virgo', () => {
    const rows = significatorTable(T60, names);
    assert.deepEqual(
        rows.map(r => [r.house, r.planets.join('; ') || '—', r.ruler.text]),
        [
            [1, '—', 'Mercury, 4th'],
            [7, '—', 'Jupiterᴿ, 11th'],
            [2, 'Mars', 'Venus, 6th'],
            [8, 'Saturn', 'Mars, 2nd'],
            [10, '—', 'Mercury, 4th'],
            [4, 'Sun; Mercury', 'Jupiterᴿ, 11th'],
        ],
    );
});

test('each sign has its ruler', () => {
    const rulerOf = sign => significatorTable(chart(sign * 30 + 15, []), names)[0].ruler.name;
    assert.deepEqual(
        Array.from({ length: 12 }, (_, sign) => rulerOf(sign)),
        // Aries to Pisces
        ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'],
    );
});

// All seven within 5° of each other, so every pair is a conjunction; the rulers of the houses in this order.
const sevenTogether = rulers => {
    const near = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((n, i) => [n, 100 + i / 2, 0]);
    const merged = mergeAspects([{ label: 'T', chart: chart(0, near), rows: rulers.map(name => ({ ruler: { name } })) }]);
    return merged.rows.map(r => `${r.sig}: ${r.text.replace(' Conjunction ', '–').replace(/ \(.\)$/, '')}`);
};

test('the ruler of a house is marked when it is retrograde or stationary', () => {
    const ruler = speed => significatorTable(chart(0, [['Mars', 40, speed]]), names)[0].ruler.text;
    assert.deepEqual([0.5, -0.5, 0.01, -0.01].map(ruler), ['Mars, 2nd', 'Marsᴿ, 2nd', 'Marsˢ, 2nd', 'Marsᴿ, 2nd']);
});

test('an aspect belongs to the body that rules first; Moon, Sun, Mercury … Saturn, then by name', () => {
    assert.deepEqual(sevenTogether(['Saturn', 'Mars', 'Moon']), [
        'Moon: Moon–Jupiter',
        'Moon: Moon–Mercury',
        'Moon: Moon–Venus',
        'Moon: Sun–Moon',
        'Mars: Mars–Jupiter',
        'Mars: Mercury–Mars',
        'Mars: Moon–Mars',
        'Mars: Sun–Mars',
        'Mars: Venus–Mars',
        'Saturn: Jupiter–Saturn',
        'Saturn: Mars–Saturn',
        'Saturn: Mercury–Saturn',
        'Saturn: Moon–Saturn',
        'Saturn: Sun–Saturn',
        'Saturn: Venus–Saturn',
    ]);
    const bodies = rulers => [...new Set(sevenTogether(rulers).map(r => r.split(':')[0]))];
    assert.deepEqual(bodies(['Venus', 'Jupiter', 'Mercury', 'Sun']), ['Sun', 'Mercury', 'Venus', 'Jupiter']);
});

test('applying or separating follows the movement of both bodies', () => {
    const status = (mars, jupiter) => aspectsOf(chart(0, [['Mars', 10, mars], ['Jupiter', 12, jupiter]])).map(x => x.text.slice(-2, -1)); // prettier-ignore
    assert.deepEqual(status(0.5, 0), ['A']);
    assert.deepEqual(status(-0.5, 0), ['S']);
    assert.deepEqual(status(0, -0.1), ['A']);
    assert.deepEqual(status(0, 0.1), ['S']);
});

test('aspects: within 5°, applying or separating from the speeds', () => {
    assert.deepEqual(
        aspectsOf(T).map(x => [x.text, formatOrb(x.orb)]),
        [
            ['Moon Square Venus (S)', '0.48'],
            ['Mercury Sextile Mars (A)', '0.01'],
        ],
    );
});

test('Significator Aspects — Longitudinal (T, T60): merged, status change gives two rows, sorted', () => {
    const merged = mergeAspects([
        { label: 'T', chart: T, rows: significatorTable(T, names) },
        { label: 'T60', chart: T60, rows: significatorTable(T60, names) },
    ]);
    assert.deepEqual(merged.labels, ['T', 'T60']);
    const rows = merged.rows.map(r => [r.sig, r.text, r.orbs.T || '—', r.orbs.T60 || '—']);
    assert.deepEqual(rows.slice(0, 2), [
        ['Mercury', 'Mercury Sextile Mars (A)', '0.01', '—'],
        ['Mercury', 'Mercury Sextile Mars (S)', '—', '0.00'],
    ]);
    assert.deepEqual(rows[2].slice(0, 3), ['Venus', 'Moon Square Venus (S)', '0.48'], 'Moon is no significator, so it goes to Venus');
    assert.match(rows[2][3], /^1\.1[89]$/);
    assert.equal(rows.length, 3);
});

test('an aspect between two non-significators is left out', async () => {
    const { significatorAspects } = await import('../src/astro/significators.js');
    // Only the Sun rules a used house here (all houses' rulers forced): Moon–Venus has no significator.
    const rows = [{ ruler: { name: 'Sun' } }];
    assert.deepEqual(
        significatorAspects(T, rows).map(x => x.text),
        [],
    );
});
