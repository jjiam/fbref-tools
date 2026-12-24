// ⚙️ settings — Odds: show/auto-fetch; The Odds API key + credits; OddsPapi key + credits; one bookmaker for both
// (1xBet or Marathonbet, the other as fallback); "All leagues on the page" and exceptions.
import { el } from '../../../infrastructure/dom/index.js';
import { Odds } from '../odds.js';
import { pageLeagues } from './targets.js';
import { womenBadge } from '../../../shared/index.js';

// ── Building blocks ──
const heading = text => el('h4', {}, text);
const hint = text => el('p', { class: 'fd-hint', style: 'margin:0 0 6px' }, text);
const row = (...content) => el('div', { class: 'fd-row' }, ...content);
const button = (label, click, solid = '') => el('button', { class: `fd-small-btn${solid}`, type: 'button', on: { click } }, label);
const saveButton = click => button('Save', click, ' fd-solid');

// onChange(checked)
const checkbox = (checked, onChange, more = {}) =>
    el('input', { type: 'checkbox', checked, ...more, on: { change: e => onChange(e.target.checked) } });

const keyInput = (value, placeholder) =>
    el('input', {
        type: 'password',
        value,
        placeholder,
        title: 'Kept in Violentmonkey only, never in the code',
        style: 'flex:1; min-width:150px',
    });

// "The Odds API · Credits left: 408 (used 92) · 16/12/2026, 00:15"
export function creditsText(who, credits, none) {
    if (!credits) return `${who} · ${none}`;
    const at = new Date(credits.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
    return `${who} · Credits left: ${credits.remaining} (used ${credits.used}) · ${at}`;
}

// ── The two providers ──
function theOddsApi(s, save) {
    const input = keyInput(s.apiKey, 'The Odds API key');
    return [
        row(
            input,
            saveButton(() => save({ apiKey: input.value.trim() })),
        ),
        el('p', { class: 'fd-hint' }, creditsText('The Odds API', Odds.credits(), 'Credits left: shown after the first request.')),
    ];
}

function oddsPapi(s, save) {
    const input = keyInput(s.oddspapiKey, 'OddsPapi key');
    const c = Odds.opCredits();
    const credits = c && { remaining: c.limit - c.used, used: c.used, at: c.at };
    const line = el('p', { class: 'fd-hint fd-op-credits' }, creditsText('OddsPapi', credits, 'Credits left: shown after Save.'));
    // Saving a key also checks it (free) and shows its credits.
    const saveKey = () => {
        const key = input.value.trim();
        Odds.saveSettings({ oddspapiKey: key });
        if (!key) return save({});
        line.textContent = 'Checking…';
        Odds.checkOddspapi().then(
            () => save({}),
            err => (line.textContent = `Check failed: ${err.message}`),
        );
    };
    return [row(input, saveButton(saveKey)), line];
}

// One bookmaker for both providers (same prices everywhere): the one shown is the default, the other the
// fallback for games the default doesn't price. Picking one moves the other down the list.
function bookmaker(save) {
    const [def, other] = Odds.bookOrder();
    const select = el(
        'select',
        {
            class: 'fd-book',
            title: `${Odds.BOOK_NAMES[other]} is used where ${Odds.BOOK_NAMES[def]} has no price`,
            on: { change: e => save({ book: e.target.value }) },
        },
        el('option', { value: def, selected: true }, `${Odds.BOOK_NAMES[def]} (default)`),
        el('option', { value: other }, Odds.BOOK_NAMES[other]),
    );
    return el('div', { class: 'fd-row', style: 'margin-top:8px' }, el('span', { class: 'fd-label' }, 'Bookmaker:'), select);
}

// ── Leagues ──
// League key → games on this page.
function gamesOnPage() {
    const games = new Map();
    pageLeagues().forEach(p => {
        if (p.league) games.set(p.league.key, (games.get(p.league.key) || 0) + p.games);
    });
    return games;
}

function leagueRow(l, s, games, onTick) {
    const off = l.women && !s.includeWomen; // ruled out by the women's switch, whatever its tick
    const providerTip = s.oddspapiKey ? 'Odds from OddsPapi' : 'Needs an OddsPapi key';
    return el(
        'label',
        { title: `${l.key} · FBref competition ${l.fb}` },
        checkbox(Odds.isTicked(l.key) && !off, on => onTick(l.key, on), { disabled: off }),
        l.name,
        l.provider === 'oddspapi' ? el('span', { class: 'fd-provider', title: providerTip }, 'OddsPapi') : null,
        Odds.isException(l.key) ? el('span', { class: 'fd-exception' }, 'exception') : null,
        l.women ? womenBadge() : null,
        games.has(l.key) ? el('span', { class: 'fd-games' }, `${games.get(l.key)} on this page`) : null,
    );
}

// changed(): settings were saved elsewhere, redraw.
function leagues(s, save, changed) {
    const games = gamesOnPage();
    const then = act => () => {
        act();
        changed();
    };
    const tick = (key, on) => then(() => Odds.setEnabled(key, on))();
    return [
        heading('Leagues'),
        el(
            'label',
            { class: 'fd-master' },
            checkbox(s.allLeagues, allLeagues => save({ allLeagues })),
            'All leagues on the page',
        ),
        hint(
            s.allLeagues
                ? '"Fetch odds" covers every league with odds coverage on the page you are on, except the exceptions below.'
                : 'Off: buy leagues one at a time with "Odds · 1 cr" on their headings. Exceptions below never get that button.',
        ),
        hint('Exceptions (unticked) are never fetched, whichever way the switch is set.'),
        el(
            'div',
            { class: 'fd-row', style: 'margin-bottom:6px' },
            button('Clear exceptions', then(Odds.clearExceptions)),
            button('Make all exceptions', then(Odds.exceptAll)),
        ),
        el(
            'label',
            { class: 'fd-women-switch' },
            checkbox(s.includeWomen, includeWomen => save({ includeWomen })),
            "Include women's competitions",
            womenBadge(),
        ),
        el(
            'div',
            { class: 'fd-league-list' },
            Odds.leagues().map(l => leagueRow(l, s, games, tick)),
        ),
    ];
}

// rerender(): redraw the panel; applyOdds(): refresh columns and watchlist entries.
export function oddsSection({ rerender, applyOdds }) {
    const s = Odds.settings();
    const changed = () => {
        rerender();
        applyOdds();
    };
    const save = patch => {
        Odds.saveSettings(patch);
        changed();
    };
    return [
        heading('Odds'),
        el(
            'label',
            {},
            checkbox(s.enabled, enabled => save({ enabled })),
            'Show leagues with games and odds',
        ),
        el(
            'label',
            {},
            checkbox(s.autoFetch, autoFetch => save({ autoFetch })),
            'Fetch odds automatically when a daily page opens (uses credits)',
        ),
        ...theOddsApi(s, save),
        ...oddsPapi(s, save),
        bookmaker(save),
        ...leagues(s, save, changed),
    ];
}
