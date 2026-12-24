// Which two teams a head-to-head page is about: their two FBref team IDs, sorted, so either team order gives the same key.
export const pairKey = (a, b) => (a && b ? [a, b].sort().join('/') : null);
