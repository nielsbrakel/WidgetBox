# Contributing to WidgetBox

Thanks for helping! This repository holds Pane, a small family of Homey dashboard widgets. Bugs, ideas and pull
requests are all welcome.

## Before you start

- **Bugs:** open an issue with the [bug form](https://github.com/nielsbrakel/WidgetBox/issues/new?template=bug_report.yml).
  Security problems go through [SECURITY.md](SECURITY.md), never a public issue.
- **Features:** open a [feature request](https://github.com/nielsbrakel/WidgetBox/issues/new?template=feature_request.yml) first.

Read [AGENTS.md](AGENTS.md) (ground rules), [docs/CONTEXT.md](docs/CONTEXT.md) (the words we use),
[docs/conventions.md](docs/conventions.md) (how code is written), [docs/testing.md](docs/testing.md)
and [docs/decisions.md](docs/decisions.md) (why things are the way they are) before changing code.

## Setup

You need Node 26 (see `.nvmrc`) and pnpm via Corepack.

```bash
corepack enable && pnpm install   # also installs the git hooks
pnpm sandbox                      # every widget in the browser with a fake Homey
pnpm exec playwright install chromium   # once, for e2e tests (or set PW_CHROMIUM_PATH)
```

To try an app on a real Homey: `cd apps/com.nielsvanbrakel.widgetbox-clocks && pnpm exec homey app run`.

## Workflow

1. Branch from `dev`.
2. Work test-first: write a failing unit test, make it pass, then clean up. Logic goes into small
   modules (`lib/` on the Homey side, `public/*.js` next to a widget) so it can be tested without a browser.
3. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) with an app
   scope where it fits: `fix(clocks): …`, `feat(weather): …`, `ci: …`. The commit-msg hook checks them.
4. Add a **changeset** for every app with a user-facing change: `pnpm changeset` (see
   [docs/releasing.md](docs/releasing.md)). Its text becomes the App Store changelog.
5. Run `pnpm check` (typecheck, lint, format, unit tests, Homey validation), and `pnpm test:e2e`
   if a widget or the sandbox changed. `pnpm format` fixes Markdown and YAML, `pnpm lint:fix` the
   rest. Mutation tests (`pnpm mutation`) run in CI when logic changes on `main`; run them locally when you change tests or
   logic, narrowed with `--mutate <file>`.
6. Maintainers merge into `dev` once step 5 passes; CI does not run for `dev`. `dev` goes to
   `main` through a pull request, where the full pipeline must pass (D-029).

**Outside contributors** open a pull request into `dev`. CI does not run for it, so a maintainer
checks it out and runs step 5 locally before merging.

**Dependabot** opens its pull requests against `main` (the default branch), so they get the full
pipeline. After merging one, a maintainer merges `main` back into `dev`.

## Hard rules

The ground rules in [AGENTS.md](AGENTS.md#ground-rules) apply to everyone: self-contained apps,
English and Dutch text, Homey's look, no HTML from data and no brand names in app or widget names.
