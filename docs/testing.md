# Testing

How WidgetBox is tested without a Homey (D-016), and the one check that needs one. What the
tests prove is listed in [requirements.md](requirements.md).

## Commands

| Command                                    | What it runs                                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `pnpm test`                                | Vitest: every unit, page and repo test                                                                |
| `pnpm test:watch`                          | The same in watch mode, for the red-green loop                                                        |
| `pnpm test:coverage`                       | Vitest with coverage of the logic modules: lines 95 %, statements 90 %, functions 95 %, branches 85 % |
| `pnpm check`                               | Typecheck, Biome, Prettier, knip, kit drift, `test:coverage` and `homey app validate` for every app   |
| `pnpm test:e2e`                            | Playwright against the sandbox (`PW_CHROMIUM_PATH` picks a preinstalled Chromium)                     |
| `pnpm exec playwright test tests/e2e/x.ts` | One spec; add `--grep @REQ-VID-004` for the tests of one requirement                                  |
| `pnpm test:bundle`                         | `homey app build` for every app, then no development files and each app within its size budget        |
| `pnpm mutation --mutate <file>`            | Stryker on the files you changed; the whole run takes about 45 minutes (D-025)                        |

Work reaches `dev` after `pnpm check` and `pnpm test:e2e` pass locally; CI runs only for `main`
(D-029). The git hooks run Biome, Prettier, the kit check and commitlint, never the tests.

## Layers

| Layer    | Where                                                                                                       | Use it for                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Unit     | `<id>.test.js` next to a widget, `lib/*.test.js`, `scripts/`, `packages/widget-kit`, `apps/sandbox/src/lib` | Logic modules (D-009, D-030): table tests of `readConfig`, `view` and the maths, in Node                     |
| Page     | `widgets/<id>/widget.test.js`                                                                               | The real `index.html` in jsdom with a mocked Homey (`tests/helpers/loadWidget.js`): wiring, timers, settings |
| Repo     | `tests/repo/`                                                                                               | Rules over every app read as files: manifests, translations, locale keys, security, motion, requirement ids  |
| E2E      | `tests/e2e/*.spec.ts`, page objects in `tests/pages/`                                                       | Widgets in a real browser in the sandbox: layout, CSS, iframes, accessibility (axe), the widget contract     |
| Mutation | `pnpm mutation`, `mutation.yml` on `main`                                                                   | Whether the unit tests notice a changed line; fails below a 90 % score (D-035)                               |
| Manual   | [Release checklist](#release-checklist)                                                                     | What only a Homey can show: the Homey app on Android and iOS, sound, real data                               |

The [quality gates](#quality-gates) below say where each of these runs.

## Conventions

- **Test first.** New logic starts with a failing test, a bug fix with a test that reproduces it.
- **Logic in modules.** Code that needs a test lives in `lib/` or `widgets/<id>/public/<id>.js`,
  not in inline `<script>` (D-009); [conventions.md](conventions.md#widget-code) has the split.
- **Time is passed in.** Modules take `now`; page tests use `vi.useFakeTimers()`, e2e tests
  `page.clock`. Unit tests run in `Europe/Amsterdam` (`vitest.config.js`), so a summer-time case
  names its instant. E2E tests never sleep: they wait for a state.
- **The fake Homey** (`apps/sandbox/src/lib/MockHomey.js`) translates from the app's locales,
  records missing keys and counts `Homey.ready()` calls; `tests/e2e/widget-contract.spec.ts`
  fails a widget that misses a key, calls ready twice or throws, in English and Dutch.
- **Page tests** only inline `<script src="…"></script>` tags (`loadWidget` throws on other
  forms) and load no CSS: whether something shows or hides is an e2e question.
- **E2E page objects** extend `SandboxPage` (`selectWidget`, `setSettingSelect`,
  `setSettingCheckbox`, `setSettingInput`) and expose elements as getters.
- **An e2e test waits until the widget is ready** (its content shows, or `waitForWidgetReload()`)
  before it changes a setting: a change that arrives after the widget read its settings but
  before it listens for `settings.set` is lost.

### Requirement ids

A test proves a requirement by naming its id from [requirements.md](requirements.md):

- Vitest: the top-level `describe` starts with the ids, as in
  `describe("REQ-TMR-002 stepper and step", …)`.
- Playwright: a tag on the `test.describe` or the `test`, so titles stay readable:
  `test.describe("Video App", { tag: ["@REQ-VID-001"] }, …)`.

`tests/repo/requirements.test.js` reads both from the source text and fails when an Active
requirement has no test, a test names an unknown or Planned id, or a Manual requirement does not
say how to check it. A skipped, todo or fixme test names nothing, and no test file may call
`describe`, `it` or `test` with `.skip(`, `.only(` or `.fixme(`, also not `test.skip(condition)`
inside a test. The scan reads the source text, so `skipIf`/`runIf` (which run where their
condition allows) and a call through another name pass it; don't use them to hold a test back.
A new requirement gets the next free number in its group and stays Planned until a test names it.

## Quality gates

| Gate              | Where                                               | What it catches                                                                                 |
| ----------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| TypeScript        | `pnpm typecheck` (in `check:static`)                | strict types in the Playwright tests; JSDoc and null checks in the logic modules (D-024)        |
| Biome, knip       | `pnpm check:static`, pre-commit                     | lint, format (also inline widget scripts), undeclared globals, dead code                        |
| Prettier          | `pnpm format:check` (in `check:static`), pre-commit | Markdown and YAML formatting (D-027)                                                            |
| Vitest            | `pnpm test:coverage`                                | modules, widget pages in jsdom, repo-wide checks (`tests/repo`)                                 |
| Homey CLI         | `pnpm validate`                                     | manifest errors; CI also fails when `app.json` drifts from compose                              |
| Bundle check      | `pnpm test:bundle`                                  | dev files in a build, size over budget                                                          |
| Kit drift         | `pnpm kit:check`                                    | edited or stale vendored copies                                                                 |
| Playwright        | `pnpm test:e2e`                                     | widgets in the sandbox, light and dark, accessibility                                           |
| Workflow lint     | CI                                                  | actionlint, zizmor                                                                              |
| Commit messages   | `commit-msg` hook, CI (`commitlint`)                | messages that are not Conventional Commits with an app or area scope                            |
| Dependency review | CI, pull requests (`dependency-review`)             | a pull request that adds a dependency with a moderate or worse advisory, or an unlisted licence |
| Stryker           | `pnpm mutation`, `mutation.yml` on `main`           | tests that run code without checking it; fails below a 90 % score (D-035)                       |
| Dependency audit  | nightly                                             | known advisories in every dependency, development tools included (D-026)                        |
| CodeQL, gitleaks  | `security.yml` (`security-ok`)                      | JavaScript and workflow security flaws, secrets in the git history (D-026)                      |
| OpenSSF Scorecard | `scorecard.yml`, weekly                             | supply-chain practices of the repository (D-026)                                                |

### Mutation runs

- **The gate is the whole run.** `pnpm mutation`, as `mutation.yml` runs it, fails when the score
  over every mutated file together is below 90 (`break`, D-035). The per-file colours in
  `reports/mutation/mutation.html` only mark files: green from 90 (`high`), red below 60 (`low`).
- **A narrowed run scores only its files.** `pnpm mutation --mutate <file>` fails when the files
  named are below 90 together. It is the quick check for a change, not a stand-in for the gate:
  a whole run can pass with one file under 90, and a narrowed run that passes says nothing about
  the other files. Look at each changed file's own score in the report.
- **A fresh score needs `--force`.** The incremental file (`reports/mutation/`) reuses results
  for code and tests that did not change, and can keep an old "Survived" for a static mutant. A
  score that goes into D-035 comes from a run with `--force` (or with the file deleted).
- **Delete `.stryker-tmp/` after an interrupted run.** Stryker copies the repository there
  (git-ignored) and removes it only when it finishes. A leftover copy holds every test and page,
  so a repo test that walks the tree, or a sandbox started from the wrong folder, can read stale
  files and pass when it should not.

## Release checklist

Before an app goes to Live (D-016, REQ-PLAT-017), install it on a Homey Pro
(`cd apps/<id> && pnpm exec homey app install`) and check each of its widgets in the Homey app on
Android, on iOS and in the web app, in light and dark:

| #   | Check                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------- |
| 1   | The widget appears in the widget picker with its preview, and shows at once when placed                 |
| 2   | Every setting changes the widget; a narrow and a wide column both fit without clipping                  |
| 3   | Lock the screen for a few minutes and come back: clocks show the right time, timers the right time left |
| 4   | Timer: with Play sound on, a finished timer beeps once (REQ-TMR-004)                                    |
| 5   | Timer and stopwatch: a change on one screen shows on another                                            |
| 6   | Weather: real data for your location; outside the Netherlands and Belgium the rain graph says so        |
| 7   | Video and weather map: they play on Android and in the web app, and show their notice on iOS            |
| 8   | Aquarium: Lighting and Animation change the tank (REQ-AQ-010)                                           |
| 9   | The app's store page: name, description, images and changelog in English and Dutch                      |
