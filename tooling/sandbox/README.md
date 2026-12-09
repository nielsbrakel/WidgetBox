# @homey-widgets/sandbox

Preview every Homey widget of a repository in the browser, without a Homey: a mock Homey SDK,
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
wrong with a plugin's scenarios, for a unit test next to it.
