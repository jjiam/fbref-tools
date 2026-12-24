// Women's competitions: which they are (by FBref's competition ID, the ID used throughout), and how they are marked.
import { el } from '../infrastructure/dom/index.js';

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
