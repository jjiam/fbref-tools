// The rules for the saved list, on plain data: nothing is read from the page or written to storage here.
//   list   saved matches: { id, date, comp, home, away, time, score, notes, url, women?, savedAt?, power?, odds? }
//   info   a fixture row, as matchOf() gives it
//   look   info → { power, odds } known for it now (null when there is none)

// A fixture row as the reader gives it (adapters/fbref, readRow) → what the page's features need:
//   id, legacyId            the saved match's id, now and as version 4 built it (so earlier saves are still recognised)
//   record                  what is saved of it
//   h2hKey, compId, utc, homeNames, awayNames   for its power date, odds and xG
export function matchOf(row) {
    const { pageDate, comp, legacyComp, home, away, cellTexts, time, score, notes, url } = row;
    return {
        id: `${pageDate}|${comp}|${home}|${away}`,
        legacyId: `${pageDate}|${legacyComp}|${cellTexts[0]}|${cellTexts[1]}`,
        // women: shown as "(Women)" + W; not part of the id, so saved entries keep matching.
        record: { date: pageDate, comp, home, away, time, score, notes, url, ...(row.women ? { women: true } : {}) },
        h2hKey: row.h2hKey,
        compId: row.compId,
        utc: row.utc,
        homeNames: row.homeNames,
        awayNames: row.awayNames,
    };
}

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

// By date, time, competition and home team.
export function sortMatches(list) {
    const s = v => v || '';
    return [...list].sort(
        (a, b) =>
            s(a.date).localeCompare(s(b.date)) ||
            s(a.time).localeCompare(s(b.time)) ||
            s(a.comp).localeCompare(s(b.comp)) ||
            s(a.home).localeCompare(s(b.home)),
    );
}

// What is known of the result, or null for a game still to come.
export function resultText(m, today) {
    if (m.score) return `Score: ${m.score}` + (m.notes ? ` · ${m.notes}` : '');
    if (m.notes) return m.notes;
    return isPastMatch(m, today) ? "No result recorded (open that day's page to refresh)" : null;
}

export const isPastMatch = (m, today) => !!m.date && m.date < today;
export const withoutPast = (list, today) => list.filter(m => !isPastMatch(m, today));
