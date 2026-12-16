// ⚙️ settings — Odds: show/auto-fetch, The Odds API key and credits, region, "All leagues on the page", exceptions.
import { el } from '../../core/dom.js';
import { Odds } from '../../services/odds.js';
import { pageLeagues } from './targets.js';
import { womenBadge } from '../../fbref/women.js';

// rerender(): redraw the panel; applyOdds(): refresh columns and watchlist entries.
export function oddsSection({ rerender, applyOdds }) {
    const s = Odds.settings();
    const cr = Odds.credits();
    const onPage = new Map();
    pageLeagues().forEach(p => {
        if (p.league) onPage.set(p.league.key, (onPage.get(p.league.key) || 0) + p.games);
    });
    const save = patch => {
        Odds.saveSettings(patch);
        rerender();
        applyOdds();
    };

    const keyInput = el('input', { type: 'password', value: s.apiKey, placeholder: 'The Odds API key', style: 'flex:1; min-width:150px' });
    const opKeyInput = el('input', {
        type: 'password',
        value: s.oddspapiKey,
        placeholder: 'OddsPapi key',
        style: 'flex:1; min-width:150px',
    });
    const opBookInput = el('input', { type: 'text', value: s.oddspapiBookmaker, placeholder: 'pinnacle', style: 'width:110px' });
    const op = Odds.opCredits();
    const opLine = el(
        'p',
        { class: 'fd-hint fd-op-credits' },
        op
            ? `Requests left this month: ${op.limit - op.used} of ${op.limit} · ${new Date(op.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`
            : 'Requests left: press Check (free). The key is kept in Violentmonkey only, never in the code.',
    );
    const checkOp = () =>
        Odds.checkOddspapi().then(
            () => rerender(),
            err => (opLine.textContent = `Check failed: ${err.message}`),
        );
    const all = s.allLeagues;
    const noWomen = !s.includeWomen;
    const leagueRows = Odds.leagues().map(l =>
        el(
            'label',
            { title: `${l.key} · FBref competition ${l.fb}` },
            el('input', {
                type: 'checkbox',
                checked: Odds.isTicked(l.key) && !(l.women && noWomen),
                disabled: l.women && noWomen,
                on: {
                    change: e => {
                        Odds.setEnabled(l.key, e.target.checked);
                        rerender();
                        applyOdds();
                    },
                },
            }),
            l.name,
            l.provider === 'oddspapi'
                ? el('span', { class: 'fd-provider', title: s.oddspapiKey ? 'Odds from OddsPapi' : 'Needs an OddsPapi key' }, 'OddsPapi')
                : null,
            Odds.isException(l.key) ? el('span', { class: 'fd-exception' }, 'exception') : null,
            l.women ? womenBadge() : null,
            onPage.has(l.key) ? el('span', { class: 'fd-games' }, `${onPage.get(l.key)} on this page`) : null,
        ),
    );

    return [
        el('h4', {}, 'Odds'),
        el(
            'label',
            {},
            el('input', { type: 'checkbox', checked: s.enabled, on: { change: e => save({ enabled: e.target.checked }) } }),
            'Show leagues with games and odds',
        ),
        el(
            'label',
            {},
            el('input', { type: 'checkbox', checked: s.autoFetch, on: { change: e => save({ autoFetch: e.target.checked }) } }),
            'Fetch odds automatically when a daily page opens (uses credits)',
        ),

        el('h4', {}, 'The Odds API key'),
        el(
            'div',
            { class: 'fd-row' },
            keyInput,
            el(
                'button',
                { class: 'fd-small-btn fd-solid', type: 'button', on: { click: () => save({ apiKey: keyInput.value.trim() }) } },
                'Save',
            ),
        ),
        el(
            'p',
            { class: 'fd-hint' },
            cr
                ? `Credits left: ${cr.remaining} (used ${cr.used}) · ${new Date(cr.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`
                : 'Credits left: shown after the first request. The key is kept in Violentmonkey only, never in the code.',
        ),

        el('h4', {}, 'OddsPapi key'),
        el(
            'p',
            { class: 'fd-hint', style: 'margin-bottom:6px' },
            "For leagues The Odds API doesn't cover (marked OddsPapi below). 1 request buys up to 5 leagues from one bookmaker; every call counts, even an empty one.",
        ),
        el(
            'div',
            { class: 'fd-row' },
            opKeyInput,
            el(
                'button',
                {
                    class: 'fd-small-btn fd-solid',
                    type: 'button',
                    on: {
                        click: () => {
                            save({ oddspapiKey: opKeyInput.value.trim() });
                            if (opKeyInput.value.trim()) checkOp();
                        },
                    },
                },
                'Save',
            ),
            el('button', { class: 'fd-small-btn', type: 'button', disabled: !s.oddspapiKey, on: { click: checkOp } }, 'Check'),
        ),
        el(
            'div',
            { class: 'fd-row' },
            'Bookmaker:',
            opBookInput,
            el(
                'button',
                {
                    class: 'fd-small-btn',
                    type: 'button',
                    on: { click: () => save({ oddspapiBookmaker: opBookInput.value.trim() || 'pinnacle' }) },
                },
                'Save',
            ),
        ),
        opLine,

        el('h4', {}, 'Columns & bookmakers'),
        el(
            'p',
            { class: 'fd-hint', style: 'margin-bottom:6px' },
            'Tables get six columns: 1 · X · 2 (match result) and 1X · 12 · X2 (double chance, calculated from the 1X2 prices, no extra credits).',
        ),
        el(
            'div',
            { class: 'fd-row' },
            'The Odds API bookmakers region:',
            el(
                'select',
                { on: { change: e => save({ region: e.target.value }) } },
                ['uk', 'eu', 'us', 'au'].map(r => el('option', { value: r, selected: s.region === r }, r.toUpperCase())),
            ),
        ),
        el(
            'p',
            { class: 'fd-hint' },
            `Cost: ${Odds.costPerLeague()} credit(s) per league request (free when a league has no games). One request brings all of a league's upcoming games, kept until they are played, so other days reuse it. ↻ on a competition heading buys that league again.`,
        ),

        el('h4', {}, 'Leagues'),
        el(
            'label',
            { class: 'fd-master' },
            el('input', { type: 'checkbox', checked: all, on: { change: e => save({ allLeagues: e.target.checked }) } }),
            'All leagues on the page',
        ),
        el(
            'p',
            { class: 'fd-hint', style: 'margin:0 0 6px' },
            all
                ? '"Fetch odds" covers every league with odds coverage on the page you are on, except the exceptions below.'
                : 'Off: buy leagues one at a time with "Odds · 1 cr" on their headings. Exceptions below never get that button.',
        ),
        el('p', { class: 'fd-hint', style: 'margin:0 0 6px' }, 'Exceptions (unticked) are never fetched, whichever way the switch is set.'),
        el(
            'div',
            { class: 'fd-row', style: 'margin-bottom:6px' },
            el(
                'button',
                {
                    class: 'fd-small-btn',
                    type: 'button',
                    on: {
                        click: () => {
                            Odds.setAll(true);
                            rerender();
                            applyOdds();
                        },
                    },
                },
                'Clear exceptions',
            ),
            el(
                'button',
                {
                    class: 'fd-small-btn',
                    type: 'button',
                    on: {
                        click: () => {
                            Odds.setAll(false);
                            rerender();
                            applyOdds();
                        },
                    },
                },
                'Make all exceptions',
            ),
        ),
        el(
            'label',
            { class: 'fd-women-switch' },
            el('input', { type: 'checkbox', checked: s.includeWomen, on: { change: e => save({ includeWomen: e.target.checked }) } }),
            "Include women's competitions",
            womenBadge(),
        ),
        el('div', { class: 'fd-league-list' }, leagueRows),
    ];
}
