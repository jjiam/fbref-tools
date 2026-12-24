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
SonarQube Cloud has its own rules and also counts `tools/` and `build/`: see below.

| Metric                            | Total | Per 1,000 lines of code |
| --------------------------------- | ----: | ----------------------: |
| Lines of code (without comments)  | 6,745 |                         |
| Cognitive complexity              | 1,305 |                     193 |
| Cyclomatic complexity             | 2,729 |                     405 |
| Issues                            |    63 |                       9 |
| Functions over 15 (cognitive)     |     7 |                         |
| Duplicated lines                  | 0.1 % |                         |

In 3.2.2: cognitive complexity 1,253, no function over 15 (most: 14).

## SonarQube Cloud

First measurement, 3.2.2 (`src/`, `tools/` and `build/`), the baseline from now on. `npm run metrics` shows the latest.

| Metric                 | Total | Per 1,000 lines of code |
| ---------------------- | ----: | ----------------------: |
| Lines of code          | 7,270 |                         |
| Cognitive complexity   | 1,584 |                     218 |
| Cyclomatic complexity  | 2,872 |                     395 |
| Maintainability issues |    32 |                     4.4 |
| Bugs                   |    19 |                         |
| Vulnerabilities        |     0 |                         |
| Duplicated lines       |   0 % |                         |

None of the 19 bugs affects a user. Fixed in 3.2.3: 10 of them, and 23 of the 32 issues. Left as they are:

- **S2871, "provide a compare function" (9)**: these sort ids, dates and file names, where the plain order is right. With
  `localeCompare`, the order, and so the keys of saved data, would depend on the browser's language. False positive.
- **S8786, slow regular expressions (9)**: about 5 ms on 2,000 characters; the longest heading or caption on the saved FBref
  pages has 58. Accepted.

## Checked against Clean Code, Refactoring and Code Complete (3.2.2)

| Expected smell                                   | Found                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------ |
| Other sites' data used raw in the domain         | No: each provider turns its answer into our own form                     |
| Bad data from other sites breaks things          | **Yes**, one bad game lost a paid league. Fixed                          |
| Requests without a time limit                    | **Yes**, FBref team pages. Fixed; other sites already had 20–30 s        |
| Functions too complex                            | **Yes**, 7 over 15. Split; `npm run lint` limits branches to 20          |
| FBref's page details spread around               | No: only in `adapters/fbref`, checked by `npm run lint`                  |
| Large `switch` statements                        | No: there are none; aspects and rulers are tables                        |
| Long argument lists                              | One with 5, now 2; `npm run lint` allows 4                               |
| One storage class doing everything               | No: each saved item has one file for it, checked by `npm run lint`       |

Not done on purpose: automatic retries (they could spend credits, or bring on FBref's one-hour pause); classes for angles
and coordinates (`{ lat, lon }` and numbers in degrees are clear here); a domain folder with no page code at all (each
feature keeps its own drawing in `*-ui` folders, next to its rules).

## Steps

- [x] 1. Connect the repository to SonarQube Cloud; compare its first analysis with the baseline.
- [x] 2. `npm run metrics`: the table above from SonarQube Cloud, now and over time.
- [x] 3. Go through the issues: fix, or mark as accepted with a reason.
- [x] 4. Simplify the functions over 15.
- [x] 5. A limit in `npm run lint`: 20 branches (cyclomatic). Sonar's own rule needs an older TypeScript than ours, so its
      limit of 15 is checked by SonarQube Cloud.
