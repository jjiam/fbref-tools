// FBref team links (/en/squads/<id>/[season/]<Full-Name>-Stats), shared by the readers.
import { cellText } from '../../infrastructure/dom/index.js';

const teamLink = cell => cell && cell.querySelector('a[href*="/en/squads/"]');

// Squad ID: /en/squads/01888db1/2025-2026/Emmen-Stats → "01888db1".
export function squadIdOf(cell) {
    const a = teamLink(cell);
    const m = a && a.getAttribute('href').match(/\/en\/squads\/([A-Za-z0-9]{8})\//);
    return m ? m[1] : null;
}

// Full team name: /en/squads/d609edc0/Internazionale-Stats → "Internazionale".
export function fullNameOfPath(path) {
    const m = String(path || '').match(/\/([^/]+)-Stats(?:$|[?#])/);
    return m ? decodeURIComponent(m[1]).replace(/-/g, ' ') : '';
}
export const fullNameOf = cell => fullNameOfPath(teamLink(cell)?.getAttribute('href'));

// The team a cell links to → { id, name, path (its team page) } or null.
export function teamOf(cell) {
    const link = teamLink(cell);
    const id = squadIdOf(cell);
    if (!link || !id) return null;
    return { id, name: cellText(link), path: new URL(link.getAttribute('href'), location.origin).pathname };
}
