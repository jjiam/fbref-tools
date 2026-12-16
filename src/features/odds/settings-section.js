// ⚙️ settings — Odds: show/auto-fetch; The Odds API (key, bookmaker + fallback, credits); OddsPapi (key, bookmaker +
// fallback, credits); "All leagues on the page" and exceptions.
import { el } from '../../core/dom.js';
import { Odds, TOA_BOOKS } from '../../services/odds.js';
import { pageLeagues } from './targets.js';
import { womenBadge } from '../../fbref/women.js';

// "Credits left: 408 (used 92) · 16/12/2026, 00:15"
const creditsLine = (c, none) =>
    c
        ? `Credits left: ${c.remaining} (used ${c.used}) · ${new Date(c.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}`
        : none;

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
    const op = Odds.opCredits();
    const opLine = el(
        'p',
        { class: 'fd-hint fd-op-credits' },
        creditsLine(op && { remaining: op.limit - op.used, used: op.used, at: op.at }, 'Credits left: shown after Save.'),
    );
    // Bookmakers the key can use come with the (free) account check.
    // 1xBet and Marathonbet first, then the rest A–Z; the saved choices are always listed.
    const FIRST = ['1xbet', 'marathonbet'];
    const rank = b => (FIRST.includes(b) ? FIRST.indexOf(b) : FIRST.length);
    const books = [...new Set([...FIRST, s.oddspapiBookmaker, s.oddspapiFallback, ...((op && op.books) || [])])]
        .filter(Boolean)
        .sort((x, y) => rank(x) - rank(y) || x.localeCompare(y));
    // A bookmaker dropdown; `none` adds "— none —" for the fallback.
    const pick = (cls, options, value, key, none = false) =>
        el(
            'select',
            { class: cls, on: { change: e => save({ [key]: e.target.value }) } },
            ...(none ? [el('option', { value: '', selected: !value }, '— none —')] : []),
            ...options.map(([v, label]) => el('option', { value: v, selected: value === v }, label)),
        );
    const saveOpKey = () => {
        Odds.saveSettings({ oddspapiKey: opKeyInput.value.trim() });
        if (!opKeyInput.value.trim()) return save({});
        opLine.textContent = 'Checking…';
        Odds.checkOddspapi().then(
            () => save({}),
            err => (opLine.textContent = `Check failed: ${err.message}`),
        );
    };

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

        el('h4', {}, 'The Odds API'),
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
            'div',
            { class: 'fd-row' },
            el('span', { class: 'fd-label' }, 'Bookmaker:'),
            pick('fd-toa-book', TOA_BOOKS, s.bookmaker, 'bookmaker'),
        ),
        el(
            'div',
            { class: 'fd-row', title: "Used only for games the bookmaker above doesn't price" },
            el('span', { class: 'fd-label' }, 'Fallback:'),
            pick('fd-toa-fallback', TOA_BOOKS, s.bookmakerFallback, 'bookmakerFallback', true),
        ),
        el('p', { class: 'fd-hint' }, creditsLine(cr, 'Credits left: shown after the first request.')),

        el('h4', {}, 'OddsPapi'),
        el(
            'div',
            { class: 'fd-row' },
            opKeyInput,
            el('button', { class: 'fd-small-btn fd-solid', type: 'button', on: { click: saveOpKey } }, 'Save'),
        ),
        el(
            'div',
            { class: 'fd-row' },
            el('span', { class: 'fd-label' }, 'Bookmaker:'),
            pick(
                'fd-op-book',
                books.map(b => [b, b]),
                s.oddspapiBookmaker,
                'oddspapiBookmaker',
            ),
        ),
        el(
            'div',
            { class: 'fd-row', title: "Asked only for leagues whose games the bookmaker above doesn't price (1 more request)" },
            el('span', { class: 'fd-label' }, 'Fallback:'),
            pick(
                'fd-op-fallback',
                books.map(b => [b, b]),
                s.oddspapiFallback,
                'oddspapiFallback',
                true,
            ),
        ),
        opLine,
        el('p', { class: 'fd-hint' }, 'Keys are kept in Violentmonkey only, never in the code.'),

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
