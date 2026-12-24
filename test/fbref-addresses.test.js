// FBref's addresses (adapters/fbref/addresses.js, team-links.js): which page is which, and the ids in them. No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_PAGES, MATCHUP_PAGES, compIdOfHref, dateOfDayPath, dayPath, keyFromHref } from '../src/adapters/fbref/addresses.js';
import { fullNameOfPath } from '../src/adapters/fbref/team-links.js';

test("the day's matches: with or without a date; match reports are another kind of page", () => {
    for (const path of ['/en/matches/', '/en/matches', '/en/matches/2026-12-13', '/en/matches/2026-12-13/'])
        assert.match(path, DAILY_PAGES);
    for (const path of ['/en/matches/1a2b3c4d/Roma-Lazio', '/en/matches/2026-12-13/x', '/fr/matches/', '/en/'])
        assert.doesNotMatch(path, DAILY_PAGES);
    assert.equal(dateOfDayPath(dayPath('2026-12-13')), '2026-12-13');
    assert.equal(dateOfDayPath(dayPath()), null);
    assert.equal(dateOfDayPath('/en/matches/1a2b3c4d/Roma-Lazio'), null);
    assert.equal(dateOfDayPath(null), null);
});

test('head-to-head: the same key whichever team comes first', () => {
    const path = '/en/stathead/matchup/teams/e4a775cb/8ef52968/Nottingham-Forest-vs-Sunderland-History';
    assert.match(path, MATCHUP_PAGES);
    assert.doesNotMatch('/en/stathead/matchup/teams/e4a775cb/', MATCHUP_PAGES);
    assert.equal(keyFromHref(path), '8ef52968/e4a775cb');
    assert.equal(keyFromHref('https://fbref.com/en/stathead/matchup/teams/8ef52968/e4a775cb'), '8ef52968/e4a775cb');
    assert.equal(keyFromHref('/en/squads/e4a775cb/x'), null);
});

test('competition ids and team names', () => {
    assert.equal(compIdOfHref('/en/comps/181/Womens-Champions-League-Stats'), '181');
    assert.equal(compIdOfHref('/en/comps/'), null);
    assert.equal(fullNameOfPath('/en/squads/d609edc0/2026-2027/Internazionale-Stats'), 'Internazionale');
    assert.equal(fullNameOfPath('/en/squads/x/Atl%C3%A9tico-Madrid-Stats?x=1'), 'Atlético Madrid');
    assert.equal(fullNameOfPath(undefined), '');
});
