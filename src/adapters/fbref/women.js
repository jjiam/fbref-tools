// Telling women's competitions apart: FBref's daily page heads the Women's Champions League "Champions League".
import { el } from '../../infrastructure/dom/index.js';

// FBref competition IDs of women's competitions (FBref's competitions list marks them as women's).
export const WOMEN_COMPS = new Set(
    [
        // International
        106, 180, 161, 162, 158, 157, 156, 181,
        // England, Spain, France, Germany, Italy
        189, 230, 193, 183, 520, 208,
        // Other leagues
        196, 286, 296, 206, 893, 195, 185, 894, 187, 182, 884, 340,
    ].map(String),
);

const WOMEN_SQUAD = /\/en\/squads\/[0-9a-f]{8}\/[^/?#]*-Women-Stats/;
const SQUAD = /\/en\/squads\/[0-9a-f]{8}\//;
const COMP = /\/en\/comps\/(\d+)\//;

// Backup check for competitions not in the list: at least half the team links are women's squads.
function mostlyWomenSquads(root) {
    const links = [...root.querySelectorAll('a[href*="/en/squads/"]')].map(a => a.getAttribute('href') || '').filter(h => SQUAD.test(h));
    return links.length >= 2 && links.filter(h => WOMEN_SQUAD.test(h)).length * 2 >= links.length;
}

// A daily-page fixtures table.
export const isWomenTable = (table, compId) => WOMEN_COMPS.has(String(compId)) || mostlyWomenSquads(table);

// A head-to-head page (or part of it): a women's competition in its rows, else women's team links.
export function isWomenMatchup(root) {
    const comps = [...root.querySelectorAll('a[href*="/en/comps/"]')].map(a => ((a.getAttribute('href') || '').match(COMP) || [])[1]);
    return comps.some(id => id && WOMEN_COMPS.has(id)) || mostlyWomenSquads(root);
}

// "Champions League" → "Champions League (Women)"; names that already say so are left alone.
export const womenName = name =>
    /\b(women|womens|ladies|femenin[ao]|feminin[ao]|frauen|dames)\b|\(w\)/i.test(name) ? name : `${name} (Women)`;

// The W badge (inline style, so it looks the same on FBref's own headings and in our panels).
export const womenBadge = () =>
    el(
        'span',
        {
            class: 'fbt-women',
            title: "Women's competition",
            style:
                'display:inline-block;margin-left:6px;padding:0 6px;border-radius:4px;background:#ad1457;color:#fff;' +
                'font:bold 11px/17px system-ui,sans-serif;vertical-align:middle;letter-spacing:0;text-transform:none',
        },
        'W',
    );

// Name plus badge, for places that show a competition.
export const womenLabel = name => [womenName(name), womenBadge()];
