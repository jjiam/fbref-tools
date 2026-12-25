// What differs between two measurements of the same page. An element: { key, box: [x, y, width, height], look: { … } },
// x and y within the measured element around it.
const MOST_NAMED = 4;

const SIDES = ['right', 'down', 'wider', 'taller'];
const BACK = ['left', 'up', 'narrower', 'shorter'];
// [20, 0, 0, -2] → "20 px right, 2 px lower"
function inWords(change) {
    const parts = change.map((n, i) => (n ? `${Math.abs(n)} px ${n > 0 ? SIDES[i] : BACK[i]}` : ''));
    return parts.filter(Boolean).join(', ');
}

const short = text => (text.length > 90 ? `${text.slice(0, 40)}…` : text);
const round = n => Math.round(n * 10) / 10;
const changeOf = (before, after) => after.box.map((n, i) => round(n - before.box[i]));
const looksOf = (before, after) =>
    Object.keys(after.look)
        .filter(name => after.look[name] !== before.look[name])
        .map(name => `${name}: ${short(before.look[name])} → ${short(after.look[name])}`);

// Elements with the same difference are told once, with the first few of them by name.
function grouped(pairs) {
    const groups = new Map();
    for (const [text, key] of pairs) groups.set(text, [...(groups.get(text) || []), key]);
    return [...groups].map(([text, keys]) => {
        const more = keys.length > MOST_NAMED ? `, and ${keys.length - MOST_NAMED} more` : '';
        return `${text} (${keys.length}): ${keys.slice(0, MOST_NAMED).join(', ')}${more}`;
    });
}

// → lines of text; none when nothing differs
export function layoutDiff(before, after) {
    const old = new Map(before.map(e => [e.key, e]));
    const now = new Map(after.map(e => [e.key, e]));
    const both = after.filter(e => old.has(e.key));
    return grouped([
        ...before.filter(e => !now.has(e.key)).map(e => ['gone', e.key]),
        ...after.filter(e => !old.has(e.key)).map(e => ['new', e.key]),
        ...both.map(e => [inWords(changeOf(old.get(e.key), e)), e.key]).filter(([text]) => text),
        ...both.flatMap(e => looksOf(old.get(e.key), e).map(text => [text, e.key])),
    ]);
}
