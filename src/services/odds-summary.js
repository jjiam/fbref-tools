// Turns one The Odds API event into the compact form we store:
// average + best price per 1X2 outcome, and double chance worked out from each bookmaker's 1X2.

const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
export const round2 = x => Math.round(x * 100) / 100;

// Double chance from two 1X2 prices: what you get by splitting a stake across both outcomes (dutching).
export const dutch = (a, b) => 1 / (1 / a + 1 / b);

export function summarize(e) {
    const books = e.bookmakers || [];
    const pick = (mkey, name, point) => {
        const prices = [];
        let best = null;
        for (const b of books) {
            const m = (b.markets || []).find(x => x.key === mkey);
            const o = m && (m.outcomes || []).find(x => x.name === name && (point === undefined || x.point === point));
            if (o && o.price > 1) {
                prices.push(o.price);
                if (!best || o.price > best.price) best = { price: o.price, book: b.title };
            }
        }
        return prices.length ? { avg: Math.round(avg(prices) * 100) / 100, best, n: prices.length } : null;
    };
    const out = { id: e.id, home: e.home_team, away: e.away_team, start: e.commence_time, books: books.length };
    const home = pick('h2h', e.home_team);
    const draw = pick('h2h', 'Draw');
    const away = pick('h2h', e.away_team);
    if (home || draw || away) out.h2h = { home, draw, away };

    // Double chance, worked out per bookmaker from its own 1X2 prices, then averaged.
    const sets = { homeDraw: [], homeAway: [], drawAway: [] };
    const bestOf = { homeDraw: null, homeAway: null, drawAway: null };
    for (const b of books) {
        const m = (b.markets || []).find(x => x.key === 'h2h');
        const price = name => {
            const o = m && (m.outcomes || []).find(x => x.name === name);
            return o && o.price > 1 ? o.price : null;
        };
        const h = price(e.home_team),
            d = price('Draw'),
            a = price(e.away_team);
        if (!h || !d || !a) continue;
        const add = (k, v) => {
            sets[k].push(v);
            if (!bestOf[k] || v > bestOf[k].price) bestOf[k] = { price: round2(v), book: b.title };
        };
        add('homeDraw', dutch(h, d));
        add('homeAway', dutch(h, a));
        add('drawAway', dutch(d, a));
    }
    if (sets.homeDraw.length) {
        const one = k => ({ avg: round2(avg(sets[k])), best: bestOf[k], n: sets[k].length });
        out.dc = { homeDraw: one('homeDraw'), homeAway: one('homeAway'), drawAway: one('drawAway') };
    }
    return out;
}
