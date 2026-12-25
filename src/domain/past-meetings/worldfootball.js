// Reading worldfootball.net pages. Everything that depends on their markup lives here.
//   Day list:      /matches-today/  or  /matches-today/dnYYYY-MM-DD/   (also /matches-today/cy<country>/)
//   Head-to-head:  /match-report/co50/<competition>/ma12136399/<home>_<away>/head-to-head/

import { clean } from '../../infrastructure/dom/index.js';

export const WORLDFOOTBALL = 'https://www.worldfootball.net';
export const WORLDFOOTBALL_DAY_PAGES = /^\/matches-today(\/.*)?$/;
export const WORLDFOOTBALL_H2H_PAGES = /^\/match-report\/[^/]+\/[^/]+\/ma\d+\/[^/]+\/head-to-head\/?$/;

const text = (root, sel) => {
    const n = root.querySelector(sel);
    return n ? clean(n.textContent) : '';
};
const teamId = a => {
    const m = a && (a.getAttribute('href') || '').match(/\/teams\/(te\d+)\//);
    return m ? m[1] : null;
};

// "13.10.2006" → "2006-10-13"
function isoFromDotted(s) {
    const m = String(s || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

// Match-report link without "live-commentary/" etc.: "/match-report/co50/x/ma123/a_b/"
function reportPath(href) {
    const m = String(href || '').match(/(\/match-report\/[^/]+\/[^/]+\/ma\d+\/[^/]+\/)/);
    return m ? m[1] : null;
}

// The date a day list shows (YYYY-MM-DD).
function dayPageDate(doc = document, path = location.pathname) {
    const m = path.match(/\/dn(\d{4}-\d{2}-\d{2})\/?/);
    if (m) return m[1];
    const cur = doc.querySelector('.jSlider li.current');
    if (cur) {
        const d = text(cur, '.day'),
            mo = text(cur, '.month').replace('.', ''),
            y = text(cur, '.year');
        if (d && mo && y) return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return null;
}

// Every game on a day list, with its competition.
// Each: { id, t (UTC ms), tk (kick-off time known), h, a (full names), hs, as (short names), c (competition), g (gender), u (report path) }
export function readDayPage(doc = document, path = location.pathname) {
    const root = doc.querySelector('#hs-content') || doc;
    const games = [];
    let comp = '';
    root.querySelectorAll('.competition-head, div.match[data-match_id]').forEach(n => {
        if (n.classList.contains('competition-head')) {
            comp = text(n, ':scope > a') || clean(n.textContent);
            return;
        }
        const link = n.querySelector('.match-result a[href]') || n.querySelector('.match-more a[href]');
        const u = link && reportPath(link.getAttribute('href'));
        const h = text(n, '.team-name-home') || text(n, '.team-shortname-home');
        const a = text(n, '.team-name-away') || text(n, '.team-shortname-away');
        const t = Date.parse(n.getAttribute('data-datetime') || '');
        if (!u || !h || !a) return;
        games.push({
            id: n.getAttribute('data-match_id'),
            t: Number.isNaN(t) ? null : t,
            tk: !n.querySelector('.match-time-unknown') && !Number.isNaN(t),
            h,
            a,
            hs: text(n, '.team-shortname-home'),
            as: text(n, '.team-shortname-away'),
            c: comp,
            g: n.getAttribute('data-gender') || '',
            u,
        });
    });
    return { date: dayPageDate(doc, path), games };
}

// A head-to-head page: the game it belongs to, the two teams and every finished meeting.
// Each match: { id, date (local YYYY-MM-DD), t (UTC ms), rec (end time recorded), home, away (team ids), hg, ag, comp }
export function readH2HPage(doc = document, path = location.pathname) {
    const board = doc.querySelector('.hs-scoreboard [data-match_id]');
    const side = (root, which) => {
        const a = root && root.querySelector(`.team-shortname-${which} a[href*="/teams/"]`);
        return a ? { id: teamId(a), name: clean(a.textContent) } : null;
    };
    let teams = board ? [side(board, 'home'), side(board, 'away')] : [null, null];

    const seen = new Set();
    const rows = [];
    (doc.querySelector('#hs-content') || doc).querySelectorAll('tr.match[data-match_id]').forEach(r => {
        const id = r.getAttribute('data-match_id');
        if (seen.has(id)) return; // the "biggest wins" box repeats some games
        seen.add(id);
        if (!r.classList.contains('finished')) return;
        const score = text(r, '.match-result a').match(/^(\d+):(\d+)$/);
        const home = side(r, 'home'),
            away = side(r, 'away');
        const date = isoFromDotted(text(r, '.match-date'));
        if (!score || !home || !away || !date) return;
        const t = Date.parse(r.getAttribute('data-datetime') || '');
        rows.push({
            id,
            date,
            t: Number.isNaN(t) ? null : t,
            rec: r.hasAttribute('data-datetime_end'),
            home: home.id,
            away: away.id,
            hg: +score[1],
            ag: +score[2],
            comp: text(r, '.season-name'),
            _names: [home, away],
        });
    });

    // No scoreboard: take the teams from the first meeting.
    if ((!teams[0] || !teams[1]) && rows.length) teams = rows[0]._names;
    const ids = new Set(teams.filter(Boolean).map(x => x.id));
    // eslint-disable-next-line no-unused-vars -- _names is dropped on purpose
    const matches = rows.filter(m => ids.has(m.home) && ids.has(m.away)).map(({ _names, ...m }) => m);
    matches.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));

    const m = path.match(/\/ma(\d+)\//);
    return {
        matchId: board ? board.getAttribute('data-match_id') : m ? m[1] : null,
        utc: board ? Date.parse(board.getAttribute('data-datetime') || '') || null : null,
        teams: teams.every(Boolean) ? teams : null,
        matches,
        url: path,
    };
}
