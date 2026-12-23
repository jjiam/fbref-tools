# How the code is organised

Each folder below is a module. Other modules import it only through its `index.js`, which lists what they may use and
holds no logic. Files inside a module import each other directly.

| Module | What it does | May import |
|---|---|---|
| `pages/`, `main.js` | start the right features on each page | everything |
| `domain/odds` | odds, picks, watchlist | infrastructure, shared, adapters, match-browser, other domain modules |
| `domain/form` | recent form and xG | same |
| `domain/history` | older meetings from worldfootball.net | same |
| `domain/power-dates` | the DD panel | same |
| `astro` | charts, venue look-up, Astro tab | infrastructure, shared, adapters |
| `match-browser` | the second tab beside the day's matches | infrastructure, shared |
| `adapters/fbref`, `adapters/sources` | read FBref's pages; Wikidata and OpenStreetMap | infrastructure, shared |
| `shared` | power dates, digit sums, team-name matching | infrastructure |
| `infrastructure/storage`, `/http`, `/dom` | saved data and backup, requests, page helpers and dates | other infrastructure modules |

`npm run lint` checks this with `tools/mdg.js --check`: no import cycles, no import against the table, none that goes past an
`index.js`. ESLint's own import patterns are not used because they compare the text of the path and miss `../sibling/file.js`.
The table is `MAY_USE` in `tools/mdg.js`.

## Links that imports don't show

Changing one side breaks the other without any import error:

- `fd-` class names and element IDs used by more than one module: `npm run mdg -- --names` lists them.
- The `fbref-tools:wf-changed` event: sent by `domain/power-dates/panel.js`; its name is defined again in
  `domain/form/form-ui/older-side.js`.
- Click order on the day's matches page: `captureFormLinks` is set up before the match browser, so the team links are saved
  before the match browser handles the click.

## Decisions

- **`shared/power.js` is not in `domain/power-dates`**: the FBref parsers use its page keys, so it has to sit below them.
- **The settings view is in `pages/`**: it puts together sections from odds, xG, astro and backup.
- **The worldfootball and xGaura readers are in `domain/history` and `domain/form`**, next to their only users.
- **Astro is a folder, not a separate package**: this script is its only user.
- **Each odds provider keeps its own bookmaker fallback**: The Odds API is asked for both bookmakers in one request; OddsPapi
  gets a second request only for leagues with gaps. One generic fallback could cost extra credits.
- **Tests import files directly**, not through `index.js`.
