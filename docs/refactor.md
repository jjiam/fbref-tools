# Refactor tracker

Pass 1 changes where code lives and how modules import each other. Pass 2 changes the code itself.
Each step's commit ticks its own box, so this list matches the code.

## Rules

- Pass 1 only moves files, rewrites imports and adds `index.js` files (re-exports only). No function edits, no renames
  of functions or files, no storage key or schema changes.
- One commit per step. A step is ticked only when its checks pass.
- If a check fails: stop and fix it, or revert that step. To undo finished steps, revert the latest first.
- An urgent FBref fix goes first; the refactor waits.
- New ideas go under "Later", not into the current step.
- The version stays at 2.26.0 until step 8, so installed scripts don't update midway.

## Pass 1: task list (target: 25 Dec 2026)

Every step: `npm run check` green and `dist/` rebuilt in the same commit. From step 1 on: no import cycles between modules.
"Script identical" = `dist/fbref-tools.user.js` is unchanged apart from the `// src/...` path comments.

- [x] **0a** Rollback point, lockfile, baseline (below)
- [x] **0b** Missing safety tests, passing on today's code: 3 s between FBref team-page requests, the 1 h pause after a
      refusal, a full backup comparison (`test/safety.test.js`)
- [x] **0c** `test:unit` / `test:browser` scripts (`npm test` still runs both); `tools/mdg.js` reports cycles, boundary
      breaks, `fd-` names shared between modules, and MQ (information only)
- [x] *Pause: go-ahead before anything moves*
- [x] **1** `core/` → `infrastructure/`; create `shared/`. Script identical
- [x] **2** Adapters. Script identical
- [x] **3** Odds and watchlist. Script identical
- [x] **4** Form, history, power dates. Script identical
- [x] **5** Astro and match browser. Script identical
- [x] **6a** Backup → `infrastructure/storage/`. Script identical
- [x] **6b** `index.js` files, boundary checks in `npm run lint`, README layout, decision notes. All tests pass, no
      import loops (the built script's order changes here, so it can't be compared exactly)
- [x] *Pause: go-ahead before live testing*
- [x] **7** Live check by the owner (below)
- [x] **8** Version 2.27.0, merge to `main` (done once this is on `main`)

### Live check (step 7)

- [x] Export a backup first (⚙️ → Export)
- [x] Day's matches: stars, watchlist, odds and xG columns
- [x] Head-to-head page: Analyze, Astro, Recent form, xGaura card
- [x] worldfootball: one full round trip
- [x] Match browser: opens and follows clicks
- [x] Watchlist, picks and settings are still there

### Baseline (before step 1)

- Rollback point: commit `ddf59a7` on `main` (v2.26.0). A tag could not be pushed from the cloud session.
- Built script: 267,034 bytes.
- Tests: 131, of which 38 need no browser (about 4 s); the 93 browser tests take about 67 s.
- `node tools/mdg.js`: 68 files, 191 imports (33 inside a module), 13 modules, largest 18 files, MQ +0.024,
  1 cycle between modules (`fbref`, `features/dd`, `services`), 33 of 186 `fd-` names shared between modules.
- Dry run of the final layout: 55 imports inside a module, largest 14 files, MQ +0.066, no cycles.

### Result (after step 6b)

- `node tools/mdg.js`: 68 files plus 12 `index.js`, 55 imports inside a module, 13 modules, largest 14 files, MQ +0.066,
  no cycles, no broken boundaries, 20 shared `fd-` names.
- Steps 1–6a: built script identical. Step 6b: its 68 files are in another order; each one's code is the same apart from
  the numbers the bundler adds to repeated names.

## Move map

| Step | From | To |
|---|---|---|
| 1 | `core/storage.js` | `infrastructure/storage/` |
| 1 | `core/http.js` | `infrastructure/http/` |
| 1 | `core/{dom,dates,time}.js`, `features/dd/theme.js` | `infrastructure/dom/` |
| 1 | `services/{power,team-match}.js`, `features/dd/dd-math.js` | `shared/` |
| 2 | `fbref/{daily-page,matchup-page,team-links,women}.js` | `adapters/fbref/` |
| 2 | `sources/{wikidata,nominatim}.js` | `adapters/sources/` |
| 3 | `services/{odds,odds-leagues,odds-summary,picks,watchlist-store}.js` | `domain/odds/` |
| 3 | `features/odds/` | `domain/odds/odds-ui/` |
| 3 | `features/watchlist/{panel,styles}.js` | `domain/odds/watchlist/` |
| 3 | `features/watchlist/settings-view.js` | `pages/` |
| 4 | `services/{form,xg}.js`, `sources/xgaura.js`, `fbref/team-page.js` | `domain/form/` |
| 4 | `features/form/`, `features/xg/` | `domain/form/form-ui/`, `domain/form/xg-ui/` |
| 4 | `services/{history-merge,older-meetings,h2h-tally,wf-store}.js`, `sources/worldfootball.js` | `domain/history/` |
| 4 | `features/dd/{panel,styles,wf-history,wf-review}.js` | `domain/power-dates/` |
| 5 | `core/zodiac.js`, `services/{ephemeris,geo,significators,sripati}.js` | `astro/` |
| 5 | `features/astro/` | `astro/panel/` |
| 5 | `services/match-browser.js` | `match-browser/` |
| 5 | `features/match-browser/` | `match-browser/ui/` |
| 6a | `features/backup.js` | `infrastructure/storage/` |

`main.js` and the other files in `pages/` stay where they are. `core/zodiac.js` is the one file left in `core/` until step 5.

## Pass 2: roadmap

Each part gets its own task list when it starts, and its own release.

Done before the list below:

- [x] 2.27.1: FBref team-page requests from several tabs take turns
- [x] 2.28.0: match history as plain data; `domain/dd` and `domain/h2h-summary`

Order and contents follow the Leiden, Clean Architecture and Clean Code audits (Dec 2026).

### 0. Version 2.28.1: protect paid odds

- [x] Save odds after each request (closing the page during a fetch lost everything bought so far)
- [x] Tests for odds errors and for running out of credits (`test/odds-spend.test.js`)
- [x] Two tabs could buy the same odds twice: they take turns now

### 1. One "same match" rule

- [x] One rule instead of three (odds, worldfootball, xG); learned team names count for odds too
- [x] Show every game that would match differently before release (none on the saved pages)

### 2. Split `odds.js`

- [x] Settings, kept odds, costs, and the two providers, each with its own bookmaker fallback
- [x] One request function; an error type instead of searching the message; `fetchMissing` / `refreshAll` / `refreshLeague`
      instead of `runFetch(auto, force)`; dead code removed (unused `Odds` members, averages in the
      columns and the xGaura card; the watchlist keeps them for matches starred before 2.13.0)
- [x] Reading kept odds no longer writes to storage
- [x] Matching errors are no longer hidden (`oddsForInfo` returns null for them)
- [x] Shared constants in one place, Astro's 60-minute offset too
- [x] Clock and request delays replaceable in tests (they stop the clock: `test/helpers/tabs.js`)

### 3. Slim down `daily.js`

- [x] Split `runDaily`; its rules (updating saved matches, what a star buys) move out
- [x] Tests: un-star, the "today" page, "Clear all", settings switches, syncing between tabs, tables FBref
      adds later
- [x] A coverage command in the repo (`npm run coverage`). 2.28.0: 91.6% of statements by any test, 22.4% by the
      fast ones; 2.31.0: 94.2% and 31.5%. The aim of 50% fast is not reached: most of the rest is display code (step 5)

### 4. FBref details in one place

- [x] Page details from `match-browser/ui/opener`, `form/team-page`, `form-ui/box`, `form-ui/capture`,
      `h2h-summary/scorebox`, `odds-ui/heading`; also found: tabs, match browser, watchlist links. `npm run lint` keeps it so
- [x] The list of women's competitions moves out of the FBref reader; the reader no longer decides the saved watchlist format
- [x] Each source reader tested against its saved pages (`test/readers.test.js`; not Wikidata and OpenStreetMap: no saved
      answers)

### 5. Display code

- [x] Split `openDDPanel`, the watchlist panel, the Astro panel and the odds settings (2.34.0)
- [x] The worldfootball line draws only; saving the link moved out (2.34.0)
- [x] Split `createMatchBrowser`, as a release of its own (2.35.0)
- [x] Fast-test coverage, looked at again: 33.5% in 2.34.0 (any test: 94.7%). Most of the rest builds page elements, which
      needs a browser, so the aim of 50% is dropped

### 6. Storage and names (3.0.0)

- [x] No conversion: the owner purges first, and only the API keys are taken over (decided Dec 2026)
- [x] `storage.js` split: `items.js` describes everything saved and leaves out damaged data when reading
- [x] `wf` → worldfootball, `picks` → selected odds, in the code and in storage; old formats dropped
- [x] The backup moved to the settings pages; with fetched odds; "Export without keys"

### Decided (owner, Dec 2026)

- Odds accept a match on one clearly matching team within the game's own league (2.33.0), whatever the kick-off (3.2.1).
- The odds site's kick-off counts first when the sites differ (3.2.0).
- The Odds button on a heading ignores postponed games, as "Fetch odds" does (2.32.1).

### Decided against

Counting meetings that went to penalties in the head-to-head average (owner, Dec 2026): "(4) 1–1 (3)" stays left out.

A separate Astro package, one generic odds provider, interfaces everywhere, nightly tests on live sites, a
function-length limit. (Renaming DD was here too; since 3.4.0 it is Day Numbers.) Splitting `geo.js` only if it becomes hard to change.

See `docs/architecture.md` for the modules, the links that imports don't show, and the decisions behind the layout.

## Decisions

- MQ and the count of disconnected modules are reported, not used as gates. Sets of related services (such as
  `infrastructure/dom`) are fine as modules.
- Boundaries are checked on resolved paths in `tools/mdg.js`; ESLint patterns miss `../sibling/` imports.
- `index.js` files are added last, so every move can be compared exactly.
- `astro` imports nothing from `domain`.
- Astro stays a folder, not a separate package.
- Each odds provider keeps its own bookmaker fallback: The Odds API asks for both in one request, OddsPapi makes a second
  request only for gaps. One generic fallback could cost extra credits.
- No nightly tests against live sites (odds quota, FBref blocks).
- Checks on stored data must accept records saved by older versions.

## Later

- (new ideas go here)
