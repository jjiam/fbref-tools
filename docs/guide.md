# FBref Tools

A Violentmonkey userscript for [FBref](https://fbref.com):

- **Daily Match Watchlist** on `/en/matches/YYYY-MM-DD` pages: a ☆ on every fixture, a 📋 watchlist, odds columns (1 · X · 2 · 1X · 12 · X2) from The Odds API, selected odds, and ⚡ on matches with a power date.
- **Day Numbers** on `/en/stathead/matchup/teams/<id>/<id>/…` pages: an **Analyze** tab that opens the Day Numbers panel and saves power dates (current month + the day, DD, you type). The tabs sit in FBref's tab switcher; on pages with only a few games, where FBref draws none, a copy of it holding just Analyze and Astro is drawn above the table.
- **Astro tab** on head-to-head pages: the next game's local kick-off, UTC offset and location (the input for the astro calculations).
- **Older meetings from worldfootball.net**: FBref's head-to-head often starts around 2014; worldfootball goes back much further. The script saves worldfootball's lists and adds the meetings FBref is missing to the Day Numbers analysis.

## Install

1. Install [Violentmonkey](https://violentmonkey.github.io/).
2. Open **[dist/fbref-tools.user.js](https://raw.githubusercontent.com/jjiam/matchday-tools/main/dist/fbref-tools.user.js)**; Violentmonkey offers to install it.
3. If an older copy is installed (pasted by hand), this replaces it in place (same name and namespace), so your saved data is kept. Versions before 3.4.0 had another name ("… + DD Analyzer"): if you see both, export your settings from the old one, import them in the new one, and remove the old one.

From then on Violentmonkey updates the script itself: the header's `@updateURL` points at that file, and each release raises `@version`.
Bump `version` in `package.json` for every release; the build copies it into the header.

Your API key is entered in the 📋 watchlist → ⚙️ settings; **Save** checks it (free) and shows the credits left. It is stored in Violentmonkey only, never in this repository.

## Odds

Prices come from one bookmaker per game, the same on both providers: **1xBet**, or **Marathonbet** where 1xBet has
none. ⚙️ → **Bookmaker** swaps them (Marathonbet as default, 1xBet as fallback). Odds are bought per league: one request to The Odds API (1 credit; free when the league has no games) brings
all of that league's upcoming games. They are kept, played games for 5 days after kick-off with their pre-match
prices (a ↻ doesn't replace those), so the next days' pages reuse
them: **Fetch odds (n cr)** only counts leagues not held yet for the page's date. Nothing is fetched again by
itself; **↻** on a competition's heading buys that league again, and **Refresh all** buys every league that
"Fetch odds" covers again.

⚙️ Odds → **Leagues**:

- **All leagues on the page** (on): "Fetch odds" covers every league with odds coverage on the daily page you are on.
  Off: nothing is bought in bulk; each competition heading gets **Odds · 1 cr** to buy that league (it turns into ↻).
- **Exceptions**: unticked leagues are never fetched, whichever way the switch is set, and get no heading button.
  **Clear exceptions** / **Make all exceptions** set them all at once. With **Include women's competitions** off,
  women's leagues count as exceptions. Odds kept from before a league became an exception stay stored but hidden.

**☆ in an exception league** (other leagues' odds come by the page rule above, not by stars) asks **Enable <league>?**: **Enable** takes it off the
exceptions, then fills the table from odds already kept (free) or buys them; **Not now** leaves it an exception.
The game is saved either way.

### OddsPapi (second provider)

For competitions The Odds API doesn't cover (45 of them, e.g. Croatia HNL, Colombia Primera A, the Indian Super
League, WSL, Liga F), add an **OddsPapi key** in ⚙️ Odds. One OddsPapi request (250 a month on the free plan, every
call counted, even an empty one) buys up to 5 leagues from **one bookmaker** (the default; the fallback is asked for
leagues with games the default doesn't price: 1 more request). Costs show as "req": **Fetch odds (8 cr + 1 req)**. In ⚙️ → OddsPapi,
**Save** checks the key (free), shows the credits left and fills the **Bookmaker** dropdown with the bookmakers your
key can use. The same rules apply as for The Odds API leagues: the page rule, exceptions,
kept until played, ↻ and the star popup. Without an OddsPapi key those leagues stay as before. Details and the
league table: `docs/oddspapi.md`.

## Women's competitions

FBref's daily page heads some women's competitions with the plain name (the Women's Champions League is just
"Champions League"). The script marks them with "(Women)" and a **W** badge on FBref's headings, in the watchlist,
in ⚙️ Odds and on the Day Numbers and Astro panels of a women's head-to-head. ⚙️ Odds → **Include women's competitions**
(on by default) decides whether their odds are fetched.

## xG (day's matches page)

**HxG · AxG** columns after the odds show each team's expected goals from [xGaura](https://www.xgaura.com)'s
model, and **xGdiff** = HxG − AxG (positive = home team better, negative = away team better). ⚙️ **xG → Columns**
chooses all three, HxG · AxG only, xGdiff only, or Off (nothing is asked from xGaura then). The page reads xGaura's list for its date when it opens (one request per xGaura day; xGaura's days run on
UTC+1, so late kick-offs come from the next day's list) and pairs games by kick-off and team names (at the same kick-off, one clearly matching team is enough when it
points to a single game). On long days xGaura leaves games out until its "Show all" button is clicked; that rest is asked for (one more request)
only when a game on your page isn't in the first part. Lists are kept
for 30 minutes, or a day once the day is over. Hover a value for xGaura's game.

## Match browser (day's matches page)

**⇆** in the 📋 panel opens a second tab in the background and sends every plain click on a **Head-to-Head** link
to it, so the matches page stays put and the game shows beside it; the row shown is marked in blue. Put the two
tabs side by side with Firefox's **Split View**: hold Alt and click the "⇆ Match browser" tab (or right-click it →
Open in Split View). A userscript can't create a split or read Firefox's split-view setting, so the page asks the
second tab whether it is on screen (both sides of a split are) and removes its message when it is; **Continue without
split** works too. Ctrl/Shift/Alt/middle clicks and Match Report links behave as usual; while ⇆ is on the tables hide Score, Attendance, Referee, Wk and Round to give the games more room; turning ⇆ off brings them back and asks the second tab to close.

## Hidden team names

⚙️ → **Hide team names** (off at first) shows a code of four signs in place of each team name, so you can judge a match before you
know who plays. The venue and the country are hidden too, and so are names in FBref's notes and in the hover texts of the xG
columns. The eye (👁) beside a match shows its names, there and in the watchlist; another click hides them again.

A team has the same code all day and another one the next day, and every browser has its own codes, so they can't be learned.
Only what is shown changes: FBref's cells keep their text, so odds, xG, saved matches and FBref's CSV export work as before.

On head-to-head pages everything that tells who plays is hidden: the heading, the browser's tab, FBref's table, tabs and
crests, the grounds, form (also the opponents of the last results), xG, the average, Day Numbers and Astro. The eye is in the box,
beside OTHER FIXTURES. A match shown there is shown on the day's matches too, and the other way round.

Still to be seen: the names in an address (of the page, and at the bottom of the browser when you point at a link), for a moment
while the page loads, and on worldfootball and xGaura, which are other sites.

## Recent form (head-to-head pages)

A **Recent form** box above the head-to-head table shows each team's last 5 results in all competitions, newest
on the right, with home/away; hover a result for the date, competition, opponent and score.
The number after them is the **Form score**: the last 5 results as one number, newer ones counting more (win 1, draw 0.5,
loss 0; weights 0.12, 0.16, 0.20, 0.24, 0.28 from old to new). 0.50 is average; it is green from 0.60, red below 0.40, grey
between. It describes the results: it doesn't look at the opponents and doesn't predict the next game.
Its odds are clickable like those on the day's matches page and in the watchlist: one pick per game, shared by all three.
**OTHER FIXTURES** (top right of the box) opens the day's matches page for the game's date; in the match browser's second tab it
shows that day on the matches page side instead.
The ☆ beside the odds saves the game in the 📋 watchlist, the same as the ☆ on the day's matches. It is there when the page was opened
from the day's matches; otherwise the script can't tell under which name the watchlist would have the game.
Beside it, **xG <home> vs <away>** shows xGaura's view of the game: xG, 1 · X · 2, over 2.5, both teams to score,
the model pick with odds and EV, and xGdiff (from the same xGaura list as the xG columns; hidden when ⚙️ xG is Off).
Its top right shows the game's odds (1 · X · 2 · 1X · 12 · X2) as already fetched for the day's matches page; under
Recent form, **Head-to-head average** gives each team's goals per game over the meetings in FBref's table. When the worldfootball meetings for the pair are saved, a second figure with the older meetings is shown beside FBref's own, in the scorebox and in this block (green bar; the DD panel's *Include older matches* box switches it). When FBref has no meeting of the two teams, FBref's column stays empty and the worldfootball figures keep their place at the side.

Open the head-to-head page from the day's matches (the game's **Head-to-Head** link): that saves both teams' FBref
links, and the head-to-head page reads the two team pages, at least 3 seconds apart. Each team's results are kept
until it plays again. Pages opened another way show a note instead. If FBref refuses a request, the script waits
an hour before asking again.

## Astro tab (head-to-head pages)

An **Astro** tab sits right after **Analyze**. It shows the next game: the earliest row without a score from today on (FBref lists the latest first, so with two unplayed rows it is the lower one).

- **Local kick-off**: FBref's venue time.
- **UTC offset**: worked out from FBref's venue time and its UTC moment, so it is right for that venue on that day (Doncaster in December: UTC±0; Emmen in December: UTC+1).
- **Kick-off (UTC)** and **your time**.
- **Location**: looked up in this order: your fix → Wikidata (the home team by its FBref squad ID, property P8642, and its grounds; then the venue by name) → the home team's ground under another name → OpenStreetMap (can be switched off in ⚙️). Shown with how sure it is and a map link.
- **Latitude / Longitude fields**: correct the location; the fix is kept for that venue name. Pasting "53.51, -1.11" or a map link fills both. **Use looked-up** forgets the fix.

**Continue →** opens the board for two charts, **T** (kick-off) and **T60** (kick-off + 60 minutes), using the
coordinates in the boxes and whole-sign houses. Three boxes, side by side:

1. **Table of Significators — T (Inception)**
2. **Table of Significators — T60 (Inception + 60 minutes)**
   Houses 1, 7, 2, 8, 10, 4 (no 5th). Columns: House, Designate (home team = TeamA, away = TeamB, their resources,
   Referee, Pitch), Planets (in that house), Ruler (traditional ruler of the sign on the house, ᴿ retrograde / ˢ stationary,
   and the house it is in, e.g. "Sun, 5th").
3. **Significator Aspects — Longitudinal (T, T60)**: conjunction, sextile, square, trine, opposition between the
   traditional planets, orb ≤ 5°, (A) applying / (S) separating. Each aspect goes to the significator that comes first
   in the Ruler column (or the only one involved); merged across T and T60 by pair, type and (A)/(S); orbs as
   degrees.minutes (0.11 = 0°11′); sorted Moon, Sun, Mercury, Venus, Mars, Jupiter, Saturn, then by aspect.

Under each table: the chart's time (UTC) and Ascendant. Only the title sits above each table.

**Positions** (folded) lists each chart's planets and the four angles — ASC, MC, DSC (ASC + 180°), IC (MC + 180°) —
with their whole-sign house. **← Back** returns to the first page.

**Sripati →** (bottom right of the board) opens the same two charts with **Sripati houses**. The package's cusps are not
used; the houses are rebuilt from the Ascendant and MC:

- **Bhava madhya** (house midpoint): house 1 = ASC, 10 = MC, 7 = ASC + 180°, 4 = MC + 180°; houses 11, 12 and 2, 3
  split the arcs between them into thirds; 5, 6, 8, 9 are the opposites of 11, 12, 2, 3.
- **Bhava sandhi** (house junction): halfway between two midpoints. A house runs from its arambha sandhi (opening
  junction) to its virama sandhi (closing junction); a point exactly on the closing junction belongs to the next house.
- **Strength**: 100% at the midpoint, 0% at the junctions, written "Mars (62%)"; under 5% adds ", sandhi" (at the
  junction, weak).
- Three boxes as on the whole-sign board: **Sripati Table of Significators — T** and **— T60** (House, Designate,
  Planets, Ruler; Ruler = lord of the sign the midpoint falls in, with its Sripati house and strength, e.g.
  "Sun, 5th (62%)"), and **Significator Aspects — Longitudinal (T, T60)** with the Sripati rulers as significators.
- Under each table: time, Ascendant and MC. **Positions** (folded): all twelve houses with opening junction,
  midpoint and closing junction. **← Back** returns to the whole-sign board.

What comes from the package: the Julian day (`dateToJulianDay`, UTC), planet positions and speeds (`calculatePosition`),
Ascendant, MC and the twelve cusps (`calculateHouses`, whole signs). The package has no aspects, house placement,
sign text, significator rules or Sripati houses, so those are ours (`src/astro/significators.js`,
`src/astro/sripati.js`, `src/astro/zodiac.js`).

The Swiss Ephemeris runs in your browser: `@swisseph/browser` 1.6.0 (WebAssembly) is loaded from cdn.jsdelivr.net the first time
you click Continue; it is not bundled into the userscript. It then loads the Swiss Ephemeris data files (`loadStandardEphemeris`,
about 2 MB from jsDelivr, once per page) and calculates with them: these files are Astrodienst's compression of NASA JPL's
ephemeris. If they can't be loaded, the built-in Moshier ephemeris is used. The line under the board title says which one was used.
Licence: `@swisseph/browser` is AGPL-3.0, and the Swiss Ephemeris is dual-licensed by Astrodienst (AGPL or commercial).

**Spatial Domination.** The table at the end of the Day Numbers panel counts who won a few chosen meetings:

- **Spatial exact:** click rows in FBref's table, then FBref's own button **Show Only Selected Rows**: the rows left are counted.
  **Show All Rows** takes this row of the table away. It works on the *All Matches* tab. (FBref marks picked rows with the class `rowSum` and the
  table with `isolate`.)
- **Spatial any:** the last 5 games in FBref's table, on any ground; fewer when there aren't as many.
- **🧪 weighted** (experimental): the same games in percent, newer ones counting more. The weights fall evenly from the newest game to
  the oldest, which counts 3/7 as much; for 5 games they are the Form score's (0.28, 0.24, 0.20, 0.16, 0.12). By order, not by age.
  Each percentage is rounded, so three of them can add up to 99 or 101.

Fixtures without a score don't count, and neither do worldfootball's meetings. Nothing is saved.

## Older meetings from worldfootball.net

1. Open worldfootball's **Today** page (or any day: `/matches-today/dnYYYY-MM-DD/`). The script saves that day's games; a small bar confirms it.
2. On the FBref head-to-head page, click **Analyze**. Under "Parsed … matches" there is a link:
   - **Older matches on worldfootball →** when the game is in a saved day list (matched by team names and kick-off time), or
   - **Find … on worldfootball (date) →** when it isn't; it opens that day's list and the script points out the game.
     If it can't recognise the names, it lists the games at that kick-off to pick from, and remembers your pick.
3. On worldfootball's head-to-head page the script saves every meeting and shows **← Back to FBref**.
4. Back on FBref the panel opens by itself: "Parsed 52 matches (16 FBref + 36 worldfootball)". Worldfootball rows are marked **WF** in the history (they have no venue). A checkbox turns them off.

Safety checks: meetings both sites have are kept as FBref's rows (same teams within one day = same meeting). Before anything is added, most of FBref's own meetings must appear in the worldfootball list with the same home team and score; otherwise the list is not used until you decide: the panel shows it with the reason, and **Accept** merges it (with an undo) while **Reject** discards it. When FBref has no meeting in the same period, the team names are compared instead. FBref's own table is never changed.

## Backup

⚙️ settings → **Backup** → **Export** downloads `fbref-tools-backup-YYYY-MM-DD.json` with your watchlist, power dates, selected odds, fetched odds, settings, taught team names, venue fixes and worldfootball head-to-head lists. It includes your API keys: keep it private. **Export without keys** leaves them out, for sharing your setup.

**Import** restores a file after showing what it contains. It replaces what is saved, except that fetched odds are added to yours (the newer prices stay) and your API keys stay when the file has none. Backups made before 3.0.0 can't be restored. Credit counts are not included.

**Purge** deletes everything saved except your API keys, after asking; it cannot be undone.

## Development

Requires Node 20 or newer.

```
npm install
npm run build        # src/ → dist/fbref-tools.user.js
npm test             # build, then unit tests and browser tests
npm run check        # lint + type check + formatting check + tests (what the GitHub workflow runs)
npm run format       # format the code (Prettier)
```

Code quality: **ESLint** (`eslint.config.js`, ESLint's own correctness rules plus a few for tidy code; no plugins),
a **type check** of the JavaScript with TypeScript (`tsconfig.json`, `types/globals.d.ts` for the Violentmonkey
functions; nothing is converted to TypeScript), and **Prettier** formatting (`.prettierrc.json`: 4 spaces, single
quotes, 140 columns).

Edit the files in `src/`, never `dist/`. Commit `dist/fbref-tools.user.js` together with the source change. The GitHub workflow fails if the two don't match.

### Layout

Modules, what each may import, and why: `docs/architecture.md`. `npm run lint` checks the import rules.

```
src/
  header.txt            userscript header (version comes from package.json)
  main.js               starts the module for the current page
  pages/                what runs on each page
    daily.js              daily pages: puts the parts together, says what is redrawn when
    daily-stars.js        the ☆ on every row, and what was read from it
    daily-odds.js         buying odds from the page; "Enable <league>?" after a star
    matchup.js            head-to-head pages: adds the Analyze and Astro tabs and the box above the table
    matchup-star.js       the ☆ there; match-look.js: what the watchlist takes over about a match
    matchup-names.js      hidden team names there: which texts tell who plays, and the eye
    matchup-box.js        that box: its frame, which game the page is about; puts in form, xG and the average
    tabs.js               the tab row on head-to-head pages, and its replacement when FBref draws none
    worldfootball.js      saves lists on worldfootball.net and shows the small bar there
    settings-view.js      ⚙️ settings: puts together the Odds, xG, Places and Backup sections
    backup-section.js     Export, Import, Purge
    kick-offs.js          what other sites say about a kick-off, from saved data
    backup.js             the backup file: what goes in, what comes out, what a file must be
  domain/               what the script is about, one folder each
    watchlist/            the matches you starred
      saved-matches.js      the rules: star, un-star, sort, what is past, what a match takes over from the page
      watchlist-store.js    saved matches
      panel.js, item.js     📋 button and panel; one match in it
    odds/                 fetching, keeping and showing odds; your picks
      odds.js               what the rest of the script uses (puts the files below together)
      odds-settings.js      keys, bookmaker, exceptions
      buy-odds.js           which leagues need buying, what it costs, one tab at a time
      the-odds-api.js       requests to The Odds API
      oddspapi.js           requests to OddsPapi, with the fallback bookmaker
      odds-error.js         a provider's refusal: stop buying, or go on with the next league
      kept-odds.js          the odds bought so far
      enable-league.js      what enabling a starred game's league would do
      find-odds.js          the kept odds of one game
      odds-leagues.js       FBref competition ID → The Odds API league or OddsPapi tournament (edit to add/remove)
      odds-summary.js       the chosen bookmaker's prices, double chance
      selected-odds.js      selected odds
      odds-ui/              columns, odds line, heading buttons, "Enable <league>?", Odds settings section
    xg/                   expected goals from xGaura
      xg.js                 the lists: when to read them; paired with FBref rows
      xg-store.js           saved lists, which columns to show
      xgaura.js             reads xGaura day lists: each game's model xG; xGaura's day of a kick-off; list addresses
      xg-ui/                HxG · AxG · xGdiff columns and the ⚙️ xG section (daily pages); the card (head-to-head)
    hidden-names/         codes in place of team names
      code.js               the code of a team for a day
      hidden-names.js       which matches are hidden, and what to show of them
      hidden-names-store.js the switch, the secret number, the matches you chose to see
      rows.js, eye.js       the marks in the tables of the day's matches; the eye
      cover.js, swap.js     any page: shows other words than are in it; which text becomes which
    form/                 recent form
      form.js               team pages: when to read them, request spacing
      form-score.js         the last 5 results as one number
      form-store.js         saved team links and results, the last request to FBref
      form-ui/              Head-to-Head link capture (daily pages); Recent form box (head-to-head pages)
    day-numbers/          past meetings by day of the month ("DD"): exact, family and power numbers
      analysis.js           the three functions; team records; verdict
      numbers.js            digit sums
      power-store.js        saved power dates (⚡)
      texts.js, draw.js     what the panel says; its markup
      panel.js, styles.js   the panel: clicks, and what is saved
    past-meetings/        all earlier meetings of two teams: data, used by day-numbers/ and meetings-summary/
      match-history.js      the one place to ask: FBref's meetings plus the saved older ones, once checked
      meeting.js            one meeting as plain data
      history-merge.js      merging worldfootball meetings into FBref's (with the safety checks)
      worldfootball.js      everything that reads worldfootball.net (day lists, head-to-head)
      worldfootball-store.js      saved day lists, head-to-head lists, the detour to worldfootball
      worldfootball-ui/     the worldfootball line in the Day Numbers panel, review of a list that fails the check
    meetings-summary/     head-to-head average, and the older meetings beside FBref's scorebox
  astro/
    ephemeris.js          loads @swisseph/browser from jsDelivr; whole-sign chart for 7 planets
    significators.js      Tables of Significators and Significator Aspects (rulers, aspects, merge, sort)
    sripati.js            Sripati houses
    zodiac.js             signs, degrees, houses
    geo.js                where a match was played: look-up order
    place-store.js        your fixes and the places found
    panel/                Astro tab: next game, kick-off, UTC offset; place-form.js: location and its fix; the board;
                          Places settings
  match-browser/        ⇆ Match browser: channel name, allowed pages, split check
    session.js            what the matches page knows of the second tab, and what follows from it
    ui/                   opener.js: the matches page side (clicks, messages, timers); status-box.js: its box;
                          viewer.js: the second tab
  adapters/
    fbref/                everything that knows FBref's addresses and pages (npm run lint keeps it so)
      addresses.js          which page is which; links to days, head-to-heads, competitions
      daily-page.js         daily fixtures pages: date, tables, rows, competition IDs
      matchup-page.js       head-to-head pages: history table, upcoming fixtures, next game, tab row
      team-page.js          team pages: Scores & Fixtures (played results, next game)
      scorebox.js           the counts at the top of a head-to-head page
      team-links.js         squad ID and full team name from a team link
      kick-off.js           kick-off times in FBref's tables
      women.js              is a table or page about a women's competition?
    sources/              wikidata.js: team by FBref squad ID with home grounds, venue search;
                          nominatim.js: OpenStreetMap search (fallback)
  shared/               pair-key.js: which two teams a head-to-head page is about; team-match.js: how alike two
                        team names are; team-names.js: names you taught it; same-match.js: is this the same match?
                        women.js: women's competitions and their W badge; order.js: sorting texts; kick-offs.js: a kick-off according to several sites; time.js: lengths of time
  infrastructure/
    storage/              items.js: everything saved, and what a good value is; storage.js: read, write, start, purge
    http/                 requests to other sites; in-turn.js: one tab at a time
    dom/                  page helpers, dates, kick-off times, the panels' theme; look.js: shared colours, layers, styles
test/
  unit.test.js          pure functions (no browser)
  panel-texts.test.js   what the panels say and decide, without a page
  readers.test.js       what every reader gets from its saved pages
  fbref-addresses.test.js  FBref's addresses and the ids in them
  daily.test.js         stars, watchlist, odds, picks, settings
  odds-keep.test.js     odds kept per league (played games 5 days, pre-match prices), reused across days, ↻ per league
  bookmakers.test.js    1xBet first, Marathonbet fallback, on both providers; old settings switch once
  oddspapi.test.js      OddsPapi: 5 leagues per request, bookmaker in tooltips, requests left, costs
  star-odds.test.js     ☆ buys a league's odds; "Enable <league>?" popup for exceptions
  matchup-star.test.js  the ☆ on head-to-head pages: saves the same as the one on the day's matches
  matchup.test.js       Day Numbers panel, power dates, ⚡ round trip, page routing
  match-browser-session.test.js  its rules, without a browser
  match-browser.test.js ⇆ Match browser: second tab, split message, clicks, modified clicks, closed tab, off
  xg-h2h.test.js        xGaura card on head-to-head pages: saved game or next fixture, not listed, xG Off,
                        kept odds (none bought), no key
  xg.test.js            HxG · AxG: xGaura days, pairing, today/tomorrow pages, a list for another date; the real
                        17 Dec FBref and xGaura pages (every listed game paired)
  xg-requests.test.js   how often xGaura is asked: limits, pauses, when a list is read again
  layout-diff.test.js   what npm run compare says about two measurements
  hidden-names.test.js  hidden team names: codes, no name left to read, the eye, the switch
  form-score.test.js    the Form score: weights, limits, fewer than 5 results
  form.test.js          recent form: links saved from the day's matches, team pages read once and kept, refusals;
                        head-to-head average
  backup.test.js        Export / Import
  day-numbers.test.js   match history as data; exact, family and power numbers, verdict
  history-uses.test.js  Day Numbers panel, averages and scorebox against a record of 2.27.1: every day, six pages
  odds-requests.test.js every request to both providers, and what is saved, as 2.29.0 did
  daily-page.test.js    un-star, clear, other tabs, late tables, "today" page, odds switches
  saved-matches.test.js the rules for the saved list and "Enable <league>?", without a page
  odds-spend.test.js    paid odds: saved after each request, bought once by several tabs, stop when credits run out
  same-match.test.js    the one rule for "is this the same match?"
  storage.test.js       reading, damaged data, first start after version 2, purge, the backup file
  safety.test.js        what the refactor must keep: 3 s between FBref requests, the 1 h pause
  worldfootball.test.js day list, head-to-head capture, the detour from FBref and back, the merge
  geo.test.js           kick-off offsets, Wikidata/OpenStreetMap answers, the place look-up order
  astro.test.js         the Astro tab on the real Oxford–Doncaster and Helmond–Emmen pages; the board with a
                        stand-in for @swisseph/browser (fixtures/fake-swisseph-browser.js, made-up positions)
  significators.test.js tables, rulers, aspects (A/S), merging and sorting
  fixtures/             trimmed FBref pages (no scripts, ads or images)
  helpers/              browser helpers, Violentmonkey and Odds API stand-ins, fixture trimmer
types/                  type declarations for the type check only (Violentmonkey functions)
tools/
  mdg.js                module dependency graph: cycles, boundaries, shared fd- names (npm run mdg)
  run-tests.mjs         runs the unit or the browser tests only
  coverage.mjs          how much of the code the tests run (npm run coverage; `-- unit` for the fast tests)
  compare.mjs           what a change does to the pages: moved, resized, restyled elements (npm run compare)
  layout-diff.mjs       the difference between two measurements of a page, in words
  metrics.mjs           code quality as SonarQube Cloud measured it, over time (npm run metrics)
  mutate.mjs            do the fast tests notice faults in a file? (npm run mutate -- src/<file>.js)
```

### Tests

Browser tests open the built userscript in Chromium through Playwright. Every request to fbref.com and worldfootball.net is answered from `test/fixtures/`, other requests are blocked, and The Odds API, Wikidata and OpenStreetMap are replaced by stand-ins (their coordinates are test values). No test touches the network or uses a real key.

`npm test` runs everything; `npm run test:unit` runs only the tests that need no browser (a few seconds), `npm run test:browser` the rest.

To add a fixture from a page saved in your browser, keep only the parts the script reads:

```
python3 test/helpers/trim_page.py "Saved page.html" test/fixtures/NAME.html "h1" "#all_games_history"
```

Selectors used so far: FBref daily pages `"h1" ".prevnext" "table.stats_table"`, FBref head-to-head `"h1" "#all_games_history"`, worldfootball day list `"#hs-content"`, worldfootball head-to-head `".hs-scoreboard" "#hs-content"`.

Locally, `CHROME_PATH` can point at an installed Chrome; otherwise Playwright's own Chromium is used (`npx playwright install chromium`).

### Making a change

There are two branches. **`main`** is production: Violentmonkey installs and updates from it, and it only changes by a release.
**`develop`** is where fixes and features are made and tried. It may fail; then the change is reverted (`git revert`) or repaired.

1. On `develop`: make the change and run `npm run check`. A change to `src/` also needs a new version
   (`npm version X.Y.Z --no-git-tag-version`), `npm run build` and a line in `CHANGELOG.md`.
   A change of how something looks: `npm run compare` before the commit lists every element that moved, changed size or looks
   different, on nine pages in a few seconds. Only what was asked for should be in it. `-- --shots` also saves pictures.
2. Push to `develop`. **test** runs once (lint, types, format, all tests, `dist/` up to date). When it is green, the change can be
   tried on the real pages (below).
3. Accepted as stable: a pull request from `develop` to `main`. It needs **test**, which it has from the push, and **SonarCloud Code
   Analysis** (new bugs, vulnerabilities, maintainability issues, duplication). What Sonar looks at, and which of its
   suggestions not to follow: `docs/code-quality.md`.
4. Merge with a merge commit (no squash), so that the branches keep the same history, and bring `main` back into `develop`.

### Trying the develop version

Use a **separate browser profile** with its own Violentmonkey, and install
[the develop version](https://raw.githubusercontent.com/jjiam/matchday-tools/develop/dist/fbref-tools.user.js) there. A private window or
a container is not enough: it uses the same Violentmonkey, so the develop version would replace the stable one. To begin with your
own data, export it in the stable profile and import it in the other.

The script looks for updates on `main`, so open the develop link again after each change (GitHub can take a few minutes to serve
the new file).

## Storage keys

| Key | Holds | Kept | In the backup | Saved by (`src/`) |
|---|---|---|---|---|
| `fbt_watchlist` | saved matches | 5 days after the match | yes | `domain/watchlist/watchlist-store.js` |
| `fbt_selectedOdds` | selected odd per match | 5 days after the match | yes | `domain/odds/selected-odds.js` |
| `fbt_keptOdds` | fetched odds per league, with the prices from before kick-off | 5 days after kick-off | yes | `domain/odds/kept-odds.js` |
| `fbt_powerDates` | head-to-head pages with a power date | 5 days after it was found | yes | `domain/day-numbers/power-store.js` |
| `fbt_teamLinks` | both teams' links from a Head-to-Head link | 5 days | no | `domain/form/form-store.js` |
| `fbt_teamForm` | each team's last results from its FBref page; read again once it has played | 5 days after reading | no | `domain/form/form-store.js` |
| `fbt_xgDays` | xGaura's lists per day | 5 days after reading | no | `domain/xg/xg-store.js` |
| `fbt_worldfootballDays` | worldfootball day lists | 5 days after that day | no | `domain/past-meetings/worldfootball-store.js` |
| `fbt_worldfootballLists` | older meetings of two teams, linked to FBref pages | the 300 saved last | yes | `domain/past-meetings/worldfootball-store.js` |
| `fbt_worldfootballDetour` | during a detour to worldfootball: the FBref page to return to, and the game | 3 hours | no | `domain/past-meetings/worldfootball-store.js` |
| `fbt_venueTeams` | teams and their grounds from Wikidata; looked up again after 90 days | always | no | `astro/place-store.js` |
| `fbt_venues` | places found for venue names | always | no | `astro/place-store.js` |
| `fbt_venueFixes` | your own coordinates for a venue | until you remove them | yes | `astro/place-store.js` |
| `fbt_teamNames` | team names learned from your picks ("Braga" = "S.C. Braga") | always | yes | `shared/team-names.js` |
| `fbt_oddsSettings` | odds options, API keys, exceptions | always | yes | `domain/odds/odds-settings.js` |
| `fbt_xgSettings` | which xG columns are shown (all three, HxG · AxG, xGdiff, or off) | always | yes | `domain/xg/xg-store.js` |
| `fbt_hiddenNames` | team names hidden or not, and the secret number behind the codes | always | no | `domain/hidden-names/hidden-names-store.js` |
| `fbt_revealedNames` | matches whose names you chose to see | 5 days after the match | no | `domain/hidden-names/hidden-names-store.js` |
| `fbt_worldfootballSettings` | include worldfootball meetings or not | always | yes | `domain/past-meetings/worldfootball-store.js` |
| `fbt_placeSettings` | OpenStreetMap on/off | always | yes | `astro/place-store.js` |
| `fbt_matchBrowser` | match browser on/off | always | no | `match-browser/match-browser.js` |
| `fbt_oddsCredits` | credits left, from the last request | until the next request | no | `domain/odds/the-odds-api.js` |
| `fbt_oddspapiCredits` | OddsPapi requests used / allowed this month (from its free account check) | until the next check | no | `domain/odds/oddspapi.js` |
| `fbt_fbrefRequests` | time of the last team-page request; pause after a refusal | until the next request | no | `domain/form/form-store.js` |
| `fbt_install` | storage schema version | always | no | `infrastructure/storage/storage.js` |

What is past its time is left out when it is read, and deleted with the next save of that item. A test compares this table with the code.

`src/infrastructure/storage/items.js` describes each item and what a good value is; what doesn't fit is left out when it is read. Version 2 saved under names starting with `fbref_`: version 3 takes over the API keys and leaves the rest unread (**Purge** deletes it).

## Licence

[AGPL-3.0-or-later](LICENSE). The Astro board uses [`@swisseph/browser`](https://github.com/swisseph-js/swisseph) (AGPL-3.0),
loaded from jsDelivr at run time; the Swiss Ephemeris itself is dual-licensed by Astrodienst (AGPL or a commercial licence).
