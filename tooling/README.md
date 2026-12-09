# Homey widget tools

Developer tools for Homey Pro dashboard widgets, kept apart from the widget apps in this repository
so they can be published for other Homey developers (docs/decisions.md D-036). Each folder is one
npm package under the working scope `@homey-widgets`; they are `private` until the first release.

| Package                          | What it gives you                                                            |
| -------------------------------- | ---------------------------------------------------------------------------- |
| [workspace](workspace/README.md) | Finds Homey apps and widgets and reads `homey-widgets.config.json`           |
| [kit](kit/README.md)             | Small helpers for widget pages, and `widget-kit` to copy them into widgets   |
| [sandbox](sandbox/README.md)     | `widget-sandbox`: every widget in a browser with a mock Homey                |
| [test](test/README.md)           | `loadWidget`: a widget page in jsdom with a mocked Homey SDK                 |
| [release](release/README.md)     | `widget-release`: changesets to Homey versions, release plans, bundle checks |

## Rules

- A package never names an app, widget, brand or host of the repository it runs in, and never
  imports from outside its own folder except other `@homey-widgets` packages it declares.
  `tests/repo/tooling.test.js` checks both.
- What differs per repository comes from `homey-widgets.config.json` at its root, or from an
  app's own `sandbox/index.js`.
- New logic starts with a failing test next to it, like the rest of the repository.

## Publishing later

Split the folder into its own repository with `git subtree split --prefix=tooling`, pick the final
npm scope, drop `private`, and switch the widget repository's `workspace:*` dependencies to
published versions.
