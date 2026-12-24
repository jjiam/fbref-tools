// OpenStreetMap's Nominatim search: the last resort for a venue Wikidata doesn't know.
// Usage policy: at most 1 request a second, identify the app, cache results, no bulk use,
// must be possible to switch off (⚙️ settings), credit "© OpenStreetMap contributors".
import { getJSON } from '../../infrastructure/http/index.js';

const URL_ = 'https://nominatim.openstreetmap.org/search';
const HEADERS = { 'User-Agent': 'FBref-Tools-userscript/1 (personal use; Violentmonkey)' };
export const OSM_CREDIT = '© OpenStreetMap contributors';

// → [{ lat, lon, name, stadium }] best first; `stadium` = OSM says it is a stadium/sports place.
export async function searchPlace(q) {
    const res = await getJSON(`${URL_}?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, { headers: HEADERS, gapMs: 1100 });
    return parsePlaces(res);
}

export function parsePlaces(res) {
    return (Array.isArray(res) ? res : [])
        .map(r => ({
            lat: +r.lat,
            lon: +r.lon,
            name: r.display_name || r.name || '',
            stadium: (r.category || r.class) === 'leisure' && /stadium|sports_centre|pitch/.test(r.type || ''),
        }))
        .filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lon))
        .sort((a, b) => Number(b.stadium) - Number(a.stadium));
}
