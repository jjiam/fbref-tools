// Styles of the odds: columns in FBref's tables, boxes in the watchlist, the line above it, the leagues in ⚙️, the buttons
// on FBref's competition headings, and the "Enable <league>?" question.
import { COLOR, FONT, LAYER, buttonColours } from '../../../infrastructure/dom/index.js';

export const ODDS_CSS = `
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
    td.fd-odds-col.fd-pickable:hover { box-shadow: inset 0 0 0 1px ${COLOR.panelGreen}; }
    td.fd-odds-col.fd-picked { background: ${COLOR.panelGreen} !important; color: #fff !important; font-weight: bold; }
    td.fd-odds-col::after { content: attr(data-v); }

    /* The line on top of the watchlist, and the leagues in the settings */
    .fd-odds-strip { padding: 8px 15px; background: ${COLOR.panelGreenSoft}; border-bottom: 1px solid ${COLOR.greenLine}; font-size: 12px;
        display: flex; flex-wrap: wrap; gap: 6px; align-items: center; color: ${COLOR.text}; }
    .fd-odds-strip .fd-strip-text { flex: 1 1 100%; cursor: default; }
    .fd-league-list { border: 1px solid ${COLOR.rowLine}; border-radius: 4px; max-height: 230px; overflow-y: auto; padding: 4px 8px; }
    .fd-league-list .fd-games { margin-left: auto; color: ${COLOR.panelGreen}; font-weight: bold; font-size: 11px; white-space: nowrap; }
    .fd-league-list .fd-provider { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #e3ecf7; color: #1f4a7a; font-size: 10px; font-weight: bold; }
    .fd-league-list .fd-exception { margin-left: 6px; padding: 0 5px; border-radius: 3px; background: #fde2e2; color: #8a1c1c; font-size: 10px; font-weight: bold; }

    /* Inside FBref's own headings, so !important: its styles must not win. */
    .fd-league-buy, .fd-league-refresh { margin-left: 8px !important; padding: 0 7px !important; border: 1px solid ${COLOR.buttonLine} !important;
        border-radius: 4px !important; background: #fff !important; cursor: pointer !important; font: 12px/18px ${FONT} !important;
        vertical-align: middle !important; color: ${COLOR.text} !important; }

    .fd-enable-overlay { position: fixed; inset: 0; z-index: ${LAYER.overPage}; background: rgba(0,0,0,.35); }
    .fd-enable-overlay .fd-enable-dialog { max-width: 380px; margin: 18vh auto 0; padding: 18px 20px; border-radius: 10px;
        background: #fff; color: ${COLOR.text}; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px/1.45 ${FONT}; }
    .fd-enable-dialog h3 { margin: 0 0 8px; font-size: 16px; }
    .fd-enable-dialog p { margin: 0 0 6px; }
    .fd-enable-dialog p.fd-enable-note { margin: 0 0 14px; color: ${COLOR.quiet}; font-size: 12px; }
    .fd-enable-buttons { display: flex; gap: 8px; justify-content: flex-end; }
    .fd-enable-dialog .fd-enable-buttons button { padding: 6px 14px; border: 1px solid ${COLOR.buttonLine}; border-radius: 6px;
        background: #fff; color: ${COLOR.text}; font: bold 13px ${FONT}; cursor: pointer; }
    .fd-enable-dialog .fd-enable-buttons .fd-enable-yes { ${buttonColours().solid} }
`;
