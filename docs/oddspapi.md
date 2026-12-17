# OddsPapi — research notes (roadmap R10, 16 Dec 2026)

Second odds provider, for FBref competitions The Odds API doesn't cover. Checked against the docs and with live
calls on a test key (2 of 250 requests used).

## Quota

- Free plan: **250 requests a month**, reset 00:00 UTC on the 1st. No top-ups.
- **Every call counts**, metadata included (`/sports`, `/tournaments`, `/fixtures`, `/markets`, `/participants`),
  and so do empty answers, 4xx/5xx and `429 RATE_LIMITED`. Not counted: calls rejected before the endpoint
  (bad key, quota used up), `/v4/historical-odds`, and **`/v4/account`** (free: `request_limit`, `request_count`).
- Over the limit: HTTP 429, `error.code` `REQUEST_LIMIT_EXCEEDED`. Too fast: `RATE_LIMITED` with `retryMs`.
- Auth: `apiKey` query parameter.

## The call to use

`GET /v4/odds-by-tournaments?tournamentIds=A,B,C,D,E&bookmaker=pinnacle&verbosity=3&apiKey=…`

- **Several tournaments per request**: docs say max 5 (max 3 for exchanges such as `betfair-ex`); some language
  versions still say 3. **5 tested and accepted** with `pinnacle`.
- **Exactly one bookmaker per request.** No averaging across books without paying again per book.
- Cooldown: wait **≥ 1 s** between calls (docs say 0.5–1 s; use 1.1 s).
- Returns every upcoming fixture of those tournaments. With `verbosity=3` each fixture has
  `participant1Name` / `participant2Name` (+ short names), `startTime` (UTC), `tournamentId`, `statusId`
  (0 upcoming, 1 live, 2 finished, 3 cancelled), so **no extra name or fixture calls**.
- Odds: `bookmakerOdds[<slug>].markets["101"].outcomes` → **101 = 1, 102 = X, 103 = 2** (`price` decimal).
  Market 101 is "Full Time Result". Double chance is worked out from these (as `odds-summary.js` does now).
- The answer is large (≈ 680 kB for 5 leagues: ~40 markets per fixture, no market filter). Keep only market 101.

## Decision for R11

- **Per league, batched**: one request buys up to 5 leagues. "Fetch odds" on a page with 7 OddsPapi leagues = 2
  requests. ↻ on one league = 1 request.
- **One bookmaker**, chosen in ⚙️. Since 2.13.0: 1xBet, with Marathonbet as fallback for leagues whose games 1xBet
  doesn't price (1 more request per batch, only when needed). Cells name the bookmaker.
- Same rules as The Odds API leagues: page rule, exceptions, kept until played, ↻, star popup.
- Only buy leagues that have unplayed games on the FBref page (empty answers still cost a request).
- Own counter in ⚙️ from `/v4/account` (free), shown as "OddsPapi: n of 250 left".
- Tournament IDs fixed in code (from `/v4/tournaments?sportId=10`, 15 Dec 2026); re-check now and then (1 request).

## FBref competition → OddsPapi tournament ID (15 Dec 2026)

| FBref | Competition | OddsPapi |
|---|---|---|
| 63 | Croatia HNL | 170 |
| 66 | Czech First League | 172 |
| 46 | Hungary NB I | 187 |
| 47 | Romania Liga I | 152 |
| 54 | Serbia SuperLiga | 210 |
| 39 | Ukraine Premier League | 218 |
| 67 | Bulgaria First League | 247 |
| 69 | Belgium Challenger Pro League | 9 |
| 51 | Eerste Divisie | 131 |
| 41 | Colombia Primera A | 241 |
| 58 | Ecuador Liga Pro | 240 |
| 44 | Peru Liga 1 | 406 |
| 61 | Paraguay División de Honor | 693 |
| 74 | Bolivia División Profesional | 866 |
| 45 | Uruguay Liga AUF | 278 |
| 105 | Venezuela Primera División | 231 |
| 905 | Argentina Copa de la Liga | 28538 |
| 211 | Canadian Premier League | 28432 |
| 577 | US Open Cup | 495 |
| 82 | Indian Super League | 1900 |
| 64 | Iran Pro League | 915 |
| 52 | South African Premiership | 358 |
| 664 | AFC Asian Cup | 246 |
| 189 | WSL (Women) | 1044 |
| 230 | Liga F (Women) | 1127 |
| 193 | Première Ligue (Women) | 1139 |
| 208 | Serie A (Women) | 20808 |
| 520 | DFB-Pokal Frauen | 686 |
| 196 | A-League Women | 1894 |
| 286 | ÖFB Frauen-Bundesliga | 14197 |
| 296 | Belgian Women's Super League | 2268 |
| 195 | Vrouwen Eredivisie | 2270 |
| 893 | WE League (Women) | 34590 |
| 206 | Brazil Série A1 (Women) | 15091 |
| 185 | Toppserien (Women) | 201 |
| 187 | Damallsvenskan (Women) | 214 |
| 894 | Swiss Women's Super League | 29918 |
| 182 | NWSL | 1690 |
| 884 | NWSL Fall Series | 33115 |
| 162 | Women's Euro | 477 |
| 180 | Olympics (Women) | 437 |
| 158 | Copa América Femenina | 36571 |
| 156 | Women's AFCON | 14604 |
| 157 | CONCACAF W Championship | 1954 |
| 161 | AFC Women's Asian Cup | 1692 |
| 340 | A-Liga (Denmark, Women) | 14193 |
