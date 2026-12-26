# Changelog

## 3.11.1 — 2026-12-26

- Spatial Domination is one table: the counts on the left, the weighted percentages on the right.

## 3.11.0 — 2026-12-26

- Spatial Domination has two lines: **Spatial exact** (the rows picked in FBref's table, as before) and **Spatial any** (the last 5
  games on any ground, always there).
- Experimental, beside both: the same games **weighted** in percent, newer ones counting more, with the weights of the Form score.
- Tests: 354 → 356.

## 3.10.0 — 2026-12-26

- **Spatial Domination:** pick rows in FBref's head-to-head table and click its **Show Only Selected Rows**: the Day Numbers panel
  counts them, wins of each team and draws.
- Tests: 352 → 354.

## 3.9.0 — 2026-12-26

- ⚙️ xG → Columns has a fourth choice: **xGdiff** only. Hovering over a value still shows HxG and AxG.

## 3.8.0 — 2026-12-26

- A ☆ beside the odds on head-to-head pages: saves the game in the watchlist, or takes it out, as on the day's matches.
- Day Numbers: a red ← marks the power dates in a team's date details.
- Tests: 348 → 352.

## 3.7.0 — 2026-12-26

- **Hide team names** covers head-to-head pages too: heading, browser tab, table, crests, grounds, form, xG, average, Day Numbers
  and Astro. The same codes as on the day's matches; the eye is beside OTHER FIXTURES.
- Tests: 341 → 348.

## 3.6.0 — 2026-12-26

- **Hide team names** (⚙️, off at first): codes in place of the names on the day's matches and in the watchlist, so you can judge
  a match before you know who plays. New codes every day; the eye beside a match shows its names.
- Tests: 335 → 341.

## 3.5.8 — 2026-12-26

- No change on screen. Five things that were done in several places are done in one: extra columns in the tables, turning a game
  round that a site lists the other way round, buttons and times, the Astro boards' table, and what is being fetched.
- Tests: 334 → 335. New: the xG card of a game that xGaura lists the other way round.

## 3.5.7 — 2026-12-25

- No change on screen. The code for worldfootball's day lists is split by what can happen: nothing looked for, game found, game
  not recognised.
- Tests: 332 → 334. New: a picked game that worldfootball lists the other way round, and no game to offer.

## 3.5.6 — 2026-12-25

- No change on screen. The box on head-to-head pages has a file of its own (`pages/matchup-box.js`): the frame, and which game
  the page is about. Recent form only makes its own part and no longer knows about xG or the second tab.

## 3.5.5 — 2026-12-25

- The Recent form box goes by your own date. It used the date in UTC, so between midnight and 1:00 (in UTC+1) it could take
  yesterday's game as the next one, and Other fixtures could open yesterday's matches.
- Tests: 326 → 328.

## 3.5.4 — 2026-12-25

- The box with Recent form and xG starts at the same left edge as the Day Numbers panel. It is only moved: its size and
  everything in it stay the same.
- That box has the panel's coloured line on top.
- Tests: 325 → 326.

## 3.5.3 — 2026-12-25

- The box with Recent form and xG is that of 3.5.0 again. Only its background is new: the paper of the Day Numbers panel.

## 3.5.2 — 2026-12-25

- The box with Recent form and xG ends where FBref's table ends; in 3.5.1 it was stretched across the page.
- Of the Day Numbers panel it has the paper and the border only. Texts, spacing and colours are those of 3.5.0 again, also on
  dark pages.

## 3.5.1 — 2026-12-25

- The box with Recent form and xG on head-to-head pages looks like the Day Numbers panel: the same paper, grain and border,
  and the same left and right edges, also after the window is resized. On a dark page it is dark, with readable texts.
- Tests: 324 → 325.

## 3.5.0 — 2026-12-25

- **Form score** in the Recent form box: a team's last 5 results as one number from 0 to 1, newer ones counting more. 0.50 is
  average; green from 0.60, red below 0.40, grey between. It replaces "W1 D2 L2", which repeated the letters.
- Tests: 319 → 324.

## 3.4.2 — 2026-12-25

- The repository is now https://github.com/jjiam/matchday-tools, and the script looks for updates there. Its name in
  Violentmonkey and everything saved stay the same.
- The documentation moved from `README.md` to `docs/guide.md`.

## 3.4.1 — 2026-12-25

- Saving the key of The Odds API checks it and shows the credits left, as with OddsPapi. It costs no credit. Before, they
  were shown only after the first purchase.
- Tests: 318 → 319.

## 3.4.0 — 2026-12-25

- The DD panel is called **Day Numbers**. "DD" still stands for the day you type.
- The script's name in Violentmonkey is now "FBref Tools — Daily Watchlist + Day Numbers". If that installs a second copy, it
  starts empty: export from the old one, import in the new one, then remove the old one.
- The code's folders are named after what the script is about: `watchlist`, `odds`, `xg`, `form`, `day-numbers`,
  `past-meetings`, `meetings-summary`. It works as before, and what is saved stays the same.
- `docs/architecture.md` says for everything you can do where it happens.

## 3.3.2 — 2026-12-25

**The styles tidied up.**

- Shades that were nearly the same are one now: 77 colours became 50. Small grey texts are a little darker, so easier to
  read; the red and green of recent form, the watchlist and errors are the same everywhere.
- What features share is in one file, `infrastructure/dom/look.js`: colours, the paper panel, buttons, layers. Nothing is
  styled on elements any more. `npm run lint` keeps it so.

## 3.3.1 — 2026-12-25

- worldfootball: "← Back to FBref" is always there when you came from FBref. It was missing when the head-to-head page uses
  other team names than the day list ("Mazandaran" for "FC Nassaji Mazandaran").
- A head-to-head page you found yourself: the script asks whether it is the game you came from, and then uses its meetings.
- Tests: 315 → 318.

## 3.3.0 — 2026-12-24

**One rule for how long things are kept: 5 days.**

- The watchlist: until 5 days after the match (was until you removed it); matches still to come stay, however far ahead.
- Fetched odds: until 5 days after kick-off (was 7). Selected odds: until 5 days after the match (was 30).
- Power dates and team links: 5 days (was 7). Team results and xGaura's lists: 5 days after they were read (was the last
  200 teams and the 7 latest dates).
- worldfootball's day lists: until 5 days after that day (was the 7 latest dates).
- Not changed: older meetings from worldfootball, Astro's places, settings, team names, and your own places.
- The rule is in one place, `infrastructure/storage/items.js`; the README's table of what is saved is checked by a test.
- The code says "detour to worldfootball" where it said "trip" and "pending".
- Tests: 309 → 315.

## 3.2.5 — 2026-12-24

- The patterns that read the page date, competition and team names, scores and typed coordinates stay fast on any text.
- Astro: pasted coordinates may also be separated by a tab or a line break.

## 3.2.4 — 2026-12-24

- Where ids, names and dates are sorted, the code now says in which order. The order itself is the same as before.
- Tests: 308 → 309.

## 3.2.3 — 2026-12-24

**Tidied after the first SonarQube Cloud results; it works as before.**

- An unexpected error while fetching odds, enabling a league or drawing the xG card is reported in the browser console; for
  the card, the page says so too.
- Tests: 307 → 308.
- `npm run metrics` shows the code quality as SonarQube Cloud measured it, now and over time.

## 3.2.2 — 2026-12-24

- A game that can't be read in an odds answer is left out. Before, it cost the whole league, or up to 5 leagues with
  OddsPapi, although the credit was spent.
- Recent form: a team page that doesn't answer within 20 seconds is given up. Before, one that hung could keep the other
  tabs waiting for minutes.
- The eight functions that were hardest to follow are split up; they work as before. `npm run lint` now sets a limit.
- What recent form, xG and Astro save has its own file, as for the other features. What is saved stays the same.
- Tests: 305 → 307.

## 3.2.1 — 2026-12-24

- Odds are found by one clearly matching team, whatever the kick-off, within the game's own league and day: a team plays
  once a day. Before, that needed the same kick-off, so odds could be missing when the other team has a different name
  on the odds site and the times differ.

## 3.2.0 — 2026-12-24

- Head-to-head pages find the kept odds by both teams and the date, also when the competition is not known, FBref has no
  kick-off, or the kick-offs differ. If more than one game fits, none is shown.
- The odds site's kick-off counts first when the sites differ or FBref has none: the Astro chart uses it unless you
  choose another, and the xGaura card shows it with the others beside it. Both tell how long ago it was fetched.
- Without a kick-off on FBref, the xGaura card and the Astro tab work too, if another site has the game.

## 3.1.0 — 2026-12-24

- Astro: when xGaura or the odds site says another kick-off than FBref, the tab says so and lets you choose the time to
  calculate with. FBref's is chosen at first. Only what is saved already is compared: no request, no credits.

## 3.0.3 — 2026-12-24

- The odds of a day no longer depend on your time zone. In Asia and Australia, many were hidden on the matches page.
- The xGaura card shows FBref's kick-off, and xGaura's beside it when it says another: `13:45 (xGaura: 14:00)`.
- Head-to-head pages look up kept odds the way the matches page does (same league, same day), so both show the same,
  whatever the two sites say about the kick-off. A test compares them for every game on the saved pages.

## 3.0.1 — 2026-12-24

- Head-to-head pages show the kept odds also when FBref and the odds site differ about the kick-off (Paykan v Sepahan:
  13:45 or 14:00): up to 3 hours when both teams fit, within the game's own league. Before, 5 minutes at most.

## 3.0.0 — 2026-12-24

**A new start for what the script saves.** Your API keys are taken over from version 2; everything else starts empty.
What version 2 saved is left alone, so going back finds it; **Purge** deletes it.

- Damaged data can't break a page any more: what doesn't fit is left out when it is read, down to one game or setting.
- **Export** includes fetched odds. Importing adds them to yours, and the newer prices stay.
- **Export without keys**, for sharing your setup.
- Backups made before 3.0.0 can no longer be restored; Import says so.
- Gone: support for the formats of versions 2.0 to 2.13 (JSON text, old match ids, averages over several bookmakers).
- A saved worldfootball list that can't be read is offered for download again instead of showing a warning.
- Clearer names in the code and in storage; `storage.js` split up; the backup is part of the settings pages.
- Tests: 250 → 255, with fewer for old formats.

## 2.36.0 — 2026-12-24

- ⚙️ Backup has a **Purge** button: after asking, it deletes everything the script has saved except your API keys, and
  reloads the page. If FBref has asked the script to pause, that pause stays until it is over.
- The script now also asks Violentmonkey for `GM_deleteValue` and `GM_listValues`, which the purge needs.

## 2.35.0 — 2026-12-24

**The match browser's code split up; it looks and works as before.**

- What the matches page knows about the second tab is one state with plain rules (`match-browser/session.js`), tested
  without a browser. The box, the styles, and the clicks, messages and timers have their own files.
- The messages between the two tabs are unchanged.
- "Open the tab again" now appears or goes at once while the "second tab is on another site" notice shows; it could be up
  to 5 seconds late.
- Tests: 238 → 247.

## 2.34.0 — 2026-12-24

**The code of four panels split up; they look and work as before.**

- DD, watchlist, Astro and odds settings: what is shown is decided apart from the drawing, and has fast tests.
- Drawing the worldfootball line no longer saves anything; the DD panel links the saved list when it opens.
- Functions over 100 lines: 10 → 4. Tests: 230 → 238.

## 2.33.0 — 2026-12-24

- Odds are found for games whose other team has a different name on the odds site (Red Star = FK Crvena Zvezda, AGF =
  Aarhus): one clearly matching team is enough at the same kick-off (±5 minutes) in the same league, if only one game
  fits. As xG already does. On head-to-head pages this needs the competition to be known; otherwise both teams must fit.

## 2.32.1 — 2026-12-24

- The **Odds** button on a competition heading ignores postponed, cancelled and awarded games, as "Fetch odds" does: no
  credit is spent on a competition with nothing left to play.

## 2.32.0 — 2026-12-24

**Everything that knows how FBref's pages are built is in one folder; the script looks and works as before.**

- 12 other files had some of it. When FBref changes its pages, `src/adapters/fbref` is the one place to fix, and
  `npm run lint` refuses such details anywhere else.
- The list of women's competitions, and how a match is saved, are no longer part of the page reader.
- Tests: 207 → 228. New: what each reader gets from all 17 saved pages of FBref, xGaura and worldfootball.net.

## 2.31.0 — 2026-12-24

**The daily page's code split up; it looks and works as before.**

- `runDaily`, 300 lines, is now three files: the stars, buying odds, and the page that puts the parts together.
- The rules for the saved list, and for enabling a starred game's league, are apart from the page and have fast tests.
- Tests: 187 → 207. New: un-starring, clearing the list, the "today" page, changes from other tabs, tables added
  later, the odds switches, a failed fetch, a page left open past midnight.
- `npm run coverage` shows how much of the code the tests run.

## 2.30.0 — 2026-12-23

**`odds.js` split up; the same requests, costs and saved odds as before.**

- Its own file for each job: settings, kept odds, finding a game's odds, buying, and one for each provider.
- Every request to another site goes through one function (`infrastructure/http`).
- Buying stops on the kind of error (key refused, credits used up) instead of searching the message's wording.
- A failure while looking up kept odds is reported in the browser console; it looked like "no odds" before.
- Reading kept odds never writes to storage. The conversion of odds kept before 2.9.0 is gone: those odds had no named
  bookmaker and have not been shown since 2.13.0.
- Tests: 162 → 187. 22 of them compare every request, its time and what is saved with what 2.29.0 did.

## 2.29.0 — 2026-12-23

**One rule decides whether two listings are the same match**, for odds, worldfootball and xG (`src/shared/same-match.js`).

- Team names you teach the script on worldfootball now count for odds too.
- A women's head-to-head page no longer shows the men's kept odds when both games kick off at the same time.
- No game on the saved test pages matches differently: 142 fixtures against all three sources.
- Tests: 153 → 162.

## 2.28.1 — 2026-12-23

**Paid odds are no longer lost or bought twice.**

- Odds are saved after each request. Before, they were saved after the last league: closing the page or opening a link
  during a fetch lost everything bought so far.
- Tabs take turns fetching odds, and a league another tab has just bought is not bought again.
- The odds line says "Fetching odds…" from the click on, also while another tab has its turn.
- Tests: 145 → 153, with the first ones for odds errors and for stopping when credits run out.

## 2.28.0 — 2026-12-23

**Match history is now plain data that features ask for; DD is a module of its own.** Nothing changes on screen.

- `domain/history`: one call gives a page's past meetings, FBref's and the older ones from worldfootball. DD, the head-to-head
  average and the scorebox all use it, so they count the same meetings, and FBref's table is read once.
- `domain/dd`: exact, family and power numbers are three small functions apart from the panel, with their own quick tests.
- `domain/h2h-summary`: the head-to-head average and the scorebox figures, moved out of recent form.
- Tests: 135 → 145, one of them comparing all three with what 2.27.1 showed for every day on six pages.

## 2.27.1 — 2026-12-23

- Recent form: with several head-to-head pages open at once, their requests for team pages could reach FBref at the same
  moment. All tabs now take turns, at least 3 seconds apart; a refusal in one tab stops the others too, and a team page
  another tab has just read is not asked for again.
- Tests: 131 → 135.

## 2.27.0 — 2026-12-23

**Code reorganised; nothing changes in how the script works.** Saved data, settings and backups stay as they are.

- `src/` is now 13 modules by topic (odds, form, history, power dates, astro, match browser, and what they share), each
  imported through its `index.js`. See `docs/architecture.md`; the steps are in `docs/refactor.md`.
- `npm run lint` also checks the import rules: no import cycles, no import past a module's `index.js` (`tools/mdg.js`).
- A lockfile keeps the build tools at the same versions everywhere.
- `npm run test:unit` runs only the tests that need no browser.
- Tests: 122 → 131 (3 seconds between FBref team-page requests, the one-hour pause after a refusal, storage keys, the
  backup file).

## 2.26.0 — 2026-12-23

**Games xGaura hides behind "Show all N matches"** (your report). xGaura's page holds only the first part of a long day;
the rest is loaded from a second address when the button is clicked.

- The rest is asked for only when a game on your page is not in the part already read (your rule), for the xG columns on
  the day's matches page and the head-to-head card. When every game is in the first part there is no extra request.
- Once read, the rest is kept with the day's list, so other pages don't ask again until the list is refreshed.
- If the rest can't be read, the games already read are used and the cell's tooltip (or the card) says part of the list
  is missing; the next page load tries again.
- Lists kept by earlier versions are read again once.
- Tests: 119 → 122.

## 2.25.0 — 2026-12-22

- Head-to-head page: when FBref has no meeting of the two teams, its scorebox shows only their names. With a
  worldfootball list saved for the pair, its wins, draws, losses and goals now stand in the same side column
  as on other pages (green bar), FBref's own column stays empty, and the line under the scorebox says where they come from. The "Include older matches from worldfootball" box switches
  them too. Pages where FBref has counts are unchanged.
- Tests: 118 → 119.

## 2.24.0 — 2026-12-22

**A saved worldfootball list that doesn't match the page is now yours to decide on** (your report and suggestion).

- Cause: when FBref has no played meeting of the two teams yet, the page's team names were not read ("Home Team vs Away
  Team"), so the name check rejected a correct list. The names now come from the fixture still to play, else the
  scorebox, else the page's heading, and such a list is used without asking. Names you taught the script by picking a
  game on worldfootball count in this check too.
- When a list still fails the check, the DD panel shows it: the reason, which worldfootball team is which FBref team
  (with ⇄ swap), and every meeting. **Accept** merges it (meetings FBref also has stay as FBref's) and turns "Include
  older matches" on; it is remembered for that page, with an **undo**. **Reject** discards the saved list.
- The head-to-head average shows the worldfootball figure even when FBref has no meeting to put beside it.
- Tests: 113 → 118.

## 2.23.0 — 2026-12-22

**Older meetings from worldfootball, counted beside FBref's numbers** (side by side for now: FBref's own numbers are
never changed, so the two can be compared before this becomes the main display).

- When the worldfootball list for a pair is saved (the ← Back to FBref trip) and passes the existing checks, FBref's
  scorebox (wins, draws, losses, goals) shows a second figure beside each count: FBref's count plus the older
  meetings FBref lacks, marked with a green bar. The line under the scorebox says how many meetings were added.
- The **Head-to-head average** gets a second column the same way (goals per game, "N in M"), a second header
  ("with worldfootball · M meetings") and a "Both teams" figure with worldfootball.
- One switch: the DD panel's "Include older matches from worldfootball" box. Unticking it takes the new figures away
  at once; other open tabs follow.
- Nothing saved, a saved list that fails the checks, or a list with nothing FBref lacks: nothing is shown.
- Code: the saved-list check now lives in `src/services/older-meetings.js` (the DD panel uses it too) and the counting
  in `src/services/h2h-tally.js`.
- Tests: 109 → 113.

## 2.22.0 — 2026-12-21

**Analyze and Astro on head-to-head pages with only a few games.** FBref leaves its tab switcher ("All Matches / team /
Draws / team") out on those pages, and our two tabs were then drawn as green buttons floating at the bottom right, over
the page. Now, when FBref's switcher is missing (or not displayed), a replacement is drawn in its place: the same
element and classes as FBref's (`filter switcher`, `data-controls="#switcher_games_history"`), so FBref's own styling
applies, right above the history table, holding only **Analyze** and **Astro**.

- The tab whose panel is open is marked current, and follows when a panel is closed (Astro's ✕).
- Pages where FBref's switcher shows are unchanged: the two tabs sit after its own.
- Floating buttons are used only when there is no history table at all.
- Code: the tabs are registered in one place (`src/pages/tabs.js`, `registerTab`), so a future tab is one call.
- Tests: 104 → 109 (a trimmed copy of the real Trabzonspor v Kocaelispor page is the new "no switcher" fixture; the two
  older fixtures now use FBref's real switcher markup).

## 2.21.1 — 2026-12-21

Fix (your report): some odds showed "avg" instead of 1xBet or Marathonbet.

- Those were games kept before 2.13.0 (16 Dec), when odds were averaged over a region's bookmakers and no source was
  stored. Everything fetched since names its bookmaker, and kept odds are never re-bought by themselves, so the old
  averages stayed. Kept odds with no named source are no longer used anywhere (day's matches, watchlist, head-to-head
  card): those games show no odds until their league is fetched again (↻ on its heading, 1 credit).

## 2.21.0 — 2026-12-21

**Selectable odds on the head-to-head page.** The odds strip on the xG card (1 · X · 2 · 1X · 12 · X2) is now clickable,
the same way as the odds columns on the day's matches page and the boxes in the watchlist.

- A click selects that odd for the game; another odd replaces it; the same odd again deselects it. It is stored as the
  same pick (same id) as everywhere else, so it shows at once on the day's matches page and in the watchlist, and an
  odd selected there shows here. Other open tabs follow.
- The game's pick id is saved with its team links when its Head-to-Head link is opened on the day's matches page. A
  page opened another way (or from a link saved before 2.21.0) shows the odds as before, marked "(not selectable)",
  with a hint to open it from the day's matches.

## 2.20.0 — 2026-12-20

- Head-to-head page: the small "last 5, newest on the right · all competitions" line beside **Recent form** is
  replaced by an **OTHER FIXTURES** link to the day's matches page for the game's date, in FBref's own address form
  (e.g. `https://fbref.com/en/matches/2026-12-20`). The date is the one of the matches page the game was opened from,
  else the page's next fixture, else today. The old wording is in the link's tooltip.
- In the match browser's second tab the link asks the matches page on the other side to show that day (the second tab
  stays on the game). If no matches page answers, it just opens the day. A matches page opened inside that second tab no
  longer starts a match browser of its own.

## 2.19.2 — 2026-12-19

Fix (your report): after the second tab went to worldfootball.net and came back, the matches page said the tab was
not found and the next click opened a new tab.

- The second tab now keeps its role through the trip. The `#match-browser` mark in the address is replaced by the
  return link and Firefox clears `window.name` on leaving a site, so the tab also keeps a flag in its own
  sessionStorage, which survives the round trip.
- While the tab is on worldfootball.net the chip says "second tab: away on another site (← Back to FBref returns
  it)" instead of "not found". A click on a Head-to-Head link then shows "use ← Back to FBref there first" and does
  nothing else (no new tab, no page change). An **Open tab** button is there if the tab was closed meanwhile.

## 2.19.1 — 2026-12-19

- Match browser: while ⇆ is on, the day's matches tables hide **Score, Attendance, Referee, Wk and Round** to make
  room for the split. The ☆, Home, Away, Time, Venue, Match Report, Notes and the odds and xG columns stay. Turning
  ⇆ off brings them back. Only hidden, nothing is removed: scores are still read for the watchlist.

## 2.19.0 — 2026-12-19

**Match browser** (R42), first version: Head-to-Head links open in a second tab, so the day's matches and the
head-to-head page can sit side by side in Firefox's Split View.

- ⇆ in the 📋 panel turns it on (and off). The second tab is opened in the background, next to the current one, and
  shows a short note until a link arrives. On the matches page, a plain click on a **Head-to-Head** link is sent to that
  tab over a browser channel instead of leaving the page, and the row it shows is marked in blue. Ctrl, Shift, Alt
  and middle clicks open normal tabs as before; Match Report links are untouched. If the second tab was closed,
  the next click opens it again.
- Split View is detected, not driven: Firefox gives its split-view information only to extensions, so a userscript
  can't read it or create the split. The page pings the second tab (no network) and compares what each side reports:
  a tab in the background says "hidden", the two sides of a split both say "visible". Until then a message tells you to
  hold Alt and click the "⇆ Match browser" tab (or right-click it → Open in Split View); it goes away on its own when
  the split is on. **Continue without split** hides it and the links still load in the second tab. After that a small
  chip shows "split" or "not split" and what the second tab reported (visible/hidden and its width), so the detection can
  be checked on your Firefox.
- New `@grant GM_openInTab`. The setting is kept as `fbref_match_browser`.
- Not in this version: stepping through games, and Match Report links (FBref posts results about a day late).

## 2.18.2 — 2026-12-19

Fix (your report): odds disappeared when a game ended.

- Played games now keep their odds for 7 days after kick-off (was 3 hours), in the table, the watchlist and the
  head-to-head card: what you could have bet at stays visible, and the ledger (R39) will need it.
- A ↻ re-fetch no longer drops or overwrites games that have kicked off: they keep their pre-match prices
  (bookmakers stop listing a game, or price it live, once it starts). Games still to come take the new prices.
- Odds dropped before this version can't be brought back.

## 2.18.1 — 2026-12-17

- The xGaura card's odds are now taken straight from the odds kept by the day's matches page: every kept league
  is searched for the game kicking off within 5 minutes with matching team names (the table's own rules). It no
  longer needs the competition and date saved with the Head-to-Head link, so links saved before 2.18.0 and pages
  opened another way show the odds too, and no API key is needed to show what is kept. Nothing is bought.

## 2.18.0 — 2026-12-17

Two additions to the head-to-head box, from your markup.

- **Head-to-head average** under Recent form: each team's goals per game over the meetings in FBref's
  head-to-head table (goals scored against each other, spread over the games they played), with the totals and
  both teams' goals per game. Home team first when the page was opened from the day's matches.
- **Odds on the xGaura card**, top right: 1 · X · 2 · 1X · 12 · X2 as already fetched for the day's matches page
  (1xBet; Marathonbet where 1xBet has none) — the same prices as the table, nothing bought here. Without kept
  odds, or without an API key, a short note says so. The day's matches page now also saves the game's
  competition and date with its Head-to-Head link, to find them.

## 2.17.0 — 2026-12-17

xGaura on head-to-head pages (roadmap R36), laid out as in your sketch.

- The Recent form box gets a second half: **xG <home> vs <away>** with xGaura's view of the game. It shows the
  league and kick-off (or FT / the minute), each team's xG (and the score once played), the 1 · X · 2
  probabilities with the favourite marked, over 2.5 and both-teams-to-score probabilities, the model pick with
  its probability, odds and EV, xGdiff with the team it favours, and a link to the game on xGaura.
- The game is the one opened from the day's matches, else the page's next fixture. Its numbers come from
  xGaura's day list, the one the xG columns read, so a page opened from the day's matches usually asks nothing
  new. Teams are shown in FBref's home/away order, even when xGaura lists them the other way round.
- ⚙️ xG Off hides the card too (nothing is asked from xGaura).
- xGaura lists kept before 2.17.0 are read again once (they lacked the probabilities, the pick and the score).

## 2.16.0 — 2026-12-17

xGdiff, and a setting for the xG columns.

- **xGdiff** column after HxG · AxG: xGdiff = HxG − AxG, always signed. **Positive = home team better, negative
  = away team better** (Inter d'Escaldes v AGF: 1.08 − 1.60 = −0.52, advantage AGF). Green for a home advantage,
  red for an away one; the tooltip shows the sum and names the team.
- ⚙️ **xG (xGaura) → Columns:** HxG · AxG · xGdiff (default), HxG · AxG, or Off. Off removes the columns and
  asks nothing from xGaura; switching back on reads the lists then. The choice is in Backup.

## 2.15.1 — 2026-12-17

xG pairing, checked on your saved 17 Dec pages: 29 of 33 games had xG; now 32 (FC Andorra v Tenerife is not on
xGaura's list).

- Names that are the same once spaces and hyphens are dropped are the same team ("HamKam" = "Ham-Kam"). This
  also helps the odds and worldfootball.net pairing.
- xG only: when no game pairs by the usual rules, the one game at the same kick-off (±5 minutes) where one team
  clearly matches is taken. A team plays once a day, so "Red Star v Trabzonspor" is xGaura's "FK Crvena Zvezda v
  Trabzonspor", and "Inter d'Escaldes v AGF" its "Inter Club d'Escaldes v Aarhus". The tooltip shows xGaura's names.
- Tests: your 17 Dec FBref and xGaura pages are now test pages.

## 2.15.0 — 2026-12-17

xG from xGaura on the day's matches page (first step of the xGaura feature).

- **HxG · AxG** columns after the odds columns: the home and away team's expected goals from xGaura's model.
  Hovering a value shows xGaura's game and its link.
- When the page opens, the script reads xGaura's predictions list for the page's date: one request per xGaura
  day. xGaura's days run on UTC+1, so a late kick-off (say 19:30 in Colombia) is on the next day's list; that day
  is read too. Yesterday, today and tomorrow use xGaura's own pages; other dates its dated pages, every game listed.
- Games are paired by kick-off and team names, the same rules as worldfootball.net's (a clear name plus a loose
  one is enough at the same kick-off). Finished and live games show no time on xGaura and are paired by names
  within the day. A list whose own date isn't the one asked for is not used.
- Lists are kept for 30 minutes (for today and later) or a day (days that are over), for 7 days in all.
- **New permission:** Violentmonkey will ask to allow www.xgaura.com when this version installs.

## 2.14.0 — 2026-12-17

Recent form on head-to-head pages (roadmap R17).

- **Recent form** box above the head-to-head table: each team's last 5 results in all competitions (league, cups,
  Europe), newest on the right, with home/away under each result and W/D/L totals. Hovering a result shows the
  date, competition, opponent and score.
- The results come from each team's FBref page (its Scores & Fixtures table). The links are the ones on the day's
  matches page: opening a game's **Head-to-Head** link there (click, middle-click, Ctrl-click or right-click → new
  tab) saves both teams' links for 7 days. Nothing is requested at that moment.
- The head-to-head page then reads the two team pages, at least 3 seconds apart (FBref allows 10 requests a minute,
  your own pages included). Each team's results are kept until its next game has been played, so reopening the
  page, or another head-to-head with the same team, costs nothing.
- A head-to-head page opened another way (bookmark, search) shows a note instead: its own team links give mixed
  results, so they are not used.
- If FBref refuses a request (too many requests or a browser check), nothing more is asked for an hour, and older
  results are shown if any are kept.

## 2.13.2 — 2026-12-17

More leagues (roadmap R15). Every competition in FBref's list now has an odds source, except the Coupe de la Ligue
(abolished in 2020).

- The Odds API: FA Cup, DFB-Pokal, Frauen-Bundesliga, Brazil Série A, Argentina Liga Profesional, Allsvenskan,
  K League 1, Copa Libertadores, Chinese Super League, Danish Superliga, Veikkausliiga, Russian Premier League,
  A-League Men, and the World Cup, Women's World Cup, Euro, Copa América, Gold Cup and Africa Cup of Nations.
  Frauen-Bundesliga and A-League Men, left out before, are back in.
- OddsPapi: A-Liga (Denmark's women's top flight, renamed from the Kvindeliga in 2025), marked as a women's
  competition.
- They cost nothing until their games are on a page you fetch; any of them can go on the exception list.

## 2.13.1 — 2026-12-16

- One bookmaker for **both** providers, so prices are uniform: **Bookmaker: 1xBet (default)** or **Marathonbet
  (default)**; the other is the fallback for games the default doesn't price. Choosing one moves the other down
  the list. Replaces 2.13.0's four per-provider dropdowns (a Marathonbet choice there carries over).
- ⚙️ Odds, simpler (your sketch): The Odds API key + Save, its credits line; OddsPapi key + Save, its credits line;
  Bookmaker. Provider headings and the "keys are kept…" note are gone (the note is the key boxes' tooltip). Each
  credits line names its provider, so filled key boxes can still be told apart.
- Tooltips use the same bookmaker names on both providers ("Marathonbet", not "Marathon Bet").

## 2.13.0 — 2026-12-16

Bookmakers by name instead of a region (roadmap R33).

- **The Odds API**: requests name the bookmakers (`bookmakers=onexbet,marathonbet`) instead of a region. Up to 10
  bookmakers cost the same as one region, so still 1 credit per league. Cells show **1xBet**'s price, or
  **Marathonbet**'s for games 1xBet doesn't price, and name the bookmaker used (no more averages).
- **OddsPapi**: buys from **1xBet**; leagues with games 1xBet doesn't price are asked again from **Marathonbet**
  (1 more request per batch of up to 5, only when needed).
- ⚙️ Odds: the region dropdown is gone. Each provider has **Bookmaker** and **Fallback** dropdowns (The Odds API:
  bookmakers both sites offer; OddsPapi: every bookmaker your key can use, 1xBet and Marathonbet first; Fallback can
  be "none"). Settings from earlier versions switch once to 1xBet / Marathonbet; later choices stick.
- Tooltips name the one bookmaker instead of repeating it as "best".

## 2.12.3 — 2026-12-16

- Fix (R28): odds games whose team names differ a lot from FBref's got no odds. Found live in the Challenger Pro
  League: OddsPapi's "K Beerschot VA" scored 0.40 against FBref's "Beerschot Wilrijk", so Beerschot v Club NXT
  had none. Now, as for worldfootball.net: when the kick-off is the same (±5 min, from FBref's
  `data-venue-epoch`) and one team matches clearly (≥ 0.9), the other is accepted if it scores ≥ 0.4 or shares a
  word with FBref's name. Without a kick-off time, or at another time, the old rule (both ≥ 0.6) still applies.
  Applies to both providers.

## 2.12.2 — 2026-12-16

- Fix: ticking or unticking a league in ⚙️ scrolled the panel back to the top (the panel is redrawn on each
  change). The panel and the league list now keep their scroll position.
- Fix: the bookmaker dropdowns were oversized. FBref's own select/input styles reached the panel; keys, dropdowns
  and buttons now share one compact height (24 px) and checkboxes keep their size, whatever the page's styles.

## 2.12.1 — 2026-12-16

- Fix: the OddsPapi credits check found no numbers (they are inside `subscriptions[]` of the account answer), so
  "Check" never showed anything. **Check is gone**: **Save** checks the key (free) and shows
  "Credits left: 248 (used 2) · 16/12/2026, 00:15", like The Odds API line.
- ⚙️ Odds regrouped into two sections, each with its key, bookmaker and credits: **The Odds API** (key, bookmakers
  region) and **OddsPapi** (key, bookmaker dropdown filled from the bookmakers your key can use, Pinnacle first).
  The "Columns & bookmakers" heading and its note are gone.

## 2.12.0 — 2026-12-16

OddsPapi as a second odds provider (roadmap R11; research in `docs/oddspapi.md`).

- 45 FBref competitions The Odds API doesn't cover get odds from OddsPapi once you add an **OddsPapi key** in
  ⚙️ Odds (e.g. Croatia HNL, Czech First League, Colombia Primera A, Indian Super League, South African
  Premiership, Challenger Pro League, WSL, Liga F, NWSL). They are tagged "OddsPapi" in the league list.
- One request buys up to 5 of these leagues from one bookmaker (⚙️, default `pinnacle`). Costs show as "req"
  next to The Odds API credits: **Fetch odds (8 cr + 1 req)**, "Odds · 1 req" on headings, ↻ "1 OddsPapi request".
- Cells and watchlist odds name the bookmaker ("Pinnacle") instead of "average of n bookmakers". Double chance is
  worked out from its 1X2, as before.
- Requests left this month are checked after each purchase and with ⚙️ → **Check**, using OddsPapi's free account
  call; shown in ⚙️ and on the odds line.
- Same rules as before: page rule, exceptions, kept until played, ↻, star popup. Without an OddsPapi key those
  leagues behave as before (no columns, no buttons).
- `@connect api.oddspapi.io` added.

## 2.11.0 — 2026-12-16

The ☆ and exceptions (roadmap R8–R9).

- Starring a game in an **exception** league opens **Enable <league>?**. **Enable** takes the league off the
  exceptions; odds kept from before it became an exception fill the table at no cost (↻ gets fresh ones),
  otherwise its odds are bought. **Not now** leaves it an exception. The game is saved either way. For a women's
  league while women's competitions are off, Enable turns them on.
- Exception leagues show no odds in the watchlist either, as in the table (kept odds return when enabled).

## 2.10.0 — 2026-12-15

"All leagues on the page" and exceptions (roadmap R5–R7).

- ⚙️ Odds: **All available leagues** is now **All leagues on the page**, in the same on/off position. On:
  "Fetch odds" covers every league with odds coverage on the daily page. Off: nothing is bought in bulk, and each
  covered competition heading gets **Odds · 1 cr**, which buys that league and then turns into ↻.
- **Exceptions**: unticked leagues are never fetched, whichever way the switch is set (before, the switch overrode
  the ticks). Your unticked leagues became exceptions. The list is never greyed out; each exception is tagged.
  Buttons: **Clear exceptions** / **Make all exceptions**. Women's leagues count as exceptions while
  "Include women's competitions" is off.

## 2.9.0 — 2026-12-15

Odds are bought once and kept until needed (roadmap R1–R4).

- One request per league now brings **all** its upcoming games (no one-day window; same 1 credit, free when the
  league has no games), and they are kept until each game is played. The next days' pages reuse them.
- Nothing is fetched again by itself. **↻** on a competition's FBref heading buys that league again (its tooltip
  says how old the odds are); **Refresh all** still re-buys every enabled league on the page.
- **Fetch odds (n cr)** counts only leagues not held yet for the page's date. A league already bought for that
  date isn't bought again even if the bookmakers list none of its games.
- Odds stored per date by earlier versions are moved into the new per-league store (`fbref_odds_leagues`).

## 2.8.0 — 2026-12-15

- Women's competitions are marked so they can't be mistaken for the men's: "(Women)" after the name and a
  **W** badge, on FBref's own headings on daily pages, in the watchlist, in ⚙️ Odds and on the DD / Astro panel
  titles of a women's head-to-head. FBref's daily page heads the Women's Champions League just "Champions
  League". Detection: FBref's women's competition numbers (`src/fbref/women.js`), else most team links being
  women's squads. Saved watchlist entries keep their ids (the mark is a separate flag).
- Odds: UEFA Women's Champions League (FBref 181, The Odds API `soccer_uefa_champs_league_women`), and a
  ⚙️ Odds switch "Include women's competitions" (on by default).
- Team names: "Women", "Ladies", "Femenino", "Feminino", "Frauen" are ignored when comparing (FBref writes
  "Manchester City", odds feeds "Manchester City Women"); ø, æ, œ, ß, đ, ł, ı, þ, ð become plain letters
  ("HB Køge" = "HB Koge").

## 2.7.1 — 2026-12-15

- Sripati tables: Midpoint column removed (the midpoints are in the folded section below), and that section is renamed
  "Positions", as on the whole-sign board.

## 2.7.0 — 2026-12-15

- Astro: **Sripati →** button on the whole-sign board opens Sripati Tables of Significators for T and T60. Houses are
  rebuilt from the Ascendant and MC (midpoints, then junctions halfway between them), planets get a strength % and
  ", sandhi" under 5%, the Ruler is the lord of the midpoint's sign with its Sripati house and strength, and the aspects
  use the Sripati rulers. House frames (opening junction, midpoint, closing junction) are folded below.
  Uses the charts already calculated: no extra ephemeris calls. New `src/services/sripati.js`.
- Astro, whole-sign Positions: ASC, MC, DSC and IC rows with their house.
- The board code moved from `astro/panel.js` to `astro/board.js`.

## 2.6.2 — 2026-12-15

- Published at https://github.com/jjiam/fbref-tools. The header now has `@updateURL` / `@downloadURL`, so Violentmonkey
  updates the script by itself, plus `@homepageURL`, `@supportURL` and `@license`.
- Licence: AGPL-3.0-or-later (LICENSE added), matching `@swisseph/browser`.

## 2.6.1 — 2026-12-14

Code quality and house cleaning; no change in behaviour (all 45 tests pass unchanged).

- Checks added: ESLint (core rules), a type check of the JavaScript (TypeScript `checkJs`), Prettier formatting;
  `npm run check` runs them with the tests, and the GitHub workflow runs them on every push.
- Fixed what they found: 7 lint issues, 14 type issues (e.g. `fetchOdds` options undocumented, an old Internet Explorer
  clipboard fallback, `Node`/`Element` mix-ups), all code formatted once.
- Duplicates removed: one FBref team-link reader (`fbref/team-links.js`) for both pages; date formatting in
  `core/dates.js` / `core/time.js` (was copied in three places); worldfootball reader uses the shared `clean()`.
- Clearer data tables: odds outcomes and aspect types use named fields instead of `[label, value]` pairs.
- ⚙️ settings split by topic: `watchlist/settings-view.js` puts together the Odds, Places and Backup sections,
  each in its own feature folder.
- 25 exports used only inside their own file made private.
- Removed: clean-up code for odds "chips" from v1.2–1.3 (they only ever existed on the page, never in storage).

## 2.6.0 — 2026-12-14

- Astro board: no white boxes behind the tables (only the table rows have a background); "Planets in House" → "Planets";
  the time and Ascendant moved under each table; the explanation line under the aspects title removed (it is the title's tooltip).
- JPL precision: the Swiss Ephemeris data files are loaded (`loadStandardEphemeris`, ~2 MB from jsDelivr) and used
  (`CalculationFlag.SwissEphemeris`). Falls back to Moshier if they can't be loaded; the board says which was used.

## 2.5.0 — 2026-12-14

- The Astro page after **Continue →** is now a board of three boxes: Table of Significators for T and T60
  (houses 1, 7, 2, 8, 10, 4; House, Designate, Planets in House, Ruler with its house) and Significator Aspects —
  Longitudinal (T, T60). Positions are folded away below.
- Uses the package where it can: `dateToJulianDay` for the Julian day, the package's `Planet` enum only, and the cusps
  from `calculateHouses` for the sign on each house and each planet's house (own date and house arithmetic removed).

## 2.4.0 — 2026-12-14

- New: **Continue →** in the Astro tab. Sends the kick-off (UTC) and the coordinates to the Swiss Ephemeris
  (`@swisseph/browser` 1.6.0, loaded from jsDelivr on first use) and shows, on a second page, the Julian day,
  Ascendant, Midheaven and the Sun, Moon, Mercury, Venus, Mars, Jupiter and Saturn: longitude, sign and degree,
  latitude, speed (℞) and whole-sign house. **← Back** returns.

## 2.3.0 — 2026-12-14

- Removed: the "where & when" marks in the DD panel history (2.2.0).
- New: **Astro** tab after **Analyze** on head-to-head pages, for the next game:
  local kick-off (FBref venue time), UTC offset at the venue that day, kick-off in UTC and your time,
  location (Wikidata → OpenStreetMap) with how sure it is, and Latitude/Longitude fields to correct it.
- ⚙️ settings: "Places (Astro tab)" (OpenStreetMap on/off, your fixed venues).

## 2.2.0 — 2026-12-14

- New: "where & when" for FBref head-to-head rows in the DD panel (the base for the astro features).
  - Kick-off: UTC moment and venue UTC offset from FBref, for every row that has a time.
  - Place: Wikidata (team by FBref squad ID → home grounds; venue search), then OpenStreetMap; cached.
  - A mark per row (sure / likely / uncertain / unknown; red ring = no kick-off time), details on hover, click to fix.
  - Summary line: "16 of 16 FBref matches placed (8 sure, 8 likely) · kick-off times exact for 16".
- ⚙️ settings: Places section (OpenStreetMap on/off, your fixed venues).
- Backup includes your venue fixes and the place settings.
- Header: may connect to query.wikidata.org, www.wikidata.org, nominatim.openstreetmap.org.

## 2.1.1 — 2026-12-14

Fixes "Benfica v Braga isn't in the 14.12.2026 list" (worldfootball calls them SL Benfica and S.C. Braga).

- Name matching reads dotted initials as one word ("S.C." = "sc") and ignores more club prefixes (SL, GD, SS, US, NK, KV, CA, SE…).
- A short name inside a longer one counts ("Braga" in "Sporting Clube de Braga").
- Same kick-off to the minute: one team matching clearly is enough if the other matches loosely ("Wolves U21" = "Wolverhampton Wanderers U21").
- Still not recognised: worldfootball's bar lists the games at that kick-off to pick from. The pick is remembered (Export includes it).
- The accent-stripping pattern is now really written as `\u0300-\u036f` (2.0.0's fix had not been saved).

## 2.1.0 — 2026-12-14

- New: older meetings from worldfootball.net in the DD analysis.
  - The script also runs on worldfootball's day lists (saves the games) and head-to-head pages (saves every meeting, "← Back to FBref").
  - The DD panel links to the game's worldfootball head-to-head page, or to its day list when it isn't saved yet.
  - Meetings FBref lacks are added ("16 FBref + 36 worldfootball"), marked WF, and can be switched off. FBref's table is not changed.
  - A list is only used when most of FBref's own meetings match it (same home team and score).
- Backup now includes the saved worldfootball head-to-head lists.
- Coming back from worldfootball opens the DD panel automatically.

## 2.0.0 — 2026-12-14

Restructured into a project; behaviour unchanged from 1.5.0 apart from the additions below.

- Source split into modules under `src/`, built into the single `dist/fbref-tools.user.js` with esbuild.
- All storage goes through one module, with a schema version (`fbref_tools_meta`).
- New: ⚙️ settings → **Backup** → Export / Import.
- Tests: unit tests and browser tests on trimmed FBref pages, plus a GitHub workflow.
- Fixed: the accent-stripping pattern in team-name matching is now written as `̀-ͯ` (the file held the raw characters, which editors can mangle).

## 1.5.0

Venue column in the DD panel's chronological match history.

## 1.4.x

Selected odds (one per match, green fill, synced across tabs); "All available leagues" setting; leagues 33, 183, 18, 17 and 65 left out.

## 1.3.x

Odds in six table columns (1 · X · 2 · 1X · 12 · X2) with double chance calculated from 1X2; compact odds in watchlist entries; start-up log lines.

## 1.2.x

Odds from The Odds API: leagues with games read from the page, settings to enable/disable leagues, credits shown.

## 1.1.x

Power dates: found in the DD panel, shown as ⚡ in the watchlist.

## 1.0.0

Daily Match Watchlist v5 and DD Sum Predictor v15.9 combined into one script.
