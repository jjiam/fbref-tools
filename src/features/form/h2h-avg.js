// Head-to-head page: goals per game for each team over the meetings in FBref's head-to-head table — the
// goals each side scored against the other, spread evenly over the games they played each other.
import { el } from '../../core/dom.js';
import { readHistory } from '../../fbref/matchup-page.js';
import { bestSimilarity } from '../../services/team-match.js';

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

// game: { home, away, homeNames } or null.
export function h2hBlock(table, game) {
    const { games, teams } = h2hAverages(table);
    const head = el(
        'div',
        { class: 'fd-form-h fd-h2h-h' },
        'Head-to-head average',
        el('small', {}, games ? `FBref table · ${games} meeting${games === 1 ? '' : 's'}` : 'FBref table'),
    );
    if (!games)
        return el(
            'div',
            { class: 'fd-h2h-avg' },
            head,
            el('p', { class: 'fd-form-note' }, 'No past meetings in FBref’s head-to-head table.'),
        );
    const both = teams.reduce((s, t) => s + t.goals, 0);
    return el(
        'div',
        { class: 'fd-h2h-avg' },
        head,
        inGameOrder(teams, game).map(t =>
            el(
                'div',
                { class: 'fd-form-row fd-h2h-row' },
                el('span', { class: 'fd-form-team' }, t.name),
                el('b', { class: 'fd-h2h-v', title: `${t.goals} goals in ${games} meetings` }, t.avg.toFixed(2)),
                el('span', { class: 'fd-form-sum' }, `goals per game (${t.goals} in ${games})`),
            ),
        ),
        el('div', { class: 'fd-form-note' }, `Both teams: ${(both / games).toFixed(2)} goals per game.`),
    );
}
