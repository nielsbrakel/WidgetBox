# @homey-widgets/sandbox

Preview every Homey widget of a repository in the browser, without a Homey: an app picker, each
app's widgets grouped by category, a mock Homey SDK,
a settings editor built from each `widget.compose.json`, light and dark theme, every language of
the repository, preview widths, and debug scenarios per widget.

```sh
widget-sandbox                 # dev server on http://localhost:5173 (--port to change)
widget-sandbox build           # static copy in sandbox-dist/ (--out to change)
```

Run it from the repository root. The static build holds the UI plus a copy of every widget page
and locale, so any static host can serve it.

## App plugins

An app can add debug scenarios and answer its widgets' API calls with a `sandbox/index.js`. It runs
in the browser; keep `sandbox/` in the app's `.homeyignore`.

```js
export default {
  scenarios: {
    // per widget id; the first is "default", of type "mock"
    forecast: {
      default: { label: "Sunny", type: "mock" },
      offline: { label: "API down", type: "error" }, // every call fails
      ios: { label: "Simulate iOS", type: "mock", globals: { __SIMULATE_IOS__: true } },
    },
  },
  // Return undefined to get a placeholder answer.
  api({ widgetId, method, endpoint, body, scenarioId, scenario }) {
    if (widgetId === "forecast") return { temperature: 21 };
  },
};
```

`scenarioProblems(scenarios, widgetIds)` from `@homey-widgets/sandbox/scenarios` lists what is
wrong with a plugin's scenarios, and `categoryProblems(categories, widgetIds)` from
`@homey-widgets/sandbox/catalog` with the categories below, for a unit test.

## Categories

An app's `sandbox/categories.json` groups its widgets in the editor's list, in order. A widget no
category names shows under "Other". It is plain data, so moving widgets between apps is a change
to these files only.

```json
[
  { "id": "now", "label": "Now", "widgets": ["forecast"] },
  { "id": "maps", "label": { "en": "Maps", "nl": "Kaarten" }, "widgets": ["radar"] }
]
```

The app picker shows each app with widgets by the `name`, `description`, `brandColor` and
`assets/icon.svg` of its manifest. The URL holds the view (`?app=<folder>&widget=<id>&lang=en`),
so a link opens the same widget; with only one app the picker is skipped.
