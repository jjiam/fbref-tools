// FBref team links (/en/squads/<id>/[season/]<Full-Name>-Stats), shared by the daily and head-to-head readers.

const teamLink = cell => cell && cell.querySelector('a[href*="/en/squads/"]');

// Squad ID: /en/squads/01888db1/2025-2026/Emmen-Stats → "01888db1".
export function squadIdOf(cell) {
    const a = teamLink(cell);
    const m = a && a.getAttribute('href').match(/\/en\/squads\/([A-Za-z0-9]{8})\//);
    return m ? m[1] : null;
}

// Full team name: /en/squads/d609edc0/Internazionale-Stats → "Internazionale".
export function fullNameOf(cell) {
    const a = teamLink(cell);
    const m = a && a.getAttribute('href').match(/\/([^/]+)-Stats(?:$|[?#])/);
    return m ? decodeURIComponent(m[1]).replace(/-/g, ' ') : '';
}
