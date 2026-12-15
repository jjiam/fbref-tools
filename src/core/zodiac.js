// Zodiac helpers (pure): sign names and degree text, whole-sign house from the package's cusps.

export const SIGNS = [
    'Aries',
    'Taurus',
    'Gemini',
    'Cancer',
    'Leo',
    'Virgo',
    'Libra',
    'Scorpio',
    'Sagittarius',
    'Capricorn',
    'Aquarius',
    'Pisces',
];
// Text-style glyphs (U+FE0E after each), so they don't turn into coloured emoji.
const SIGN_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'].map(g => g + String.fromCharCode(0xfe0e));

export const norm360 = x => ((x % 360) + 360) % 360;

// 263.2345 → { index: 8, name: 'Sagittarius', deg: 23, min: 14, text: "23°14′ Sagittarius" }
export function signOf(lon) {
    const l = norm360(lon);
    let index = Math.floor(l / 30);
    const inSign = l - index * 30;
    let deg = Math.floor(inSign);
    let min = Math.round((inSign - deg) * 60);
    if (min === 60) {
        min = 0;
        deg += 1;
    }
    if (deg === 30) {
        deg = 0;
        index = (index + 1) % 12;
    }
    return {
        index,
        name: SIGNS[index],
        glyph: SIGN_GLYPHS[index],
        deg,
        min,
        text: `${deg}°${String(min).padStart(2, '0')}′ ${SIGNS[index]}`,
    };
}

// Whole-sign houses: house n is the sign its cusp (from calculateHouses, cusps[1..12]) falls in.
export function houseFromCusps(lon, cusps) {
    const sign = Math.floor(norm360(lon) / 30);
    for (let n = 1; n <= 12; n++) if (Math.floor(norm360(cusps[n]) / 30) === sign) return n;
    return null;
}
