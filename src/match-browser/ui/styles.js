// Styles of the match browser on the day's matches page: the box, the marked row, the hidden columns, the ⇆ button.
import { SPARE_COLUMNS } from '../../adapters/fbref/index.js';

export const MATCH_BROWSER_CSS = `
    #fd-saved-list-panel .fd-panel-header button.fd-mb-on { background: #d4af37; color: #01371a; border-radius: 4px; }
    tr.fd-mb-row td, tr.fd-mb-row th { box-shadow: inset 0 -2px 0 #1565c0; background-color: #e3f0ff !important; }
    /* Room for the split: the columns that matter least while games are opened beside the table. */
    ${SPARE_COLUMNS.map(column => `body.fd-mb-compact table ${column}`).join(', ')} { display: none !important; }
    #fd-mb { position: fixed; left: 20px; bottom: 20px; z-index: 99997; font: 13px sans-serif; color: #01371a;
        background: #fff; border: 2px solid #01371a; border-radius: 8px; box-shadow: 0 6px 14px rgba(0,0,0,.25);
        max-width: 340px; padding: 10px 12px; }
    #fd-mb .fd-mb-h { font-weight: bold; margin-bottom: 4px; }
    #fd-mb .fd-mb-diag { color: #666; font-size: 11px; margin-top: 4px; }
    #fd-mb .fd-mb-btns { margin-top: 8px; display: flex; gap: 6px; flex-wrap: wrap; }
    #fd-mb button { cursor: pointer; border: 1px solid #01371a; background: #fff; color: #01371a; border-radius: 4px; padding: 3px 8px; font-size: 12px; }
    #fd-mb button.fd-mb-main { background: #01371a; color: #fff; }
    #fd-mb[data-mode="chip"] { padding: 5px 10px; border-radius: 16px; display: flex; gap: 8px; align-items: center; }
    #fd-mb[data-mode="chip"] .fd-mb-h { margin: 0; }
    #fd-mb[data-mode="chip"] .fd-mb-diag { margin: 0; }
    #fd-mb[hidden] { display: none !important; }
`;
