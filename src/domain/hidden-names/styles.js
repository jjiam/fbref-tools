// Styles of hidden team names: the code in place of FBref's text, and the eye.
import { COLOR } from '../../infrastructure/dom/index.js';

const CODE = 'font: 600 13px ui-monospace, Consolas, monospace; letter-spacing: .06em;';

export const HIDDEN_NAMES_CSS = `
    [data-fd-code] { font-size: 0 !important; }
    [data-fd-code] > * { display: none !important; }
    [data-fd-code]::before { content: attr(data-fd-code); ${CODE} color: ${COLOR.text}; }
    .fd-cover { font-size: 0 !important; }
    .fd-cover::before { content: attr(data-fd-shown); font-size: var(--fd-size); line-height: var(--fd-line); }
    .fd-hidden-note { font-size: 0 !important; }
    .fd-match-title.fd-code { ${CODE} }
    .fd-eye { cursor: pointer; background: transparent; border: none; margin: 0 0 0 4px; padding: 0 4px; font-size: 15px; line-height: 1;
        vertical-align: middle; opacity: .45; }
    .fd-eye::before { content: '👁'; }
    .fd-eye:hover, .fd-eye.fd-eye-open { opacity: 1; }
`;
