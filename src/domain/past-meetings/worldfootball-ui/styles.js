// Styles of the worldfootball line and the review, for the panel they are drawn in.
// D: the panel's selector; t: its theme (readTheme); g: its greens. The panel itself brings .fd-btn and the .fd-hist table.
export const worldfootballStyles = (D, t, g) => `
        /* Older matches from worldfootball.net */
        ${D} .fd-wf { margin: -8px 0 14px; font-size: 12px; color: ${t.muted}; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; }
        ${D} .fd-wf a { color: ${g.title}; font-weight: bold; }
        ${D} .fd-wf label { display: inline-flex; gap: 5px; align-items: center; cursor: pointer; color: ${t.text}; margin: 0; }
        ${D} .fd-wf .fd-warn { color: ${t.loss}; }
        ${D} .fd-link { font: inherit; font-weight: bold; color: ${g.title}; background: none; border: 0; padding: 0; cursor: pointer; }
        ${D} .fd-link:hover { text-decoration: underline; }
        ${D} .fd-review { flex: 1 1 100%; background: ${t.bg}; color: ${t.text}; border: 1px solid ${t.border}; border-left: 5px solid ${t.loss};
                          border-radius: 4px; padding: 10px 12px; }
        ${D} .fd-review > .fd-warn { font-weight: bold; }
        ${D} .fd-review-why { color: ${t.muted}; margin: 2px 0 8px; }
        ${D} .fd-review-line { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; margin: 8px 0; }
        ${D} .fd-review-line:last-child { margin: 10px 0 0; }
        ${D} .fd-review-pairs { font-weight: bold; }
        ${D} .fd-review .fd-btn { font-size: 13px; padding: 6px 14px; }`;
