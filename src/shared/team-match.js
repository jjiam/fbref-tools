// Matching team names across FBref, The Odds API and worldfootball.net (pure functions, no storage).

// Club-type prefixes and filler words, ignored when comparing ("S.C. Braga" = "Braga").
const STOP = new Set([
    // Women's-team suffixes: FBref writes "Manchester City", odds feeds "Manchester City Women".
    'women',
    'womens',
    'ladies',
    'femenino',
    'feminino',
    'frauen',
    'fc',
    'afc',
    'cf',
    'sc',
    'ac',
    'ssc',
    'as',
    'cd',
    'ud',
    'rcd',
    'sv',
    'vfl',
    'vfb',
    'tsg',
    'fk',
    'sk',
    'bk',
    'sl',
    'gd',
    'ss',
    'us',
    'nk',
    'hnk',
    'gnk',
    'kv',
    'krc',
    'kaa',
    'rsc',
    'bsc',
    'pfc',
    'ofk',
    'rc',
    'sd',
    'ks',
    'cs',
    'ca',
    'se',
    'ec',
    'cr',
    'ad',
    'rb',
    'spvgg',
    'club',
    'clube',
    'de',
    'del',
    'da',
    'do',
    'the',
    'and',
    'calcio',
    '1',
]);
const TOKEN_ALIASES = { utd: 'united', munchen: 'munich', st: 'saint', dep: 'deportivo' };
const NAME_ALIASES = {
    'nott ham forest': 'nottingham forest',
    wolves: 'wolverhampton wanderers',
    spurs: 'tottenham hotspur',
    'paris s g': 'paris saint germain',
    psg: 'paris saint germain',
    internazionale: 'inter milan',
    qpr: 'queens park rangers',
    'sporting cp': 'sporting lisbon',
    'athletic club': 'athletic bilbao',
    'mk dons': 'milton keynes dons',
};

// Letters that Unicode decomposition leaves as they are ("Køge", "Łódź", "Gießen").
const FOLD = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', đ: 'd', ł: 'l', ı: 'i', þ: 'th', ð: 'd' };

const normCache = new Map();

// Name → list of comparable words (accents, punctuation and filler words removed, aliases applied).
export function norm(name) {
    if (normCache.has(name)) return normCache.get(name);
    let s = String(name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[øæœßđłıþð]/g, c => FOLD[c])
        // Dotted initials are one word: "S.C." / "S.C" → "sc", "A.F.C." → "afc".
        .replace(/\b[a-z](?:\.[a-z])+\.?(?![a-z])/g, m => m.replace(/\./g, ''))
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    // Spaced initials are one word too: "s c braga" → "sc braga".
    s = s.replace(/\b[a-z](?: [a-z]\b)+/g, m => m.replace(/ /g, ''));
    s = NAME_ALIASES[s] || s;
    const toks = s
        .split(' ')
        .map(t => TOKEN_ALIASES[t] || t)
        .filter(t => t && !STOP.has(t));
    normCache.set(name, toks);
    return toks;
}

const sameWord = (x, y) =>
    x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x) || x.endsWith(y) || y.endsWith(x)));

// Similarity 0–1 on words (Dice); a 4+ letter word also matches a word it starts or ends.
// When every word of the shorter name is in the longer one ("Braga" in "Sporting Clube de Braga"),
// the score is at least 0.8.
export function similarity(a, b) {
    const A = norm(a),
        B = norm(b);
    if (!A.length || !B.length) return 0;
    if (A.join('') === B.join('')) return 1; // "HamKam" = "Ham-Kam", "Bodoglimt" = "Bodo/Glimt"
    const used = new Set();
    let hit = 0;
    for (const x of A) {
        const j = B.findIndex((y, idx) => !used.has(idx) && sameWord(x, y));
        if (j >= 0) {
            used.add(j);
            hit++;
        }
    }
    const dice = (2 * hit) / (A.length + B.length);
    const shorter = A.length <= B.length ? A : B;
    const contained = hit === shorter.length && shorter.some(t => t.length >= 3);
    return contained ? Math.max(dice, 0.8) : dice;
}

// Best score over every name variant (short name, full name from the team link, learned aliases).
export const bestSimilarity = (names, other) => Math.max(0, ...names.filter(Boolean).map(n => similarity(n, other)));
