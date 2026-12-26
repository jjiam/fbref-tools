// Hidden team names on a head-to-head page: which texts tell who plays, and the eye in the box.
import { addStyles, todayISO } from '../infrastructure/dom/index.js';
import { onChange } from '../infrastructure/storage/index.js';
import { TEAM_PICTURES, keyFromHref, tellingTexts } from '../adapters/fbref/index.js';
import { bestSimilarity, withAliases } from '../shared/index.js';
import {
    HIDDEN_NAMES_CSS,
    createCover,
    eyeButton,
    isHidden,
    isHiding,
    shownNames,
    swapper,
    toggleNames,
} from '../domain/hidden-names/index.js';
import { matchHistory } from '../domain/past-meetings/index.js';

const HIDDEN = 'fd-names-hidden'; // on the page while its names are hidden
// Hover texts that name other teams, or this one in another site's words: last results, and the names on xGaura.
const SILENT = '.fd-fm, .fd-xg-n';
// Where the ground was found: its name and town. (Astro)
const MUTE = '.fa-place .fa-note';

// The match as on the day's matches page, so that it has the same codes, and the same names shown or hidden.
function matchOf(game, table) {
    if (game) return { id: game.matchId || `${game.date}|${keyFromHref(location.pathname)}`, ...game };
    const [home, away] = matchHistory(table).teams;
    const date = todayISO();
    return { id: `${date}|${keyFromHref(location.pathname)}`, date, home, away };
}

// What to show for each text that tells who plays: a code, or a dash for a ground.
function swapsFor(match, shown, table) {
    const own = [
        [match.home, ...(match.homeNames || [])],
        [match.away, ...(match.awayNames || [])],
    ].map(withAliases);
    const { names, venues } = tellingTexts(table);
    const { saved } = matchHistory(table);
    const others = [...names, ...(saved ? saved.list.teams.map(t => t.name) : [])];
    const codeFor = name => (bestSimilarity(own[0], name) >= bestSimilarity(own[1], name) ? shown.home : shown.away);
    return [
        ...venues.map(venue => [venue, '–']),
        ...others.map(name => [name, codeFor(name)]),
        ...own[0].map(name => [name, shown.home]),
        ...own[1].map(name => [name, shown.away]),
    ];
}

// eyeBefore: the element in the box that the eye stands before.
export function hideMatchupNames({ game, table, eyeBefore }) {
    const match = matchOf(game, table);
    const title = document.title;
    let cover = null;
    let eye = null;

    function hide() {
        const swap = swapper(swapsFor(match, shownNames(match), table));
        cover = createCover({ swap, silent: SILENT, mute: MUTE, muted: 'The place found is hidden with the names.' });
        cover.start();
        document.title = swap(title);
    }
    function show() {
        if (cover) cover.stop();
        cover = null;
        document.title = title;
    }
    function update() {
        addStyles('fd-hidden-names-css', `${HIDDEN_NAMES_CSS} .${HIDDEN} ${TEAM_PICTURES} { visibility: hidden !important; }`);
        const hidden = isHidden(match.id);
        document.documentElement.classList.toggle(HIDDEN, hidden);
        show();
        if (hidden) hide();

        if (eye) eye.remove();
        eye = isHiding() ? eyeButton(hidden, toggle) : null;
        if (eye) eyeBefore.before(eye);
    }
    function toggle() {
        toggleNames(match.id);
        update();
    }

    if (isHiding()) update();
    // Switched, or the eye used, in another tab.
    onChange('hiddenNames', remote => remote && update());
    onChange('revealedNames', remote => remote && isHiding() && update());
}
