// Puts one text in place of another, as whole words only: "Nice" is not in "Nicely", but it is in "OGC Nice".
const escaped = text => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// pairs: [[text, what to show instead]]; the longest text goes first ("Dundee United" before "Dundee").
// → a function from text to text
export function swapper(pairs) {
    const known = new Map(pairs.filter(([text]) => text && text.length > 1));
    if (!known.size) return text => text;
    const any = [...known.keys()]
        .sort((a, b) => b.length - a.length)
        .map(escaped)
        .join('|');
    const words = new RegExp(`(?<![\\p{L}\\p{N}])(?:${any})(?![\\p{L}\\p{N}])`, 'gu');
    return text => text.replace(words, found => known.get(found));
}
