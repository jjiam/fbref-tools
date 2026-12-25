// Styles of the odds buttons on FBref's competition headings, and of the "Enable <league>?" question.
import { COLOR, FONT, LAYER, buttonColours } from '../../../infrastructure/dom/index.js';

export const ODDS_CSS = `
    /* Inside FBref's own headings, so !important: its styles must not win. */
    .fd-league-buy, .fd-league-refresh { margin-left: 8px !important; padding: 0 7px !important; border: 1px solid ${COLOR.buttonLine} !important;
        border-radius: 4px !important; background: #fff !important; cursor: pointer !important; font: 12px/18px ${FONT} !important;
        vertical-align: middle !important; color: ${COLOR.buttonText} !important; }

    .fd-enable-overlay { position: fixed; inset: 0; z-index: ${LAYER.overPage}; background: rgba(0,0,0,.35); }
    .fd-enable-overlay .fd-enable-dialog { max-width: 380px; margin: 18vh auto 0; padding: 18px 20px; border-radius: 10px;
        background: #fff; color: #1a1a1a; box-shadow: 0 10px 40px rgba(0,0,0,.35); font: 14px/1.45 ${FONT}; }
    .fd-enable-dialog h3 { margin: 0 0 8px; font-size: 16px; }
    .fd-enable-dialog p { margin: 0 0 6px; }
    .fd-enable-dialog p.fd-enable-note { margin: 0 0 14px; color: ${COLOR.grey5}; font-size: 12px; }
    .fd-enable-buttons { display: flex; gap: 8px; justify-content: flex-end; }
    .fd-enable-dialog .fd-enable-buttons button { padding: 6px 14px; border: 1px solid ${COLOR.buttonLine}; border-radius: 6px;
        background: #fff; color: ${COLOR.buttonText}; font: bold 13px ${FONT}; cursor: pointer; }
    .fd-enable-dialog .fd-enable-buttons .fd-enable-yes { ${buttonColours().solid} }
`;
