// Which two teams a head-to-head page is about: their two FBref team IDs, sorted, so either team order gives the same key.
export const pairKey = (a, b) => (a && b ? [a, b].sort().join('/') : null);

export function keyFromHref(href) {
    const m = String(href || '').match(/\/en\/stathead\/matchup\/teams\/([A-Za-z0-9]{8})\/([A-Za-z0-9]{8})/);
    return m ? pairKey(m[1], m[2]) : null;
}
