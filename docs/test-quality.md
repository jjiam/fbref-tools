# Test quality

Baseline measured on 2026-12-24 at v3.2.1. Sources: Meszaros, _xUnit Test Patterns_ (pages in brackets), and the study of
mutant reduction, doi 10.1145/3522578.

## What to measure

- **Mutation score**: put small faults in the code, one at a time, and count how many the tests notice. Coverage only says
  that code ran. A fault that no test notices is a missing check, or makes no difference.
- OP, EROP, SMS and CMS from the study compare ways to run _fewer_ mutants. They do not grade a test suite. When at least
  half of the mutants are kept, a random choice does as well as the clever ones.

## Baseline

| What                                                   | Value                                         |
| ------------------------------------------------------ | --------------------------------------------- |
| Tests                                                  | 266, all pass, 48 s on 4 cores                |
| Possible faults (Stryker's rules, style files left out)| 9,676; 426 of them in code no test runs       |
| Reached by fast tests                                  | 3,768; the fast tests notice 2,747 (73 %)     |
| Reached by browser tests only                          | 5,482; 110 of a random 160 noticed (69 % ± 7) |
| Browser tests with 3 or more act-then-check rounds     | 32 of 116                                     |
| Fixed waits in tests                                   | 19, and 0.4 s in every `open()`               |
| Assertions with a message                              | 18 %                                          |

Weakest files with fast tests: `team-match` 46 %, `geo` 57 %, `team-names` 61 %, `history-merge` 62 %, `http` 64 %. Best:
`enable-league` 100 %, `saved-matches` 99 %, `odds-summary` 98 %, `buy-odds` 95 %.

## Steps

- [x] 0. Page tests run in one time zone. Before, 1 to 4 failed outside UK time.
- [x] 1. Tests for the faults that mattered and went unnoticed: choosing between two games that fit, checking
      worldfootball's scores against FBref's, the limit on extra xGaura requests, FBref refusing with older form kept,
      sign rulers and the order of significators. 17 tests, all fast. In those parts of the code, fast tests noticed
      412 of 678 faults before and 565 now.
- [x] 2. `npm run mutate -- src/<file>.js`: the same measurement for one file with fast tests, in 3 to 30 seconds. For new
      or changed logic: look at the list of faults not noticed, and add a test where one would matter to a user.
- [x] 3. No fixed waits: `open()` and `settled()` (`test/helpers/browser.js`) wait until the script has nothing left to
      do on the page. All tests: 48 → 36 s. Tests that say "nothing is asked for" now also wait out the pauses between
      requests, so they notice a late one.
- [x] 4. Browser tests whose parts stand on their own are split, in nine files: Astro, worldfootball, recent form, DD
      panel, watchlist, kept odds, xG columns, purge, place look-up. Left whole on purpose: one flow (the trip to
      worldfootball and back, export then import) and one action with many results (a fetch of odds).

Not planned: a target of 100 %, tests of wording and styles, Istanbul (`npm run coverage` does it), a message on every
assertion (node:test shows the line that failed).
