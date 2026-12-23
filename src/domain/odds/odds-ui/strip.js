// The odds line at the top of the watchlist: coverage for the day, "Fetch odds", "Refresh all", errors.
import { el } from '../../../infrastructure/dom/index.js';
import { Odds } from '../odds.js';
import { pageLeagues, oddsTargets, isPastDate } from './targets.js';

// state: { busy, lastErrors }; fetchMissing(): buys what isn't held yet; refreshAll(): buys every enabled league again
export function oddsStrip({ pageDate, state, fetchMissing, refreshAll }) {
    const s = Odds.settings();
    if (!s.enabled) return null;
    if (!s.apiKey && !s.oddspapiKey) {
        return el(
            'div',
            { class: 'fd-odds-strip' },
            el('span', { class: 'fd-strip-text' }, '⚽ Odds: add your The Odds API key (and/or OddsPapi key) in ⚙️ settings.'),
        );
    }
    const busy = state.busy;
    const all = pageLeagues();
    const covered = all.filter(p => p.league && p.games);
    const targets = oddsTargets(pageDate);
    const held = new Set(targets.filter(t => Odds.isHeld(t.key, pageDate)).map(t => t.key));
    const missing = targets.filter(t => !held.has(t.key));
    const cost = Odds.costText(Odds.costOf(missing.map(t => t.key)));
    const op = Odds.opCredits();
    const games = targets.reduce((n, t) => n + t.games, 0);
    const past = isPastDate(pageDate);

    const text =
        busy ||
        `⚽ ${pageDate}: ${covered.length} of ${all.length} competitions have odds coverage · ` +
            `${targets.length} enabled (${games} game${games === 1 ? '' : 's'}) · odds for ${targets.length - missing.length}/${targets.length}` +
            (past ? ' · past date, nothing to fetch' : '') +
            (!s.allLeagues && !past ? ' · "All leagues on the page" is off: use Odds on a competition heading' : '') +
            (s.oddspapiKey && op ? ` · OddsPapi: ${op.limit - op.used} left` : '');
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
                    `The Odds API: one request per league not held yet, 1 credit each, free when a league has no games. ` +
                    'OddsPapi: one request per 5 leagues ("req"), counted even when empty. ' +
                    'Odds are kept until the games are played, so other days reuse them.',
                on: { click: fetchMissing },
            },
            `Fetch odds (${cost})`,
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
                                `Refresh odds for ${targets.length} league(s)? Uses ${Odds.costText(Odds.costOf(targets.map(t => t.key)))}.`,
                            )
                        )
                            refreshAll();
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
