// Turns one The Odds API event into the compact form we store: the first bookmaker in the order that prices all of
// 1·X·2 gives the odds and is named as the source (1xBet first, Marathonbet only where 1xBet has none).
// Double chance is worked out from 1X2 prices (dutching).

const round2 = x => Math.round(x * 100) / 100;

// Double chance from two 1X2 prices: what you get by splitting a stake across both outcomes (dutching).
export const dutch = (a, b) => 1 / (1 / a + 1 / b);

// Every game of an answer in the stored form. A game that can't be read is left out: the others are paid for.
export function readGames(games, toStored) {
    return games.flatMap(game => {
        try {
            return [toStored(game)];
        } catch (err) {
            console.warn('[FBref Tools] A game in the odds answer could not be read:', err, game);
            return [];
        }
    });
}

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

// The stored form (also used for OddsPapi): one bookmaker's prices, 1X2 and double chance.
export function priced(game, { h, d, a }, source) {
    return {
        ...game,
        source,
        h2h: { home: round2(h), draw: round2(d), away: round2(a) },
        dc: { homeDraw: round2(dutch(h, d)), homeAway: round2(dutch(h, a)), drawAway: round2(dutch(d, a)) },
    };
}

// order: bookmaker keys, first choice first. names: key → name shown (so both providers name a bookmaker the same way).
// → the stored form, without h2h when none of them prices the game.
export function summarize(e, order, names = {}) {
    const base = { id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time };
    for (const key of order) {
        const b = (e.bookmakers || []).find(x => x.key === key);
        const p = b && bookPrices(e, b);
        if (p) return priced(base, p, names[key] || b.title);
    }
    return base;
}
