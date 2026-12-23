// Daily fixtures page (/en/matches/YYYY-MM-DD): ☆ stars, the 📋 watchlist, odds and xG columns, ⚡ marks.
import { el } from '../infrastructure/dom/dom.js';
import { onChange } from '../infrastructure/storage/storage.js';
import { Power } from '../shared/power.js';
import { Odds } from '../domain/odds/odds.js';
import { PICKS_KEY, togglePick } from '../domain/odds/picks.js';
import { WATCHLIST_KEY, loadWatchlist, saveWatchlist } from '../domain/odds/watchlist-store.js';
import { getPageDate, scheduleTables, compIdOf, compNames, readRow, starCell, markWomenHeading } from '../adapters/fbref/daily-page.js';
import { isWomenTable } from '../adapters/fbref/women.js';
import { WATCHLIST_CSS } from '../domain/odds/watchlist/styles.js';
import { createWatchlistPanel } from '../domain/odds/watchlist/panel.js';
import { createOddsColumns } from '../domain/odds/odds-ui/columns.js';
import { oddsStrip } from '../domain/odds/odds-ui/strip.js';
import { settingsView } from './settings-view.js';
import { oddsTargets, oddsForInfo, isPastDate } from '../domain/odds/odds-ui/targets.js';
import { renderHeadingRefresh, ago } from '../domain/odds/odds-ui/heading.js';
import { askEnableLeague } from '../domain/odds/odds-ui/enable-dialog.js';
import { captureFormLinks } from '../domain/form/form-ui/capture.js';
import { createXgColumns } from '../domain/form/xg-ui/columns.js';
import { isViewer } from '../features/match-browser/viewer.js';
import { createMatchBrowser, MATCH_BROWSER_CSS } from '../features/match-browser/opener.js';

const LOG = '[FBref Watchlist]';

export const DAILY_PAGES = /^\/en\/matches\/?(\d{4}-\d{2}-\d{2}\/?)?$/;

export function runDaily({ version }) {
    const pageDate = getPageDate();
    if (!pageDate) return;

    const style = document.createElement('style');
    style.textContent = WATCHLIST_CSS + MATCH_BROWSER_CSS;
    document.head.appendChild(style);

    // Head-to-Head links save both teams' links for the recent-form box (R17).
    captureFormLinks({ idOf: tr => (infoOfRow(tr) || {}).id || null });
    // ⇆ Match browser: Head-to-Head links open in a second tab (after captureFormLinks, so the team links are saved first).
    // (not in the match browser's own second tab: it only answers the matches page)
    const matchBrowser = isViewer() ? null : createMatchBrowser();

    // Each star button → what we read from its row.
    const btnInfo = new WeakMap();
    const infoOfRow = tr => {
        const btn = tr.querySelector('.fd-save-btn');
        return (btn && btnInfo.get(btn)) || null;
    };
    const pageInfos = () => [...document.querySelectorAll('.fd-save-btn')].map(b => btnInfo.get(b)).filter(Boolean);

    const state = { view: 'list', busy: '', lastErrors: [] };

    // ── Saved list ──
    function update(fn) {
        const next = fn(loadWatchlist());
        saveWatchlist(next);
        refreshUI(next);
    }

    function pick(id, label) {
        togglePick(id, label);
        columns.render();
        panel.renderIfOpen();
    }

    const oddsColumns = createOddsColumns({ infoOf: infoOfRow, onPick: (info, label) => pick(info.id, label) });
    // HxG · AxG · xGdiff from xGaura (⚙️ xG), always after the odds columns.
    const xgColumns = createXgColumns({ infoOf: infoOfRow, pageDate });
    const columns = {
        render() {
            oddsColumns.render();
            xgColumns.render();
        },
    };

    const panel = createWatchlistPanel({
        state,
        update,
        onPick: pick,
        matchBrowser,
        strip: () => oddsStrip({ pageDate, state, runFetch }),
        settings: () =>
            settingsView({
                version,
                rerender: () => panel.render(),
                applyOdds,
                applyXg: () => xgColumns.apply(),
                back: () => panel.showList(),
                onImported: () => {
                    applyOdds();
                    refreshUI();
                    panel.render();
                },
            }),
    });

    // Brings stars, row highlights, badge and (if open) the panel in line with storage.
    function refreshUI(list = loadWatchlist()) {
        const ids = new Set(list.map(m => m.id));
        /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('.fd-save-btn')).forEach(btn => {
            const info = btnInfo.get(btn);
            if (!info) return;
            const saved = ids.has(info.id);
            const label = saved ? 'Remove from watchlist' : 'Add to watchlist';
            btn.classList.toggle('saved', saved);
            btn.setAttribute('aria-pressed', String(saved));
            btn.setAttribute('aria-label', label);
            btn.title = label;
            const row = btn.closest('tr');
            if (row) row.classList.toggle('fd-saved-row', saved);
        });
        panel.setCount(list.length);
        panel.renderIfOpen(list);
    }

    // Power date saved for this row's matchup page, if any.
    function powerFor(info) {
        const p = info && Power.get(info.h2hKey);
        return p ? { date: p.powerDate, count: p.count, url: p.url } : null;
    }

    // For saved matches on this page: move old IDs to the new format and refresh
    // score/notes/time/link, ⚡ and odds.
    function reconcile(infos) {
        const list = loadWatchlist();
        let changed = false;
        for (const info of infos) {
            const i = list.findIndex(m => m.id === info.id || m.id === info.legacyId);
            if (i < 0) continue;
            const old = list[i];
            const power = powerFor(info);
            const odds = oddsForInfo(info);
            const merged = { ...old, ...info.record, id: info.id, url: info.record.url || old.url || '' };
            if (power) merged.power = power;
            if (odds) merged.odds = odds;
            if (JSON.stringify(merged) !== JSON.stringify(old)) {
                list[i] = merged;
                changed = true;
            }
        }
        if (changed) saveWatchlist(list);
        refreshUI(list);
    }

    // Fills the odds columns and adds odds to saved watchlist entries.
    function applyOdds() {
        columns.render();
        renderHeadingRefresh({
            pageDate,
            busy: state.busy,
            past: isPastDate(pageDate),
            refresh: key => runFetch(false, true, [key]),
            buy: key => runFetch(false, false, [key]),
        });
        const infos = pageInfos();
        if (infos.length) reconcile(infos);
    }

    // keys: only these leagues (↻ on a heading); otherwise every enabled league with games.
    async function runFetch(auto, force, keys = null) {
        if (state.busy || isPastDate(pageDate)) return;
        const targets = keys ? keys.map(key => ({ key })) : oddsTargets(pageDate);
        if (!targets.length) return;
        state.lastErrors = [];
        try {
            const res = await Odds.fetchOdds(
                pageDate,
                targets.map(t => t.key),
                {
                    force,
                    onProgress: (i, n, name) => {
                        state.busy = `Fetching odds ${i}/${n}: ${name}…`;
                        panel.renderIfOpen();
                        renderHeadingRefresh({ pageDate, busy: state.busy, past: false, refresh: () => {}, buy: () => {} });
                    },
                },
            );
            state.lastErrors = res.errors || [];
        } catch (err) {
            state.lastErrors = [err.message];
        }
        state.busy = '';
        applyOdds();
        panel.renderIfOpen();
    }

    function toggle(btn) {
        const info = btnInfo.get(btn);
        if (!info) return;
        let added = false;
        update(list => {
            if (list.some(m => m.id === info.id)) return list.filter(m => m.id !== info.id);
            added = true;
            const entry = { id: info.id, ...info.record, savedAt: Date.now() };
            const power = powerFor(info);
            if (power) entry.power = power;
            const odds = oddsForInfo(info);
            if (odds) entry.odds = odds;
            return [...list, entry];
        });
        if (added) oddsOnStar(info);
    }

    // A star in an exception league asks "Enable <league>?". Yes: taken off the exceptions; odds kept from before
    // fill the table, otherwise its odds are bought. Other leagues need nothing here: their odds come by the page
    // rule ("All leagues on the page" / Fetch odds), not by stars.
    async function oddsOnStar(info) {
        const s = Odds.settings();
        const key = info.leagueKey;
        if (!key || !s.enabled || !Odds.isException(key)) return;
        const league = Odds.leagueByKey(key);
        if (!league) return;
        const canFetch = Odds.hasKey(league) && !isPastDate(pageDate);
        const held = Odds.isHeld(key, pageDate);
        const kept = held ? Odds.league(key) : null;
        const womenOff = !!league.women && !s.includeWomen;
        const yes = await askEnableLeague({
            league,
            keptAgo: kept ? ago(kept.at) : null,
            cost: Odds.costText(Odds.costOf([key])),
            canFetch,
            womenOff,
        });
        if (!yes) return;
        Odds.setEnabled(key, true);
        if (womenOff) Odds.saveSettings({ includeWomen: true });
        panel.renderIfOpen();
        if (!held && canFetch) await runFetch(false, false, [key]);
        else applyOdds();
    }

    // Adds a ☆ to every fixture row that doesn't have one yet.
    function scan() {
        const fresh = [];
        scheduleTables().forEach(table => {
            const { comp, legacyComp } = compNames(table);
            const compId = compIdOf(table);
            const league = Odds.leagueForComp(compId);
            const women = isWomenTable(table, compId);
            if (women) markWomenHeading(table);

            table.querySelectorAll('tbody tr').forEach(row => {
                if (row.querySelector('.fd-save-btn')) return;
                const info = readRow(row, { pageDate, comp, legacyComp, compId, women });
                if (!info) return;
                info.leagueKey = league ? league.key : null;

                const btn = el('button', {
                    type: 'button',
                    class: 'fd-save-btn',
                    on: {
                        click: e => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggle(btn);
                        },
                    },
                });
                btnInfo.set(btn, info);
                starCell(row).appendChild(btn);
                fresh.push(info);
            });
        });

        if (fresh.length) {
            reconcile(fresh);
            console.log(`${LOG} Added stars to ${fresh.length} rows (page date ${pageDate}).`);
            applyOdds();
        }
    }

    // ── Start ──
    if (matchBrowser) {
        matchBrowser.start();
        matchBrowser.onState(() => panel.renderIfOpen());
    }
    refreshUI();
    scan();

    // xG: the xGaura lists for this page's games (one request per xGaura day, kept for a while).
    xgColumns.load(pageInfos()).catch(err => console.warn(`${LOG} xGaura:`, err));

    // Odds: optional automatic fetch when the page opens (off by default; see ⚙️).
    {
        const s = Odds.settings();
        applyOdds();
        if (s.enabled && (s.apiKey || s.oddspapiKey) && s.autoFetch && !isPastDate(pageDate)) runFetch(true, false);
    }

    // FBref can add tables later, so keep watching for new tables/rows instead of polling.
    let scheduled = false;
    function scheduleScan() {
        if (scheduled) return;
        scheduled = true;
        setTimeout(() => {
            scheduled = false;
            scan();
        }, 250);
    }
    new MutationObserver(mutations => {
        for (const m of mutations) {
            for (const n of m.addedNodes) {
                if (!(n instanceof Element)) continue;
                if (/^(TABLE|TBODY|TR)$/.test(n.tagName) || n.querySelector('table')) {
                    scheduleScan();
                    return;
                }
            }
        }
    }).observe(document.body, { childList: true, subtree: true });

    // Keep stars and the panel in sync when another tab changes the list.
    onChange(WATCHLIST_KEY, (v, remote) => {
        if (remote) refreshUI();
    });
    // An odd selected in another tab.
    onChange(PICKS_KEY, (v, remote) => {
        if (remote) {
            columns.render();
            panel.renderIfOpen();
        }
    });
    // A power date found in another tab: add ⚡ to matches already in the watchlist.
    onChange(Power.KEY, () => {
        const infos = pageInfos();
        if (infos.length) reconcile(infos);
    });
}
