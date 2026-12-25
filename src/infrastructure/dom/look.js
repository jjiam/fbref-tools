// What the features' styles have in common: colours, fonts, what lies on top of what, and how styles get on a page.
// A feature's own styles are beside it (…/styles.js, or in the file that draws it). A colour used by two of them is
// here, once; `npm run lint` checks that.

import { grainURL } from './theme.js';

export const COLOR = {
    // The boxes and buttons on the matches page, and figures added to FBref's own
    green: '#01371a',
    gold: '#d4af37',
    // The panels on head-to-head pages, dialogs, what can be clicked, the better side
    panelGreen: '#1d6b40',
    panelGreenHover: '#15532f',
    panelGreenSoft: '#e6f2ea',
    greenLine: '#c9dccf',
    greenTint: '#f4f8f5', // behind small boxes
    boxGrey: '#f9f9f9', // behind larger ones
    // Won and lost; what went wrong
    win: '#1a7f37',
    red: '#b42318',
    // xG: the away side is better
    awayBetter: '#a8431a',
    // Text, and less important text (both readable on white: 16:1 and 6.7:1)
    text: '#222',
    quiet: '#5c5c5c',
    // Lines around boxes, and lighter ones between rows
    line: '#ccc',
    rowLine: '#e0e0e0',
    // Quiet buttons
    buttonLine: '#9aa',
};

// The panels drawn on "paper" (DD, Astro): its colour on a light page, and their greens (all text ≥ 4.5:1 contrast).
const PAPER = '#f6f3ec';
const ON_LIGHT = {
    title: COLOR.panelGreen,
    fill: COLOR.panelGreen,
    fillHover: COLOR.panelGreenHover,
    soft: COLOR.panelGreenSoft,
    softHover: '#d3e9da',
    softText: COLOR.panelGreen,
    line: '#5f9e78',
    warn: '#8a5a00',
};
const ON_DARK = {
    title: '#7ad19b',
    fill: '#2a7a4b',
    fillHover: '#33905a',
    soft: '#203a2b',
    softHover: '#28503a',
    softText: '#9be0b5',
    line: '#4f9e70',
    warn: '#f0b35a',
};
export const panelGreens = dark => (dark ? ON_DARK : ON_LIGHT);

// The colours of the script's buttons; g: panelGreens(). Size and place belong to the feature.
export const buttonColours = (g = ON_LIGHT) => ({
    solid: `background: ${g.fill}; border-color: ${g.fill}; color: #fff;`,
    soft: `background: ${g.soft}; color: ${g.softText};`,
});

// Paper with fine noise (lighter grain on dark pages). t: readTheme().
const paperOf = t => `background-color: ${t.dark ? t.subtle : PAPER}; background-image: ${grainURL(t.dark ? 1 : 0, t.dark ? 0.06 : 0.1)};`;
export const LIGHT_PAPER = paperOf({ dark: false });

// A panel on paper, and its title. id: its selector; t: readTheme().
// Its other rules, and all that is different, come after this.
export const paperPanel = (id, t) => `
        ${id} { ${paperOf(t)}
               color: ${t.text}; font-family: ${t.font}; font-size: 13px; line-height: 1.5; text-align: left;
               border: 1px solid ${t.border}; border-top: 3px solid ${t.accent}; border-radius: 4px; padding: 16px 18px; margin: 0 0 20px; }
        ${id}, ${id} * { box-sizing: border-box; }
        ${id} .fd-title { margin: 0 0 12px; padding: 0; font-size: 16px; font-weight: bold; color: ${panelGreens(t.dark).title};
                         border: 0; background: none; }`;

export const FONT = 'system-ui,sans-serif';

// z-index, lowest first
export const LAYER = {
    matchBrowser: 99997,
    watchlistButton: 99998,
    watchlist: 99999,
    overPage: 2147483646, // dialogs, the message on worldfootball.net, the way back to the first tab
    wholePage: 2147483647, // the match browser's empty second tab
};

// Puts styles on the page; the same id again replaces them.
export function addStyles(id, css) {
    let style = document.getElementById(id);
    if (!style) {
        style = document.createElement('style');
        style.id = id;
        document.head.append(style);
    }
    if (style.textContent !== css) style.textContent = css;
}
