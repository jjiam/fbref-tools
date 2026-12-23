// Buttons on FBref's heading of a competition with odds coverage:
//   ↻            its odds are kept: buys that league again (1 request);
//   Odds · 1 cr  "All leagues on the page" is off and the league isn't held yet: buys it (1 request).
// Exceptions get neither.
import { el } from '../../infrastructure/dom/dom.js';
import { Odds } from '../../services/odds.js';
import { scheduleTables, compIdOf } from '../../adapters/fbref/daily-page.js';

export const ago = ms => {
    const m = Math.round((Date.now() - ms) / 60000);
    return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
};

const STYLE =
    'margin-left:8px;padding:0 7px;border:1px solid #9aa;border-radius:4px;background:#fff;cursor:pointer;' +
    'font:12px/18px system-ui,sans-serif;vertical-align:middle;color:#234';

// refresh(key) buys a held league again; buy(key) buys a league not held yet. busy: a fetch is running.
export function renderHeadingRefresh({ pageDate, refresh, buy, busy, past }) {
    const s = Odds.settings();
    scheduleTables().forEach(table => {
        const wrap = document.getElementById(`all_${table.id}`) || table.closest('.table_wrapper');
        const h2 = wrap && wrap.querySelector('.section_heading h2');
        if (!h2) return;
        const old = h2.querySelector('.fd-league-refresh, .fd-league-buy');
        const league = Odds.leagueForComp(compIdOf(table));
        const usable = league && s.enabled && Odds.hasKey(league) && !past && !Odds.isException(league.key);
        const kept = usable && Odds.isHeld(league.key, pageDate) ? Odds.league(league.key) : null;
        const cost = Odds.costText(Odds.costOf([league ? league.key : '']));
        const unplayed = [...table.querySelectorAll('tbody tr')].some(
            r => r.querySelector('[data-stat="home_team"]') && !r.querySelector('[data-stat="score"]')?.textContent.trim(),
        );
        let btn = null;
        if (kept) btn = refreshButton(league, kept, cost, busy, refresh);
        else if (usable && !s.allLeagues && unplayed) btn = buyButton(league, cost, busy, buy);
        if (!btn) {
            if (old) old.remove();
            return;
        }
        if (old) old.replaceWith(btn);
        else h2.append(btn);
    });
}

function buyButton(league, cost, busy, buy) {
    return el(
        'button',
        {
            type: 'button',
            class: 'fd-league-buy',
            disabled: !!busy,
            title: `Fetch ${league.name} odds: all its upcoming games, kept until played (${cost}${league.provider === 'oddspapi' ? ', OddsPapi' : '; free if it has no games'}).`,
            style: STYLE,
            on: {
                click: e => {
                    e.preventDefault();
                    e.stopPropagation();
                    buy(league.key);
                },
            },
        },
        `Odds · ${cost}`,
    );
}

function refreshButton(league, kept, cost, busy, refresh) {
    return el(
        'button',
        {
            type: 'button',
            class: 'fd-league-refresh',
            disabled: !!busy,
            title: `${league.name}: odds fetched ${ago(kept.at)} ago. ↻ buys them again (${cost === '1 cr' ? '1 credit' : cost === '1 req' ? '1 OddsPapi request' : cost}).`,
            style: STYLE,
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
}
