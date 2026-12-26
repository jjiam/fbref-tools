// The scorebox at the top of a head-to-head page: per team, FBref's counts of wins, draws, losses and goals.

const KINDS = { win: 'w', draw: 'd', loss: 'l', goal: 'goals' };

// The teams' crests, as a CSS selector.
export const TEAM_PICTURES = 'img.teamlogo';

export const scoreboxTeamNames = () => [...document.querySelectorAll('#sb_h2h .scorebox_team strong a')].map(a => a.textContent);

// → { boxes: [{ box, name, counts: [{ line, kind: 'w'|'d'|'l'|'goals', n }] }], meta }
//   box, line and meta (the box between the teams, or null) are elements, for adding to them.
//   counts is empty when the two teams have not met.
export function readScorebox() {
    const boxes = [...document.querySelectorAll('#sb_h2h .scorebox_team')].flatMap(box => {
        const link = box.querySelector('strong a');
        return link ? [{ box, name: link.textContent.trim(), counts: countsOf(box) }] : [];
    });
    return { boxes, meta: document.querySelector('#sb_h2h .scorebox_meta') };
}

// "3 wins", "1 draw", "11 goals": one <div> each.
function countsOf(box) {
    return [...box.children].flatMap(line => {
        const m = line.tagName === 'DIV' && line.textContent.trim().match(/^(\d+)\s+(win|draw|loss|goal)/);
        return m ? [{ line, kind: KINDS[m[2]], n: Number(m[1]) }] : [];
    });
}
