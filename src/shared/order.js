// The order to sort texts in (ids, names, "2026-12-24" dates): list.sort(ascending) or list.sort(descending).
// Character by character, the same in every browser and language: keys of saved data are built with it, so it must not
// change. (localeCompare would follow the browser's language.)
export const ascending = (a, b) => {
    if (a === b) return 0;
    return a < b ? -1 : 1;
};
export const descending = (a, b) => ascending(b, a);
