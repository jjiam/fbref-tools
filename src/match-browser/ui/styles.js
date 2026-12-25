// Styles of the match browser on the day's matches page: the box, the marked row, the hidden columns, the ⇆ button.
import { COLOR, LAYER } from '../../infrastructure/dom/index.js';
import { SPARE_COLUMNS } from '../../adapters/fbref/index.js';

export const MATCH_BROWSER_CSS = `
    #fd-saved-list-panel .fd-panel-header button.fd-mb-on { background: ${COLOR.gold}; color: ${COLOR.green}; border-radius: 4px; }
    tr.fd-mb-row td, tr.fd-mb-row th { box-shadow: inset 0 -2px 0 #1565c0; background-color: #e3f0ff !important; }
    /* Room for the split: the columns that matter least while games are opened beside the table. */
    ${SPARE_COLUMNS.map(column => `body.fd-mb-compact table ${column}`).join(', ')} { display: none !important; }
    #fd-mb { position: fixed; left: 20px; bottom: 20px; z-index: ${LAYER.matchBrowser}; font: 13px sans-serif; color: ${COLOR.green};
        background: #fff; border: 2px solid ${COLOR.green}; border-radius: 8px; box-shadow: 0 6px 14px rgba(0,0,0,.25);
        max-width: 340px; padding: 10px 12px; }
    #fd-mb .fd-mb-h { font-weight: bold; margin-bottom: 4px; }
    #fd-mb .fd-mb-diag { color: ${COLOR.quiet}; font-size: 11px; margin-top: 4px; }
    #fd-mb .fd-mb-btns { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
    #fd-mb button { cursor: pointer; border: 1px solid ${COLOR.green}; background: #fff; color: ${COLOR.green}; border-radius: 4px; padding: 3px 8px; font-size: 12px; }
    #fd-mb button.fd-mb-main { background: ${COLOR.green}; color: #fff; }
    #fd-mb[data-mode="chip"] { padding: 5px 10px; border-radius: 16px; display: flex; gap: 8px; align-items: center; }
    #fd-mb[data-mode="chip"] .fd-mb-h { margin: 0; }
    #fd-mb[data-mode="chip"] .fd-mb-diag { margin: 0; }
    #fd-mb[hidden] { display: none !important; }
`;

// The empty first page of the second tab.
export const SECOND_TAB_CSS = `
    #fd-mb-placeholder { position: fixed; inset: 0; z-index: ${LAYER.wholePage}; background: ${COLOR.greenTint}; display: flex; align-items: center;
        justify-content: center; font: 16px sans-serif; color: ${COLOR.green}; text-align: center; padding: 2em; }
`;
