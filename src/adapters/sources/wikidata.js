// Wikidata look-ups (free, CC0 data).
//   • A team by its FBref squad ID (property P8642) with its home grounds (P115, with start/end
//     dates where given) and their coordinates (P625).
//   • A venue by name (search), keeping only items with coordinates that look like a sports venue.
import { getJSON } from '../../infrastructure/http/index.js';

const SPARQL = 'https://query.wikidata.org/sparql';
const API = 'https://www.wikidata.org/w/api.php';
const HEADERS = { 'Api-User-Agent': 'FBref-Tools-userscript/1 (personal use)' };
const GAP = 300;

// Item types that are sports venues: stadium, association football venue, sports venue, arena, sports ground.
const VENUE_TYPES = new Set(['Q483110', 'Q1154710', 'Q1076486', 'Q641226', 'Q17350442', 'Q13033698', 'Q19827218']);
const VENUE_WORDS = /stadium|stadion|stade|estadio|est[aá]dio|stadio|arena|ground|park|field|sportpark|venue/i;

const qid = uri =>
    String(uri || '')
        .split('/')
        .pop();
// WKT "Point(lon lat)" → { lat, lon }
export function parsePoint(wkt) {
    const m = String(wkt || '').match(/Point\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
    return m ? { lat: +m[2], lon: +m[1] } : null;
}
const day = v => (v ? String(v).slice(0, 10).replace(/^\+/, '') : null);

function teamQuery(squadId) {
    return `SELECT ?team ?teamLabel ?ground ?groundLabel ?coord ?start ?end
  (GROUP_CONCAT(DISTINCT ?name; separator="|") AS ?names) WHERE {
  ?team wdt:P8642 "${squadId.replace(/[^A-Za-z0-9]/g, '')}" .
  OPTIONAL {
    ?team p:P115 ?st . ?st ps:P115 ?ground .
    OPTIONAL { ?st pq:P580 ?start } OPTIONAL { ?st pq:P582 ?end }
    OPTIONAL { ?ground wdt:P625 ?coord }
    OPTIONAL { ?ground rdfs:label|skos:altLabel ?name }
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,nl,de,fr,es,it,pt,mul". }
} GROUP BY ?team ?teamLabel ?ground ?groundLabel ?coord ?start ?end`;
}

// SPARQL result → { qid, name, grounds: [{ qid, label, names, lat, lon, start, end }] } or null.
export function parseTeam(json) {
    const rows = (json && json.results && json.results.bindings) || [];
    if (!rows.length) return null;
    const v = (r, k) => (r[k] ? r[k].value : null);
    const grounds = new Map();
    for (const r of rows) {
        const g = v(r, 'ground');
        const pt = parsePoint(v(r, 'coord'));
        if (!g || !pt) continue;
        const key = `${qid(g)}|${day(v(r, 'start'))}|${day(v(r, 'end'))}`;
        const names = (v(r, 'names') || '').split('|').filter(Boolean);
        const label = v(r, 'groundLabel') || names[0] || qid(g);
        grounds.set(key, {
            qid: qid(g),
            label,
            names: [...new Set([label, ...names])],
            ...pt,
            start: day(v(r, 'start')),
            end: day(v(r, 'end')),
        });
    }
    return { qid: qid(v(rows[0], 'team')), name: v(rows[0], 'teamLabel'), grounds: [...grounds.values()] };
}

export async function teamByFbrefId(squadId) {
    const json = await getJSON(`${SPARQL}?format=json&query=${encodeURIComponent(teamQuery(squadId))}`, { headers: HEADERS, gapMs: GAP });
    return parseTeam(json);
}

// Venue search: up to 7 matches by name, then their coordinates and types.
// → [{ qid, label, names, lat, lon }] (sports venues with coordinates only)
export async function searchVenue(name) {
    const s = await getJSON(
        `${API}?action=wbsearchentities&format=json&origin=*&type=item&limit=7&language=en&uselang=en&search=${encodeURIComponent(name)}`,
        { headers: HEADERS, gapMs: GAP },
    );
    const ids = ((s && s.search) || []).map(x => x.id).filter(Boolean);
    if (!ids.length) return [];
    const e = await getJSON(
        `${API}?action=wbgetentities&format=json&origin=*&props=claims|labels|aliases|descriptions&ids=${ids.join('|')}`,
        { headers: HEADERS, gapMs: GAP },
    );
    return parseVenues(e, ids);
}

export function parseVenues(json, order) {
    const ents = (json && json.entities) || {};
    const out = [];
    for (const id of order) {
        const en = ents[id];
        if (!en || !en.claims) continue;
        const c = en.claims.P625 && en.claims.P625[0] && en.claims.P625[0].mainsnak.datavalue;
        if (!c) continue;
        const types = (en.claims.P31 || []).map(x => x.mainsnak.datavalue && x.mainsnak.datavalue.value.id).filter(Boolean);
        const labels = Object.values(en.labels || {}).map(l => l.value);
        const aliases = Object.values(en.aliases || {})
            .flat()
            .map(a => a.value);
        const desc = Object.values(en.descriptions || {})
            .map(d => d.value)
            .join(' ');
        if (!types.some(t => VENUE_TYPES.has(t)) && !VENUE_WORDS.test(desc)) continue;
        const label = (en.labels && en.labels.en && en.labels.en.value) || labels[0] || id;
        out.push({ qid: id, label, names: [...new Set([label, ...labels, ...aliases])], lat: c.value.latitude, lon: c.value.longitude });
    }
    return out;
}
