// Daily fixtures page (/en/matches/YYYY-MM-DD): ☆ stars, the 📋 watchlist, odds and xG columns, ⚡ marks.
// This file puts the parts together and says what is redrawn when something changes.
import { addStyles } from '../infrastructure/dom/index.js';
import { onChange } from '../infrastructure/storage/index.js';
import { Power } from '../domain/day-numbers/index.js';
import {
    WATCHLIST_CSS,
    createWatchlistPanel,
    loadWatchlist,
    saveWatchlist,
    toggleMatch,
    updateMatches,
} from '../domain/watchlist/index.js';
import {
    ODDS_CSS,
    createOddsColumns,
    isPastDate,
    oddsForInfo,
    oddsStrip,
    renderHeadingRefresh,
    toggleSelectedOdd,
} from '../domain/odds/index.js';
import { getPageDate, DAILY_PAGES } from '../adapters/fbref/index.js';
import { HIDDEN_NAMES_CSS, createHiddenRows } from '../domain/hidden-names/index.js';
import { captureFormLinks } from '../domain/form/index.js';
import { XG_COLUMNS_CSS, createXgColumns } from '../domain/xg/index.js';
import { isViewer, createMatchBrowser, MATCH_BROWSER_CSS } from '../match-browser/index.js';
import { settingsView } from './settings-view.js';
import { createStars, onLateTables } from './daily-stars.js';
import { createOddsBuying } from './daily-odds.js';

const LOG = '[FBref Watchlist]';

export { DAILY_PAGES };

// What is known about a row's match now: its power date (from the head-to-head page) and its kept odds.
function look(info) {
    const p = Power.get(info.h2hKey);
    return { power: p && { date: p.powerDate, count: p.count, url: p.url }, odds: oddsForInfo(info) };
}

export function runDaily({ version }) {
    const pageDate = getPageDate();
    if (!pageDate) return;
    addStyles('fd-daily-css', WATCHLIST_CSS + ODDS_CSS + XG_COLUMNS_CSS + HIDDEN_NAMES_CSS + MATCH_BROWSER_CSS);

    // ── The parts ──
    const stars = createStars({ pageDate, onToggle: toggle });
    const { infoOf } = stars;
    // Head-to-Head links save both teams' links for the recent-form box.
    captureFormLinks({ idOf: tr => (infoOf(tr) || {}).id || null });
    // ⇆ Match browser: Head-to-Head links open in a second tab (after captureFormLinks, so the team links are saved first).
    // (not in the match browser's own second tab: it only answers the matches page)
    const matchBrowser = isViewer() ? null : createMatchBrowser();

    const buying = createOddsBuying({ pageDate, onBusy: showBuying, onChange: applyOdds });
    const oddsColumns = createOddsColumns({ infoOf, onPick: (info, label) => pick(info.id, label) });
    // HxG · AxG · xGdiff from xGaura (⚙️ xG), always after the odds columns.
    const xgColumns = createXgColumns({ infoOf, pageDate });
    // ⚙️ Hide team names: codes in the tables, and the eye beside each match.
    const hiddenRows = createHiddenRows({ infoOf, onToggle: showNames });
    const panel = createWatchlistPanel({
        update: fn => save(fn(loadWatchlist())),
        onPick: pick,
        onNames: showNames,
        matchBrowser,
        strip: () => oddsStrip({ pageDate, status: buying.status(), fetchMissing: buying.fetchMissing, refreshAll: buying.refreshAll }),
        settings: () =>
            settingsView({
                version,
                rerender: () => panel.render(),
                applyOdds,
                applyXg: () => xgColumns.apply(),
                applyNames: showNames,
                back: () => panel.showList(),
                onImported: () => {
                    applyOdds();
                    showList();
                },
            }),
    });

    // ── Drawing ──
    // Stars, row highlights, the count and (if open) the panel.
    function showList(list = loadWatchlist()) {
        stars.show(new Set(list.map(m => m.id)));
        panel.setCount(list.length);
        panel.renderIfOpen(list);
    }
    function showColumns() {
        oddsColumns.render();
        xgColumns.render();
        hiddenRows.render();
    }
    function showNames() {
        showColumns();
        panel.renderIfOpen();
    }
    function showHeadings() {
        renderHeadingRefresh({
            pageDate,
            busy: buying.status().busy,
            past: isPastDate(pageDate),
            refresh: buying.refreshLeague,
            buy: buying.buyLeague,
        });
    }
    function showBuying() {
        showHeadings();
        panel.renderIfOpen();
    }

    // ── Changing ──
    function save(list) {
        saveWatchlist(list);
        showList(list);
    }
    // Saved matches among these rows take what the page and storage know now.
    function updateSaved(infos) {
        const saved = loadWatchlist();
        const updated = updateMatches(saved, infos, look);
        if (updated) saveWatchlist(updated);
        showList(updated || saved);
    }
    // Odds, or their settings, changed: columns, heading buttons, saved matches, panel.
    function applyOdds() {
        showColumns();
        showHeadings();
        updateSaved(stars.infos());
    }
    function toggle(info) {
        const { list, added } = toggleMatch(loadWatchlist(), info, look);
        save(list);
        if (added) buying.offerToEnable(info).catch(err => console.warn(`${LOG} Enable a league:`, err));
    }
    function pick(id, label) {
        toggleSelectedOdd(id, label);
        showColumns();
        panel.renderIfOpen();
    }
    function addStars() {
        const fresh = stars.addMissing();
        if (!fresh.length) return;
        console.log(`${LOG} Added stars to ${fresh.length} rows (page date ${pageDate}).`);
        applyOdds();
    }

    // ── Start ──
    if (matchBrowser) {
        matchBrowser.start();
        matchBrowser.onState(() => panel.renderIfOpen());
    }
    showList();
    addStars();
    // xG: the xGaura lists for this page's games (one request per xGaura day, kept for a while).
    xgColumns.load(stars.infos()).catch(err => console.warn(`${LOG} xGaura:`, err));
    buying.fetchOnOpen();
    onLateTables(addStars);

    // ── Other tabs ──
    onChange('watchlist', remote => remote && showList());
    onChange('selectedOdds', remote => {
        if (!remote) return;
        showColumns();
        panel.renderIfOpen();
    });
    onChange('hiddenNames', remote => remote && showNames());
    onChange('revealedNames', remote => remote && showNames());
    // A power date found: ⚡ on matches already in the watchlist.
    onChange('powerDates', () => updateSaved(stars.infos()));
}
