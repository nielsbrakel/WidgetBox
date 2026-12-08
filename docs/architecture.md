# Architecture

## Layout

```
WidgetBox/
├── apps/                      # deployables: each folder is one Homey app, or the sandbox
│   ├── com.nielsvanbrakel.widgetbox-clocks/
│   │   ├── .homeycompose/app.json   # source manifest (app.json is generated from it)
│   │   ├── app.js                   # Homey app process
│   │   ├── lib/                     # app-side modules, unit-tested
│   │   └── widgets/<id>/
│   │       ├── widget.compose.json  # settings, api routes
│   │       ├── api.js               # widget API on the Homey (optional)
│   │       ├── <id>.test.js         # unit tests of the logic module
│   │       ├── widget.test.js       # the page in jsdom (tests/helpers/loadWidget.js)
│   │       └── public/              # what the dashboard webview loads
│   │           ├── index.html       # markup, view and wiring only
│   │           ├── style.css        # the widget's styles (D-030)
│   │           ├── <id>.js          # widget logic, pure, unit-tested (D-009, D-030)
│   │           └── vendor/          # GENERATED copies of packages/widget-kit (D-014)
│   ├── com.nielsvanbrakel.widgetbox-{weather,layout,video}/
│   ├── com.nielsvanbrakel.aquarium/ # Pocket Aquarium, a standalone game app (D-017)
│   └── sandbox/                     # Vite app: every widget with a fake Homey
├── packages/
│   └── widget-kit/                  # shared widget helpers, source of the vendored copies
├── scripts/                         # repo tooling (kit sync, release, bundle checks), tested
├── tests/
│   ├── repo/                        # repo-wide checks: manifests, translations, security
│   ├── helpers/                     # shared test helpers (loadWidget: a page in jsdom)
│   ├── e2e/                         # Playwright specs against the sandbox
│   └── pages/                       # Playwright page objects
└── docs/                            # glossary, decisions, releasing, this file
```

## Dependency rules

- A Homey app never imports from `packages/`, another app or the repo root. It only contains
  vendored copies, so the folder can be packed and published on its own (D-003).
- `packages/*` never imports from `apps/`.
- The sandbox and the tests may import from `packages/*` and read app folders.

## How a widget runs

On a Homey, the dashboard loads `widgets/<id>/public/index.html` in a webview and injects a
`Homey` object: `Homey.ready()`, `Homey.getSettings()`, `Homey.on("settings.set")`,
`Homey.api()` for the widget's own routes in `api.js`, and `Homey.__()` for translations from
`locales/*.json`. `api.js` runs in the app process next to `app.js` and owns storage and outbound
requests (SECURITY.md).

The sandbox reproduces this: it reads every `widget.compose.json`, renders the settings form and
loads the widget page in an iframe with a fake `Homey` (`apps/sandbox/src/lib/MockHomey.js`).

Inside a widget page the boundary is D-030. The logic module `public/<id>.js` gives values, labels
(translation keys), classes, enabled state and the settings with their defaults: every module has
`readConfig(settings)`, and the page passes its result on, never the raw settings. Lists of items
come as a view (`Timer.view`, `Stopwatch.view`): one entry per item with everything the page
shows. The inline script in `index.html` is the view and the wiring: which elements exist, HTML
templates, translating keys, DOM diffing (write only what changed, rebuild when an item's layout
changed), `Homey`, events, ticks and the state sync.

## Quality gates

| Gate              | Where                                               | What it catches                                                                          |
| ----------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| TypeScript        | `pnpm typecheck` (in `check:static`)                | strict types in the Playwright tests; JSDoc and null checks in the logic modules (D-024) |
| Biome, knip       | `pnpm check:static`, pre-commit                     | lint, format (also inline widget scripts), undeclared globals, dead code                 |
| Prettier          | `pnpm format:check` (in `check:static`), pre-commit | Markdown and YAML formatting (D-027)                                                     |
| Vitest            | `pnpm test:coverage`                                | modules, widget pages in jsdom, repo-wide checks (`tests/repo`)                          |
| Homey CLI         | `pnpm validate`                                     | manifest errors; CI also fails when `app.json` drifts from compose                       |
| Bundle check      | `pnpm test:bundle`                                  | dev files in a build, size over budget                                                   |
| Kit drift         | `pnpm kit:check`                                    | edited or stale vendored copies                                                          |
| Playwright        | `pnpm test:e2e`                                     | widgets in the sandbox, light and dark, accessibility                                    |
| Workflow lint     | CI                                                  | actionlint, zizmor                                                                       |
| Stryker           | `pnpm mutation`, `mutation.yml` on `main`           | tests that run code without checking it; fails below a 60 % score (D-025)                |
| Dependency audit  | nightly                                             | known advisories in every dependency, development tools included (D-026)                 |
| CodeQL, gitleaks  | `security.yml` (`security-ok`)                      | JavaScript and workflow security flaws, secrets in the git history (D-026)               |
| OpenSSF Scorecard | `scorecard.yml`, weekly                             | supply-chain practices of the repository (D-026)                                         |
