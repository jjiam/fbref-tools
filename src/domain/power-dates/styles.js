import { grainURL } from '../../infrastructure/dom/index.js';

// All rules are scoped to the panel (plus the date badge), so nothing else on the page changes.
export function injectStyles(t) {
    let st = document.getElementById('fd-style');
    if (!st) {
        st = document.createElement('style');
        st.id = 'fd-style';
        document.head.appendChild(st);
    }
    const D = '#fd-dashboard';
    // Paper-grain background: warm off-white with fine noise (lighter grain on dark pages).
    const paper = t.dark ? t.subtle : '#f6f3ec';
    // Green for the title and the two Analyze buttons (all text ≥ 4.5:1 contrast).
    const g = t.dark
        ? {
              title: '#7ad19b',
              fill: '#2a7a4b',
              fillHover: '#33905a',
              soft: '#203a2b',
              softHover: '#28503a',
              softText: '#9be0b5',
              line: '#4f9e70',
          }
        : {
              title: '#1d6b40',
              fill: '#1d6b40',
              fillHover: '#15532f',
              soft: '#e6f2ea',
              softHover: '#d3e9da',
              softText: '#1d6b40',
              line: '#5f9e78',
          };
    const grain = grainURL(t.dark ? 1 : 0, t.dark ? 0.06 : 0.1);
    st.textContent = `
        ${D} { background-color: ${paper}; background-image: ${grain}; color: ${t.text}; font-family: ${t.font}; font-size: 13px; line-height: 1.45;
               border: 1px solid ${t.border}; border-top: 3px solid ${t.accent}; border-radius: 4px;
               padding: 16px 18px; margin: 0 0 20px; box-sizing: border-box; text-align: left; }
        ${D} * { box-sizing: border-box; }

        /* Header + help text */
        ${D} .fd-title { margin: 0 0 6px; padding: 0; font-size: 16px; font-weight: bold; color: ${g.title};
                         border: 0; background: none; }
        ${D} .fd-help { margin: 0 0 10px; font-size: 12px; color: ${t.muted}; }
        ${D} .fd-help strong { color: ${t.text}; }
        ${D} .fd-help code { background: ${t.subtle}; color: ${t.text}; padding: 0 3px; border-radius: 2px; font-size: 12px; }
        ${D} .fd-parsed { margin: 0 0 14px; font-size: 12px; color: ${t.muted}; }
        ${D} .fd-parsed strong { color: ${t.text}; }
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
        ${D} .fd-review .fd-btn { font-size: 13px; padding: 6px 14px; }
        ${D} .fd-src { display: inline-block; font-size: 10px; font-weight: bold; line-height: 1.4; padding: 0 4px; border-radius: 2px;
                       background: ${g.soft}; color: ${g.softText}; }
        ${D} .fd-team-a { color: ${t.teamA} !important; font-weight: bold; }
        ${D} .fd-team-b { color: ${t.teamB} !important; font-weight: bold; }

        /* Input row: wide box, two buttons on the right */
        ${D} .fd-controls { display: flex; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
        ${D} #fd-input { flex: 1; min-width: 120px; font: inherit; font-size: 15px; font-weight: bold; padding: 10px 14px;
                         border: 1px solid ${t.border}; border-radius: 4px; background: ${t.bg}; color: ${t.text}; }
        ${D} #fd-input::placeholder { color: ${t.muted}; font-weight: normal; }
        ${D} #fd-input:focus, ${D} button:focus-visible { outline: 2px solid ${t.accent}; outline-offset: 1px; }
        ${D} .fd-btn { font: inherit; font-size: 14px; font-weight: bold; padding: 10px 18px; border-radius: 4px;
                       cursor: pointer; border: 1px solid ${g.line}; white-space: nowrap; }
        ${D} .fd-btn:focus-visible { outline-color: ${g.fill}; }
        ${D} .fd-primary { background: ${g.fill}; border-color: ${g.fill}; color: #fff; }
        ${D} .fd-primary:hover { background: ${g.fillHover}; border-color: ${g.fillHover}; }
        ${D} .fd-secondary { background: ${g.soft}; color: ${g.softText}; }
        ${D} .fd-secondary:hover { background: ${g.softHover}; }

        /* Results box */
        ${D} #fd-results-area { background: ${t.subtle}; padding: 16px; border-radius: 4px; font-size: 13px;
                                border: 1px solid ${t.border}; border-left: 5px solid ${t.border}; }
        ${D} #fd-results-area.fd-has-results { border-left-color: ${t.accent}; }
        ${D} .fd-idle { color: ${t.muted}; font-style: italic; }
        ${D} .fd-mode { font-size: 14px; margin-bottom: 10px; }
        ${D} .fd-error { color: ${t.loss}; font-weight: bold; }
        ${D} .fd-muted { color: ${t.muted}; }
        ${D} .fd-tiny { font-size: 11px; }

        /* Inner box holding the cards, details and history */
        ${D} .fd-inner { background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; padding: 12px; margin-bottom: 10px; }
        ${D} .fd-label { font-size: 11px; color: ${t.muted}; margin-bottom: 8px; text-transform: uppercase; letter-spacing: .5px; }

        /* Team cards: full width, stacked */
        ${D} .fd-cards { display: grid; gap: 8px; font-size: 13px; }
        ${D} .fd-team-card { cursor: pointer; padding: 8px 10px; background: ${t.subtle}; border: 1px solid ${t.border};
                             border-left: 4px solid var(--team); border-radius: 4px; }
        ${D} .fd-team-card:hover { border-color: ${t.accent}; border-left-color: var(--team); }
        ${D} .fd-team-card.fd-open { background: ${t.headBg}; }
        ${D} .fd-team-name { font-weight: bold; color: var(--team); }
        ${D} .fd-click-hint { float: right; font-size: 11px; color: ${t.muted}; }
        ${D} .fd-wtext { color: ${t.win}; }
        ${D} .fd-dtext { color: ${t.draw}; }
        ${D} .fd-ltext { color: ${t.loss}; }

        /* Sub-boxes: date details and history */
        ${D} .fd-box { margin-top: 10px; background: ${t.bg}; border: 1px solid ${t.border}; border-radius: 4px; padding: 12px; }
        ${D} .fd-box-title { font-size: 12px; color: ${t.muted}; margin-bottom: 8px; }
        ${D} .fd-box-title.fd-caps { font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }

        ${D} .fd-cols { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
        ${D} .fd-col { background: ${t.subtle}; border: 1px solid ${t.border}; border-top: 3px solid var(--res);
                       border-radius: 4px; padding: 8px; min-height: 60px; }
        ${D} .fd-col-title { font-size: 11px; text-transform: uppercase; letter-spacing: .5px; color: var(--res);
                             margin-bottom: 6px; font-weight: bold; }
        ${D} .fd-col-item { font-size: 12px; padding: 4px 0; border-bottom: 1px dashed ${t.border}; }
        ${D} .fd-col-item:last-child { border-bottom: 0; }
        ${D} .fd-col-item strong { color: ${t.text}; }
        ${D} .fd-col-score { color: var(--res); font-weight: bold; }
        ${D} .fd-col-w { --res: ${t.win}; }
        ${D} .fd-col-d { --res: ${t.draw}; }
        ${D} .fd-col-l { --res: ${t.loss}; }

        /* Compact history grid: DATE | TEAMS | SCORE */
        ${D} .fd-hist-scroll { max-height: 260px; overflow-y: auto; }
        ${D} .fd-hist { display: grid; grid-template-columns: 90px minmax(0, max-content) 48px minmax(0, 1fr); column-gap: 14px; align-items: center; }
        ${D} .fd-hist > div { font-size: 12px; padding: 4px 0; border-bottom: 1px solid ${t.border}; }
        ${D} .fd-hist .fd-hhead { position: sticky; top: 0; background: ${t.bg}; z-index: 1; font-size: 10px;
                                  font-weight: bold; color: ${t.muted}; text-transform: uppercase; }
        ${D} .fd-hist .fd-teams { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        ${D} .fd-hist .fd-score { text-align: right; font-weight: bold; }
        ${D} .fd-hist .fd-date { font-variant-numeric: tabular-nums; }
        ${D} .fd-hist .fd-venue { color: ${t.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        ${D} .fd-won { color: ${t.win}; font-weight: bold; }
        ${D} .fd-drawn { color: ${t.draw}; }
        ${D} .fd-lost { color: ${t.muted}; }

        /* Advice line */
        ${D} .fd-advice { background: ${t.bg}; padding: 10px; border: 1px solid ${t.border}; border-radius: 4px; font-size: 13px; }

        .fd-badge { display: inline-block; margin-left: 5px; padding: 0 4px; font-size: 10px; font-weight: bold;
                    line-height: 15px; vertical-align: 1px; white-space: nowrap; border-radius: 2px;
                    background: ${t.headBg}; color: ${t.text}; border: 1px solid ${t.border}; }
    `;
}
