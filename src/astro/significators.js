// Tables of Significators and Significator Aspects (pure functions), after the "Significator Tables
// and Significator Aspects" prompt, as used on the Astro board:
//   • houses 1, 7, 2, 8, 10, 4 (the 5th is left out); whole-sign houses
//   • traditional planets only; traditional rulers
//   • longitudinal aspects computed from the positions: conjunction, sextile, square, trine,
//     opposition, orb ≤ 5°, applying (A) / separating (S) from the planets' speeds
//   • aspects merged across charts (T, T60) by pair + type + (A)/(S); sorted Moon, Sun, Mercury …
import { ascending } from '../shared/index.js';
import { norm360 } from './zodiac.js';

export const TRADITIONAL = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const SIG_SORT = ['Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
export const HOUSE_ORDER = [1, 7, 2, 8, 10, 4];
// Aries → Mars, Taurus → Venus, … Pisces → Jupiter
export const RULER = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
const ASPECTS = [
    { type: 'Conjunction', angle: 0 },
    { type: 'Sextile', angle: 60 },
    { type: 'Square', angle: 90 },
    { type: 'Trine', angle: 120 },
    { type: 'Opposition', angle: 180 },
];
export const MAX_ORB = 5;

// Stationary: moving at under 5% of the planet's mean daily motion (never the Sun or Moon).
const MEAN_SPEED = { Mercury: 0.9856, Venus: 0.9856, Mars: 0.524, Jupiter: 0.0831, Saturn: 0.0335 };
export const isStationary = p => MEAN_SPEED[p.name] !== undefined && Math.abs(p.speed) < MEAN_SPEED[p.name] * 0.05;

export const ordinal = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

// 0.1833° → "0.11" (degrees and minutes joined by a period)
export function formatOrb(deg) {
    let d = Math.floor(deg);
    let m = Math.round((deg - d) * 60);
    if (m === 60) {
        d += 1;
        m = 0;
    }
    return `${d}.${String(m).padStart(2, '0')}`;
}

// The sign on a house: the sign its cusp falls in (cusps from the package's calculateHouses).
const houseSign = (chart, house) => Math.floor(norm360(chart.cusps[house]) / 30);

// designates: { teamA, teamB }. → rows [{ house, designate, planets: [names], ruler: { name, retro, station, house, text } }]
export function significatorTable(chart, { teamA = 'TeamA', teamB = 'TeamB' } = {}) {
    const DESIGNATE = { 1: teamA, 7: teamB, 2: `${teamA} resources`, 8: `${teamB} resources`, 10: 'Referee', 4: 'Pitch', 5: 'Book' };
    const byName = Object.fromEntries(chart.planets.map(p => [p.name, p]));
    return HOUSE_ORDER.map(house => {
        const name = RULER[houseSign(chart, house)];
        const p = byName[name];
        const retro = !!(p && p.retro),
            station = !!(p && isStationary(p));
        const mark = retro ? 'ᴿ' : station ? 'ˢ' : '';
        return {
            house,
            designate: DESIGNATE[house],
            planets: chart.planets.filter(q => TRADITIONAL.includes(q.name) && q.house === house).map(q => q.name),
            ruler: { name, retro, station, house: p ? p.house : null, text: p ? `${name}${mark}, ${ordinal(p.house)}` : name },
        };
    });
}

// Significators in Ruler-column order (each once).
export const significatorOrder = rows => [...new Set(rows.map(r => r.ruler.name))];

const separation = (a, b) => Math.abs(norm360(a - b + 180) - 180); // 0–180°

// Longitudinal aspects between traditional planets with orb ≤ 5°.
// → [{ a, b, type, orb, applying, text }] with a/b in the order Sun, Moon, Mercury … Saturn.
export function aspectsOf(chart) {
    const ps = TRADITIONAL.map(n => chart.planets.find(p => p.name === n)).filter(Boolean);
    const out = [];
    const dt = 0.001; // days
    for (let i = 0; i < ps.length; i++) {
        for (let j = i + 1; j < ps.length; j++) {
            const A = ps[i],
                B = ps[j];
            const sep = separation(A.lon, B.lon);
            const later = separation(A.lon + A.speed * dt, B.lon + B.speed * dt);
            for (const { type, angle } of ASPECTS) {
                const orb = Math.abs(sep - angle);
                if (orb > MAX_ORB) continue;
                const applying = Math.abs(later - angle) < orb;
                out.push({ a: A.name, b: B.name, type, orb, applying, text: `${A.name} ${type} ${B.name} (${applying ? 'A' : 'S'})` });
            }
        }
    }
    return out;
}

// Aspects that count for one chart, each given to a significator: the one of the two bodies that
// comes first in the Ruler column; if only one is a significator, that one; if neither, dropped.
export function significatorAspects(chart, rows) {
    const order = significatorOrder(rows);
    return aspectsOf(chart)
        .map(x => {
            const ia = order.indexOf(x.a),
                ib = order.indexOf(x.b);
            if (ia < 0 && ib < 0) return null;
            const sig = ia < 0 ? x.b : ib < 0 ? x.a : ia <= ib ? x.a : x.b;
            return { ...x, sig, key: `${[x.a, x.b].sort(ascending).join('|')}|${x.type}|${x.applying ? 'A' : 'S'}` };
        })
        .filter(Boolean);
}

// charts: [{ label, chart, rows }] in time order → { labels, rows: [{ sig, text, orbs: { label: "0.11" } }] }
export function mergeAspects(charts) {
    const table = [];
    for (const { label, chart, rows } of charts) {
        for (const x of significatorAspects(chart, rows)) {
            let row = table.find(r => r.key === x.key);
            if (!row) {
                row = { key: x.key, sig: x.sig, text: x.text, orbs: {} };
                table.push(row);
            }
            row.orbs[label] = formatOrb(x.orb);
        }
    }
    table.sort((p, q) => SIG_SORT.indexOf(p.sig) - SIG_SORT.indexOf(q.sig) || ascending(p.text, q.text));
    return { labels: charts.map(c => c.label), rows: table };
}
