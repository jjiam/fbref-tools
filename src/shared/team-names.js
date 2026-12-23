// Learned team names ("Braga" = "S.C. Braga"), saved when you pick a game by hand on worldfootball.net.
// They count wherever team names are compared: odds, xG and worldfootball.
import { KEYS, readMap, write } from '../infrastructure/storage/index.js';

const aliasKey = n =>
    String(n || '')
        .trim()
        .toLowerCase();
const teamAliases = () => readMap(KEYS.teamAliases);

// The names plus any learned names for them.
export function withAliases(names) {
    const map = teamAliases();
    const out = names.filter(Boolean);
    names.forEach(n => (map[aliasKey(n)] || []).forEach(a => out.includes(a) || out.push(a)));
    return out;
}

export function learnAlias(fbrefName, otherNames) {
    if (!fbrefName) return;
    const map = teamAliases();
    const k = aliasKey(fbrefName);
    const list = new Set(map[k] || []);
    otherNames.filter(Boolean).forEach(n => list.add(n));
    map[k] = [...list];
    write(KEYS.teamAliases, map);
}
