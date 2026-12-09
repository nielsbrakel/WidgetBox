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
└── docs/                            # glossary, requirements, decisions, conventions, testing, releasing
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

Inside a widget page, `public/<id>.js` holds the logic and the inline script of `index.html` the
view and wiring (D-030); [conventions.md](conventions.md#widget-code) has the rules.

## Sandbox

`apps/sandbox` is a Vite and React app. `scripts/registry.js` reads every app's compose files into
`src/registry.json` (generated, git-ignored) and copies the widgets for the static build.
`src/lib/` holds the fake Homey (`MockHomey.js`), the theme injection, the debug scenarios, the
responsive layout rules (`layout.js`) and per-app mocks in `src/lib/mocks/`; `src/components/`
the editor's parts. To give a widget mock data: add `src/lib/mocks/<app>Mocks.js` with a test,
route the widget's `Homey.api()` calls to it in `MockHomey.js`, and list its scenarios in
`src/lib/scenarios.js`. Styles live in `src/index.css`, icons in `Icons.jsx`; a component sets an
inline style only for sizes it computes. The sandbox's own interface is English only.

## Quality gates

The checks every change passes, and where each runs, are in [testing.md](testing.md#quality-gates).
