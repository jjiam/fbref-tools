// The Form score: a team's last 5 results as one number from 0 to 1. It says how the results were, not what comes next.
// A win counts 1, a draw a half, a loss 0, so the average of all teams is 0.50. Newer results count more.
const VALUE = { W: 1, D: 0.5, L: 0 };
const WEIGHTS = [0.12, 0.16, 0.2, 0.24, 0.28]; // oldest first; together 1

const GOOD = 0.6; // from here on
const POOR = 0.4; // below this

// results: ['W', 'D', 'L', …], newest last → the score of the last 5, in two decimals, or null with fewer than 5.
/** @param {string[]} results */
export function formScore(results) {
    const last = results.slice(-WEIGHTS.length);
    if (last.length < WEIGHTS.length) return null;
    const score = last.reduce((sum, result, i) => sum + VALUE[result] * WEIGHTS[i], 0);
    return Math.round(score * 100) / 100;
}

/** @returns {'good'|'average'|'poor'} */
export function scoreLevel(score) {
    if (score >= GOOD) return 'good';
    return score < POOR ? 'poor' : 'average';
}
