# How the code is organised

Each folder below is a module. Other modules import it only through its `index.js`, which lists what they may use and
holds no logic. Files inside a module import each other directly.

## What you can do, and where it happens

| You | The rule | On the page |
|---|---|---|
| star a match and find it back | `domain/watchlist/saved-matches.js` | `pages/daily-stars.js`, `domain/watchlist/panel.js` |
| fetch odds without paying twice | `domain/odds/buy-odds.js`, `domain/odds/kept-odds.js` | `pages/daily-odds.js`, `domain/odds/odds-ui/columns.js` |
| pick an odd | `domain/odds/selected-odds.js` | `domain/odds/odds-ui/columns.js`, `domain/xg/xg-ui/h2h-card.js` |
| see a game's expected goals | `domain/xg/xg.js` | `domain/xg/xg-ui/columns.js`, `domain/xg/xg-ui/h2h-card.js` |
| hide the team names | `domain/hidden-names/hidden-names.js` | `domain/hidden-names/rows.js`, `domain/watchlist/item.js`, `pages/matchup-names.js` |
| see both teams' recent form and Form score | `domain/form/form.js`, `domain/form/form-score.js` | `domain/form/form-ui/box.js` |
| look at past meetings by day number, and find power dates | `domain/day-numbers/analysis.js` | `domain/day-numbers/panel.js` |
| add older meetings from worldfootball | `domain/past-meetings/history-merge.js` | `pages/worldfootball.js`, `domain/past-meetings/worldfootball-ui/line.js` |
| compare the teams' goals over their meetings | `domain/meetings-summary/tally.js` | `domain/meetings-summary/average.js`, `domain/meetings-summary/scorebox.js` |
| draw the chart of the next game | `astro/significators.js`, `astro/sripati.js`, `astro/geo.js` | `astro/panel/board.js` |
| open head-to-heads in a second tab | `match-browser/session.js` | `match-browser/ui/opener.js` |
| back up, restore or purge what is saved | `pages/backup.js` | `pages/backup-section.js` |

The script shows and compares; it does not predict results or work out value bets.

## Modules

| Module | What it does | May import |
|---|---|---|
| `pages/`, `main.js` | start the right features on each page | everything |
| `domain/watchlist` | the matches you starred | infrastructure, shared, adapters, match-browser, other domain modules |
| `domain/odds` | fetching, keeping and showing odds; your picks | same |
| `domain/xg` | expected goals from xGaura | same |
| `domain/past-meetings` | **data**: past meetings of two teams, from FBref and worldfootball.net | infrastructure, shared, adapters |
| `domain/hidden-names` | codes in place of team names | infrastructure, shared, adapters |
| `domain/form` | recent form and the Form score | infrastructure, shared, adapters |
| `domain/day-numbers` | past meetings by day of the month ("DD"): exact, family and power numbers | the same, and `domain/past-meetings` |
| `domain/meetings-summary` | head-to-head average, figures beside the scorebox | the same, and `domain/past-meetings` |
| `astro` | charts, venue look-up, Astro tab | infrastructure, shared, adapters |
| `match-browser` | the second tab beside the day's matches | infrastructure, shared, adapters |
| `adapters/fbref`, `adapters/sources` | read FBref's pages; Wikidata and OpenStreetMap | infrastructure, shared |
| `shared` | head-to-head page keys; team names, learned names, and the one "same match" rule; women's competitions | infrastructure |
| `infrastructure/storage`, `/http`, `/dom` | saved data, requests, page helpers and dates | other infrastructure modules |

`npm run lint` checks this with `tools/mdg.js --check`: no import cycles, no import against the table, none that goes past an
`index.js`. ESLint's own import patterns are not used because they compare the text of the path and miss `../sibling/file.js`.
The table is `MAY_USE` in `tools/mdg.js`. The same check refuses FBref addresses and markup outside `adapters/fbref`.

## Styles

A feature's styles are beside the feature, in a `styles.js` or in the file that draws it. What they share is in
`infrastructure/dom/look.js`: the colours used by more than one file (`COLOR`), the paper panel of Day Numbers and Astro, the colours
of buttons, the font, what lies on top of what (`LAYER`), and `addStyles(id, css)`, the only way styles get on a page.
FBref's own colours are read by `theme.js`.

`npm run lint` refuses a colour written in two files, a layer number, styles written on an element, and another way to add
styles. What is drawn inside FBref's own headings (the W badge, the odds buttons, the floating tabs) uses `!important`, so
FBref's styles don't win.

## Links that imports don't show

Changing one side breaks the other without any import error:

- `fd-` class names and element IDs used by more than one module: `npm run mdg -- --names` lists them.
- The worldfootball line is drawn inside the Day Numbers panel: it brings its own styles, the panel brings `.fd-btn` and `.fd-hist`.
- Click order on the day's matches page: `captureFormLinks` is set up before the match browser, so the team links are saved
  before the match browser handles the click.

## Decisions

- **Folders in `domain/` are named after what the script is about**, not after sites or techniques. There is no separate layer of
  "use cases": each would only pass a call on. The table at the top says where each one is; `npm run lint` checks its files.
- **"DD" is the day of the month you type** (the 23rd: DD 23); the feature is called Day Numbers.
- **The script's name and namespace are its identity in Violentmonkey.** Changing either (`src/header.txt`) can install a second
  copy, which starts without what is saved. Done once, in 3.4.0.
- **Match history is data, not a feature.** Features ask `matchHistory()` for it and count the same meetings; history knows
  nothing about them (`npm run lint` checks this). Collecting, checking and merging belong to it, analysis does not.
- **Day Numbers has three functions**, in `domain/day-numbers/analysis.js`: exact numbers (that day of the month), family numbers (days with the
  same reduced digit sum) and power numbers (that day of the current month, any year). The panel only draws.
- **The box on head-to-head pages is in `pages/matchup-box.js`**: the frame, and which game the page is about. Recent form, xG and
  the average each make their own part and don't know the others; a new part is added there.
- **The settings view is in `pages/`**: it puts together sections from odds, xG and astro, and holds the backup.
- **Saved data is checked when it is read** (`infrastructure/storage/items.js`), so the rest of the code can rely on its shape.
  A change of shape gets a new `SCHEMA` and a step in `startStorage`, or a new item name.
- **How long something is kept is also decided there**: 5 days, for matches (after
  they are played) and all that can be found again. A store only saves and
  returns. Exceptions with their own times: `worldfootball-store.js` and Astro's places.
- **Each saved item has one file that reads and writes it**, usually a `…-store.js`; other code asks that file. `npm run
  lint` checks this. Two exceptions work on all items at once: `pages/backup.js`, and the start and purge in `storage.js`.
- **The worldfootball and xGaura readers are in `domain/past-meetings` and `domain/xg`**, next to their only users.
- **Astro is a folder, not a separate package**: this script is its only user.
- **Each odds provider keeps its own bookmaker fallback**: The Odds API is asked for both bookmakers in one request; OddsPapi
  gets a second request only for leagues with gaps. One generic fallback could cost extra credits.
- **One "same match" rule** (`shared/same-match.js`) pairs FBref fixtures with every other site. xG, and odds within
  the game's own league, accept a match on one team alone; past meetings and a search across leagues don't, because another
  country may have a club of the same name.
- **A game listed the other way round is turned where it is found** (`xg.js`, `find-odds.js`, `worldfootball-store.js`). What
  they return is in FBref's home/away order, so nothing that shows it has to think of it.
- **Hidden team names are covered, not changed** (`domain/hidden-names/cover.js`): the texts stay in the page and only what is shown is
  another. So nothing else has to know about it, and new parts of a head-to-head page are covered by themselves.
- **Tests import files directly**, not through `index.js`.
