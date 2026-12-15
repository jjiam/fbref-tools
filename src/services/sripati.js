// Sripati houses and the Sripati Table of Significators (pure functions).
// Houses are rebuilt from the Ascendant and MC only (no house cusps from the ephemeris):
//   bhava madhya (house midpoint): M10 = MC, M1 = ASC, M4 = MC + 180, M7 = ASC + 180, the quadrants split in thirds;
//   bhava sandhi (house junction): halfway between neighbouring midpoints.
//   House n runs from S(n−1) (arambha sandhi, opening junction) up to S(n) (virama sandhi, closing junction).
import { norm360, SIGNS } from '../core/zodiac.js';
import { RULER, HOUSE_ORDER, TRADITIONAL, isStationary, ordinal } from './significators.js';

const SANDHI = 0.05; // under 5% strength a planet is at the junction and gives no effect

const dist = (from, to) => norm360(to - from); // forward distance in degrees, 0–360

// Bhava madhya (house midpoints) M[1..12] from the Ascendant and MC.
export function madhyas(asc, mc) {
    const M = [];
    M[10] = norm360(mc);
    M[1] = norm360(asc);
    M[4] = norm360(mc + 180);
    M[7] = norm360(asc + 180);
    const Q = dist(M[10], M[1]);
    M[11] = norm360(M[10] + Q / 3);
    M[12] = norm360(M[10] + (2 * Q) / 3);
    const R = dist(M[1], M[4]);
    M[2] = norm360(M[1] + R / 3);
    M[3] = norm360(M[1] + (2 * R) / 3);
    M[5] = norm360(M[11] + 180);
    M[6] = norm360(M[12] + 180);
    M[8] = norm360(M[2] + 180);
    M[9] = norm360(M[3] + 180);
    return M;
}

// Bhava sandhi S[1..12]: S(n) is the junction between house n and house n+1.
export function sandhis(M) {
    const S = [];
    for (let n = 1; n <= 12; n++) S[n] = norm360(M[n] + dist(M[n], M[(n % 12) + 1]) / 2);
    return S;
}

const prev = n => ((n + 10) % 12) + 1; // house before n (1 → 12)

// The 12 houses: { house, start (arambha), mid (madhya), end (virama) }.
export function sripatiFrame(asc, mc) {
    const M = madhyas(asc, mc);
    const S = sandhis(M);
    return Array.from({ length: 12 }, (_, i) => ({ house: i + 1, start: S[prev(i + 1)], mid: M[i + 1], end: S[i + 1] }));
}

// Where a longitude falls: { house, strength (0–1), sandhi }. A house is open at its end.
export function placeIn(frame, lon) {
    for (const h of frame) {
        const span = dist(h.start, h.end);
        const along = dist(h.start, lon);
        if (along >= span) continue;
        const toMid = dist(h.start, h.mid);
        const strength = along < toMid ? along / toMid : dist(lon, h.end) / dist(h.mid, h.end);
        return { house: h.house, strength, sandhi: strength < SANDHI };
    }
    return null;
}

// "Cancer 24°19′" (sign first, as in the Sripati tables), rounded to the minute.
export function signDegree(lon) {
    let i = Math.floor(norm360(lon) / 30);
    let d = Math.floor(norm360(lon) - i * 30);
    let m = Math.round((norm360(lon) - i * 30 - d) * 60);
    if (m === 60) {
        m = 0;
        d += 1;
    }
    if (d === 30) {
        d = 0;
        i = (i + 1) % 12;
    }
    return `${SIGNS[i]} ${d}°${String(m).padStart(2, '0')}′`;
}

const pct = s => `${Math.round(s * 100)}%`;

// Sripati Table of Significators for a chart ({ asc, mc, planets }).
// → { frame, rows: [{ house, designate, midpoint, planets: [{ name, text }], ruler: { name, retro, station, house, strength, text } }] }
export function sripatiTable(chart, { teamA = 'TeamA', teamB = 'TeamB' } = {}) {
    const DESIGNATE = { 1: teamA, 7: teamB, 2: `${teamA} resources`, 8: `${teamB} resources`, 10: 'Referee', 4: 'Pitch' };
    const frame = sripatiFrame(chart.asc, chart.mc);
    const placed = chart.planets
        .filter(p => TRADITIONAL.includes(p.name))
        .map(p => ({ p, at: placeIn(frame, p.lon) }))
        .filter(x => x.at);
    const byName = Object.fromEntries(placed.map(x => [x.p.name, x]));
    const rows = HOUSE_ORDER.map(house => {
        const mid = frame[house - 1].mid;
        const name = RULER[Math.floor(mid / 30)]; // lord of the sign the midpoint falls in
        const r = byName[name];
        const retro = !!(r && r.p.retro);
        const station = !!(r && isStationary(r.p));
        const mark = retro ? 'ᴿ' : station ? 'ˢ' : '';
        return {
            house,
            designate: DESIGNATE[house],
            midpoint: signDegree(mid),
            planets: placed
                .filter(x => x.at.house === house)
                .map(x => ({ name: x.p.name, text: `${x.p.name} (${pct(x.at.strength)}${x.at.sandhi ? ', sandhi' : ''})` })),
            ruler: {
                name,
                retro,
                station,
                house: r ? r.at.house : null,
                strength: r ? r.at.strength : null,
                text: r ? `${name}${mark}, ${ordinal(r.at.house)} (${pct(r.at.strength)})` : name,
            },
        };
    });
    return { frame, rows };
}
