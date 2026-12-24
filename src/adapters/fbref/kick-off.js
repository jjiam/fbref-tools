// Kick-off times in FBref's tables: the UTC moment is in data-venue-epoch (seconds).

// The kick-off in a row or cell (ms), or null when FBref gives none.
export function kickOffOf(node) {
    const time = node && node.querySelector('[data-venue-epoch]');
    const epoch = time ? Number(time.getAttribute('data-venue-epoch')) : Number.NaN;
    return epoch > 0 ? epoch * 1000 : null;
}
