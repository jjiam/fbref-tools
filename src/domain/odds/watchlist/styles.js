// Styles for the daily page: stars, the 📋 watchlist panel, odds columns and settings.
import { COLOR, LAYER, buttonColours } from '../../../infrastructure/dom/index.js';

export const WATCHLIST_CSS = `
    .fd-save-btn {
        cursor: pointer; background: transparent; border: none; font-size: 18px;
        color: ${COLOR.green}; margin-left: 8px; padding: 0 4px; line-height: 1;
        transition: transform 0.1s, color 0.2s; vertical-align: middle;
    }
    /* Star drawn with CSS so it adds no text to the cell (keeps FBref's CSV export clean). */
    .fd-save-btn::before { content: '☆'; }
    .fd-save-btn.saved::before { content: '★'; }
    .fd-save-btn:hover { transform: scale(1.3); color: ${COLOR.gold}; }
    .fd-save-btn.saved { color: ${COLOR.gold}; }
    .fd-saved-row td, .fd-saved-row th { background-color: #fff9c4 !important; }

    #fd-watchlist-trigger {
        position: fixed; bottom: 20px; right: 20px; z-index: ${LAYER.watchlistButton};
        background: ${COLOR.green}; color: #fff; border: none; border-radius: 50%;
        width: 60px; height: 60px; font-size: 24px; cursor: pointer;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3); display: flex;
        align-items: center; justify-content: center;
    }
    #fd-watchlist-trigger:hover { background: ${COLOR.panelGreen}; }
    #fd-watchlist-trigger .fd-badge {
        position: absolute; top: -2px; right: -2px; min-width: 20px; height: 20px;
        padding: 0 5px; box-sizing: border-box; border-radius: 10px;
        background: ${COLOR.gold}; color: ${COLOR.green}; font: bold 11px/20px sans-serif; text-align: center;
    }
    #fd-watchlist-trigger .fd-badge[hidden] { display: none; }

    #fd-saved-list-panel {
        position: fixed; bottom: 90px; right: 20px; width: 360px; max-height: 60vh;
        background: #fff; border: 2px solid ${COLOR.green}; border-radius: 8px;
        box-shadow: 0 8px 16px rgba(0,0,0,0.2); z-index: ${LAYER.watchlist};
        display: none; flex-direction: column; font-family: sans-serif;
        font-size: 13px; overflow: hidden;
    }
    #fd-saved-list-panel.open { display: flex; }

    .fd-panel-header {
        background: ${COLOR.green}; color: #fff; padding: 12px 15px; font-weight: bold;
        display: flex; justify-content: space-between; align-items: center;
    }
    .fd-panel-header button {
        background: transparent; border: none; color: #fff; cursor: pointer; font-size: 16px;
    }
    .fd-panel-header button:disabled { opacity: 0.35; cursor: default; }
    .fd-panel-body { overflow-y: auto; flex: 1; background: ${COLOR.boxGrey}; }

    .fd-watch-item {
        padding: 10px 15px; border-bottom: 1px solid ${COLOR.rowLine}; display: flex;
        justify-content: space-between; align-items: flex-start; gap: 10px; background: #fff;
    }
    .fd-match-info { flex: 1; line-height: 1.4; }
    .fd-match-title { color: ${COLOR.text}; font-size: 13px; font-weight: bold; }
    .fd-power { margin-left: 4px; cursor: help; }
    a.fd-match-title { text-decoration: none; }
    a.fd-match-title:hover { text-decoration: underline; }
    .fd-match-meta { color: ${COLOR.quiet}; font-size: 11px; margin-top: 2px; }
    .fd-match-meta a { color: inherit; }

    .fd-remove-btn {
        background: #fff; color: ${COLOR.red}; border: 1px solid ${COLOR.red}; border-radius: 4px;
        padding: 2px 6px; cursor: pointer; font-size: 11px; font-weight: bold;
    }
    .fd-remove-btn:hover { background: ${COLOR.red}; color: #fff; }

    .fd-empty { text-align: center; color: ${COLOR.quiet}; padding: 30px 15px; font-style: italic; }
    /* Odds in watchlist entries: one compact row of small bordered boxes */
    .fd-odds-grid { display: flex; flex-wrap: nowrap; gap: 3px; margin-top: 5px; cursor: help; }
    .fd-pill { flex: 1 1 0; min-width: 0; display: flex; justify-content: center; align-items: baseline; gap: 3px;
        padding: 1px 2px; border: 1px solid ${COLOR.greenLine}; border-radius: 2px; background: ${COLOR.greenTint};
        font-size: 10px; line-height: 1.35; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .fd-pill-k { color: ${COLOR.quiet}; font-size: 9px; }
    .fd-pill-v { color: ${COLOR.green}; font-weight: bold; }
    .fd-pill.fd-pill-dc { background: #fff; }
    .fd-pill.fd-pickable { cursor: pointer; }
    .fd-pill.fd-pickable:hover { border-color: ${COLOR.panelGreen}; }
    /* Selected odd (style D: solid green fill) */
    .fd-pill.fd-picked { background: ${COLOR.panelGreen}; border-color: ${COLOR.panelGreen}; }
    .fd-pill.fd-picked .fd-pill-k, .fd-pill.fd-picked .fd-pill-v { color: #fff; }

    /* Odds columns appended to FBref tables. Values are drawn from data attributes,
       so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-odds-col, td.fd-odds-col { min-width: 2.8em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-odds-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-odds-col::after { content: attr(data-label); }
    td.fd-odds-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; }
    td.fd-odds-col.fd-pickable { cursor: pointer; }
    th.fd-xg-col, td.fd-xg-col { min-width: 2.6em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-xg-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-xg-col::after { content: attr(data-label); }
    td.fd-xg-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; color: #4a3fb5; }
    td.fd-xg-col::after { content: attr(data-v); }
    td.fd-xg-col[data-sign="home"] { color: ${COLOR.panelGreen}; font-weight: 600; }
    td.fd-xg-col[data-sign="away"] { color: ${COLOR.awayBetter}; font-weight: 600; }
    td.fd-odds-col.fd-pickable:hover { box-shadow: inset 0 0 0 1px ${COLOR.panelGreen}; }
    td.fd-odds-col.fd-picked { background: ${COLOR.panelGreen} !important; color: #fff !important; font-weight: bold; }
    td.fd-odds-col::after { content: attr(data-v); }

    /* Odds strip (top of watchlist) + settings view */
    .fd-odds-strip { padding: 8px 15px; background: ${COLOR.panelGreenSoft}; border-bottom: 1px solid ${COLOR.greenLine}; font-size: 12px;
        display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: ${COLOR.text}; }
    .fd-odds-strip .fd-strip-text { flex: 1 1 100%; cursor: default; }
    .fd-small-btn { font: inherit; font-size: 11px; font-weight: bold; padding: 0 8px; border-radius: 4px; cursor: pointer;
        border: 1px solid ${COLOR.panelGreen}; background: #fff; color: ${COLOR.panelGreen}; height: 24px; line-height: 22px; box-sizing: border-box; margin: 0; }
    .fd-small-btn.fd-solid { ${buttonColours().solid} }
    .fd-small-btn:disabled { opacity: .45; cursor: default; }
    .fd-settings { padding: 10px 15px; background: #fff; }
    .fd-settings h4 { margin: 12px 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: ${COLOR.quiet}; }
    .fd-settings h4:first-child { margin-top: 0; }
    .fd-settings label { display: flex; align-items: center; gap: 6px; font-size: 12px; margin: 3px 0; color: ${COLOR.text}; cursor: pointer; }
    /* One compact height for keys, dropdowns and buttons; !important so a host page's select/input styles can't win. */
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select, #fd-saved-list-panel .fd-small-btn {
        height: 24px !important; min-height: 0 !important; line-height: 22px !important; margin: 0 !important;
        box-sizing: border-box !important; font-size: 12px !important; vertical-align: middle; }
    #fd-saved-list-panel .fd-settings input[type="password"], #fd-saved-list-panel .fd-settings input[type="text"],
    #fd-saved-list-panel .fd-settings select {
        font-family: inherit; padding: 0 6px !important; border: 1px solid ${COLOR.line}; border-radius: 4px; background: #fff; color: ${COLOR.text}; }
    #fd-saved-list-panel .fd-settings input[type="password"] { min-width: 0 !important; }
    #fd-saved-list-panel .fd-settings select { width: auto !important; min-width: 0 !important; max-width: 170px !important; padding-right: 2px !important; }
    #fd-saved-list-panel .fd-small-btn { padding: 0 8px !important; font-size: 11px !important; }
    #fd-saved-list-panel input[type="checkbox"] { width: 14px !important; height: 14px !important; min-width: 0 !important;
        min-height: 0 !important; padding: 0 !important; margin: 0 !important; flex: none; }
    .fd-settings .fd-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 3px 0; }
    .fd-settings .fd-label { width: 72px; font-size: 12px; color: ${COLOR.text}; }
    .fd-settings .fd-row.fd-apart { margin-top: 10px; }
    .fd-settings .fd-row.fd-above { margin-bottom: 6px; }
    .fd-settings .fd-row.fd-books { margin-top: 8px; }
    .fd-settings .fd-key { flex: 1; }
    .fd-settings .fd-file { display: none; }
    .fd-settings .fd-hint { color: ${COLOR.quiet}; font-size: 11px; margin: 2px 0 0; }
    .fd-settings .fd-hint.fd-intro { margin: 0 0 6px; }
    .fd-settings .fd-row > .fd-hint { margin: 0; }
    .fd-league-list { border: 1px solid ${COLOR.rowLine}; border-radius: 4px; max-height: 230px; overflow-y: auto; padding: 4px 8px; }
    .fd-league-list .fd-games { margin-left: auto; color: ${COLOR.panelGreen}; font-weight: bold; font-size: 11px; white-space: nowrap; }
    .fd-err { color: ${COLOR.red}; font-size: 11px; cursor: help; }
    .fd-league-list .fd-provider { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #e3ecf7; color: #1f4a7a; font-size: 10px; font-weight: bold; }
    .fd-league-list .fd-exception { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #fde2e2; color: #8a1c1c; font-size: 10px; font-weight: bold; }
    .fd-settings label.fd-master { font-weight: bold; margin-bottom: 6px; }
    .fd-settings .fd-ok { color: ${COLOR.panelGreen}; font-size: 11px; margin: 4px 0 0; }
`;
