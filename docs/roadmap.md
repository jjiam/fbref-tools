# Roadmap

Ideas that are agreed but not built. What is built is in `CHANGELOG.md`.

## R44 — Older meetings with one click (not approved yet)

The owner has seen the plan and a picture of the alerts (26 Dec 2026) and has not approved it yet: ask before building.

**What for:** today the older meetings need a detour by hand: FBref → worldfootball's day list → head-to-head page → back. With one
click on the FBref page, a background tab does it and closes itself; the Day Numbers panel updates where you are.

**Why a tab, not a request:** worldfootball answers a script's request with a browser check (Cloudflare; seen on 26 Dec 2026). The
script doesn't work around it. In a tab, the owner's browser opens the pages as it does by hand.

**Only after a click.** Nothing is fetched by itself when a page opens: that would load pages nobody asked for, and could get the
owner blocked.

### Steps of the background tab

1. The click saves the detour, marked as automatic, and opens a tab in the background: the game's head-to-head page when it is in
   a saved day list, else the list of its day.
2. Day list: the games are saved as now. The game is found: on to its head-to-head page.
3. Head-to-head page: the meetings are saved as now, the tab closes, and the panel on FBref redraws (it already listens for that).

### When it can't go on (the owner's decisions)

Every alert stands in the panel, where the click was, says what happened, and offers what can be done instead.

| What happens | What the script does | Offered |
|---|---|---|
| The game is not recognised | left for the owner: alert, the tab stays open with the list to pick from | go to the tab · another day · stop |
| worldfootball asks for a browser check | alert | go to the tab and confirm · try again · stop |
| worldfootball blocks the visitor | alert; no new try by itself, and no button to repeat it at once | open by hand · stop |
| The list doesn't match FBref's meetings | alert, with the review there is now | review · reject |
| FBref knows no next game | alert at once, no tab is opened | open today's list by hand · stop |
| No answer after a while (tab closed, no network) | alert | try again · open by hand · stop |

The way by hand stays for all of these.

### To find out while building

- [ ] Does the script run on the page of the browser check? If not, only "no answer" can be told, with the check named as a likely
      reason.
- [ ] "Go to the tab": a page can't bring another tab to the front. Closing the background tab and opening the same page in front
      should do the same.
- [ ] Can the tab be closed by the script in Firefox and Chrome (`GM_openInTab` gives it a `close()`)?
- [ ] Does the match browser's second tab (which can show the FBref page) work with it?

The real browser check can only be tried by the owner, on `develop`.

## R45 — Spatial Domination (picture shown, not approved yet)

**What for:** on a head-to-head page the owner clicks rows of the history table and then FBref's **Show Only Selected Rows**. The
Day Numbers panel then counts the rows left: wins of each team, and draws.

**How FBref does it** (read in its script, 26 Dec 2026): a click gives the row the class `rowSum`; the button gives the table the
class `isolate` and, after about a second, the other rows `hidden-iso`. **Show All Rows**, or closing the small window, takes
`isolate` away. While a table is isolated, clicks on rows do nothing.

**Plan:** watch the table's class. With `isolate`: count the played rows with `rowSum`; without it: take the line away. Nothing is
saved. Rows without a score don't count.

## R43 — Letdown check (low priority)

**What for:** a reality check on both teams before a bet, not a prediction. It shows how often a team recently got less than its
odds promised, and whether that is more or less than usual for this team. Big leagues only.

The owner's word (25 Dec 2026): a big feature with a small return, so it waits.

### The score

For each league game of this season, from the odds of that game:

1. Chance of each result: `(1 / odds) / sum of the three (1 / odds)`. This takes out the bookmaker's margin.
2. Expected points: `3 × win + 1 × draw`.
3. EPR (expected points residual): `true points − expected points`.
4. Letdown of the game: `min(0, EPR)`. A win is never a letdown; a draw is one only for a team that was expected to get more.

**Letdown** = the sum over the last 5 games; 0 is perfect. **Usual** = the season's average per 5 games so far.

| Games played | Shown |
|---|---|
| fewer than 5 | n/a |
| 5 | the letdown: this is the baseline, no trend yet |
| 6 or more | letdown, usual, and the trend: better or worse from a difference of 1 point, else the same |

If one of the last 5 games has no odds: no score, but "odds for 4 of 5 games". Say in words what the score shows, without
advice ("they disappointed in 4 of their last 5 games").

**Where:** a line per team in the recent-form box on head-to-head pages, with the games on hover, and a switch in the settings.

### Example, to check the code with

Leeds, five league games from 28 Nov to 19 Dec 2026, odds from the source below:

| Game | Win / draw / loss | Result | Expected | EPR | Letdown |
|---|---|---|---|---|---|
| Coventry (H) | 1.49 / 4.75 / 8.51 | won | 2.23 | +0.77 | 0 |
| Man City (A) | 6.14 / 4.60 / 1.57 | lost | 0.69 | −0.69 | −0.69 |
| Ipswich (H) | 1.46 / 5.08 / 8.70 | won | 2.26 | +0.74 | 0 |
| Liverpool (A) | 4.02 / 3.80 / 2.02 | drew | 1.00 | 0.00 | 0 |
| Fulham (H) | 1.94 / 3.48 / 5.13 | won | 1.84 | +1.16 | 0 |
| **Total** | | 10 points | 8.02 | +1.98 | **−0.70** |

(Added up before rounding.)

### What we know from tests

On 3,348 matches (Premier League 2023–26, Championship 2022–26; Bet365 odds):

- Typical letdown over 5 games: −2.6. The best fifth of teams is above about −1.5, the worst fifth below about −3.8.
- It says nothing about the next game: teams with a high letdown then won as often as their odds said.
- A trend doesn't continue by itself: the letdown of 5 games has no link with that of the next 5 (correlation 0.02).

These limits need a new look with the odds of the source below.

### Source of the odds: OddsPortal

A team's results page lists its past games with the odds for 1, X and 2. The page is built with JavaScript, so a plain request may
not contain the odds.

Ways to get them, in the order to try:

1. **Read the page while the owner has it open.** The script runs in the owner's browser, where the page is already built. It
   would read the table and keep the odds, as it does with worldfootball. No service, key or cost, but someone has to open
   the page: once per team at the start, then again after new games. Needs a new `@match`, which Violentmonkey may ask about.
2. **A scraping service** (Firecrawl, context.dev), only if 1 is too much work by hand. Needs a key (in the settings, never in the
   repository) and has limits or a price.

### To find out first

- [ ] What do the site's terms say about reading its pages with a script? If they forbid it, look for another source.
- [ ] Which odds are listed? In the example, the chances of four of the six games in the owner's picture add up to less than
      100%, which no single bookmaker offers: probably the best odds of all bookmakers. Never mix them with those of one
      bookmaker.
- [ ] How far back does the page go? The baseline needs all league games of the season, the letdown only the last 5.
- [ ] Which leagues? The owner names them.
- [ ] Team IDs: the address of each team's page on OddsPortal, matched to the team's FBref ID. One table in the code, like
      the leagues in `src/domain/odds/odds-leagues.js`.
- [ ] Keeping a season of odds needs an exception to the 5-day rule (`src/infrastructure/storage/items.js`): ask the owner.

### Steps

1. Answer the questions above with one team's page.
2. The score as a module of its own, tested with the example. It doesn't know where the odds come from.
3. Reading and keeping the odds, for one league.
4. The line on head-to-head pages, and the switch.
5. The other leagues; set the limits again with the odds collected.
