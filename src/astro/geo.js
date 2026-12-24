// Where a match was played: FBref venue name + home team → coordinates, with how sure we are.
//
// Order:
//   1. Your own fix for that venue name (⚙️ / click the mark)             → high
//   2. Wikidata: the home team (by FBref squad ID) has a ground with that name → high
//   3. Wikidata: a sports venue with that name                             → high (also neutral venues)
//   4. Wikidata: the home team's ground at that date (the venue name differs,
//      e.g. a sponsor name such as "SolarUnie Stadion")                    → medium
//   5. OpenStreetMap (Nominatim) search, if allowed in ⚙️                  → medium (a stadium) / low
// Results are cached; a venue is looked up once.
import { read, write } from '../infrastructure/storage/index.js';
import { DAY, similarity } from '../shared/index.js';
import { teamByFbrefId, searchVenue, searchPlace, OSM_CREDIT } from '../adapters/sources/index.js';

const TEAM_TTL = 90 * DAY;
const MISS_TTL = 7 * DAY;
const NAME_OK = 0.8;

// Venue names without generic words: "Stadion De Braak" → "Braak".
const GENERIC = /\b(stadium|stadion|stade|estadio|estádio|estadi|stadio|arena|the|de|of|het)\b/gi;
function venueSimilarity(a, b) {
    const strip = s => {
        const t = String(s || '')
            .replace(GENERIC, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        return t || String(s || '');
    };
    return Math.max(similarity(strip(a), strip(b)), similarity(a, b) === 1 ? 1 : 0);
}
const bestName = (names, venue) => Math.max(0, ...names.map(n => venueSimilarity(n, venue)));
const vkey = v =>
    String(v || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');

export const geoSettings = () => read('placeSettings');
export const saveGeoSettings = patch => write('placeSettings', { ...geoSettings(), ...patch });

// ── Your fixes ──
export const manualPlaces = () => read('venueFixes');
export function setManualPlace(venue, place) {
    const all = manualPlaces();
    if (place) all[vkey(venue)] = { ...place, at: Date.now() };
    else delete all[vkey(venue)];
    write('venueFixes', all);
    // Forget cached answers for that name so the fix is used everywhere.
    const cache = read('venues');
    Object.keys(cache)
        .filter(k => k.startsWith(vkey(venue) + '|'))
        .forEach(k => delete cache[k]); // "<venue>|<squad>"
    write('venues', cache);
}

// "52.78, 6.90" or a Wikidata/OSM/Google Maps link with coordinates → { lat, lon } or null.
export function parseCoordinates(text) {
    const s = String(text || '');
    const m =
        s.match(/(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)/) ||
        s.match(/[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/) ||
        s.match(/@(-?[\d.]+),(-?[\d.]+)/);
    if (!m) return null;
    const lat = +m[1],
        lon = +m[2];
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

// What is typed in the two coordinate fields ("53,5" is fine too) → { lat, lon } or null.
export function readCoordinates(latText, lonText) {
    const [lat, lon] = [latText, lonText].map(text => (text.trim() ? Number(text.replace(',', '.')) : NaN));
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

// ── Teams (cached) ──
const teamPromises = new Map();
function teamFor(squadId) {
    if (!squadId) return Promise.resolve(null);
    const cache = read('venueTeams');
    const hit = cache[squadId];
    if (hit && Date.now() - hit.at < (hit.team ? TEAM_TTL : MISS_TTL)) return Promise.resolve(hit.team);
    if (!teamPromises.has(squadId)) {
        teamPromises.set(
            squadId,
            teamByFbrefId(squadId)
                .then(team => {
                    const c = read('venueTeams');
                    c[squadId] = { at: Date.now(), team };
                    write('venueTeams', c);
                    return team;
                })
                .finally(() => teamPromises.delete(squadId)),
        );
    }
    return teamPromises.get(squadId);
}

// The ground in use on a date: one whose start/end covers it, else the only one, else the latest started.
function groundOn(grounds, date) {
    if (!grounds || !grounds.length) return null;
    const covering = grounds.filter(g => (!g.start || g.start <= date) && (!g.end || g.end >= date));
    if (covering.length) return { ground: covering[0], dated: !!(covering[0].start || covering[0].end) || grounds.length === 1 };
    const sorted = grounds.slice().sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')));
    return { ground: grounds.length === 1 ? grounds[0] : sorted[0], dated: false };
}

// ── Resolve one row ──
const rowPromises = new Map();

// "Use the home team's ground" answer for a date (grounds can change, so worked out per match).
function groundAnswer(team, venue, date) {
    const on = team && groundOn(team.grounds, date);
    if (!on) return null;
    return {
        level: 'medium',
        lat: on.ground.lat,
        lon: on.ground.lon,
        label: on.ground.label,
        qid: on.ground.qid,
        source: 'ground',
        note:
            `FBref calls it "${venue}". Wikidata: ${team.name}'s home ground ${on.ground.label}` +
            (on.dated ? '' : ' (no dates in Wikidata, may be a former ground)') +
            '.',
    };
}
const cachedTeam = squadId => {
    const t = read('venueTeams')[squadId];
    return t ? t.team : null;
};

// { venue, homeSquad, date } → { level: 'high'|'medium'|'low'|'none', lat, lon, label, source, note }
export async function resolvePlace(row) {
    const k = `${vkey(row.venue)}|${row.homeSquad || ''}`;
    const fix = manualPlaces()[vkey(row.venue)];
    if (fix) return { level: 'high', lat: fix.lat, lon: fix.lon, label: fix.label || row.venue, source: 'manual', note: 'Your fix' };
    if (!row.venue) return { level: 'none', note: 'FBref gives no venue for this match.' };

    const forDate = base =>
        base.source === 'ground'
            ? groundAnswer(cachedTeam(row.homeSquad), row.venue, row.date) || { level: 'none', note: 'Home ground not known.' }
            : base;

    const hit = read('venues')[k];
    const fresh = hit && (hit.level !== 'none' || Date.now() - hit.at < MISS_TTL) && (hit.source !== 'ground' || cachedTeam(row.homeSquad));
    if (fresh) return forDate(hit);

    if (!rowPromises.has(k)) {
        rowPromises.set(
            k,
            lookUp(row)
                .then(res => {
                    if (!res.failed) {
                        const c = read('venues');
                        // For the home-ground answer only the decision is kept; the ground is picked per date.
                        c[k] = res.source === 'ground' ? { source: 'ground', level: 'medium', at: Date.now() } : { ...res, at: Date.now() };
                        write('venues', c);
                    }
                    return res;
                })
                .finally(() => rowPromises.delete(k)),
        );
    }
    return forDate(await rowPromises.get(k));
}

// The one whose names fit the venue best, if that is good enough.
function named(places, venue) {
    const [best] = places.map(p => ({ p, s: bestName(p.names, venue) })).sort((a, b) => b.s - a.s);
    return best && best.s >= NAME_OK ? best.p : null;
}
const sure = ({ lat, lon, label, qid }, of = '') => ({
    level: 'high',
    lat,
    lon,
    label,
    qid,
    source: 'wikidata',
    note: `Wikidata: ${label}${of}`,
});

async function onOpenStreetMap(venue) {
    const [p] = await searchPlace(venue);
    if (!p) return null;
    return {
        level: p.stadium ? 'medium' : 'low',
        lat: p.lat,
        lon: p.lon,
        label: p.name.split(',')[0],
        source: 'osm',
        note: `OpenStreetMap search for "${venue}": ${p.name}${p.stadium ? '' : ' (not marked as a stadium)'}. ${OSM_CREDIT}`,
    };
}

async function lookUp({ venue, homeSquad, date }) {
    const errors = [];
    const tryTo = async (what, ask) => {
        try {
            return await ask();
        } catch (e) {
            errors.push(`${what}: ${e.message}`);
            return null;
        }
    };
    // 2. One of the home team's grounds has this name.
    const team = await tryTo('Wikidata team', () => teamFor(homeSquad));
    const home = team && named(team.grounds, venue);
    if (home) return sure(home, `, home ground of ${team.name}`);
    // 3. A venue with this name.
    const found = await tryTo('Wikidata search', async () => named(await searchVenue(venue), venue));
    if (found) return sure(found);
    // 4. The home team's ground at that date, under another name.
    const ground = groundAnswer(team, venue, date);
    if (ground) return ground;
    // 5. OpenStreetMap.
    const osm = geoSettings().osm && (await tryTo('OpenStreetMap', () => onOpenStreetMap(venue)));
    if (osm) return osm;
    if (errors.length) return { level: 'none', failed: true, note: `Look-up failed (${errors.join('; ')}). Will retry next time.` };
    return { level: 'none', note: `"${venue}" was not found. Click to enter it yourself.` };
}
