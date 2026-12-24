// Where & when: kick-off offsets, Wikidata / OpenStreetMap parsing, and the place look-up order.
// Wikidata and OpenStreetMap are replaced by stand-ins (coordinates here are test values).
import test, { mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { soon } from './helpers/tabs.js';

import { utcOffsetMinutes, formatOffset, utcClock } from '../src/infrastructure/dom/time.js';
import { parsePoint, parseTeam, parseVenues } from '../src/adapters/sources/wikidata.js';
import { resolvePlace } from '../src/astro/geo.js';
import { setManualPlace } from '../src/astro/place-store.js';
import { parsePlaces } from '../src/adapters/sources/nominatim.js';

// The pauses between requests pass on a stopped clock.
before(() => mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() }));
after(() => mock.timers.reset());

// Violentmonkey storage and requests, in memory. `routes`: [regex, body] answered in order of match.
function fakeGM(routes) {
    const store = new Map();
    const log = [];
    const times = []; // when each was asked for
    globalThis.GM_getValue = (k, d) => (store.has(k) ? structuredClone(store.get(k)) : d);
    globalThis.GM_setValue = (k, v) => store.set(k, structuredClone(v));
    globalThis.GM_xmlhttpRequest = o => {
        log.push(decodeURIComponent(o.url));
        times.push(Date.now());
        const hit = routes.find(([re]) => re.test(decodeURIComponent(o.url)));
        setTimeout(() => o.onload({ status: hit ? 200 : 404, responseText: JSON.stringify(hit ? hit[1] : {}) }), 1);
    };
    return { store, log, times };
}

// SPARQL answer for a team with grounds: [label, names, lon, lat, start, end]
const sparqlTeam = (teamQ, teamLabel, grounds) => ({
    results: {
        bindings: grounds.map(([label, names, lon, lat, start, end], i) => ({
            team: { value: `http://www.wikidata.org/entity/${teamQ}` },
            teamLabel: { value: teamLabel },
            ground: { value: `http://www.wikidata.org/entity/Q90000${i}` },
            groundLabel: { value: label },
            coord: { value: `Point(${lon} ${lat})` },
            names: { value: names },
            ...(start ? { start: { value: start + 'T00:00:00Z' } } : {}),
            ...(end ? { end: { value: end + 'T00:00:00Z' } } : {}),
        })),
    },
});
const EMPTY_SPARQL = { results: { bindings: [] } };

test('kick-off offsets from FBref (UTC moment + local time)', () => {
    assert.equal(utcOffsetMinutes(Date.parse('2025-12-12T19:00:00Z'), '20:00'), 60); // Emmen, winter
    assert.equal(utcOffsetMinutes(Date.parse('2025-08-22T18:00:00Z'), '20:00'), 120); // summer time
    assert.equal(utcOffsetMinutes(Date.parse('2026-12-13T23:30:00Z'), '00:30'), 60); // local is next day
    assert.equal(utcOffsetMinutes(Date.parse('2026-12-14T01:00:00Z'), '21:00'), -240); // local is previous day
    assert.equal(utcOffsetMinutes(Date.parse('2026-12-14T14:00:00Z'), '19:30'), 330); // India
    assert.equal(utcOffsetMinutes(null, '20:00'), null);
    assert.equal(formatOffset(60), 'UTC+1');
    assert.equal(formatOffset(-240), 'UTC−4');
    assert.equal(formatOffset(330), 'UTC+5:30');
    assert.equal(formatOffset(0), 'UTC±0');
    assert.equal(utcClock(Date.parse('2025-12-12T19:00:00Z')), '19:00 UTC');
});

test('Wikidata and OpenStreetMap answers are read correctly', () => {
    assert.deepEqual(parsePoint('Point(6.9047 52.7791)'), { lat: 52.7791, lon: 6.9047 });
    const team = parseTeam(
        sparqlTeam('Q1', 'FC Emmen', [['De Oude Meerdijk', 'De Oude Meerdijk|JENS Vesting', 6.9047, 52.7791, '1977-01-01', null]]),
    );
    assert.deepEqual(team, {
        qid: 'Q1',
        name: 'FC Emmen',
        grounds: [
            {
                qid: 'Q900000',
                label: 'De Oude Meerdijk',
                names: ['De Oude Meerdijk', 'JENS Vesting'],
                lat: 52.7791,
                lon: 6.9047,
                start: '1977-01-01',
                end: null,
            },
        ],
    });
    assert.equal(parseTeam(EMPTY_SPARQL), null);

    const ents = {
        entities: {
            Q5: {
                claims: {
                    P625: [{ mainsnak: { datavalue: { value: { latitude: 51.5, longitude: -0.1 } } } }],
                    P31: [{ mainsnak: { datavalue: { value: { id: 'Q483110' } } } }],
                },
                labels: { en: { value: 'Wembley Stadium' } },
                aliases: { en: [{ value: 'New Wembley' }] },
            },
            Q6: {
                claims: {
                    P625: [{ mainsnak: { datavalue: { value: { latitude: 51.6, longitude: -0.2 } } } }],
                    P31: [{ mainsnak: { datavalue: { value: { id: 'Q515' } } } }],
                },
                labels: { en: { value: 'Wembley' } },
                descriptions: { en: { value: 'town in London' } },
            },
        },
    };
    assert.deepEqual(
        parseVenues(ents, ['Q5', 'Q6']).map(v => v.qid),
        ['Q5'],
        'a town is not a venue',
    );

    const places = parsePlaces([
        { lat: '51.5', lon: '5.6', display_name: 'Helmond, Netherlands', category: 'boundary', type: 'administrative' },
        { lat: '51.47', lon: '5.66', display_name: 'Stadion De Braak, Helmond', category: 'leisure', type: 'stadium' },
    ]);
    assert.equal(places[0].stadium, true, 'stadiums first');
});

// Emmen and Helmond Sport have their ground in Wikidata; Wembley is there as a venue; Sportpark Noord only on OpenStreetMap.
const PLACES = [
    [
        /P8642 "01888db1"/,
        sparqlTeam('Q1', 'FC Emmen', [['De Oude Meerdijk', 'De Oude Meerdijk|JENS Vesting', 6.9047, 52.7791, '1977-01-01', null]]),
    ],
    [
        /P8642 "9eb5fbc7"/,
        sparqlTeam('Q2', 'Helmond Sport', [['Stadion De Braak', 'Stadion De Braak|Lavans Stadion', 5.6676, 51.4756, null, null]]),
    ],
    [/P8642 "aaaaaaaa"/, EMPTY_SPARQL],
    [/wbsearchentities.*search=Wembley Stadium/, { search: [{ id: 'Q5' }] }],
    [
        /wbgetentities.*ids=Q5/,
        {
            entities: {
                Q5: {
                    claims: {
                        P625: [{ mainsnak: { datavalue: { value: { latitude: 51.556, longitude: -0.2796 } } } }],
                        P31: [{ mainsnak: { datavalue: { value: { id: 'Q483110' } } } }],
                    },
                    labels: { en: { value: 'Wembley Stadium' } },
                },
            },
        },
    ],
    [/wbsearchentities/, { search: [] }],
    [
        /nominatim.*q=Sportpark Noord/,
        [{ lat: '52.1', lon: '5.1', display_name: 'Sportpark Noord, Somewhere', category: 'leisure', type: 'stadium' }],
    ],
    [/nominatim/, []],
];
const NOORD = { venue: 'Sportpark Noord', homeSquad: 'aaaaaaaa', date: '2020-05-01' };
const NOWHERE = { venue: 'Nowhere Park', homeSquad: 'aaaaaaaa', date: '2020-05-01' };

test('a venue that is the home team’s ground in Wikidata: sure, without searching for the venue', async () => {
    const { log } = fakeGM(PLACES);
    const emmen = await soon(resolvePlace({ venue: 'De Oude Meerdijk', homeSquad: '01888db1', date: '2025-12-12' }));
    assert.equal(emmen.level, 'high');
    assert.deepEqual([emmen.lat, emmen.lon], [52.7791, 6.9047]);
    assert.ok(!log.some(u => /search=De Oude Meerdijk/.test(u)));
});

test('a sponsor name not in Wikidata: the team’s home ground, likely', async () => {
    fakeGM(PLACES);
    const helmond = await soon(resolvePlace({ venue: 'SolarUnie Stadion', homeSquad: '9eb5fbc7', date: '2017-11-03' }));
    assert.equal(helmond.level, 'medium');
    assert.equal(helmond.label, 'Stadion De Braak');
    assert.match(helmond.note, /FBref calls it "SolarUnie Stadion"/);
});

test('a neutral venue is found by its own name, though the home team has another ground', async () => {
    fakeGM(PLACES);
    const final = await soon(resolvePlace({ venue: 'Wembley Stadium', homeSquad: '01888db1', date: '2020-05-01' }));
    assert.equal(final.level, 'high');
    assert.equal(final.label, 'Wembley Stadium');
});

test('neither team nor venue in Wikidata: OpenStreetMap, asked at most once a second', async () => {
    const { log, times } = fakeGM(PLACES);
    const osm = await soon(resolvePlace(NOORD));
    assert.equal(osm.level, 'medium');
    assert.equal(osm.source, 'osm');
    assert.match(osm.note, /© OpenStreetMap contributors/);
    assert.equal((await soon(resolvePlace(NOWHERE))).level, 'none', 'not there either');
    const osmTimes = times.filter((_, i) => /nominatim/.test(log[i]));
    assert.ok(osmTimes.length > 1);
    osmTimes.slice(1).forEach((t, i) => assert.ok(t - osmTimes[i] >= 1000, 'OpenStreetMap allows one request a second'));
});

test('a place found before is not looked up again', async () => {
    const { log } = fakeGM(PLACES);
    const games = date => [
        { venue: 'De Oude Meerdijk', homeSquad: '01888db1', date },
        { venue: 'SolarUnie Stadion', homeSquad: '9eb5fbc7', date },
    ];
    for (const game of games('2017-11-03')) await soon(resolvePlace(game));
    const asked = log.length;
    assert.ok(asked > 0);
    for (const game of games('2024-08-23')) await soon(resolvePlace(game));
    assert.equal(log.length, asked);
});

test('your fix wins, for every match at that venue', async () => {
    fakeGM(PLACES);
    assert.equal((await soon(resolvePlace(NOWHERE))).level, 'none');
    setManualPlace('Nowhere Park', { lat: 1.5, lon: 2.5, label: 'Nowhere Park' });
    const fixed = await soon(resolvePlace({ venue: 'Nowhere Park', homeSquad: 'bbbbbbbb', date: '2021-01-01' }));
    assert.deepEqual([fixed.level, fixed.source, fixed.lat], ['high', 'manual', 1.5]);
});

test('a failed look-up is not remembered as "not found"', async () => {
    const { store } = fakeGM([]);
    globalThis.GM_xmlhttpRequest = o => setTimeout(() => o.onerror(), 1);
    const geo = await import('../src/astro/geo.js?fail');
    const r = await soon(geo.resolvePlace({ venue: 'Somewhere Arena', homeSquad: 'cccccccc', date: '2020-01-01' }));
    assert.equal(r.level, 'none');
    assert.match(r.note, /Look-up failed/);
    assert.equal(Object.keys(store.get('fbt_venues') || {}).length, 0);
});

test('coordinates typed or pasted when fixing a place', async () => {
    const { parseCoordinates } = await import('../src/astro/geo.js');
    assert.deepEqual(parseCoordinates('52.7783, 6.9051'), { lat: 52.7783, lon: 6.9051 });
    assert.deepEqual(parseCoordinates('https://www.openstreetmap.org/?mlat=51.4756&mlon=5.6676#map=17'), { lat: 51.4756, lon: 5.6676 });
    assert.deepEqual(parseCoordinates('https://www.google.com/maps/@51.4756,5.6676,17z'), { lat: 51.4756, lon: 5.6676 });
    for (const text of ['52.7783 6.9051', '52.7783,6.9051', ' 52.7783 ,  6.9051 ', '52.7783\t6.9051', '52.7783\n6.9051'])
        assert.deepEqual(parseCoordinates(text), { lat: 52.7783, lon: 6.9051 }, JSON.stringify(text));
    for (const text of ['hello', '', '52.7783', '95.1, 6.9']) assert.equal(parseCoordinates(text), null, text);
});
