# How the code is organised

Each folder below is a module. Other modules import it only through its `index.js`, which lists what they may use and
holds no logic. Files inside a module import each other directly.

| Module | What it does | May import |
|---|---|---|
| `pages/`, `main.js` | start the right features on each page | everything |
| `domain/odds` | odds, picks, watchlist | infrastructure, shared, adapters, match-browser, other domain modules |
| `domain/form` | recent form and xG | same |
| `domain/history` | **data**: past meetings of two teams, from FBref and worldfootball.net | infrastructure, shared, adapters |
| `domain/dd` | the DD analysis: exact, family and power numbers | the same, and `domain/history` |
| `domain/h2h-summary` | head-to-head average, figures beside the scorebox | the same, and `domain/history` |
| `astro` | charts, venue look-up, Astro tab | infrastructure, shared, adapters |
| `match-browser` | the second tab beside the day's matches | infrastructure, shared, adapters |
| `adapters/fbref`, `adapters/sources` | read FBref's pages; Wikidata and OpenStreetMap | infrastructure, shared |
| `shared` | head-to-head page keys; team names, learned names, and the one "same match" rule; women's competitions | infrastructure |
| `infrastructure/storage`, `/http`, `/dom` | saved data, requests, page helpers and dates | other infrastructure modules |

`npm run lint` checks this with `tools/mdg.js --check`: no import cycles, no import against the table, none that goes past an
`index.js`. ESLint's own import patterns are not used because they compare the text of the path and miss `../sibling/file.js`.
The table is `MAY_USE` in `tools/mdg.js`. The same check refuses FBref addresses and markup outside `adapters/fbref`.

## Styles

A feature's styles are beside the feature. What they share is in `infrastructure/dom/look.js`: colours used by more than one
file (`COLOR`), the panels' greens and paper, the font, what lies on top of what (`LAYER`), and `addStyles(id, css)`, the
only way styles get on a page. `npm run lint` refuses a colour written in two files, a layer number, or another way to add
styles. FBref's own colours are read by `theme.js`.

- [x] 1. Shared values in one file (3.3.2). Nothing changes on screen.
- [ ] 2. The paper panel and the buttons once; styles written on elements move to their feature's style file. Nothing
      changes on screen.
- [ ] 3. Fewer colours: shades that are nearly the same become one. This is visible: before and after are shown first.

## Links that imports don't show

Changing one side breaks the other without any import error:

- `fd-` class names and element IDs used by more than one module: `npm run mdg -- --names` lists them.
- The worldfootball line is drawn inside the DD panel: it brings its own styles, the panel brings `.fd-btn` and `.fd-hist`.
- Click order on the day's matches page: `captureFormLinks` is set up before the match browser, so the team links are saved
  before the match browser handles the click.

## Decisions

- **Match history is data, not a feature.** Features ask `matchHistory()` for it and count the same meetings; history knows
  nothing about them (`npm run lint` checks this). Collecting, checking and merging belong to it, analysis does not.
- **DD has three functions**, in `domain/dd/analysis.js`: exact numbers (that day of the month), family numbers (days with the
  same reduced digit sum) and power numbers (that day of the current month, any year). The panel only draws.
- **The settings view is in `pages/`**: it puts together sections from odds, xG and astro, and holds the backup.
- **Saved data is checked when it is read** (`infrastructure/storage/items.js`), so the rest of the code can rely on its shape.
  A change of shape gets a new `SCHEMA` and a step in `startStorage`, or a new item name.
- **How long something is kept is also decided there**: 5 days, for matches (after
  they are played) and all that can be found again. A store only saves and
  returns. Exceptions with their own times: `worldfootball-store.js` and Astro's places.
- **Each saved item has one file that reads and writes it**, usually a `…-store.js`; other code asks that file. `npm run
  lint` checks this. Two exceptions work on all items at once: `pages/backup.js`, and the start and purge in `storage.js`.
- **The worldfootball and xGaura readers are in `domain/history` and `domain/form`**, next to their only users.
- **Astro is a folder, not a separate package**: this script is its only user.
- **Each odds provider keeps its own bookmaker fallback**: The Odds API is asked for both bookmakers in one request; OddsPapi
  gets a second request only for leagues with gaps. One generic fallback could cost extra credits.
- **One "same match" rule** (`shared/same-match.js`) pairs FBref fixtures with every other site. xG, and odds within
  the game's own league, accept a match on one team alone; past meetings and a search across leagues don't, because another
  country may have a club of the same name.
- **Tests import files directly**, not through `index.js`.
