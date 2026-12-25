// worldfootball.net pages: save day lists and head-to-head lists for use on FBref.
import { COLOR, LAYER, addStyles, buttonColours, el, addDays, dottedDate } from '../infrastructure/dom/index.js';
import {
    WORLDFOOTBALL_DAY_PAGES,
    WORLDFOOTBALL_H2H_PAGES,
    readDayPage,
    readH2HPage,
    saveDay,
    findGame,
    candidateGames,
    currentWorldfootballDetour,
    saveWorldfootballDetour,
    saveHistory,
} from '../domain/past-meetings/index.js';
import { learnAlias, withAliases, pairTeams, BOTH_TEAMS } from '../shared/index.js';

export { WORLDFOOTBALL_DAY_PAGES, WORLDFOOTBALL_H2H_PAGES };

const LOG = '[FBref Tools · worldfootball]';

const BUTTON = buttonColours();
const CSS = `
    #fd-wf-bar { position: fixed; left: 16px; bottom: 16px; z-index: ${LAYER.overPage}; max-width: min(560px, calc(100vw - 32px));
        background: #fff; color: ${COLOR.text}; border: 1px solid ${COLOR.greenLine}; border-left: 4px solid ${COLOR.panelGreen}; border-radius: 6px;
        box-shadow: 0 6px 18px rgba(0,0,0,.18); padding: 10px 34px 10px 12px; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    #fd-wf-bar b { color: ${COLOR.panelGreen}; }
    #fd-wf-bar .fd-wf-row { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 6px; }
    #fd-wf-bar .fd-wf-btn { display: inline-block; border: 0; font: inherit; cursor: pointer; padding: 4px 10px; border-radius: 4px; font-weight: 600; text-decoration: none;
        ${BUTTON.solid} }
    #fd-wf-bar .fd-wf-btn:hover { background: ${COLOR.panelGreenHover}; }
    #fd-wf-bar .fd-wf-btn.fd-wf-soft { ${BUTTON.soft} }
    #fd-wf-bar .fd-wf-x { position: absolute; top: 4px; right: 6px; border: 0; background: none; font-size: 16px; cursor: pointer; color: ${COLOR.quiet}; }
    #fd-wf-bar .fd-wf-warn { color: ${COLOR.red}; }
    #fd-wf-bar .fd-wf-picks { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; max-height: 40vh; overflow-y: auto; }
    #fd-wf-bar .fd-wf-pick { text-align: left; font: inherit; padding: 4px 8px; border: 1px solid ${COLOR.greenLine}; border-radius: 4px;
        background: ${COLOR.greenTint}; color: ${COLOR.text}; cursor: pointer; }
    #fd-wf-bar .fd-wf-pick:hover { border-color: ${COLOR.panelGreen}; background: ${COLOR.panelGreenSoft}; }
    #fd-wf-bar .fd-wf-pick small { color: ${COLOR.quiet}; }
    .fd-wf-target { outline: 3px solid ${COLOR.panelGreen} !important; outline-offset: 2px; border-radius: 3px; }
`;

function bar(...children) {
    addStyles('fd-wf-style', CSS);
    const old = document.getElementById('fd-wf-bar');
    if (old) old.remove();
    const b = el(
        'div',
        { id: 'fd-wf-bar', role: 'status' },
        el('button', { class: 'fd-wf-x', type: 'button', title: 'Close', on: { click: () => b.remove() } }, '×'),
        ...children,
    );
    document.body.append(b);
    return b;
}

const backLink = p =>
    el(
        'a',
        { class: 'fd-wf-btn fd-wf-soft', href: 'https://fbref.com' + p.fbrefUrl },
        `← Back to FBref${p.teams.length ? ` (${p.teams.join(' v ')})` : ''}`,
    );

const row = (...content) => el('div', { class: 'fd-wf-row' }, ...content);
const h2hPageOf = game => `${game.u}head-to-head/`;

// ── Day list ── saves every game; on a detour from FBref, points to the game we're looking for.
function runDay() {
    const { date, games } = readDayPage();
    if (!date || !games.length) {
        console.info(`${LOG} No games read on this page.`);
        return;
    }
    const total = saveDay(date, games);
    console.info(`${LOG} Saved ${games.length} games for ${date} (${total} that day).`);

    const detour = currentWorldfootballDetour();
    const lookingFor = detour && detour.teams.length === 2 && detour.date;
    if (!lookingFor) return showSaved(date, games, detour);
    const game = findGame(detour, games);
    if (game) showFound(game, detour);
    else askWhichGame(date, games, detour);
}

// Not looking for a game here. detour: the way back, if we came from FBref.
function showSaved(date, games, detour) {
    const saved = `saved ${games.length} games for ${dottedDate(date)}. FBref head-to-head pages can now link to them.`;
    bar(el('span', {}, el('b', {}, 'FBref Tools: '), saved), detour ? row(backLink(detour)) : null);
}

function showFound(game, detour) {
    // By its id the game is recognised on its head-to-head page too, which can use other names.
    saveWorldfootballDetour({ ...detour, wfMatchId: game.id });
    const onPage = document.querySelector(`div.match[data-match_id="${game.id}"]`);
    onPage?.classList.add('fd-wf-target');
    onPage?.scrollIntoView({ block: 'center' });
    bar(
        el('div', {}, el('b', {}, 'FBref Tools: '), `found ${game.h} – ${game.a}.`),
        row(el('a', { class: 'fd-wf-btn', href: h2hPageOf(game) }, 'Open head-to-head →'), backLink(detour)),
    );
}

// Not recognised: offers the games at the same kick-off (or with one team matching) to pick from, and the days around:
// kick-offs late in the evening can sit on the neighbouring day in worldfootball's list.
function askWhichGame(date, games, detour) {
    const picks = candidateGames(detour, games);
    const near = [addDays(detour.date, -1), addDays(detour.date, 1)].filter(d => d !== date);
    bar(
        el('div', { class: 'fd-wf-warn' }, `Couldn't recognise ${detour.teams.join(' v ')} in the ${dottedDate(date)} list.`),
        picks.length ? pickList(picks, detour) : null,
        row(
            near.map(d => el('a', { class: 'fd-wf-btn fd-wf-soft', href: `/matches-today/dn${d}/` }, `Try ${dottedDate(d)}`)),
            backLink(detour),
        ),
    );
}

function pickList(picks, detour) {
    const time = detour.utc && new Date(detour.utc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const kickOff = time ? ` (kick-off ${time})` : '';
    const button = game =>
        el(
            'button',
            { class: 'fd-wf-pick', type: 'button', on: { click: () => choose(game, detour) } },
            `${game.h} – ${game.a} `,
            el('small', {}, game.c),
        );
    return el(
        'div',
        {},
        el('div', {}, `Is it one of these${kickOff}? Your pick is remembered.`),
        el('div', { class: 'fd-wf-picks' }, picks.map(button)),
    );
}

// A pick teaches the script the worldfootball names, so the game is found by itself next time.
function choose(game, detour) {
    const listed = [
        [game.h, game.hs],
        [game.a, game.as],
    ];
    const [home, away] = game.swapped ? listed.reverse() : listed;
    learnAlias(detour.teams[0], home);
    learnAlias(detour.teams[1], away);
    saveWorldfootballDetour({ ...detour, wfMatchId: game.id });
    location.href = h2hPageOf(game);
}

// ── Head-to-head page ──

// Are these the two teams of the detour, by name?
function sameTeams([a, b], teams) {
    const [x, y] = teams;
    return pairTeams({ home: withAliases([a]), away: withAliases([b]) }, { home: [x.name], away: [y.name] }).lo >= BOTH_TEAMS;
}

// Head-to-head page: save every meeting, linked to the FBref page we came from.
function runH2H() {
    const h = readH2HPage();
    if (!h.teams || !h.matches.length) {
        console.info(`${LOG} No meetings read on this page.`);
        bar(el('span', { class: 'fd-wf-warn' }, 'FBref Tools: no past meetings found on this page.'));
        return;
    }
    const p = currentWorldfootballDetour();
    const sameGame = p && ((p.wfMatchId && p.wfMatchId === h.matchId) || (p.teams.length === 2 && sameTeams(p.teams, h.teams)));
    saveHistory(h, sameGame ? p.pairKey : null);
    const span = `${h.matches[h.matches.length - 1].date.slice(0, 4)}–${h.matches[0].date.slice(0, 4)}`;
    console.info(`${LOG} Saved ${h.matches.length} meetings (${span}).`);

    bar(
        el(
            'div',
            {},
            el('b', {}, 'FBref Tools: '),
            `saved ${h.matches.length} meetings of ${h.teams[0].name} and ${h.teams[1].name} (${span}).`,
        ),
        ...wayBack(p, sameGame, h),
    );
}

// p: the detour we are on, if any. Not recognised as its game: ask, so a game found by hand can be used too. FBref's
// side still checks the list against its own meetings.
function wayBack(p, sameGame, h) {
    if (!p) return [el('div', {}, "They'll be used on the FBref head-to-head page for these teams.")];
    if (sameGame) return [row(Object.assign(backLink(p), { className: 'fd-wf-btn' }))];
    const use = () => {
        saveHistory(h, p.pairKey);
        location.href = backLink(p).href;
    };
    const [home, away] = p.teams;
    const question = home ? `Is this ${home} v ${away}, the game you came from?` : 'Are these the two teams you came from?';
    return [
        el('div', {}, question),
        row(el('button', { class: 'fd-wf-btn', type: 'button', on: { click: use } }, 'Yes, use them there'), backLink(p)),
    ];
}

export function runWorldfootball() {
    if (WORLDFOOTBALL_H2H_PAGES.test(location.pathname)) runH2H();
    else runDay();
}
