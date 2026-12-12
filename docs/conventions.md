# Conventions

How code is written here. Biome, the type check and the repo tests enforce most of it; review
checks the rest. Where code lives is in [architecture.md](architecture.md), how it is tested in
[testing.md](testing.md), the words to use in [CONTEXT.md](CONTEXT.md).

## Widget code

A widget is split in three (D-030):

- **Logic** in `public/<id>.js`: values, labels as translation keys (with tokens as
  `{ key, tokens }`), classes, enabled state, the settings with their defaults, which setting
  refetches or only redraws (`settingEffect`), the status text (`status`) and what a failed load
  shows (`failure`, on `WidgetKit.failureView`). Every module has `readConfig(settings)`; the page
  keeps the raw settings only to merge `settings.set` and passes the config on. A widget with a
  list of items has `view(items, …, config)`: one entry per item with everything the page shows,
  `null` for a part that is not there. Modules are pure: no DOM, no `Homey`, no timers or
  `Date.now()`; time comes in as a parameter. Export only what the page uses.
- **View and wiring** in the inline `<script>` of `index.html`: which elements exist, building
  them with `createElement` and `textContent`, translating the module's keys, DOM diffing (write
  only what changed), `Homey.ready`, settings, events, the tick and the state sync. A branch there
  that decides a value, label, class, enabled state or default belongs in the module.
- **Styles** in `public/style.css`, linked from the page's `<head>`.

The module is a plain script that works as a page global and as a Node module, kit helpers passed
in:

```js
((root, factory) => {
  if (typeof module === "object" && module.exports)
    module.exports = factory(require("./vendor/widget-kit.js"));
  else root.RainGraph = factory(root.WidgetKit);
})(globalThis, ({ pad }) => {
  // …
  return { readConfig, view };
});
```

Load it with `<script src="<id>.js">` after `vendor/widget-kit.js`, and declare its global for
that page in a `biome.json` override. A helper three or more widgets need goes into
`tooling/kit` and reaches the widgets with `pnpm kit:sync` (D-014); never edit a
`vendor/` copy. A helper two widgets share stays a copy in each. The aquarium follows the same
split with views per panel (D-031).

## Widget pages

- Every page starts with `<!doctype html>`, `<html lang="en">`, `<meta charset="utf-8">` and a
  viewport meta, and only references files inside its own `public/` folder. Homey injects the SDK
  and its CSS; never load them from a CDN.
- Call `Homey.ready()` exactly once. Pick one height strategy: a fixed or percentage `height` in
  `widget.compose.json`, or measure the content (not `body`, which loops with a
  ResizeObserver) and report it with `Homey.ready({ height })` and later `Homey.setHeight()`,
  only when it changed (`WidgetKit.createHeightReporter`). An aspect ratio is a percentage of the
  width (`"56.25%"` for 16:9). A widget that measures its content never puts `height: 100%` on
  `html` or `body`: the measured height then follows the viewport and can only grow.
- Tick only as often as the display changes, aligned to the second or minute, and not while the
  page is hidden (`WidgetKit.createTicker`, `isHidden`); poll data with `WidgetKit.createPoller`.
- Taps only: no hover, swipe or drag, which the dashboard uses for scrolling. Buttons are at
  least 44 px, icon-only buttons have an `aria-label`, and animation stops under
  `prefers-reduced-motion`.
- Open external links with `Homey.popup(url)`, never `target="_blank"`.
- Set `transparent` to `true` only when the widget needs no card behind it (the layout widgets,
  the rain graph, the forecast and the 5-day radar).

## Look

Colors, fonts and spacing come from Homey's `var(--homey-*)` variables, with `--homey-font-family`
for text. Homey marks dark mode with the `homey-dark-mode` class on `body`; use it when a variable
is not enough, never `prefers-color-scheme`. Don't draw a second card inside Homey's card.

The color setting offers Homey's own colors only: `default` (the text color), `blue`, `green`,
`orange` and `red`; Homey has no purple, so neither do we. In CSS, link the kit stylesheet
(`vendor/widget-kit.css`) and put the `color-<value>` class on the element: it sets `--accent`.
Where a widget sets the color from script (header, separator, rain graph), it maps the same values:

```js
const COLORS = new Map([
  ["default", ""], // inherits --homey-text-color
  ["blue", "var(--homey-color-blue)"],
  ["green", "var(--homey-color-green)"],
  ["orange", "var(--homey-color-orange)"],
  ["red", "var(--homey-color-red)"],
]);
```

Secondary text uses the kit's `--text-light`, not `opacity` and not `--homey-text-color-light`
(about 3:1 on white, below WCAG AA).

Use only the variables Athom documents (REQ-PLAT-018): the sandbox's Homey styles
(`tooling/sandbox/src/lib/homeyStyles.js`) define exactly those, with Athom's published palette
and grey scale, and `tests/repo/homey-variables.test.js` fails on any other name. Write them
without a fallback: Homey always defines them, and a fallback hides a typo. Homey's palette has
blue, green and red from `050` to `900`, orange only as `500`. For a line or a
border, `default` is a mono step such as `var(--homey-color-mono-300)`, which flips with the
theme. Text uses Homey's sizes (`--homey-font-size-small`, 14 px, is the smallest) with the
matching line height. Look a setting value up among the listed options only (a `Map` or
`Object.hasOwn`), so a value named like an object property falls back to the default.

## Settings

- Setting ids are camelCase and frozen once the app is in the store (D-008).
- A **shared setting** (`size`, `color`, `horizontalAlignment`, `fontWeight`, `clockFormat`)
  is copied from a widget that already has it: same label and options, only the default may
  differ. The repo tests fail when they drift (D-010).
- Labels, options and hints are in English and Dutch, in sentence case. Every `text` and `number`
  setting has a hint; a dropdown or checkbox only when its label is not enough.

## Text and translations

- Every text a user sees exists in `en` and `nl` (D-010): names, descriptions and settings in
  `widget.compose.json`, the widget's own text in `locales/<lang>.json` under
  `widgets.<widget id>.<key>` (`common.<key>` for text several widgets of an app share).
- Pages translate with `WidgetKit.createTranslator`; the video and the aquarium keep their own
  small translator (D-030). `tests/repo/locales.test.js` fails on a key nothing reads or a key
  the code names that is missing.
- No third-party brand in an app or widget name (D-002); "for YouTube videos" in a description
  is fine. Store text (README, description) follows [design/BRAND.md](../design/BRAND.md#store-text).

## Errors

- The Homey side validates every field it receives in `api.js` and throws before it stores
  anything; outbound requests go through one service with timeouts and size limits (D-006). A widget never
  sees a raw upstream response.
- A widget that fails to load keeps its last data and marks it offline, or shows a translated
  error that says it retries (`WidgetKit.failureView`). `console.error` is for the unexpected only.
- The aquarium's engine returns an error code for an action it refuses and leaves the save as it
  was.

## Security

Settings and remote data go into the DOM with `textContent` or through a lookup, never as HTML;
outbound hosts are a fixed list. `tests/repo/security.test.js` enforces both, and
[SECURITY.md](../SECURITY.md) has the threat model.

## Naming and size

- Widget ids are kebab-case and match the names in CONTEXT.md; a module's global is the
  PascalCase id (`rain-graph` → `RainGraph`); tests are `<id>.test.js` and `widget.test.js`.
- Commits follow Conventional Commits with the app as scope (`fix(clocks): …`).
- Split a file when it holds more than one subject, not at a line count: the aquarium's art is
  split by subject (D-031), while its scene stays one file because its parts share one state.
- A suppressed lint rule has a reason: `// biome-ignore lint/<group>/<rule>: <reason>`.
