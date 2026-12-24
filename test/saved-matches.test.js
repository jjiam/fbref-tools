// The rules behind the stars, without a page: the saved list, and what enabling a starred game's league would do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gmMemory } from './helpers/tabs.js';
import { matchOf, toggleMatch, updateMatches, withoutPast, isPastMatch } from '../src/domain/odds/watchlist/saved-matches.js';
import { enableOffer, acceptOffer } from '../src/domain/odds/enable-league.js';

const nothing = () => ({ power: null, odds: null });
const row = (home, record = {}) => ({
    id: `2026-12-13|Serie A|${home}|X`,
    legacyId: `2026-12-13|it Serie A|${home}|X`,
    record: { date: '2026-12-13', comp: 'Serie A', home, away: 'X', time: '18:00', score: '', notes: '', url: '', ...record },
});

test('a star saves the match with what is known about it; a second one removes it; other matches are left alone', () => {
    const other = { id: 'other' };
    const power = { date: '12-13', count: 2 };
    const saved = toggleMatch([other], row('Roma'), () => ({ power, odds: null }), 7);
    assert.equal(saved.added, true);
    assert.deepEqual(saved.list, [other, { id: row('Roma').id, ...row('Roma').record, savedAt: 7, power }], 'no empty odds');
    assert.deepEqual(toggleMatch(saved.list, row('Roma'), nothing), { list: [other], added: false });
});

test('updating: the page wins for score, notes and time; link, power and odds stay when the page knows none', () => {
    const saved = {
        id: row('Roma').id,
        ...row('Roma').record,
        url: '/report',
        savedAt: 5,
        power: { date: '12-13' },
        odds: { books: 1 },
        note: 'mine',
    };
    const list = [{ id: 'other' }, saved];
    const [other, next] = updateMatches(list, [row('Roma', { score: '1–0', time: '19:00' }), row('Lazio')], nothing);
    assert.deepEqual(other, { id: 'other' });
    assert.deepEqual(next, { ...saved, score: '1–0', time: '19:00' });
    assert.equal(list[1], saved, 'the list passed in is not changed');
    assert.equal(updateMatches(list, [row('Roma')], () => ({ power: null, odds: { books: 2 } }))[1].odds.books, 2);
});

test('updating: an id of the old form is renewed; nothing new gives null, so nothing is written', () => {
    const old = { id: row('Roma').legacyId, home: 'Roma' };
    const updated = updateMatches([old], [row('Roma')], nothing);
    assert.equal(updated[0].id, row('Roma').id);
    assert.equal(updateMatches(updated, [row('Roma')], nothing), null);
    assert.equal(updateMatches([], [row('Roma')], nothing), null);
});

test('past matches: before today only; a match without a date is never past', () => {
    const list = [{ date: '2026-12-12' }, { date: '2026-12-13' }, { date: '' }, {}];
    assert.deepEqual(withoutPast(list, '2026-12-13'), list.slice(1));
    assert.equal(isPastMatch({}, '2026-12-13'), false);
});

const DAY = '2099-12-13';
const WOMEN = 'soccer_uefa_champs_league_women';
const settings = (more = {}) => gmMemory({ fbref_odds_settings: { apiKey: 'k', disabled: ['soccer_epl', 'op_170'], ...more } });

test('offer to enable: only for an exception, only while odds are on', () => {
    settings();
    assert.equal(enableOffer('soccer_epl', DAY, false).league.name, 'Premier League');
    assert.equal(enableOffer('soccer_italy_serie_a', DAY, false), null, 'not an exception');
    assert.equal(enableOffer(null, DAY, false), null, 'not covered');
    settings({ enabled: false });
    assert.equal(enableOffer('soccer_epl', DAY, false), null);
});

test('offer to enable: buys only when no odds are held, the key is there and the day is not over', () => {
    const offer = (key, past = false) => {
        const { keptAt, cost, canFetch, mustBuy } = enableOffer(key, DAY, past);
        return { keptAt, cost, canFetch, mustBuy };
    };
    settings();
    assert.deepEqual(offer('soccer_epl'), { keptAt: null, cost: '1 cr', canFetch: true, mustBuy: true });
    assert.deepEqual(offer('soccer_epl', true), { keptAt: null, cost: '1 cr', canFetch: false, mustBuy: false });
    assert.deepEqual(offer('op_170'), { keptAt: null, cost: '1 req', canFetch: false, mustBuy: false }, 'no OddsPapi key');
    GM_setValue('fbref_odds_leagues', { soccer_epl: { at: 5, events: [], dates: [DAY] } });
    assert.deepEqual(offer('soccer_epl'), { keptAt: 5, cost: '1 cr', canFetch: true, mustBuy: false }, 'already held');
});

test("accepting: the league is no exception any more; a women's league also switches women's competitions on", () => {
    settings({ includeWomen: false });
    acceptOffer(enableOffer('soccer_epl', DAY, false));
    assert.deepEqual(GM_getValue('fbref_odds_settings').disabled, ['op_170']);
    assert.equal(GM_getValue('fbref_odds_settings').includeWomen, false);
    const women = enableOffer(WOMEN, DAY, false);
    assert.equal(women.womenOff, true);
    acceptOffer(women);
    assert.equal(GM_getValue('fbref_odds_settings').includeWomen, true);
    assert.equal(enableOffer(WOMEN, DAY, false), null);
});

test('a row as read from the page → the saved match: its id, the version 4 id, and a women mark only when it applies', () => {
    const read = {
        pageDate: '2026-12-13',
        comp: 'Champions League',
        legacyComp: 'eu Champions League',
        compId: '181',
        women: true,
        home: 'Roma',
        away: 'Bayern',
        homeNames: ['Roma', 'Roma'],
        awayNames: ['Bayern', 'Bayern Munich'],
        cellTexts: ['Roma it', 'de Bayern'],
        utc: 5,
        time: '18:00',
        score: '',
        notes: '',
        url: '/r',
        h2hKey: 'a/b',
    };
    const match = matchOf(read);
    assert.equal(match.id, '2026-12-13|Champions League|Roma|Bayern');
    assert.equal(match.legacyId, '2026-12-13|eu Champions League|Roma it|de Bayern');
    assert.deepEqual(match.record, {
        date: '2026-12-13',
        comp: 'Champions League',
        home: 'Roma',
        away: 'Bayern',
        time: '18:00',
        score: '',
        notes: '',
        url: '/r',
        women: true,
    });
    assert.equal('women' in matchOf({ ...read, women: false }).record, false);
});
