// Swiss Ephemeris in the browser (@swisseph/browser, WebAssembly), loaded from jsDelivr when first
// needed — it is not bundled into the userscript. It then loads the Swiss Ephemeris data files
// (loadStandardEphemeris, ~2 MB from jsDelivr, JPL-based) and calculates with them; if they can't be
// loaded, the package's built-in Moshier ephemeris is used. Each chart says which one was used.
// Licence: @swisseph/browser is AGPL-3.0; the Swiss Ephemeris is dual-licensed by Astrodienst.
import { signOf, houseFromCusps } from '../core/zodiac.js';

export const SWE_VERSION = '1.6.0';
const SWE_BASE = `https://cdn.jsdelivr.net/npm/@swisseph/browser@${SWE_VERSION}/dist/`;

// The planets used, by their names in the package's Planet enum.
const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];

let loading = null;

// Loads the library once per page. `importer` is replaceable for tests.
function loadEphemeris(importer = url => import(/* webpackIgnore: true */ url)) {
    if (!loading) {
        loading = (async () => {
            const mod = await importer(SWE_BASE + 'swisseph-browser.js');
            const Swe = mod.SwissEphemeris || (mod.default && mod.default.SwissEphemeris);
            if (!Swe) throw new Error('SwissEphemeris not found in the module');
            const swe = new Swe();
            await swe.init(SWE_BASE + 'swisseph.wasm');
            let files = true;
            try {
                await swe.loadStandardEphemeris();
            } catch (e) {
                files = false;
                console.warn('[FBref Tools] Swiss Ephemeris files not loaded, using Moshier:', e);
            }
            window.addEventListener('pagehide', () => {
                try {
                    swe.close();
                } catch (e) {
                    /* already closed */
                }
            });
            return { swe, mod, files };
        })();
        loading.catch(() => {
            loading = null;
        }); // allow a retry after a failure
    }
    return loading;
}

// { utc (ms), lat, lon } → chart with whole-sign houses.
// { jd, asc, mc, cusps, ephemeris, planets: [{ name, lon, lat, dist, speed, retro, sign, house }] }
// From the package: Julian day (dateToJulianDay, UTC), positions, Ascendant, MC and the 12 cusps.
// Ours: sign/degree text and the house each planet falls in (read from the cusps).
export async function wholeSignChart({ utc, lat, lon }, importer) {
    const { swe, mod, files } = await loadEphemeris(importer);
    const F = mod.CalculationFlag;
    const flags = files ? F.SwissEphemeris | F.Speed : F.MoshierEphemeris | F.Speed;
    const jd = swe.dateToJulianDay(new Date(utc));
    const h = swe.calculateHouses(jd, lat, lon, mod.HouseSystem.WholeSign);
    const planetsFlags = [];
    const planets = BODIES.map(name => {
        const p = swe.calculatePosition(jd, mod.Planet[name], flags);
        planetsFlags.push(p.flags);
        return {
            name,
            lon: p.longitude,
            lat: p.latitude,
            dist: p.distance,
            speed: p.longitudeSpeed,
            retro: p.longitudeSpeed < 0,
            sign: signOf(p.longitude),
            house: houseFromCusps(p.longitude, h.cusps),
        };
    });
    // Which ephemeris was really used, from the flags the package returns.
    const used = planets.length ? planetsFlags[0] : 0;
    const ephemeris = used & F.SwissEphemeris ? 'Swiss Ephemeris files (JPL-based)' : used & F.JPLEphemeris ? 'JPL' : 'Moshier';
    return { jd, asc: h.ascendant, mc: h.mc, cusps: h.cusps, ephemeris, planets };
}
