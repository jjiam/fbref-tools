// Wins, draws, losses and goals of two teams over a list of meetings. Pure.

// entries: meetings (domain/past-meetings), [{ home, away, goals }] with the two teams' names; names: [A, B].
// → { games, teams: [{ name, w, d, l, goals }, …] } in the order of `names`. Meetings with another name or no score are skipped.
export function tally(entries, names) {
    const t = names.map(name => ({ name, w: 0, d: 0, l: 0, goals: 0 }));
    const by = new Map(t.map(x => [x.name, x]));
    let games = 0;
    for (const e of entries) {
        const H = by.get(e.home);
        const A = by.get(e.away);
        if (!e.goals || !H || !A || H === A) continue;
        const [h, a] = e.goals;
        games++;
        H.goals += h;
        A.goals += a;
        if (h > a) {
            H.w++;
            A.l++;
        } else if (h < a) {
            A.w++;
            H.l++;
        } else {
            H.d++;
            A.d++;
        }
    }
    return { games, teams: t };
}
