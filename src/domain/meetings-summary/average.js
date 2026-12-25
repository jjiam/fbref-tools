// Goals per game for each team over their past meetings — the goals each side scored against the other, spread evenly
// over the games they played each other. FBref's meetings, with a second figure when older ones are included.
import { el } from '../../infrastructure/dom/index.js';
import { bestSimilarity } from '../../shared/index.js';

// Its colours --fd-… come from the box it is in (domain/form/form-ui/box.js).
export const AVERAGE_CSS = `
#fd-form .fd-h2h-avg{margin-top:10px}
#fd-form .fd-h2h-v{min-width:42px;font-variant-numeric:tabular-nums}
#fd-form .fd-h2h-new{margin-left:auto;padding-left:10px;border-left:3px solid var(--fd-green);color:var(--fd-green);white-space:nowrap}
#fd-form .fd-h2h-new b{margin-right:6px}
#fd-form .fd-h2h-h .fd-h2h-newhead{color:var(--fd-green);font-weight:bold}
`;

// → { games, teams: [{ name, goals, avg }] } in the order the teams appear. Meetings without a plain score are left out.
export function goalAverages(meetings) {
    const played = meetings.filter(m => m.goals);
    const goals = new Map();
    for (const { home, away, goals: g } of played) {
        goals.set(home, (goals.get(home) || 0) + g[0]);
        goals.set(away, (goals.get(away) || 0) + g[1]);
    }
    const games = played.length;
    return { games, teams: [...goals].map(([name, g]) => ({ name, goals: g, avg: g / games })) };
}

// The two teams in the order of this game (home first), when the names can be told apart.
function inGameOrder(teams, game) {
    if (!game || teams.length !== 2) return teams;
    const homeFirst =
        bestSimilarity([game.home, ...(game.homeNames || [])], teams[0].name) >=
        bestSimilarity([game.home, ...(game.homeNames || [])], teams[1].name);
    return homeFirst ? teams : [teams[1], teams[0]];
}

// meetings: FBref's. game: { home, away, homeNames } or null. older: olderTotals() (summary.js) or null.
export function averageBlock(meetings, game, older = null) {
    const { games, teams } = goalAverages(meetings);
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
