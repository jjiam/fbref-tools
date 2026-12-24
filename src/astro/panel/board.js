// The Astro boards for T (kick-off) and T60 (kick-off + 60 minutes):
//   page 2: whole-sign Tables of Significators + Significator Aspects, positions folded below;
//   page 3: Sripati Tables of Significators + Significator Aspects, positions (house frames) folded below.
import { el, utcClock, utcStamp } from '../../infrastructure/dom/index.js';
import { signOf, houseFromCusps } from '../zodiac.js';
import { wholeSignChart, SWE_VERSION } from '../ephemeris.js';
import { significatorTable, mergeAspects, MAX_ORB } from '../significators.js';
import { sripatiTable, signDegree } from '../sripati.js';
import { HOUR, womenBadge } from '../../shared/index.js';

const num = (x, d = 4) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(d) : '—');
const teamNames = game => ({
    teamA: (game.homeNames && game.homeNames[1]) || game.home,
    teamB: (game.awayNames && game.awayNames[1]) || game.away,
});

// A table: headers, rows of cells (text or { text, cls, title }).
function table(headers, rows) {
    const cell = c => (c && typeof c === 'object' ? el('td', { class: c.cls || '', title: c.title || '' }, c.text) : el('td', {}, c));
    return el(
        'table',
        { class: 'fa-table' },
        el(
            'thead',
            {},
            el(
                'tr',
                {},
                headers.map(h => el('th', {}, h)),
            ),
        ),
        el(
            'tbody',
            {},
            rows.map(r => el('tr', {}, r.map(cell))),
        ),
    );
}

const box = (title, content, foot, titleTip = '') =>
    el(
        'section',
        { class: 'fa-box' },
        el('h4', { class: 'fa-box-title', title: titleTip }, title),
        content,
        foot ? el('div', { class: 'fa-box-foot' }, foot) : null,
    );

const rulerCell = r => ({
    text: r.ruler.text,
    cls: 'fa-nowrap',
    title: r.ruler.retro ? 'ᴿ retrograde' : r.ruler.station ? 'ˢ stationary' : '',
});
const n = text => ({ text, cls: 'fa-num' });

function aspectsBox(merged) {
    const content = merged.rows.length
        ? table(
              ['Significator', 'Aspect', ...merged.labels.map(l => `Orb ${l}`)],
              merged.rows.map(r => [r.sig, r.text, ...merged.labels.map(l => n(r.orbs[l] || '—'))]),
          )
        : el('p', { class: 'fa-muted' }, 'No aspects within 5° involving a significator.');
    return box(
        `Significator Aspects — Longitudinal (${merged.labels.join(', ')})`,
        content,
        null,
        `Conjunction, sextile, square, trine, opposition · orb ≤ ${MAX_ORB}° · (A) applying, (S) separating`,
    );
}

const actions = (...buttons) => el('div', { class: 'fa-actions' }, ...buttons);
const button = (label, onClick, cls = 'fa-btn') => el('button', { class: cls, type: 'button', on: { click: onClick } }, label);

// ── Page 2: whole signs ──

// Planets plus the four angles (ASC, MC, DSC = ASC + 180°, IC = MC + 180°).
function positionsBox(charts) {
    const angle = (name, lon, chart) => [
        name,
        n(`${num(lon)}°`),
        `${signOf(lon).glyph} ${signOf(lon).text}`,
        '—',
        '—',
        n(String(houseFromCusps(lon, chart.cusps))),
    ];
    return el(
        'details',
        { class: 'fa-details' },
        el('summary', {}, 'Positions'),
        ...charts.map(({ label, chart }) =>
            el(
                'div',
                {},
                el('div', { class: 'fa-box-sub' }, `${label}: Julian day ${num(chart.jd, 6)}`),
                table(
                    ['Point', 'Longitude', 'Sign', 'Latitude', 'Speed (°/day)', 'House'],
                    [
                        ...chart.planets.map(p => [
                            p.name,
                            n(`${num(p.lon)}°`),
                            `${p.sign.glyph} ${p.sign.text}${p.retro ? ' ℞' : ''}`,
                            n(`${num(p.lat)}°`),
                            n(num(p.speed)),
                            n(String(p.house)),
                        ]),
                        angle('ASC', chart.asc, chart),
                        angle('MC', chart.mc, chart),
                        angle('DSC', chart.asc + 180, chart),
                        angle('IC', chart.mc + 180, chart),
                    ],
                ),
            ),
        ),
    );
}

// sripati(charts) opens page 3 with the same charts.
// according: the sites that say so, when the sites disagree about the kick-off.
const kickOffText = according => (according ? `kick-off according to ${according}` : 'kick-off');

export function showWholeSignBoard(page, { game, utc, according, lat, lon, back, sripati }) {
    const names = teamNames(game);
    page.replaceChildren(
        el('h3', { class: 'fa-title' }, `🔭 Astro — ${names.teamA} v ${names.teamB}`, game.women ? womenBadge() : null),
        el(
            'p',
            { class: 'fa-muted' },
            `T = ${utcStamp(utc)} (${kickOffText(according)}) · T60 = ${utcClock(utc + HOUR)} · ${lat.toFixed(4)}, ${lon.toFixed(4)} · ` +
                `whole-sign houses · @swisseph/browser ${SWE_VERSION}`,
            el('span', { class: 'fa-eph' }),
        ),
        el('div', { class: 'fa-status' }, 'Loading the Swiss Ephemeris…'),
        actions(button('← Back', back)),
    );
    const status = page.querySelector('.fa-status');
    const times = [
        ['T', 'Inception', utc],
        ['T60', 'Inception + 60 minutes', utc + HOUR],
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
                    ...charts.map(c =>
                        box(
                            `Table of Significators — ${c.label} (${c.desc})`,
                            table(
                                ['House', 'Designate', 'Planets', 'Ruler'],
                                c.rows.map(r => [
                                    n(String(r.house)),
                                    r.designate,
                                    r.planets.length ? r.planets.join('; ') : '—',
                                    rulerCell(r),
                                ]),
                            ),
                            `${utcClock(c.utc)} · Ascendant ${signOf(c.chart.asc).glyph} ${signOf(c.chart.asc).text}`,
                        ),
                    ),
                    aspectsBox(mergeAspects(charts)),
                ),
                positionsBox(charts),
            );
            page.querySelector('.fa-actions').replaceWith(
                actions(
                    button('← Back', back),
                    button('Sripati →', () => sripati(charts), 'fa-btn fa-solid fa-next'),
                ),
            );
            page.append(page.querySelector('.fa-actions'));
        },
        e => {
            status.className = 'fa-status fa-err';
            status.textContent =
                `⚠️ Couldn't load or run the Swiss Ephemeris: ${e && e.message ? e.message : e}. ` +
                'It is loaded from cdn.jsdelivr.net; the page or a blocker may be stopping it.';
        },
    );
}

// ── Page 3: Sripati ──

// charts: [{ label, desc, utc, chart }] from page 2 (same positions; houses rebuilt from ASC and MC).
export function showSripatiBoard(page, { game, charts, according, back }) {
    const names = teamNames(game);
    const sr = charts.map(c => ({ ...c, ...sripatiTable(c.chart, names) }));
    page.replaceChildren(
        el('h3', { class: 'fa-title' }, `🔭 Astro — Sripati — ${names.teamA} v ${names.teamB}`, game.women ? womenBadge() : null),
        el(
            'p',
            { class: 'fa-muted' },
            `T = ${utcStamp(charts[0].utc)} (${kickOffText(according)}) · T60 = ${utcClock(charts[1].utc)} · Sripati houses, rebuilt from the Ascendant and MC · ` +
                'a planet under 5% strength is at the sandhi (house junction) and gives no effect',
        ),
        el(
            'div',
            { class: 'fa-board' },
            ...sr.map(c =>
                box(
                    `Sripati Table of Significators — ${c.label} (${c.desc})`,
                    table(
                        ['House', 'Designate', 'Planets', 'Ruler'],
                        c.rows.map(r => [
                            n(String(r.house)),
                            r.designate,
                            r.planets.length ? r.planets.map(p => p.text).join('; ') : '—',
                            rulerCell(r),
                        ]),
                    ),
                    `${utcClock(c.utc)} · Ascendant ${signDegree(c.chart.asc)} · MC ${signDegree(c.chart.mc)}`,
                ),
            ),
            aspectsBox(mergeAspects(sr)),
        ),
        el(
            'details',
            { class: 'fa-details' },
            el('summary', {}, 'Positions'),
            ...sr.map(c =>
                el(
                    'div',
                    {},
                    el('div', { class: 'fa-box-sub' }, `${c.label} (${c.desc})`),
                    table(
                        ['House', 'Arambha sandhi (opening junction)', 'Bhava madhya (house midpoint)', 'Virama sandhi (closing junction)'],
                        c.frame.map(h => [n(String(h.house)), signDegree(h.start), signDegree(h.mid), signDegree(h.end)]),
                    ),
                ),
            ),
        ),
        actions(button('← Back', back)),
    );
}
