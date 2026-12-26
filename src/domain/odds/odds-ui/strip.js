// The odds line at the top of the watchlist: coverage for the day, "Fetch odds", "Refresh all", errors.
import { button, el } from '../../../infrastructure/dom/index.js';
import { Odds } from '../odds.js';
import { pageLeagues, oddsTargets, isPastDate } from './targets.js';

// status: { busy: what is being fetched, errors: of the last time }; fetchMissing(): buys what isn't held yet; refreshAll(): buys every enabled league again
export function oddsStrip({ pageDate, status, fetchMissing, refreshAll }) {
    const s = Odds.settings();
    if (!s.enabled) return null;
    if (!s.apiKey && !s.oddspapiKey) {
        return el(
            'div',
            { class: 'fd-odds-strip' },
            el('span', { class: 'fd-strip-text' }, '⚽ Odds: add your The Odds API key (and/or OddsPapi key) in ⚙️ settings.'),
        );
    }
    const busy = status.busy;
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
        button(`Fetch odds (${cost})`, fetchMissing, {
            class: 'fd-small-btn fd-solid',
            disabled: !!busy || past || !missing.length,
            title:
                `The Odds API: one request per league not held yet, 1 credit each, free when a league has no games. ` +
                'OddsPapi: one request per 5 leagues ("req"), counted even when empty. ' +
                'Odds are kept until the games are played, so other days reuse them.',
        }),
        button(
            'Refresh all',
            () => {
                if (confirm(`Refresh odds for ${targets.length} league(s)? Uses ${Odds.costText(Odds.costOf(targets.map(t => t.key)))}.`))
                    refreshAll();
            },
            {
                class: 'fd-small-btn',
                disabled: !!busy || past || !targets.length,
                title: `Fetch again for all ${targets.length} enabled leagues`,
            },
        ),
        status.errors.length
            ? el('div', { class: 'fd-err', title: status.errors.join('\n') }, `⚠️ ${status.errors.length} error(s) — hover for details`)
            : null,
    );
}
