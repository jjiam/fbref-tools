// Turns one The Odds API event into the compact form we store: the first bookmaker in the order that prices all of
// 1·X·2 gives the odds and is named as the source (1xBet first, Marathonbet only where 1xBet has none).
// Double chance is worked out from 1X2 prices (dutching).

const round2 = x => Math.round(x * 100) / 100;

// Double chance from two 1X2 prices: what you get by splitting a stake across both outcomes (dutching).
export const dutch = (a, b) => 1 / (1 / a + 1 / b);

// One bookmaker's 1·X·2 for an event, or null if it doesn't price all three.
function bookPrices(e, b) {
    const m = (b.markets || []).find(x => x.key === 'h2h');
    const price = name => {
        const o = m && (m.outcomes || []).find(x => x.name === name);
        return o && o.price > 1 ? o.price : null;
    };
    const h = price(e.home_team),
        d = price('Draw'),
        a = price(e.away_team);
    return h && d && a ? { h, d, a } : null;
}

// Single-bookmaker form (also used for OddsPapi): avg = best = the price, n = 1.
export function singleBook(base, { h, d, a }, book) {
    const one = p => ({ avg: round2(p), best: { price: round2(p), book }, n: 1 });
    return {
        ...base,
        books: 1,
        source: book,
        h2h: { home: one(h), draw: one(d), away: one(a) },
        dc: { homeDraw: one(dutch(h, d)), homeAway: one(dutch(h, a)), drawAway: one(dutch(d, a)) },
    };
}

// order: bookmaker keys, first choice first. names: key → name shown (so both providers name a bookmaker the same way).
// → the stored form, without h2h when none of them prices the game.
export function summarize(e, order, names = {}) {
    const base = { id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time, books: 0 };
    for (const key of order) {
        const b = (e.bookmakers || []).find(x => x.key === key);
        const p = b && bookPrices(e, b);
        if (p) return singleBook(base, p, names[key] || b.title);
    }
    return base;
}
