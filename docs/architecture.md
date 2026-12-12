# Architecture

## Layout

```
WidgetBox/
├── apps/                      # the Pane widget apps: each folder is one Homey app
│   ├── com.nielsvanbrakel.widgetbox-clocks/
│   │   ├── .homeycompose/app.json   # source manifest (app.json is generated from it)
│   │   ├── app.js                   # Homey app process
│   │   ├── lib/                     # app-side modules, unit-tested
│   │   └── widgets/<id>/
│   │       ├── widget.compose.json  # settings, api routes
│   │       ├── api.js               # widget API on the Homey (optional)
│   │       ├── <id>.test.js         # unit tests of the logic module
│   │       ├── widget.test.js       # the page in jsdom (@homey-widgets/test)
│   │       └── public/              # what the dashboard webview loads
│   │           ├── index.html       # markup, view and wiring only
│   │           ├── style.css        # the widget's styles (D-030)
│   │           ├── <id>.js          # widget logic, pure, unit-tested (D-009, D-030)
│   │           └── vendor/          # GENERATED copies of the widget kit (D-014)
│   │   └── sandbox/index.js         # the app's sandbox scenarios and mock API (not shipped)
│   ├── com.nielsvanbrakel.widgetbox-{weather,layout,video}/
│   └── com.nielsvanbrakel.aquarium/ # Pane Play: Pocket Aquarium, a standalone game app (D-017)
├── tooling/                         # the developer tools, publishable on their own (D-036)
│   ├── workspace/                   # finds apps and widgets, reads homey-widgets.config.json
│   ├── kit/                         # shared widget helpers and `widget-kit sync|check`
│   ├── sandbox/                     # `widget-sandbox`: every widget with a fake Homey
│   ├── test/                        # loadWidget: a page in jsdom
│   └── release/                     # `widget-release`: versions, release plan, bundle checks
├── homey-widgets.config.json        # this repository's settings for the tools
├── scripts/                         # repo-only scripts (git hook installer)
├── tests/
│   ├── repo/                        # repo-wide checks: manifests, translations, security, tooling
│   ├── e2e/                         # Playwright specs against the sandbox
│   └── pages/                       # Playwright page objects
└── docs/                            # glossary, requirements, decisions, conventions, testing, releasing
```

## Dependency rules

- A Homey app's shipped code never imports from `tooling/`, another app or the repo root. It only
  contains vendored copies, so the folder can be packed and published on its own (D-003). Its
  tests and `sandbox/` (development only, in `.homeyignore`) may use `@homey-widgets/*`.
- `tooling/*` never imports from `apps/`, `tests/` or `scripts/` and never names an app, widget or
  brand of this repository; what differs per repository comes from `homey-widgets.config.json`
  or an app's `sandbox/index.js` (D-036, `tests/repo/tooling.test.js`).
- The tests may import from `tooling/*` and read app folders.

## How a widget runs

On a Homey, the dashboard loads `widgets/<id>/public/index.html` in a webview and injects a
`Homey` object: `Homey.ready()`, `Homey.getSettings()`, `Homey.on("settings.set")`,
`Homey.api()` for the widget's own routes in `api.js`, and `Homey.__()` for translations from
`locales/*.json`. `api.js` runs in the app process next to `app.js` and owns storage and outbound
requests (SECURITY.md).

The sandbox reproduces this: it reads every `widget.compose.json`, renders the settings form and
loads the widget page in an iframe with a fake `Homey` (`tooling/sandbox/src/lib/MockHomey.js`).

Inside a widget page, `public/<id>.js` holds the logic and the inline script of `index.html` the
view and wiring (D-030); [conventions.md](conventions.md#widget-code) has the rules.

## Sandbox

`tooling/sandbox` (`pnpm sandbox`, `pnpm sandbox:build`) is a Vite and React app that knows no
widget of this repository. Its Vite plugin (`scripts/vite-plugin.js`) gives the UI four virtual
modules: the apps with widgets from their manifests (`scripts/apps.js`), the registry of every
widget (`scripts/registry.js`, which also lists the copies for the static build), each app's
`sandbox/index.js` plugin, and the languages of `homey-widgets.config.json`. It opens on an app
picker (`AppPicker.jsx`); the editor then lists the open app's widgets in the categories of its
`sandbox/categories.json` (`src/lib/catalog.js`, D-037). `src/lib/` also holds the fake Homey (`MockHomey.js`), the
theme injection, the scenario checks and the responsive layout rules (`layout.js`);
`src/components/` the editor's parts. To give a widget mock data or debug scenarios: add them to its app's `sandbox/index.js`
(see `tooling/sandbox/README.md`) with a test next to it. Styles live in `src/index.css`, icons in
`Icons.jsx`; a component sets an inline style only for sizes it computes. The sandbox's own
interface is English only.

## Quality gates

The checks every change passes, and where each runs, are in [testing.md](testing.md#quality-gates).
