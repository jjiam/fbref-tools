// DD (day of month) digit sums. Pure functions, no page access.
//   28 → 2+8 = 10 → 1+0 = 1      29 → 2+9 = 11 → 2

// Adds digits until one digit is left.
export function reduceToRoot(n) {
    while (n > 9) {
        n = String(n)
            .split('')
            .reduce((a, b) => a + Number.parseInt(b, 10), 0);
    }
    return n;
}

// Sum of the digits in a day string ("23" → 5); null when there are no digits.
export function getDDDigitSum(ddStr) {
    const digits = String(ddStr).replace(/\D/g, '');
    if (digits.length === 0) return null;
    return digits.split('').reduce((a, b) => a + Number.parseInt(b, 10), 0);
}

// Days 1–31 whose fully reduced digit sum equals targetRoot.
export function getMatchingDDs(targetRoot) {
    const matches = [];
    for (let i = 1; i <= 31; i++) {
        const raw = getDDDigitSum(String(i));
        if (reduceToRoot(raw) === targetRoot) matches.push(i);
    }
    return matches;
}

// Power date label for the current month and a day: "12-13".
export const powerLabel = (monthIndex, dd) => `${String(monthIndex + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
