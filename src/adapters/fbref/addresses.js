// FBref's addresses: which page is which, and links to them. (Team links: team-links.js.)
import { pairKey } from '../../shared/index.js';

export const FBREF = 'https://fbref.com';

// ── The day's matches: /en/matches/2026-12-13, or /en/matches/ for today ──
export const DAILY_PAGES = /^\/en\/matches\/?(\d{4}-\d{2}-\d{2}\/?)?$/;
export const dayPath = (date = '') => `/en/matches/${date}`;
export const dateOfDayPath = path => (String(path || '').match(/^\/en\/matches\/(\d{4}-\d{2}-\d{2})\/?$/) || [])[1] || null;

// ── Head-to-head: /en/stathead/matchup/teams/<team id>/<team id>/... ──
export const MATCHUP_PAGES = /^\/en\/stathead\/matchup\/teams\/[A-Za-z0-9]{8}\/[A-Za-z0-9]{8}(\/|$)/;
const MATCHUP_LINK = 'a[href*="/en/stathead/matchup/teams/"]';
/** @returns {HTMLAnchorElement[]} */
export const matchupLinks = (root = document) => /** @type {any} */ ([...root.querySelectorAll(MATCHUP_LINK)]);
/** The head-to-head link that was clicked, if it was one. @returns {HTMLAnchorElement | null} */
export const matchupLinkAt = target => (target instanceof Element ? target.closest(MATCHUP_LINK) : null);

// The two teams a head-to-head address is about, as the key used in storage (shared/pair-key.js).
export function keyFromHref(href) {
    const m = String(href || '').match(/\/en\/stathead\/matchup\/teams\/([A-Za-z0-9]{8})\/([A-Za-z0-9]{8})/);
    return m ? pairKey(m[1], m[2]) : null;
}

// ── Competitions: /en/comps/<id>/... ──
export const COMP_LINK = 'a[href*="/en/comps/"]';
export const compIdOfHref = href => (String(href || '').match(/\/en\/comps\/(\d+)\//) || [])[1] || null;
