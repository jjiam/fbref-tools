// Astro tab: the next game's when and where — the input for the astro calculations — and the two boards.
//   When:  FBref's venue time (local kick-off) and the UTC moment → UTC offset at the venue that day.
//   Where: place-form.js.
import { el, todayISO, longDate, utcOffsetMinutes, formatOffset, utcClock, utcStamp, readTheme } from '../../infrastructure/dom/index.js';
import { historyTable, readUpcoming, nextGame } from '../../adapters/fbref/index.js';
import { kickOffTimes, womenBadge } from '../../shared/index.js';
import { injectAstroStyles } from './styles.js';
import { showWholeSignBoard, showSripatiBoard } from './board.js';
import { createPlaceForm } from './place-form.js';

const strong = text => el('strong', {}, text);
const yourTime = ms => new Date(ms).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });

function offsetOf({ utc, localTime }) {
    const offset = utc ? utcOffsetMinutes(utc, localTime) : null;
    if (offset === null) return 'unknown (no kick-off time)';
    const title = `FBref: venue time ${localTime} = ${utcClock(utc)}`;
    return el('span', { title }, strong(formatOffset(offset)), ' at the venue that day');
}

// What FBref says about the game: [name, value] pairs.
const aboutGame = game => [
    ['Game', strong(`${game.home} v ${game.away}`)],
    ['Competition', [game.comp, game.round !== game.comp && game.round].filter(Boolean).join(' · ') || '—'],
    ['Date', `${longDate(game.date)} (${game.date})`],
    ['Venue', game.venue || '—'],
    ['Local kick-off', game.localTime ? el('span', {}, strong(game.localTime), ' venue time') : 'not on FBref yet'],
    ['UTC offset', offsetOf(game)],
    ['Kick-off (UTC)', game.utc ? strong(utcStamp(game.utc)) : '—'],
    ['Your time', game.utc ? yourTime(game.utc) : '—'],
];

// The sites disagree about the kick-off, or FBref has none: says so, and lets you choose the time to calculate with.
// onChoose({ utc, sources }): another time was chosen; the first one is chosen already.
function kickOffWarning(times, fromFbref, onChoose) {
    const clock = utc => new Date(utc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const option = (time, n) =>
        el(
            'label',
            { title: `${yourTime(time.utc)} · ${utcStamp(time.utc)}` },
            el('input', { type: 'radio', name: 'fa-kick-off', checked: n === 0, on: { change: () => onChoose(time) } }),
            strong(clock(time.utc)),
            ` ${time.sources.join(', ')}`,
        );
    const why = fromFbref ? '⚠️ Kick-off differs (your time).' : '⚠️ FBref has no kick-off time yet (your time).';
    return el(
        'div',
        { class: 'fa-kick-off', role: 'radiogroup' },
        el('span', { class: 'fa-warn' }, why),
        ' Calculate with:',
        times.map(option),
    );
}

// Page 1: the next game and its place. Page 2: whole-sign board. Page 3: Sripati board.
// times: [{ utc, sources }], the time to use first.
function gamePages(game, times) {
    const [first, wholeSign, sripati] = [false, true, true].map(hidden => el('div', { class: 'fa-page', hidden }));
    const pages = [first, wholeSign, sripati];
    const show = page => pages.forEach(p => (p.hidden = p !== page));
    const doubtful = times.length > 1 || (!game.utc && times.length > 0);
    let [kickOff] = times;

    const form = createPlaceForm(game, () => {
        if (!kickOff) return form.say('No kick-off time on FBref yet, so there is nothing to calculate.', 'err');
        const place = form.coordinates();
        if (!place) return form.say('Enter a latitude and longitude first.', 'err');
        const according = doubtful ? kickOff.sources.join(', ') : '';
        show(wholeSign);
        showWholeSignBoard(wholeSign, {
            game,
            utc: kickOff.utc,
            according,
            ...place,
            back: () => show(first),
            sripati: charts => {
                show(sripati);
                showSripatiBoard(sripati, { game, charts, according, back: () => show(wholeSign) });
            },
        });
    });

    first.append(
        el('h3', { class: 'fa-title' }, '🔭 Astro — next game', game.women ? womenBadge() : null),
        el(
            'dl',
            { class: 'fa-grid' },
            aboutGame(game).flatMap(([name, value]) => [el('dt', {}, name), el('dd', {}, value)]),
            el('dt', {}, 'Location'),
            form.found,
        ),
        doubtful ? kickOffWarning(times, !!game.utc, time => (kickOff = time)) : '',
        form.fields,
    );
    return { pages, lookUp: form.lookUp };
}

const fbrefOnly = game => kickOffTimes([{ source: 'FBref', utc: game.utc }]);

// kickOffsOf(game) → [{ utc, sources }]: its kick-off according to the sites, the time to use first (shared/kick-offs.js).
/** @param {(game: any) => { utc: number, sources: string[] }[]} [kickOffsOf] */
export function openAstroPanel(kickOffsOf = fbrefOnly) {
    if (document.getElementById('fd-astro')) return;
    const table = historyTable();
    if (!table) {
        alert('⚠️ No match history table found on this page.');
        return;
    }
    injectAstroStyles(readTheme(table));
    const panel = el('div', { id: 'fd-astro' });
    const close = el('button', { class: 'fa-close', type: 'button', title: 'Close', on: { click: () => panel.remove() } }, '✕');
    const anchor = document.getElementById('fd-dashboard') || table;
    anchor.parentNode.insertBefore(panel, anchor);

    const game = nextGame(readUpcoming(table), todayISO());
    if (!game) {
        panel.append(
            close,
            el('h3', { class: 'fa-title' }, '🔭 Astro'),
            el('p', { class: 'fa-muted' }, 'No upcoming game on this page: every row in the history already has a score.'),
        );
        return;
    }
    const { pages, lookUp } = gamePages(game, kickOffsOf(game));
    panel.append(close, ...pages);
    lookUp();
}
