// Women's competitions: which they are (by FBref's competition ID, the ID used throughout), and how they are marked.
import { FONT, addStyles, el } from '../infrastructure/dom/index.js';

// As FBref's competitions list marks them.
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

// "Champions League" → "Champions League (Women)"; names that already say so are left alone.
export const womenName = name =>
    /\b(women|womens|ladies|femenin[ao]|feminin[ao]|frauen|dames)\b|\(w\)/i.test(name) ? name : `${name} (Women)`;

// The W badge. It is also put on FBref's own headings, so !important: their styles must not win.
const BADGE_CSS = `
    .fbt-women { display: inline-block !important; margin-left: 6px !important; padding: 0 6px !important; border-radius: 4px !important;
        background: #ad1457 !important; color: #fff !important; font: bold 11px/17px ${FONT} !important; vertical-align: middle !important;
        letter-spacing: 0 !important; text-transform: none !important; }
`;
export function womenBadge() {
    addStyles('fd-women-css', BADGE_CSS);
    return el('span', { class: 'fbt-women', title: "Women's competition" }, 'W');
}

// Name plus badge, for places that show a competition.
export const womenLabel = name => [womenName(name), womenBadge()];
