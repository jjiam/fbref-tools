# Working on this repository

- **`main` is the stable version in use; `develop` is where work comes together** (the owner's decision, 2026-12-25). Changes go to
  `develop` by pull request, and from `develop` to `main` by pull request when the owner calls it stable. Never straight to
  `main`, not even urgent repairs. Merge only when the owner says so, and both checks (`test` and `SonarCloud Code Analysis`)
  are green. The steps are in `docs/guide.md`, "Making a change".
- `npm run check` runs everything the `test` check does, except that `dist/` is up to date: run `npm run build` for that.
- **A change of how something looks**: show the owner a picture before building it, change only what was asked, and run
  `npm run compare`: it lists everything that moved, changed size or looks different.
- How the code is organised, and which module may use which: `docs/architecture.md` (`npm run lint` checks it).
- Measuring: `npm run metrics` (SonarQube Cloud), `npm run mutate -- src/<file>.js` (do the tests notice faults),
  `npm run coverage`. Decisions behind them: `docs/code-quality.md`, `docs/test-quality.md`.
- **Stable since 3.4.1** (the owner's word, 2026-12-25). An update must keep what is saved and backups made since then:
  a change of shape or of an item's name carries the old data over, with a test. The script's name and namespace
  (`src/header.txt`) stay. Ask the owner before anything that would lose data or need a purge.
- The repository was called `fbref-tools` until 3.4.2 and got a neutral name and front page, so that searches for FBref don't
  bring it up: keep `README.md`, the description and pull request titles free of site names. Never create a repository with
  the old name: GitHub forwards it. `dist/fbref-tools.user.js`, `app: 'fbref-tools'` in backups and the script's name stay.
- Never put API keys in the repository, in tests or in fixtures.
