---
name: widgetbox
description: |
  WidgetBox widget work: adding or changing a widget, its settings, translations, height, styling,
  sandbox mocks, tests or store text. Points to the docs that hold the rules and lists the files
  a new widget touches. Read the `homey` skill for the Homey SDK itself.
---

# WidgetBox widgets

The rules live in the docs; read the one for the job before changing code:

| Job                                                              | Read                                                  |
| ---------------------------------------------------------------- | ----------------------------------------------------- |
| Widget code, pages, look, settings, translations, errors, naming | [docs/conventions.md](../../../docs/conventions.md)   |
| Where a file goes, how a widget runs, the sandbox                | [docs/architecture.md](../../../docs/architecture.md) |
| Writing tests, requirement ids, the release checklist            | [docs/testing.md](../../../docs/testing.md)           |
| What a widget must keep doing                                    | [docs/requirements.md](../../../docs/requirements.md) |
| Words for things                                                 | [docs/CONTEXT.md](../../../docs/CONTEXT.md)           |
| Icons, palette, store images and store text                      | [design/BRAND.md](../../../design/BRAND.md)           |
| Versions, changesets, publishing                                 | [docs/releasing.md](../../../docs/releasing.md)       |
| The aquarium game                                                | the `aquarium-widget-dev` skill                       |

## New widget

Done when `pnpm check` and `pnpm test:e2e` pass and every file below exists or is updated:

1. `widgets/<id>/widget.compose.json`: name, description and settings in `en` and `nl`, sentence
   case; shared settings copied from a widget that has them; `api` routes if there is an `api.js`.
2. `widgets/<id>/public/`: `index.html` (view and wiring), `style.css`, `<id>.js` (logic),
   `vendor/` from `pnpm kit:sync`; the module's global in a `biome.json` override.
3. `widgets/<id>/<id>.test.js` and `widget.test.js`, written first; the top-level `describe`
   names the requirement ids they prove.
4. `locales/en.json` and `nl.json` under `widgets.<id>`.
5. `preview-light.png` and `preview-dark.png` (1024×1024).
6. Requirement rows in `docs/requirements.md`, a scenario in `apps/sandbox/src/lib/scenarios.js`
   if the widget loads data, a spec or page object in `tests/e2e`, `tests/pages`.
7. The app's `README.txt` and `README.nl.txt` if the widget changes what the app is about, the
   apps table in `README.md`, and a changeset (`pnpm changeset`) with an `en:` and an `nl:` line.
