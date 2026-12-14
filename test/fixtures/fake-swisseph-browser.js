// Stand-in for @swisseph/browser in tests: same interface, made-up positions that move at fixed speeds
// from 2026-12-15 19:45 UT (JD 2461390.322917). It records what the userscript asked for in window.__swe.
export const Planet = { Sun: 0, Moon: 1, Mercury: 2, Venus: 3, Mars: 4, Jupiter: 5, Saturn: 6 };
export const HouseSystem = { Placidus: 'P', WholeSign: 'W' };
export const CalculationFlag = { JPLEphemeris: 1, SwissEphemeris: 2, MoshierEphemeris: 4, Speed: 256 };
const JD0 = 2461390.322917;
const LON = [262.84, 31.5, 250.1, 300.7, 190.11, 110.9, 15.3];
const SPEED = [1, 13.2, 1, 1, 0.6, -0.05, 0.03];

export class SwissEphemeris {
    async init(wasmPath) {
        window.__swe = window.__swe || { calls: [], jd: [], houses: [] };
        window.__swe.wasmPath = wasmPath;
    }

    // The Swiss Ephemeris data files from jsDelivr; window.__sweNoFiles makes the download fail.
    async loadStandardEphemeris() {
        if (window.__sweNoFiles) throw new Error('Failed to fetch');
        window.__swe.files = true;
    }

    // Julian day of a Date taken as UTC.
    dateToJulianDay(date) {
        window.__swe.jd.push(date.toISOString());
        return date.getTime() / 864e5 + 2440587.5;
    }

    // Whole-sign houses: cusp n is the start of the n-th sign from the Ascendant's sign.
    calculateHouses(jd, lat, lon, hs) {
        window.__swe.houses.push([jd, lat, lon, hs]);
        const ascendant = (145.5 + (jd - JD0) * 360.9856) % 360;
        const first = Math.floor(ascendant / 30) * 30;
        const cusps = [0, ...Array.from({ length: 12 }, (_, i) => (first + i * 30) % 360)];
        return { cusps, ascendant, mc: 50.25, armc: 0, vertex: 0 };
    }

    calculatePosition(jd, body, flags) {
        window.__swe.calls.push(body);
        window.__swe.flags = flags;
        return {
            longitude: (LON[body] + SPEED[body] * (jd - JD0) + 360) % 360,
            latitude: body / 10,
            distance: 1,
            longitudeSpeed: SPEED[body],
            latitudeSpeed: 0,
            distanceSpeed: 0,
            flags,
        };
    }

    close() {}
}
