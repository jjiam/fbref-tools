// What other modules may import from infrastructure/dom/ (re-exports only).
export { MONTHS, addDays, dottedDate, isoFromParts, longDate, todayISO } from './dates.js';
export { cellText, clean, el, esc } from './dom.js';
export { COLOR, FONT, LAYER, addStyles, buttonColours, panelGreens, paper, paperPanel } from './look.js';
export { readTheme } from './theme.js';
export { formatOffset, utcClock, utcOffsetMinutes, utcStamp } from './time.js';
