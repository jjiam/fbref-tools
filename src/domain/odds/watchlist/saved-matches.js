// The rules for the saved list, on plain data: nothing is read from the page or written to storage here.
//   list   saved matches: { id, date, comp, home, away, time, score, notes, url, women?, savedAt?, power?, odds? }
//   info   a fixture row as read from the page: { id, legacyId, record }
//   look   info → { power, odds } known for it now (null when there is none)

// The list with the match added, or without it if it was saved. → { list, added }
export function toggleMatch(list, info, look, now = Date.now()) {
    if (list.some(m => m.id === info.id)) return { list: list.filter(m => m.id !== info.id), added: false };
    return { list: [...list, { id: info.id, ...info.record, savedAt: now, ...known(look(info)) }], added: true };
}

// Saved matches brought up to date with their rows on the page: score, notes, time and link, ⚡ and odds, and the id if
// it is still in the old form. What a row doesn't know (power, odds, a link) stays as saved. → the new list, or null
// when nothing changed.
export function updateMatches(list, infos, look) {
    const next = [...list];
    let changed = false;
    for (const info of infos) {
        const i = next.findIndex(m => m.id === info.id || m.id === info.legacyId);
        if (i < 0) continue;
        const old = next[i];
        const merged = { ...old, ...info.record, id: info.id, url: info.record.url || old.url || '', ...known(look(info)) };
        if (JSON.stringify(merged) === JSON.stringify(old)) continue;
        next[i] = merged;
        changed = true;
    }
    return changed ? next : null;
}

const known = found => Object.fromEntries(Object.entries(found).filter(([, value]) => value));

export const isPastMatch = (m, today) => !!m.date && m.date < today;
export const withoutPast = (list, today) => list.filter(m => !isPastMatch(m, today));
