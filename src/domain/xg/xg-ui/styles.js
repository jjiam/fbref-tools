// Styles of the HxG · AxG · xGdiff columns. (The card on head-to-head pages has its own, in h2h-card.js.)
import { COLOR } from '../../../infrastructure/dom/index.js';

export const XG_COLUMNS_CSS = `
    /* Values are drawn from data attributes, so FBref's own cell text (and its CSV export) is unchanged. */
    th.fd-xg-col, td.fd-xg-col { min-width: 2.6em; padding-left: .45em !important; padding-right: .45em !important; }
    th.fd-xg-col { text-align: center !important; white-space: nowrap; cursor: default; }
    th.fd-xg-col::after { content: attr(data-label); }
    td.fd-xg-col { text-align: right !important; white-space: nowrap; font-variant-numeric: tabular-nums; cursor: default; color: #4a3fb5; }
    td.fd-xg-col::after { content: attr(data-v); }
    td.fd-xg-col[data-sign="home"] { color: ${COLOR.panelGreen}; font-weight: 600; }
    td.fd-xg-col[data-sign="away"] { color: ${COLOR.awayBetter}; font-weight: 600; }
`;
