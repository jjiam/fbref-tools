# Working on this repository

- Changes go to `main` only through a pull request, never by a direct push. Merge one only when the owner says so, and both
  checks (`test` and `SonarCloud Code Analysis`) are green. The steps are in `README.md`, "Making a change".
- `npm run check` runs everything the `test` check does, except that `dist/` is up to date: run `npm run build` for that.
- How the code is organised, and which module may use which: `docs/architecture.md` (`npm run lint` checks it).
- Measuring: `npm run metrics` (SonarQube Cloud), `npm run mutate -- src/<file>.js` (do the tests notice faults),
  `npm run coverage`. Decisions behind them: `docs/code-quality.md`, `docs/test-quality.md`.
- Never put API keys in the repository, in tests or in fixtures.
