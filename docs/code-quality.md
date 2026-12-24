# Code quality

Tracked with [SonarQube Cloud](https://sonarcloud.io) (free for public repositories). It reads the repository after each
push to `main`; `.sonarcloud.properties` says which files count. Tests are measured separately: `docs/test-quality.md`.

## What to look at

Compare counts **per 1,000 lines of code**, not totals: totals grow with every feature. The maintainability rating (A–E)
is too coarse to show a trend.

| Metric (Sonar's key)                              | Want                                    |
| ------------------------------------------------- | --------------------------------------- |
| Cognitive complexity (`cognitive_complexity`)     | not rising per 1,000 lines              |
| Functions over 15 (rule `javascript:S3776`)       | 0, or a reason why not                  |
| Maintainability issues (`code_smells`)            | not rising per 1,000 lines              |
| Duplicated lines (`duplicated_lines_density`)     | under 1 %                               |
| Bugs, vulnerabilities, hotspots                   | 0 open; each one looked at              |

## Baseline: 2026-12-24, v3.2.1, `src/` only

Measured here with Sonar's own rules for ESLint (`eslint-plugin-sonarjs` 4.2.3, recommended set), ESLint and jscpd.
SonarQube Cloud uses a larger set of rules, so its first analysis replaces these numbers.

| Metric                            | Total | Per 1,000 lines of code |
| --------------------------------- | ----: | ----------------------: |
| Lines of code (without comments)  | 6,745 |                         |
| Cognitive complexity              | 1,305 |                     193 |
| Cyclomatic complexity             | 2,729 |                     405 |
| Issues                            |    63 |                       9 |
| Functions over 15 (cognitive)     |     7 |                         |
| Duplicated lines                  | 0.1 % |                         |

Over 15: `card` in `xg-ui/h2h-card.js` (25), `mergeHistory` (23), `geo.js:167` (21), `renderScoreboxSide` (21),
`readTheme` (20), `findSameMatch` (20), `xg-ui/columns.js:60` (17). Of the 63 issues, 38 are nested `a ? b : c`.

## Steps

- [ ] 1. Connect the repository to SonarQube Cloud; compare its first analysis with the baseline.
- [ ] 2. `npm run metrics`: the table above from SonarQube Cloud, now and over time.
- [ ] 3. Go through the issues: fix, or mark as accepted with a reason.
- [ ] 4. Simplify the functions over 15 where that makes them easier to read.
- [ ] 5. A limit in `npm run lint`, so no new function goes over 15.
