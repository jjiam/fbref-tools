// worldfootball.net pages: save day lists and head-to-head lists for use on FBref.
import { COLOR, LAYER, addStyles, el, addDays, dottedDate } from '../infrastructure/dom/index.js';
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
} from '../domain/history/index.js';
import { learnAlias, withAliases, pairTeams, BOTH_TEAMS } from '../shared/index.js';

export { WORLDFOOTBALL_DAY_PAGES, WORLDFOOTBALL_H2H_PAGES };

const LOG = '[FBref Tools · worldfootball]';

const CSS = `
    #fd-wf-bar { position: fixed; left: 16px; bottom: 16px; z-index: ${LAYER.overPage}; max-width: min(560px, calc(100vw - 32px));
        background: #fff; color: #1f2a24; border: 1px solid ${COLOR.greenLine}; border-left: 4px solid ${COLOR.panelGreen}; border-radius: 6px;
        box-shadow: 0 6px 18px rgba(0,0,0,.18); padding: 10px 34px 10px 12px; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
    #fd-wf-bar b { color: ${COLOR.panelGreen}; }
    #fd-wf-bar .fd-wf-row { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 6px; }
    #fd-wf-bar .fd-wf-btn { display: inline-block; border: 0; font: inherit; cursor: pointer; padding: 4px 10px; border-radius: 4px; font-weight: 600; text-decoration: none;
        background: ${COLOR.panelGreen}; color: #fff; }
    #fd-wf-bar .fd-wf-btn:hover { background: ${COLOR.panelGreenHover}; }
    #fd-wf-bar .fd-wf-btn.fd-wf-soft { background: ${COLOR.panelGreenSoft}; color: ${COLOR.panelGreen}; }
    #fd-wf-bar .fd-wf-x { position: absolute; top: 4px; right: 6px; border: 0; background: none; font-size: 16px; cursor: pointer; color: ${COLOR.grey5}; }
    #fd-wf-bar .fd-wf-warn { color: ${COLOR.warning}; }
    #fd-wf-bar .fd-wf-picks { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; max-height: 40vh; overflow-y: auto; }
    #fd-wf-bar .fd-wf-pick { text-align: left; font: inherit; padding: 4px 8px; border: 1px solid ${COLOR.greenLine}; border-radius: 4px;
        background: #f6faf7; color: #1f2a24; cursor: pointer; }
    #fd-wf-bar .fd-wf-pick:hover { border-color: ${COLOR.panelGreen}; background: ${COLOR.panelGreenSoft}; }
    #fd-wf-bar .fd-wf-pick small { color: #5c6b62; }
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
        `← Back to FBref${p.teams && p.teams.length ? ` (${p.teams.join(' v ')})` : ''}`,
    );

// Day list: save every game; if we came from FBref, point to the game we're looking for.
function runDay() {
    const { date, games } = readDayPage();
    if (!date || !games.length) {
        console.info(`${LOG} No games read on this page.`);
        return;
    }
    const total = saveDay(date, games);
    console.info(`${LOG} Saved ${games.length} games for ${date} (${total} that day).`);

    const p = currentWorldfootballDetour();
    const lookingFor = p && p.teams && p.teams.length === 2 && p.date;
    if (!lookingFor) {
        bar(
            el(
                'span',
                {},
                el('b', {}, 'FBref Tools: '),
                `saved ${games.length} games for ${dottedDate(date)}. FBref head-to-head pages can now link to them.`,
            ),
            p ? el('div', { class: 'fd-wf-row' }, backLink(p)) : null,
        );
        return;
    }

    const fx = {
        date: p.date,
        utc: p.utc,
        women: p.women,
        homeNames: p.homeNames && p.homeNames.length ? p.homeNames : [p.teams[0]],
        awayNames: p.awayNames && p.awayNames.length ? p.awayNames : [p.teams[1]],
    };
    const g = findGame(fx, games);
    if (g) {
        // By its id the game is recognised on its head-to-head page too, which can use other names.
        saveWorldfootballDetour({ ...p, wfMatchId: g.id });
        const row = document.querySelector(`div.match[data-match_id="${g.id}"]`);
        if (row) {
            row.classList.add('fd-wf-target');
            row.scrollIntoView({ block: 'center' });
        }
        bar(
            el('div', {}, el('b', {}, 'FBref Tools: '), `found ${g.h} – ${g.a}.`),
            el(
                'div',
                { class: 'fd-wf-row' },
                el('a', { class: 'fd-wf-btn', href: g.u + 'head-to-head/' }, 'Open head-to-head →'),
                backLink(p),
            ),
        );
        return;
    }
    // Not recognised: offer the games at the same kick-off (or with one team matching) to pick from.
    // A pick teaches the script the worldfootball names, so the game is found by itself next time.
    const picks = candidateGames(fx, games);
    const choose = c => {
        const [h, a] = c.swapped
            ? [
                  [c.a, c.as],
                  [c.h, c.hs],
              ]
            : [
                  [c.h, c.hs],
                  [c.a, c.as],
              ];
        learnAlias(p.teams[0], h);
        learnAlias(p.teams[1], a);
        saveWorldfootballDetour({ ...p, wfMatchId: c.id });
        location.href = c.u + 'head-to-head/';
    };
    const kickoff = p.utc ? new Date(p.utc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    // Kick-offs late in the evening can sit on the neighbouring day in worldfootball's list.
    const near = [addDays(p.date, -1), addDays(p.date, 1)].filter(d => d !== date);
    bar(
        el('div', { class: 'fd-wf-warn' }, `Couldn't recognise ${p.teams.join(' v ')} in the ${dottedDate(date)} list.`),
        picks.length
            ? el(
                  'div',
                  {},
                  el('div', {}, `Is it one of these${kickoff ? ` (kick-off ${kickoff})` : ''}? Your pick is remembered.`),
                  el(
                      'div',
                      { class: 'fd-wf-picks' },
                      picks.map(c =>
                          el(
                              'button',
                              { class: 'fd-wf-pick', type: 'button', on: { click: () => choose(c) } },
                              `${c.h} – ${c.a} `,
                              el('small', {}, c.c),
                          ),
                      ),
                  ),
              )
            : null,
        el(
            'div',
            { class: 'fd-wf-row' },
            ...near.map(d => el('a', { class: 'fd-wf-btn fd-wf-soft', href: `/matches-today/dn${d}/` }, `Try ${dottedDate(d)}`)),
            backLink(p),
        ),
    );
}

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
    const sameGame = p && ((p.wfMatchId && p.wfMatchId === h.matchId) || (p.teams && p.teams.length === 2 && sameTeams(p.teams, h.teams)));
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
    if (sameGame) return [el('div', { class: 'fd-wf-row' }, Object.assign(backLink(p), { className: 'fd-wf-btn' }))];
    const use = () => {
        saveHistory(h, p.pairKey);
        location.href = backLink(p).href;
    };
    const [home, away] = p.teams || [];
    const question = home ? `Is this ${home} v ${away}, the game you came from?` : 'Are these the two teams you came from?';
    return [
        el('div', {}, question),
        el(
            'div',
            { class: 'fd-wf-row' },
            el('button', { class: 'fd-wf-btn', type: 'button', on: { click: use } }, 'Yes, use them there'),
            backLink(p),
        ),
    ];
}

export function runWorldfootball() {
    if (WORLDFOOTBALL_H2H_PAGES.test(location.pathname)) runH2H();
    else runDay();
}
