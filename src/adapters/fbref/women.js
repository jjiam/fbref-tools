// Telling women's competitions apart on a page: FBref heads the Women's Champions League just "Champions League".
import { WOMEN_COMPS } from '../../shared/index.js';
import { COMP_LINK, compIdOfHref } from './addresses.js';

const WOMEN_SQUAD = /\/en\/squads\/[0-9a-f]{8}\/[^/?#]*-Women-Stats/;
const SQUAD = /\/en\/squads\/[0-9a-f]{8}\//;

// Backup check for competitions not in the list: at least half the team links are women's squads.
function mostlyWomenSquads(root) {
    const links = [...root.querySelectorAll('a[href*="/en/squads/"]')].map(a => a.getAttribute('href') || '').filter(h => SQUAD.test(h));
    return links.length >= 2 && links.filter(h => WOMEN_SQUAD.test(h)).length * 2 >= links.length;
}

// A daily-page fixtures table.
export const isWomenTable = (table, compId) => WOMEN_COMPS.has(String(compId)) || mostlyWomenSquads(table);

// A head-to-head page (or part of it): a women's competition in its rows, else women's team links.
export function isWomenMatchup(root) {
    const comps = [...root.querySelectorAll(COMP_LINK)].map(a => compIdOfHref(a.getAttribute('href')));
    return comps.some(id => id && WOMEN_COMPS.has(id)) || mostlyWomenSquads(root);
}
