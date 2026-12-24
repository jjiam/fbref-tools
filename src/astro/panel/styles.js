// Astro panel styles: same paper look and greens as the DD panel, scoped to #fd-astro.
import { grainURL } from '../../infrastructure/dom/index.js';

export function injectAstroStyles(t) {
    let st = document.getElementById('fa-style');
    if (!st) {
        st = document.createElement('style');
        st.id = 'fa-style';
        document.head.appendChild(st);
    }
    const A = '#fd-astro';
    const paper = t.dark ? t.subtle : '#f6f3ec';
    const g = t.dark
        ? { title: '#7ad19b', fill: '#2a7a4b', fillHover: '#33905a', soft: '#203a2b', softText: '#9be0b5', warn: '#f0b35a' }
        : { title: '#1d6b40', fill: '#1d6b40', fillHover: '#15532f', soft: '#e6f2ea', softText: '#1d6b40', warn: '#8a5a00' };
    st.textContent = `
        ${A} { position: relative; background-color: ${paper}; background-image: ${grainURL(t.dark ? 1 : 0, t.dark ? 0.06 : 0.1)};
               color: ${t.text}; font-family: ${t.font}; font-size: 13px; line-height: 1.5; text-align: left;
               border: 1px solid ${t.border}; border-top: 3px solid ${t.accent}; border-radius: 4px; padding: 16px 18px; margin: 0 0 20px; }
        ${A} * { box-sizing: border-box; }
        ${A} .fa-title { margin: 0 0 12px; padding: 0; font-size: 16px; font-weight: bold; color: ${g.title}; border: 0; background: none; }
        ${A} .fa-close { position: absolute; top: 8px; right: 10px; border: 0; background: none; color: ${t.muted}; font-size: 15px; cursor: pointer; }
        ${A} .fa-grid { display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 6px 16px; margin: 0 0 14px; }
        ${A} .fa-grid dt { color: ${t.muted}; font-weight: normal; margin: 0; }
        ${A} .fa-grid dd { margin: 0; }
        ${A} .fa-grid a { color: ${g.title}; }
        ${A} .fa-note, ${A} .fa-muted { color: ${t.muted}; font-size: 12px; }
        ${A} .fa-level { display: inline-block; padding: 0 6px; border-radius: 3px; font-size: 11px; font-weight: bold; }
        ${A} .fa-high { background: ${g.soft}; color: ${g.softText}; }
        ${A} .fa-medium, ${A} .fa-low { background: ${t.drawBg}; color: ${g.warn}; }
        ${A} .fa-none { background: ${t.lossBg}; color: ${t.loss}; }
        ${A} .fa-warn, ${A} .fa-err { color: ${t.loss}; }
        ${A} .fa-ok { color: ${g.title}; }
        ${A} .fa-kick-off { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0 0 14px; padding: 8px 10px; border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-kick-off label { margin: 0; cursor: pointer; }
        ${A} .fa-fix { border-top: 1px solid ${t.border}; padding-top: 12px; }
        ${A} .fa-fix-title { font-size: 12px; color: ${t.muted}; margin-bottom: 6px; }
        ${A} .fa-fix-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
        ${A} .fa-fix-row label { display: flex; flex-direction: column; gap: 2px; font-size: 11px; color: ${t.muted}; margin: 0; }
        ${A} .fa-fix-row input { width: 140px; padding: 6px 8px; font: inherit; font-size: 13px; color: ${t.text}; background: ${t.bg};
               border: 1px solid ${t.border}; border-radius: 4px; }
        ${A} .fa-btn { padding: 6px 12px; font: inherit; font-size: 12px; font-weight: bold; border-radius: 4px; cursor: pointer;
               border: 1px solid ${g.fill}; background: ${g.soft}; color: ${g.softText}; }
        ${A} .fa-btn.fa-solid { background: ${g.fill}; color: #fff; }
        ${A} .fa-btn.fa-solid:hover { background: ${g.fillHover}; }
        ${A} .fa-msg { display: block; margin-top: 6px; font-size: 12px; min-height: 1em; }
        ${A} .fa-next { margin-left: auto; padding: 8px 22px; font-size: 13px; }
        ${A} .fa-page[hidden] { display: none; }
        ${A} .fa-status { margin: 10px 0; }
        ${A} .fa-actions { margin-top: 14px; display: flex; gap: 8px; align-items: center; }
        ${A} .fa-board { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; margin: 6px 0 12px; align-items: start; }
        ${A} .fa-box { min-width: 0; overflow-x: auto; }
        ${A} .fa-box-title { margin: 0 0 2px; padding: 0; font-size: 13px; font-weight: bold; color: ${g.title}; border: 0; background: none; }
        ${A} .fa-box-sub { font-size: 11px; color: ${t.muted}; margin: 0 0 8px; }
        ${A} .fa-box-title { margin-bottom: 6px; }
        ${A} .fa-box-foot { font-size: 11px; color: ${t.muted}; margin: 6px 0 0; }
        ${A} .fa-box .fa-table { width: 100%; }
        ${A} .fa-nowrap { white-space: nowrap; }
        ${A} .fa-details { margin: 4px 0 0; }
        ${A} .fa-details summary { cursor: pointer; color: ${g.title}; font-weight: bold; font-size: 12px; }
        ${A} .fa-details .fa-table { margin-bottom: 10px; }
        ${A} .fa-table { border-collapse: collapse; margin: 4px 0 0; font-size: 13px; background: ${t.bg}; }
        ${A} .fa-table th, ${A} .fa-table td { border: 1px solid ${t.border}; padding: 4px 10px; text-align: left; }
        ${A} .fa-table th { background: ${t.headBg}; font-weight: bold; }
        ${A} .fa-table .fa-num { text-align: right; font-variant-numeric: tabular-nums; }
    `;
}
