// Where the next game is played: the venue looked up (your fix → Wikidata → OpenStreetMap), with fields to correct it.
import { el } from '../../infrastructure/dom/index.js';
import { resolvePlace, parseCoordinates, readCoordinates } from '../geo.js';
import { setManualPlace } from '../place-store.js';

const LEVEL = { high: 'sure', medium: 'likely', low: 'uncertain', none: 'not found' };
const mapLink = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;

function placeParts({ lat, lon, level, note }) {
    if (lat === undefined) return [el('span', { class: 'fa-warn' }, '⚠️ ' + note), ' Enter the coordinates below.'];
    return [
        el('strong', {}, `${lat.toFixed(4)}, ${lon.toFixed(4)}`),
        ' ',
        el('span', { class: `fa-level fa-${level}` }, LEVEL[level]),
        ' ',
        el('a', { href: mapLink(lat, lon), target: '_blank', rel: 'noopener', title: 'Check on the map' }, 'map ↗'),
        el('div', { class: 'fa-note' }, note),
    ];
}

// onContinue(): the button after the fields.
// → { found: the <dd> with the place found, fields: the fields and buttons, coordinates(), say(text, kind), lookUp() }
export function createPlaceForm(game, onContinue) {
    const venue = game.venue || `${game.home} home`; // a fix is kept under this name
    const found = el('dd', { class: 'fa-place' }, 'Looking up…');
    const lat = el('input', { type: 'text', inputMode: 'decimal', placeholder: 'e.g. 53.5096', 'aria-label': 'Latitude' });
    const lon = el('input', { type: 'text', inputMode: 'decimal', placeholder: 'e.g. -1.1139', 'aria-label': 'Longitude' });
    const message = el('span', { class: 'fa-msg' });
    const coordinates = () => readCoordinates(lat.value, lon.value);
    const fill = c => {
        lat.value = c.lat;
        lon.value = c.lon;
    };
    // Pasting "53.51, -1.11" or a map link into either field fills both.
    const paste = e => {
        const c = parseCoordinates(e.clipboardData.getData('text'));
        if (!c) return;
        e.preventDefault();
        fill(c);
    };
    [lat, lon].forEach(field => field.addEventListener('paste', paste));

    /** @param {string} text @param {''|'ok'|'err'} [kind] */
    function say(text, kind = '') {
        message.className = kind ? `fa-msg fa-${kind}` : 'fa-msg';
        message.textContent = text;
    }
    function show(place) {
        if (place.lat !== undefined) fill(place);
        found.replaceChildren(...placeParts(place));
    }
    function lookUp() {
        found.textContent = 'Looking up…';
        resolvePlace({ venue, homeSquad: game.homeSquad, date: game.date }).then(show, err =>
            show({ level: 'none', note: `Look-up failed: ${err.message}` }),
        );
    }
    function save() {
        const c = coordinates();
        if (!c) return say('Enter a latitude (−90 to 90) and a longitude (−180 to 180).', 'err');
        setManualPlace(venue, { ...c, label: game.venue || '' });
        say('Saved for this venue.', 'ok');
        lookUp();
    }
    function reset() {
        setManualPlace(venue, null);
        say('Your fix removed.');
        lookUp();
    }

    const button = (label, cls, title, click) =>
        el('button', { class: `fa-btn${cls}`, type: 'button', ...(title ? { title } : {}), on: { click } }, label);
    const fields = el(
        'div',
        { class: 'fa-fix' },
        el('div', { class: 'fa-fix-title' }, 'Location wrong? Enter it here (kept for this venue):'),
        el(
            'div',
            { class: 'fa-fix-row' },
            el('label', {}, 'Latitude', lat),
            el('label', {}, 'Longitude', lon),
            button('Save', ' fa-solid', '', save),
            button('Use looked-up', '', 'Forget your fix and look the venue up again', reset),
            button('Continue →', ' fa-solid fa-next', 'Calculate the positions for this kick-off and place', onContinue),
        ),
        message,
    );
    return { found, fields, coordinates, say, lookUp };
}
