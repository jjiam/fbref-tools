// The 📋 button, its count badge and the watchlist panel (list view and ⚙️ settings view).
import { el } from '../../infrastructure/dom/dom.js';
import { todayISO } from '../../infrastructure/dom/dates.js';
import { loadWatchlist } from '../../services/watchlist-store.js';
import { picks } from '../../services/picks.js';
import { oddsBoxes } from '../odds/format.js';
import { womenLabel } from '../../adapters/fbref/women.js';

function sortMatches(list) {
    const s = v => v || '';
    return [...list].sort(
        (a, b) =>
            s(a.date).localeCompare(s(b.date)) ||
            s(a.time).localeCompare(s(b.time)) ||
            s(a.comp).localeCompare(s(b.comp)) ||
            s(a.home).localeCompare(s(b.home)),
    );
}

function joinWithDots(parts) {
    const out = [];
    parts.filter(Boolean).forEach((p, i) => {
        if (i) out.push(' • ');
        out.push(p);
    });
    return out;
}

// deps:
//   state                  { view: 'list'|'settings', busy, lastErrors }
//   update(fn)             change the saved list (fn gets and returns the list)
//   onPick(id, label)      select/deselect an odd
//   strip()                odds strip element (or null)
//   settings()             settings view element
export function createWatchlistPanel(deps) {
    const { state, update, onPick } = deps;

    const badge = el('span', { class: 'fd-badge', hidden: true });
    const panel = el('div', { id: 'fd-saved-list-panel' });
    const isOpen = () => panel.classList.contains('open');
    const trigger = el(
        'button',
        {
            id: 'fd-watchlist-trigger',
            type: 'button',
            title: 'Open watchlist',
            on: {
                click: () => {
                    const open = !isOpen();
                    if (open) render();
                    panel.classList.toggle('open', open);
                },
            },
        },
        '📋',
        badge,
    );
    document.body.append(trigger, panel);

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') panel.classList.remove('open');
    });

    function renderItem(m, today, pk) {
        const title = `${m.home || '?'} vs ${m.away || '?'}`;
        let status;
        if (m.score) status = `Score: ${m.score}` + (m.notes ? ` · ${m.notes}` : '');
        else if (m.notes) status = m.notes;
        else if (m.date && m.date < today) status = "No result recorded (open that day's page to refresh)";
        else status = null; // upcoming: nothing to say

        const dateLink = m.date ? el('a', { href: `/en/matches/${m.date}` }, m.date) : null;

        const powerIcon = m.power
            ? el(
                  'span',
                  {
                      class: 'fd-power',
                      title:
                          `Power date ${m.power.date}: ${m.power.count} match${m.power.count === 1 ? '' : 'es'} ` +
                          `on that day in the head-to-head`,
                  },
                  '⚡',
              )
            : null;

        return el(
            'div',
            { class: 'fd-watch-item' },
            el(
                'div',
                { class: 'fd-match-info' },
                m.url ? el('a', { class: 'fd-match-title', href: m.url }, title) : el('span', { class: 'fd-match-title' }, title),
                powerIcon,
                el(
                    'div',
                    { class: 'fd-match-meta' },
                    joinWithDots([dateLink, m.time, m.women ? el('span', {}, ...womenLabel(m.comp)) : m.comp]),
                ),
                status ? el('div', { class: 'fd-match-meta' }, status) : null,
                m.odds ? oddsBoxes(m.odds, pk[m.id], label => onPick(m.id, label)) : null,
            ),
            el(
                'button',
                {
                    type: 'button',
                    class: 'fd-remove-btn',
                    title: 'Remove',
                    on: { click: () => update(list => list.filter(x => x.id !== m.id)) },
                },
                '✕',
            ),
        );
    }

    function render(list = loadWatchlist()) {
        const today = todayISO();
        const hasPast = list.some(m => m.date && m.date < today);
        const settingsOpen = state.view === 'settings';

        const header = el(
            'div',
            { class: 'fd-panel-header' },
            el('span', {}, settingsOpen ? '⚙️ Settings' : `📋 Watchlist (${list.length})`),
            el(
                'div',
                {},
                el(
                    'button',
                    {
                        type: 'button',
                        title: settingsOpen ? 'Back to watchlist' : 'Settings (odds, leagues, backup)',
                        on: {
                            click: () => {
                                state.view = settingsOpen ? 'list' : 'settings';
                                render();
                            },
                        },
                    },
                    settingsOpen ? '📋' : '⚙️',
                ),
                deps.matchBrowser
                    ? el(
                          'button',
                          {
                              type: 'button',
                              class: deps.matchBrowser.isOn() ? 'fd-mb-on' : '',
                              title: deps.matchBrowser.isOn()
                                  ? 'Match browser is on: Head-to-Head links open in the second tab (click to turn off)'
                                  : 'Match browser: open Head-to-Head links in a second tab beside this one',
                              on: {
                                  click: () => {
                                      deps.matchBrowser.toggle();
                                      render();
                                  },
                              },
                          },
                          '⇆',
                      )
                    : null,
                el(
                    'button',
                    {
                        type: 'button',
                        title: 'Remove matches from before today',
                        disabled: !hasPast,
                        on: {
                            click: () => {
                                if (confirm('Remove all saved matches from before today?')) {
                                    const t = todayISO();
                                    update(l => l.filter(m => !(m.date && m.date < t)));
                                }
                            },
                        },
                    },
                    '🧹',
                ),
                el(
                    'button',
                    {
                        type: 'button',
                        title: 'Clear all',
                        disabled: list.length === 0,
                        on: {
                            click: () => {
                                if (confirm('Clear all saved matches?')) update(() => []);
                            },
                        },
                    },
                    '🗑️',
                ),
                el(
                    'button',
                    {
                        type: 'button',
                        title: 'Close',
                        on: { click: () => panel.classList.remove('open') },
                    },
                    '✕',
                ),
            ),
        );

        const pk = picks();
        const body = settingsOpen
            ? el('div', { class: 'fd-panel-body' }, deps.settings())
            : el(
                  'div',
                  { class: 'fd-panel-body' },
                  deps.strip(),
                  list.length
                      ? sortMatches(list).map(m => renderItem(m, today, pk))
                      : el('div', { class: 'fd-empty' }, 'No matches saved.', el('br'), 'Click the ☆ on any row to add one.'),
              );

        // Keep the scroll position (panel and league list) when the same view is redrawn, e.g. after ticking a league.
        const same = panel.dataset.view === state.view;
        const oldBody = panel.querySelector('.fd-panel-body');
        const oldList = panel.querySelector('.fd-league-list');
        const top = same && oldBody ? oldBody.scrollTop : 0;
        const listTop = same && oldList ? oldList.scrollTop : 0;
        panel.replaceChildren(header, body);
        panel.dataset.view = state.view;
        if (top) body.scrollTop = top;
        const newList = body.querySelector('.fd-league-list');
        if (listTop && newList) newList.scrollTop = listTop;
    }

    // Count badge on the 📋 button.
    function setCount(n) {
        badge.textContent = String(n);
        badge.hidden = n === 0;
    }

    return {
        render,
        renderIfOpen: list => {
            if (isOpen()) render(list);
        },
        setCount,
        isOpen,
        showList: () => {
            state.view = 'list';
            render();
        },
    };
}
