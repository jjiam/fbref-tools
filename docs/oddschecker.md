# Oddschecker: team and league pages (notes, 21 Dec 2026)

Collected for R48 (historical odds from Oddschecker). Nothing here is read by the script yet.

## URL patterns

| What | Pattern | Example |
| --- | --- | --- |
| Team page | `https://www.oddschecker.com/football/teams/<slug>` | `/football/teams/sunderland` |
| League page | `https://www.oddschecker.com/football/<country>/<league>` | `/football/english/premier-league` |
| Match odds | `/football/<country>/<league>/<home>-v-<away>/winner` | `/football/english/premier-league/sunderland-v-leeds/winner` |
| League hub (all leagues, with tiers) | `/football/leagues-cups` | |

Team slugs are readable (no id), so they can be built from a team name once a team page is known to exist.
Unlike OddsPortal (`/football/team/sunderland/WSzc94ws/`), nothing needs to be looked up to get the address.

## Confirmed team pages: Premier League (20 slugs, linked in the site menu)

arsenal, aston-villa, bournemouth, brentford, brighton, chelsea, coventry, crystal-palace, everton, fulham, hull,
ipswich, leeds, liverpool, man-city, man-united, newcastle, nottingham-forest, sunderland, tottenham

## Tier-one league pages (from the hub; tier shown by the hub)

England `/football/english/premier-league` · Scotland `/football/scottish/premiership` · Germany `/football/germany/bundesliga` ·
France `/football/france/ligue-1` · Italy `/football/italy/serie-a` · Spain `/football/spain/la-liga-primera` ·
Portugal `/football/portugal/primeira-liga` · Netherlands `/football/netherlands/eredivisie` ·
Belgium `/football/belgium/jupiler-pro-league` · Austria `/football/austria/bundesliga` · Switzerland `/football/switzerland/super-league` ·
Turkey `/football/turkey/super-lig` · Greece `/football/greece/superleague` · Denmark `/football/denmark/superligaen` ·
Norway `/football/norway/eliteserien` · Sweden `/football/sweden/allsvenskan` · Poland `/football/poland/ekstraklasa` ·
Czech Republic `/football/czech-republic/synot-liga` · Croatia `/football/croatia/1-hnl` · Serbia `/football/serbia/superliga` ·
Romania `/football/romania/liga-i` · Ukraine `/football/ukraine/vischaya-league` · Ireland `/football/ireland/premier-division` ·
Wales `/football/wales/premier-league` · Finland `/football/finland/veikkausliiga` · Hungary `/football/hungary/nb1` ·
Bulgaria `/football/bulgaria/a-pfg` · Cyprus `/football/cyprus/1-division` · Albania `/football/albania/super-league` ·
Armenia `/football/armenia/premier-league` · Azerbaijan `/football/azerbaijan/premier-league` · Bosnia `/football/bosnia/premier-liga` ·
Estonia `/football/estonia/meistriliiga` · Iceland `/football/iceland/urvalsdeild` · Lithuania `/football/lithuania/a-lyga` ·
Slovenia `/football/slovenia/1-snl` · Kazakhstan `/football/kazakhstan/1-division`

Rest of the world, under `/football/world/`: argentina/primera-division, brazil/serie-a, japan/j-league, mexico/liga-mx,
usa/mls, south-korea/k-league-1, saudi-arabia/premier-league, chile/primera-division, uruguay/primera-division,
egypt/premier-league, morocco/gnf-1, algeria/1st-division, qatar/stars-league, thailand/premier-league.
Second and lower tiers follow the same hub (`(Tier 2)` and so on) and are not collected yet.

## What the first pass found

- **A league page's "TEAMS" menu is site-wide: it always lists the 20 Premier League clubs**, on every league page tried
  (Bundesliga, Ligue 1, Serie A, La Liga, Primeira Liga, Eredivisie, Scottish Premiership, Jupiler Pro League).
  It says nothing about that league's own clubs, so team addresses can't be collected from it.
- A league page's main content does name its clubs (Bundesliga: 18 names, e.g. Bayern Munich, Borussia Dortmund),
  but links to **match** and **outright** pages, not to team pages. Team pages were found linked only for the
  20 Premier League clubs.
- Whether `/football/teams/<slug>` exists for clubs outside the Premier League is **not known**. Two direct tries
  (`bayern-munich`, `borussia-dortmund`) and a `/winner` page were refused by the fetch tool used here; that
  tells nothing about the site. Needs a real check from a crawler or from the browser.
- The Sunderland team page (found by search) shows outright odds, the league table with form and the next
  fixture. Whether it shows odds for past games was not confirmed.
- The page text came through a summarising fetch tool, so lists must be checked against known club counts
  before they are used.

## Next steps

1. From a crawler (Firecrawl map, WaterCrawl) or the browser: list every URL under `/football/teams/` on
   oddschecker.com. That gives all team pages in one go, whatever the league.
2. For one non-Premier-League club (e.g. Bayern Munich), open the guessed team address in a browser and see
   whether it exists and what it shows.
3. Per league, take the club names from the league page's main content (check the count) and match them to
   team slugs and to FBref names (the script's existing name matching).
4. Save the result as one list: league, club, slug, address.
5. Read Oddschecker's terms before any of this goes into the script.
