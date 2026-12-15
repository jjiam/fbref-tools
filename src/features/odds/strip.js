// The odds line at the top of the watchlist: coverage for the day, "Fetch odds", "Refresh all", errors.
import { el } from '../../core/dom.js';
import { Odds } from '../../services/odds.js';
import { pageLeagues, oddsTargets, isPastDate } from './targets.js';

// state: { busy, lastErrors }; runFetch(auto, force)
export function oddsStrip({ pageDate, state, runFetch }) {
    const s = Odds.settings();
    if (!s.enabled) return null;
    if (!s.apiKey) {
        return el(
            'div',
            { class: 'fd-odds-strip' },
            el('span', { class: 'fd-strip-text' }, '⚽ Odds: add your The Odds API key in ⚙️ settings.'),
        );
    }
    const busy = state.busy;
    const all = pageLeagues();
    const covered = all.filter(p => p.league && p.games);
    const targets = oddsTargets(pageDate);
    const held = new Set(targets.filter(t => Odds.isHeld(t.key, pageDate)).map(t => t.key));
    const missing = targets.filter(t => !held.has(t.key));
    const cost = missing.length * Odds.costPerLeague();
    const games = targets.reduce((n, t) => n + t.games, 0);
    const past = isPastDate(pageDate);

    const text =
        busy ||
        `⚽ ${pageDate}: ${covered.length} of ${all.length} competitions have odds coverage · ` +
            `${targets.length} enabled (${games} game${games === 1 ? '' : 's'}) · odds for ${targets.length - missing.length}/${targets.length}` +
            (past ? ' · past date, nothing to fetch' : '') +
            (!s.allLeagues && !past ? ' · "All leagues on the page" is off: use Odds on a competition heading' : '');
    const tip = [
        'Enabled leagues with games:',
        ...targets.map(t => `  ${t.name}: ${t.games}${held.has(t.key) ? ' ✓ kept' : ''}`),
        '',
        'No odds coverage:',
        ...all.filter(p => !p.league).map(p => `  ${p.name}`),
    ].join('\n');

    return el(
        'div',
        { class: 'fd-odds-strip' },
        el('span', { class: 'fd-strip-text', title: tip }, text),
        el(
            'button',
            {
                class: 'fd-small-btn fd-solid',
                type: 'button',
                disabled: !!busy || past || !missing.length,
                title:
                    `One request per league not held yet · ${Odds.costPerLeague()} credit(s) each, free when a league has no games. ` +
                    'Odds are kept until the games are played, so other days reuse them.',
                on: { click: () => runFetch(false, false) },
            },
            `Fetch odds (${cost} cr)`,
        ),
        el(
            'button',
            {
                class: 'fd-small-btn',
                type: 'button',
                disabled: !!busy || past || !targets.length,
                title: `Fetch again for all ${targets.length} enabled leagues`,
                on: {
                    click: () => {
                        if (
                            confirm(
                                `Refresh odds for ${targets.length} league(s)? Uses about ${targets.length * Odds.costPerLeague()} credit(s).`,
                            )
                        )
                            runFetch(false, true);
                    },
                },
            },
            'Refresh all',
        ),
        state.lastErrors.length
            ? el(
                  'div',
                  { class: 'fd-err', title: state.lastErrors.join('\n') },
                  `⚠️ ${state.lastErrors.length} error(s) — hover for details`,
              )
            : null,
    );
}
