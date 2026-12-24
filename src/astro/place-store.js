// What is kept of the places matches were played at: your own fixes, and what was found on Wikidata and OpenStreetMap.
// How long an answer counts, and where to look, is decided in geo.js.
import { read, write } from '../infrastructure/storage/index.js';

const vkey = v =>
    String(v || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');

export const geoSettings = () => read('placeSettings');
export const saveGeoSettings = patch => write('placeSettings', { ...geoSettings(), ...patch });

// ── Your fixes ──
export const manualPlaces = () => read('venueFixes');
export const fixFor = venue => manualPlaces()[vkey(venue)];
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

// ── What was found ──
function keep(item, key, found) {
    const all = read(item);
    all[key] = { ...found, at: Date.now() };
    write(item, all);
}

// Teams with their grounds, by FBref's team id: { at, team (null: not on Wikidata) }, or undefined.
export const keptTeam = squadId => read('venueTeams')[squadId];
export const keepTeam = (squadId, team) => keep('venueTeams', squadId, { team });

// The answer for a venue name and home team: { at, level, … }, or undefined.
export const placeKey = (venue, squadId) => `${vkey(venue)}|${squadId || ''}`;
export const keptPlace = key => read('venues')[key];
export const keepPlace = (key, place) => keep('venues', key, place);
