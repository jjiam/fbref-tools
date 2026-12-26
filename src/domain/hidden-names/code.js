// The code shown in place of a team name: four letters and digits, without those that look alike (I, O, 0, 1).
const SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LENGTH = 4;

// A number from any text; one other letter gives quite another number. (FNV-1a, with a last stir.)
function numberOf(text) {
    let n = 0x811c9dc5;
    for (const sign of text) n = Math.imul(n ^ sign.codePointAt(0), 0x01000193);
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
    n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
    return (n ^ (n >>> 15)) >>> 0;
}

// The same for a team all day, on every page; another one on another day, and in another browser (its own secret), so that
// codes can't be learned.
export function codeOf(name, date, secret) {
    const n = numberOf(`${secret}|${date}|${name}`);
    return Array.from({ length: LENGTH }, (_, i) => SIGNS[(n >>> (5 * i)) % SIGNS.length]).join('');
}
