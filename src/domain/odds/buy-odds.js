// Buying odds: which leagues still need it, what that costs, and one tab at a time. Nothing is bought again by itself:
// only ↻ on a competition heading and "Refresh all" (force) do that.
import { inTurn } from '../../infrastructure/http/index.js';
import { leagueByKey } from './odds-leagues.js';
import { settings } from './odds-settings.js';
import { isHeld, keepLeague, league } from './kept-odds.js';
import { buyFromTheOddsApi } from './the-odds-api.js';
import { buyFromOddspapi, requestsFor } from './oddspapi.js';

const isOp = key => (leagueByKey(key) || {}).provider === 'oddspapi';
const byProvider = keys => ({ op: keys.filter(isOp), toa: keys.filter(k => !isOp(k)) });

// What buying these leagues costs: The Odds API credits and OddsPapi requests.
export function costOf(keys) {
    const { op, toa } = byProvider(keys);
    return { credits: toa.length, requests: requestsFor(op.length) };
}
// "1 cr", "1 req", "2 cr + 1 req"
export function costText({ credits: cr, requests: rq }) {
    return rq ? (cr ? `${cr} cr + ${rq} req` : `${rq} req`) : `${cr} cr`;
}

const boughtSince = (key, time) => {
    const lg = league(key);
    return !!lg && lg.at > time;
};

// Buys the given leagues for a page date, skipping leagues already held unless forced.
// Tabs take turns, and what another tab bought while this one waited is not bought again.
/** @param {string} date @param {string[]} keys
 *  @param {{ force?: boolean, onProgress?: (i: number, n: number, name: string) => void }} [opts] */
export async function fetchOdds(date, keys, { force = false, onProgress = () => {} } = {}) {
    if (!settings().enabled) throw new Error('Odds are switched off in ⚙️ settings');
    const asked = Date.now();
    const needed = key => !boughtSince(key, asked) && (force || !isHeld(key, date));
    return inTurn('fbref-tools:odds', () => buy(date, keys, needed, onProgress));
}

async function buy(date, keys, needed, onProgress) {
    const wanted = [...new Set(keys)].filter(key => needed(key));
    const { op, toa } = byProvider(wanted);
    const steps = requestsFor(op.length) + toa.length;
    let step = 0;
    let fetched = 0;
    const errors = [];
    const report = {
        onStep: name => onProgress(++step, steps, name),
        onError: message => errors.push(message),
        save: (key, bought) => {
            keepLeague(key, bought, date);
            fetched++;
        },
    };
    await buyFromOddspapi(op, report);
    await buyFromTheOddsApi(toa, report);
    return { fetched, skipped: keys.length - wanted.length, errors };
}
