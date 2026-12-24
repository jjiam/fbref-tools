// Buying odds from the daily page: the odds line, the buttons on competition headings, and stars in exception leagues.
import { Odds, oddsTargets, isPastDate, ago, askEnableLeague, enableOffer, acceptOffer } from '../domain/odds/index.js';

// state: { busy, lastErrors }, shown by the odds line; onBusy(): it changed; onChange(): odds or settings changed.
export function createOddsBuying({ pageDate, state, onBusy, onChange }) {
    const past = () => isPastDate(pageDate); // asked each time: a page can stay open past midnight

    // The four ways to buy. Page: every enabled league with games; league: one competition heading.
    const pageKeys = () => oddsTargets(pageDate).map(t => t.key);
    const fetchMissing = () => buy(pageKeys());
    const refreshAll = () => buy(pageKeys(), { force: true });
    const buyLeague = key => buy([key]);
    const refreshLeague = key => buy([key], { force: true });

    function showBusy(text) {
        state.busy = text;
        onBusy();
    }

    // force: also leagues already held.
    async function buy(keys, { force = false } = {}) {
        if (state.busy || past() || !keys.length) return;
        state.lastErrors = [];
        showBusy('Fetching odds…');
        try {
            const { errors } = await Odds.fetchOdds(pageDate, keys, {
                force,
                onProgress: (i, n, name) => showBusy(`Fetching odds ${i}/${n}: ${name}…`),
            });
            state.lastErrors = errors;
        } catch (err) {
            state.lastErrors = [err.message];
        }
        state.busy = '';
        onChange();
    }

    // "Fetch odds when the page opens" (off by default; see ⚙️).
    function fetchOnOpen() {
        const s = Odds.settings();
        if (s.enabled && s.autoFetch && (s.apiKey || s.oddspapiKey))
            fetchMissing().catch(err => console.warn('[FBref Tools] Fetching odds:', err));
    }

    // A star in an exception league asks "Enable <league>?". Yes: taken off the exceptions; odds kept from before
    // fill the table, otherwise its odds are bought.
    async function offerToEnable({ leagueKey }) {
        const offer = enableOffer(leagueKey, pageDate, past());
        if (!offer) return;
        const yes = await askEnableLeague({ ...offer, keptAgo: offer.keptAt === null ? null : ago(offer.keptAt) });
        if (!yes) return;
        acceptOffer(offer);
        if (offer.mustBuy) await buyLeague(leagueKey);
        else onChange();
    }

    return { fetchMissing, refreshAll, buyLeague, refreshLeague, fetchOnOpen, offerToEnable };
}
