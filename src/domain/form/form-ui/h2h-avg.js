// Head-to-head page: goals per game for each team over the meetings in FBref's head-to-head table — the
// goals each side scored against the other, spread evenly over the games they played each other.
import { el } from '../../../infrastructure/dom/dom.js';
import { readHistory } from '../../../adapters/fbref/matchup-page.js';
import { bestSimilarity } from '../../../shared/team-match.js';

// Played meetings in the table → { games, teams: [{ name, goals, avg }] } (table order).
export function h2hAverages(table) {
    const goals = new Map();
    let games = 0;
    for (const m of readHistory(table).matches) {
        const [h, a] = String(m.score)
            .replace(/[–—]/g, '-')
            .split('-')
            .map(x => parseInt(x, 10));
        if (isNaN(h) || isNaN(a)) continue;
        games++;
        goals.set(m.home, (goals.get(m.home) || 0) + h);
        goals.set(m.away, (goals.get(m.away) || 0) + a);
    }
    const teams = [...goals].map(([name, g]) => ({ name, goals: g, avg: games ? g / games : 0 }));
    return { games, teams };
}

// The two teams in the order of this game (home first), when the names can be told apart.
function inGameOrder(teams, game) {
    if (!game || teams.length !== 2) return teams;
    const homeFirst =
        bestSimilarity([game.home, ...(game.homeNames || [])], teams[0].name) >=
        bestSimilarity([game.home, ...(game.homeNames || [])], teams[1].name);
    return homeFirst ? teams : [teams[1], teams[0]];
}

// game: { home, away, homeNames } or null. older: olderTotals() or null (adds a column beside FBref's numbers).
export function h2hBlock(table, game, older = null) {
    const { games, teams } = h2hAverages(table);
    const head = el(
        'div',
        { class: 'fd-form-h fd-h2h-h' },
        'Head-to-head average',
        el('small', {}, games ? `FBref table · ${games} meeting${games === 1 ? '' : 's'}` : 'FBref table'),
        older ? el('small', { class: 'fd-h2h-newhead' }, `with worldfootball · ${games + older.extra.games} meetings`) : null,
    );
    if (!games && !older)
        return el(
            'div',
            { class: 'fd-h2h-avg' },
            head,
            el('p', { class: 'fd-form-note' }, 'No past meetings in FBref’s head-to-head table.'),
        );
    // No meeting in FBref's table, but some from worldfootball: the teams come from there, FBref's column stays empty.
    const shown = games ? teams : older.extra.teams.map(t => ({ name: t.name, goals: 0, avg: 0 }));
    const both = teams.reduce((s, t) => s + t.goals, 0);
    const more = name => (older ? older.extra.teams.find(x => x.name === name) : null);
    const allGames = older ? games + older.extra.games : games;
    const allBoth = older ? both + older.extra.teams.reduce((s, t) => s + t.goals, 0) : both;
    return el(
        'div',
        { class: 'fd-h2h-avg' },
        head,
        inGameOrder(shown, game).map(t =>
            el(
                'div',
                { class: 'fd-form-row fd-h2h-row' },
                el('span', { class: 'fd-form-team' }, t.name),
                el('b', { class: 'fd-h2h-v', title: `${t.goals} goals in ${games} meetings` }, games ? t.avg.toFixed(2) : '–'),
                el('span', { class: 'fd-form-sum' }, games ? `goals per game (${t.goals} in ${games})` : 'no meetings on FBref'),
                more(t.name)
                    ? el(
                          'span',
                          { class: 'fd-h2h-new', title: `FBref's table plus ${older.added} older meetings from worldfootball` },
                          el('b', {}, ((t.goals + more(t.name).goals) / allGames).toFixed(2)),
                          `(${t.goals + more(t.name).goals} in ${allGames})`,
                      )
                    : null,
            ),
        ),
        el(
            'div',
            { class: 'fd-form-note' },
            games ? `Both teams: ${(both / games).toFixed(2)} goals per game.` : 'Both teams: no meetings on FBref',
            older ? el('span', { class: 'fd-h2h-newhead' }, ` · with worldfootball: ${(allBoth / allGames).toFixed(2)}`) : null,
        ),
    );
}
