// Astro tab: the next game's when and where — the input for the astro calculations.
//   When:  FBref's venue time (local kick-off) and the UTC moment → UTC offset at the venue that day.
//   Where: the venue looked up (your fix → Wikidata → OpenStreetMap), with fields to correct it.
// Display only for now; the calculations come later.
import { el } from '../../core/dom.js';
import { todayISO, longDate } from '../../core/dates.js';
import { utcOffsetMinutes, formatOffset, utcClock, utcStamp } from '../../core/time.js';
import { historyTable, readUpcoming, nextGame } from '../../fbref/matchup-page.js';
import { resolvePlace, setManualPlace, parseCoordinates } from '../../services/geo.js';
import { readTheme } from '../dd/theme.js';
import { injectAstroStyles } from './styles.js';
import { wholeSignChart, SWE_VERSION } from '../../services/ephemeris.js';
import { signOf } from '../../core/zodiac.js';
import { significatorTable, mergeAspects, MAX_ORB } from '../../services/significators.js';

const LEVEL = { high: 'sure', medium: 'likely', low: 'uncertain', none: 'not found' };
// "Tue 15 Dec 2026"
const yourTime = ms => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
const mapLink = (lat, lon) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;

// When: { localTime, utc, offset } for a fixture.
function kickoffOf(game) {
    const offset = game.utc ? utcOffsetMinutes(game.utc, game.localTime) : null;
    return { localTime: game.localTime || null, utc: game.utc || null, offset };
}

export function openAstroPanel() {
    if (document.getElementById('fd-astro')) return;
    const table = historyTable();
    if (!table) {
        alert('⚠️ No match history table found on this page.');
        return;
    }
    injectAstroStyles(readTheme(table));

    const game = nextGame(readUpcoming(table), todayISO());
    const panel = el('div', { id: 'fd-astro' });
    const close = el('button', { class: 'fa-close', type: 'button', title: 'Close', on: { click: () => panel.remove() } }, '✕');
    const anchor = document.getElementById('fd-dashboard') || table;
    anchor.parentNode.insertBefore(panel, anchor);

    if (!game) {
        panel.append(
            close,
            el('h3', { class: 'fa-title' }, '🔭 Astro'),
            el('p', { class: 'fa-muted' }, 'No upcoming game on this page: every row in the history already has a score.'),
        );
        return;
    }

    const k = kickoffOf(game);
    const rows = [
        ['Game', el('strong', {}, `${game.home} v ${game.away}`)],
        ['Competition', [game.comp, game.round && game.round !== game.comp ? game.round : ''].filter(Boolean).join(' · ') || '—'],
        ['Date', `${longDate(game.date)} (${game.date})`],
        ['Venue', game.venue || '—'],
        ['Local kick-off', k.localTime ? el('span', {}, el('strong', {}, k.localTime), ' venue time') : 'not on FBref yet'],
        [
            'UTC offset',
            k.offset !== null
                ? el(
                      'span',
                      { title: `FBref: venue time ${k.localTime} = ${utcClock(k.utc)}` },
                      el('strong', {}, formatOffset(k.offset)),
                      ' at the venue that day',
                  )
                : 'unknown (no kick-off time)',
        ],
        ['Kick-off (UTC)', k.utc ? el('strong', {}, utcStamp(k.utc)) : '—'],
        ['Your time', k.utc ? yourTime(k.utc) : '—'],
    ];
    const place = el('dd', { class: 'fa-place' }, 'Looking up…');

    // Fields to correct the location (the fix is kept for this venue name).
    const lat = el('input', { type: 'text', inputMode: 'decimal', placeholder: 'e.g. 53.5096', 'aria-label': 'Latitude' });
    const lon = el('input', { type: 'text', inputMode: 'decimal', placeholder: 'e.g. -1.1139', 'aria-label': 'Longitude' });
    const msg = el('span', { class: 'fa-msg' });
    // Pasting "53.51, -1.11" or a map link into either field fills both.
    [lat, lon].forEach(f =>
        f.addEventListener('paste', e => {
            const c = parseCoordinates(e.clipboardData.getData('text'));
            if (c) {
                e.preventDefault();
                lat.value = c.lat;
                lon.value = c.lon;
            }
        }),
    );
    const save = () => {
        const la = Number(String(lat.value).replace(',', '.')),
            lo = Number(String(lon.value).replace(',', '.'));
        if (!lat.value.trim() || !lon.value.trim() || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
            msg.className = 'fa-msg fa-err';
            msg.textContent = 'Enter a latitude (−90 to 90) and a longitude (−180 to 180).';
            return;
        }
        setManualPlace(game.venue || `${game.home} home`, { lat: la, lon: lo, label: game.venue || '' });
        msg.className = 'fa-msg fa-ok';
        msg.textContent = 'Saved for this venue.';
        lookUp();
    };
    const reset = () => {
        setManualPlace(game.venue || `${game.home} home`, null);
        msg.className = 'fa-msg';
        msg.textContent = 'Your fix removed.';
        lookUp();
    };

    function showPlace(p) {
        if (p.lat === undefined) {
            place.replaceChildren(el('span', { class: 'fa-warn' }, '⚠️ ' + p.note), ' Enter the coordinates below.');
            return;
        }
        lat.value = p.lat;
        lon.value = p.lon;
        place.replaceChildren(
            el('strong', {}, `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`),
            ' ',
            el('span', { class: `fa-level fa-${p.level}` }, LEVEL[p.level]),
            ' ',
            el('a', { href: mapLink(p.lat, p.lon), target: '_blank', rel: 'noopener', title: 'Check on the map' }, 'map ↗'),
            el('div', { class: 'fa-note' }, p.note),
        );
    }
    function lookUp() {
        place.textContent = 'Looking up…';
        resolvePlace({ venue: game.venue || `${game.home} home`, homeSquad: game.homeSquad, date: game.date }).then(showPlace, e =>
            showPlace({ level: 'none', note: `Look-up failed: ${e.message}` }),
        );
    }

    // Page 2: positions from the Swiss Ephemeris for the kick-off moment and the coordinates in the boxes.
    const page1 = el('div', { class: 'fa-page' });
    const page2 = el('div', { class: 'fa-page', hidden: true });
    const goNext = () => {
        const la = Number(String(lat.value).replace(',', '.')),
            lo = Number(String(lon.value).replace(',', '.'));
        if (!k.utc) {
            msg.className = 'fa-msg fa-err';
            msg.textContent = 'No kick-off time on FBref yet, so there is nothing to calculate.';
            return;
        }
        if (!lat.value.trim() || !lon.value.trim() || !isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
            msg.className = 'fa-msg fa-err';
            msg.textContent = 'Enter a latitude and longitude first.';
            return;
        }
        page1.hidden = true;
        page2.hidden = false;
        showChart(page2, {
            game,
            utc: k.utc,
            lat: la,
            lon: lo,
            back: () => {
                page2.hidden = true;
                page1.hidden = false;
            },
        });
    };

    page1.append(
        el('h3', { class: 'fa-title' }, '🔭 Astro — next game'),
        el(
            'dl',
            { class: 'fa-grid' },
            rows.flatMap(([dt, dd]) => [el('dt', {}, dt), el('dd', {}, dd)]),
            el('dt', {}, 'Location'),
            place,
        ),
        el(
            'div',
            { class: 'fa-fix' },
            el('div', { class: 'fa-fix-title' }, 'Location wrong? Enter it here (kept for this venue):'),
            el(
                'div',
                { class: 'fa-fix-row' },
                el('label', {}, 'Latitude', lat),
                el('label', {}, 'Longitude', lon),
                el('button', { class: 'fa-btn fa-solid', type: 'button', on: { click: save } }, 'Save'),
                el(
                    'button',
                    { class: 'fa-btn', type: 'button', title: 'Forget your fix and look the venue up again', on: { click: reset } },
                    'Use looked-up',
                ),
                el(
                    'button',
                    {
                        class: 'fa-btn fa-solid fa-next',
                        type: 'button',
                        title: 'Calculate the positions for this kick-off and place',
                        on: { click: goNext },
                    },
                    'Continue →',
                ),
            ),
            msg,
        ),
    );
    panel.append(close, page1, page2);
    lookUp();
}

const num = (x, d = 4) => (typeof x === 'number' && isFinite(x) ? x.toFixed(d) : '—');

// One "Table of Significators" box.
function significatorBox(label, desc, utc, chart, rows) {
    const asc = signOf(chart.asc);
    return el(
        'section',
        { class: 'fa-box' },
        el('h4', { class: 'fa-box-title' }, `Table of Significators — ${label} (${desc})`),
        el(
            'table',
            { class: 'fa-table' },
            el(
                'thead',
                {},
                el(
                    'tr',
                    {},
                    ['House', 'Designate', 'Planets', 'Ruler'].map(h => el('th', {}, h)),
                ),
            ),
            el(
                'tbody',
                {},
                rows.map(r =>
                    el(
                        'tr',
                        {},
                        el('td', { class: 'fa-num' }, String(r.house)),
                        el('td', {}, r.designate),
                        el('td', {}, r.planets.length ? r.planets.join('; ') : '—'),
                        el(
                            'td',
                            { class: 'fa-nowrap', title: r.ruler.retro ? 'ᴿ retrograde' : r.ruler.station ? 'ˢ stationary' : '' },
                            r.ruler.text,
                        ),
                    ),
                ),
            ),
        ),
        el('div', { class: 'fa-box-foot' }, `${utcClock(utc)} · Ascendant ${asc.glyph} ${asc.text}`),
    );
}

// The "Significator Aspects — Longitudinal" box.
function aspectsBox(merged) {
    const cols = merged.labels.map(l => `Orb ${l}`);
    return el(
        'section',
        { class: 'fa-box' },
        el(
            'h4',
            {
                class: 'fa-box-title',
                title: `Conjunction, sextile, square, trine, opposition · orb ≤ ${MAX_ORB}° · (A) applying, (S) separating`,
            },
            `Significator Aspects — Longitudinal (${merged.labels.join(', ')})`,
        ),
        merged.rows.length
            ? el(
                  'table',
                  { class: 'fa-table' },
                  el(
                      'thead',
                      {},
                      el(
                          'tr',
                          {},
                          ['Significator', 'Aspect', ...cols].map(h => el('th', {}, h)),
                      ),
                  ),
                  el(
                      'tbody',
                      {},
                      merged.rows.map(r =>
                          el(
                              'tr',
                              {},
                              el('td', {}, r.sig),
                              el('td', {}, r.text),
                              ...merged.labels.map(l => el('td', { class: 'fa-num' }, r.orbs[l] || '—')),
                          ),
                      ),
                  ),
              )
            : el('p', { class: 'fa-muted' }, 'No aspects within 5° involving a significator.'),
    );
}

// Positions, for checking (folded away).
function positionsBox(charts) {
    return el(
        'details',
        { class: 'fa-details' },
        el('summary', {}, 'Positions'),
        ...charts.map(({ label, chart }) =>
            el(
                'div',
                {},
                el(
                    'div',
                    { class: 'fa-box-sub' },
                    `${label}: Julian day ${num(chart.jd, 6)} · Asc ${num(chart.asc)}° · MC ${num(chart.mc)}° (${signOf(chart.mc).text})`,
                ),
                el(
                    'table',
                    { class: 'fa-table' },
                    el(
                        'thead',
                        {},
                        el(
                            'tr',
                            {},
                            ['Planet', 'Longitude', 'Sign', 'Latitude', 'Speed (°/day)', 'House'].map(h => el('th', {}, h)),
                        ),
                    ),
                    el(
                        'tbody',
                        {},
                        chart.planets.map(p =>
                            el(
                                'tr',
                                {},
                                el('td', {}, p.name),
                                el('td', { class: 'fa-num' }, `${num(p.lon)}°`),
                                el('td', {}, `${p.sign.glyph} ${p.sign.text}${p.retro ? ' ℞' : ''}`),
                                el('td', { class: 'fa-num' }, `${num(p.lat)}°`),
                                el('td', { class: 'fa-num' }, num(p.speed)),
                                el('td', { class: 'fa-num' }, String(p.house)),
                            ),
                        ),
                    ),
                ),
            ),
        ),
    );
}

// Page 2: the board for T (kick-off) and T60 (kick-off + 60 minutes).
function showChart(page, { game, utc, lat, lon, back }) {
    const names = { teamA: (game.homeNames && game.homeNames[1]) || game.home, teamB: (game.awayNames && game.awayNames[1]) || game.away };
    const backBtn = el('div', { class: 'fa-actions' }, el('button', { class: 'fa-btn', type: 'button', on: { click: back } }, '← Back'));
    page.replaceChildren(
        el('h3', { class: 'fa-title' }, `🔭 Astro — ${names.teamA} v ${names.teamB}`),
        el(
            'p',
            { class: 'fa-muted' },
            `T = ${utcStamp(utc)} (kick-off) · T60 = ${utcClock(utc + 3600e3)} · ${lat.toFixed(4)}, ${lon.toFixed(4)} · ` +
                `whole-sign houses · @swisseph/browser ${SWE_VERSION}`,
            el('span', { class: 'fa-eph' }),
        ),
        el('div', { class: 'fa-status' }, 'Loading the Swiss Ephemeris…'),
        backBtn,
    );
    const status = page.querySelector('.fa-status');

    const times = [
        ['T', 'Inception', utc],
        ['T60', 'Inception + 60 minutes', utc + 3600e3],
    ];
    Promise.all(times.map(([, , t]) => wholeSignChart({ utc: t, lat, lon }))).then(
        results => {
            const charts = times.map(([label, desc, t], i) => ({
                label,
                desc,
                utc: t,
                chart: results[i],
                rows: significatorTable(results[i], names),
            }));
            page.querySelector('.fa-eph').textContent = ` · ${results[0].ephemeris}`;
            status.replaceWith(
                el(
                    'div',
                    { class: 'fa-board' },
                    ...charts.map(c => significatorBox(c.label, c.desc, c.utc, c.chart, c.rows)),
                    aspectsBox(mergeAspects(charts)),
                ),
                positionsBox(charts),
            );
            page.append(backBtn);
        },
        e => {
            status.className = 'fa-status fa-err';
            status.textContent =
                `⚠️ Couldn't load or run the Swiss Ephemeris: ${e && e.message ? e.message : e}. ` +
                'It is loaded from cdn.jsdelivr.net; the page or a blocker may be stopping it.';
        },
    );
}
