// ↻ on FBref's heading of a competition whose odds are kept: re-buys that league (1 request).
import { el } from '../../core/dom.js';
import { Odds } from '../../services/odds.js';
import { scheduleTables, compIdOf } from '../../fbref/daily-page.js';

const ago = ms => {
    const m = Math.round((Date.now() - ms) / 60000);
    return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
};

// refresh(key): buys that league again. busy: a fetch is running (buttons disabled).
export function renderHeadingRefresh({ pageDate, refresh, busy, past }) {
    const s = Odds.settings();
    scheduleTables().forEach(table => {
        const wrap = document.getElementById(`all_${table.id}`) || table.closest('.table_wrapper');
        const h2 = wrap && wrap.querySelector('.section_heading h2');
        if (!h2) return;
        const old = h2.querySelector('.fd-league-refresh');
        const league = Odds.leagueForComp(compIdOf(table));
        const kept = league && s.enabled && s.apiKey && Odds.isHeld(league.key, pageDate) ? Odds.league(league.key) : null;
        if (!kept || past) {
            if (old) old.remove();
            return;
        }
        const cost = Odds.costPerLeague();
        const btn = el(
            'button',
            {
                type: 'button',
                class: 'fd-league-refresh',
                disabled: !!busy,
                title: `${league.name}: odds fetched ${ago(kept.at)} ago. ↻ buys them again (${cost} credit${cost === 1 ? '' : 's'}).`,
                style:
                    'margin-left:8px;padding:0 7px;border:1px solid #9aa;border-radius:4px;background:#fff;cursor:pointer;' +
                    'font:12px/18px system-ui,sans-serif;vertical-align:middle;color:#234',
                on: {
                    click: e => {
                        e.preventDefault();
                        e.stopPropagation();
                        refresh(league.key);
                    },
                },
            },
            '↻',
        );
        if (old) old.replaceWith(btn);
        else h2.append(btn);
    });
}
