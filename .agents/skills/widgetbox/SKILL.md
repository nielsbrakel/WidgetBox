---
name: widgetbox
description: |
  WidgetBox-specific patterns and standards for building Homey dashboard widgets.
  Covers settings conventions, height strategies, init patterns, shared CSS,
  and code structure used across all WidgetBox apps.

  Use when: creating new widgets, modifying existing widgets, adding settings,
  handling height/sizing, styling with shared CSS, or standardizing code patterns.
---

# WidgetBox Widget Development Skill

Standards and patterns for all WidgetBox Homey dashboard widgets. This skill extends the `homey` skill with project-specific conventions.

> **Prerequisites**: Read the `homey` skill first for general Homey widget development.

## Apps Overview

Widgets are grouped into five apps by theme. Grouping keeps the number of installed apps (and their storage on a Homey) low, while each app stays focused on one concept (App Store guideline 2.1.3: no catch-all apps). Do not merge unrelated themes into one app, and keep third-party embeds out of apps that do not need them.

| App (en / nl)                                | ID                                     | Widgets                                                                                                              | Category | Brand color |
| -------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| WidgetBox Clocks & Timers / Klokken & Timers | `com.nielsvanbrakel.widgetbox-clocks`  | analog-clock, binary-clock, digital-clock, flip-clock, word-clock-grid, word-clock-sentence, stopwatch, timer        | tools    | `#6236D9`   |
| WidgetBox Weather / Weer                     | `com.nielsvanbrakel.widgetbox-weather` | rain-graph, rain-radar, rain-radar-5day, daily-forecast, station (Buienradar data, NL/BE), weather-map (Windy embed) | internet | `#0A6FC2`   |
| WidgetBox Layout / Lay-out                   | `com.nielsvanbrakel.widgetbox-layout`  | header, separator, spacer                                                                                            | tools    | `#0F7A5C`   |
| WidgetBox Video                              | `com.nielsvanbrakel.widgetbox-video`   | video (YouTube player)                                                                                               | video    | `#D1401A`   |
| Pocket Aquarium (standalone game)            | `com.nielsvanbrakel.aquarium`          | aquarium                                                                                                             | tools    | `#00796B`   |

Naming rules: never put a third-party brand (YouTube, Buienradar, Windy) in an app or widget name; "for YouTube videos" or "data from Buienradar" in text is fine. App names stay at four words or fewer and never contain "Homey" or "Athom".

---

## Publishing & Versioning

### Versioning and releases

Every app has its **own, independent version**, set by changesets, never by hand (D-012). A pull request that changes what users of an app see adds a changeset (`pnpm changeset`) with one `en:` and one `nl:` line; those lines become the App Store changelog. Use semver: patch for fixes, minor for new widgets or settings, major when a published widget or setting id would break.

Merging to `main` opens a version pull request; merging that tags the apps and uploads them with the Homey CLI after the owner approves. The full flow and the manual fallback are in `docs/releasing.md`. `tests/repo/apps.test.js` fails when `package.json`, `.homeycompose/app.json`, `app.json` and `.homeychangelog.json` disagree.

After an upload, submit the build for certification in the Homey Developer Tools and explain in the submission note why the app is separate from similar apps (for Weather: what it adds over the official Buienradar app).

### Asset Standards

`homey app validate --level publish` requires these per app:

- `assets/icon.svg`: one icon per app, line style (strokes, `fill="none"`, no background), 960x960 viewBox using the full canvas (content within 40-920), `stroke-width="44"` with round caps and joins, and at most one small solid dot as an accent, so all icons read as one family. Check them with `design/app-icons/preview.html`. See `design/BRAND.md`.
- `assets/images/small.jpg` (250x175), `large.jpg` (500x350), `xlarge.jpg` (1000x700): the app's real widgets on a realistic dashboard, no logos, no generic AI art. Export as JPG (quality about 82) to keep the app small on the Homey.
- `README.txt` plus `README.nl.txt` (the description is translated, so the README must be too), and `name`, `description` and `tags` in `en` and `nl`.
- `brandColor`: one hue per app from the family palette in `design/store-images/brand.mjs` (and `design/BRAND.md`), at least 4.5:1 contrast against white.
- Widget previews (`preview-light.png`, `preview-dark.png`): 1024x1024, transparent, simple shapes and no text, made with the Athom Figma widget preview template.

The store images are rendered from the sandbox by `design/store-images/render.mjs` (start `pnpm sandbox` first): it captures the real widgets with Playwright at a frozen 10:09, places them on a dashboard tinted with the app's brand color (`scenes.mjs` says which widgets go where), and writes all three JPGs. Re-run it after a visible widget change.

---

## Standard Settings

### Size Setting

Most widgets support a `size` dropdown with these standard values:

```json
{
  "id": "size",
  "type": "dropdown",
  "label": { "en": "Size", "nl": "Grootte" },
  "value": "medium",
  "values": [
    { "id": "xsmall", "label": { "en": "Extra Small", "nl": "Extra klein" } },
    { "id": "small", "label": { "en": "Small", "nl": "Klein" } },
    { "id": "medium", "label": { "en": "Medium", "nl": "Gemiddeld" } },
    { "id": "large", "label": { "en": "Large", "nl": "Groot" } },
    { "id": "xlarge", "label": { "en": "Extra Large", "nl": "Extra groot" } }
  ]
}
```

**Used by:** All clock widgets.

### Color Setting

Color dropdowns use Homey's built-in color palette:

```json
{
  "id": "color",
  "type": "dropdown",
  "label": { "en": "Color", "nl": "Kleur" },
  "value": "default",
  "values": [
    { "id": "default", "label": { "en": "Default", "nl": "Standaard" } },
    { "id": "blue", "label": { "en": "Blue", "nl": "Blauw" } },
    { "id": "green", "label": { "en": "Green", "nl": "Groen" } },
    { "id": "orange", "label": { "en": "Orange", "nl": "Oranje" } },
    { "id": "red", "label": { "en": "Red", "nl": "Rood" } },
    { "id": "purple", "label": { "en": "Purple", "nl": "Paars" } }
  ]
}
```

Map `"default"` to `var(--homey-text-color)` and named colors to `var(--homey-color-{name}-500, <hex fallback>)`. See "Color Mapping Pattern" below for the exact map.

### Horizontal Alignment

```json
{
  "id": "horizontalAlignment",
  "type": "dropdown",
  "label": { "en": "Horizontal Alignment", "nl": "Horizontale uitlijning" },
  "value": "center",
  "values": [
    { "id": "left", "label": { "en": "Left", "nl": "Links" } },
    { "id": "center", "label": { "en": "Center", "nl": "Midden" } },
    { "id": "right", "label": { "en": "Right", "nl": "Rechts" } }
  ]
}
```

### Clock Format

```json
{
  "id": "clockFormat",
  "type": "dropdown",
  "label": { "en": "Time Format", "nl": "Tijdformaat" },
  "value": "24",
  "values": [
    { "id": "24", "label": { "en": "24-hour", "nl": "24-uur" } },
    { "id": "12", "label": { "en": "12-hour", "nl": "12-uur" } }
  ]
}
```

### Aspect Ratio (for iframe/embed widgets)

```json
{
  "id": "aspectRatio",
  "type": "dropdown",
  "label": { "en": "Aspect Ratio", "nl": "Beeldverhouding" },
  "value": "16:9",
  "values": [
    { "id": "1:1", "label": { "en": "Square (1:1)" } },
    { "id": "4:3", "label": { "en": "4:3" } },
    { "id": "16:9", "label": { "en": "16:9 (Default)" } },
    { "id": "9:16", "label": { "en": "Portrait (9:16)" } },
    { "id": "21:9", "label": { "en": "Ultrawide (21:9)" } },
    { "id": "3:1", "label": { "en": "Panoramic (3:1)" } }
  ]
}
```

### Setting Hints

Use the `hint` property to add explanation text to settings that may not be immediately clear to the user. Always provide bilingual hints (en + nl). Use hints for:

- Text/number inputs where the expected format isn't obvious (e.g. coordinates, IDs)
- Settings whose effect is non-trivial or could be confusing
- Settings that interact with other settings

```json
{
  "id": "lat",
  "type": "text",
  "label": { "en": "Latitude", "nl": "Breedtegraad" },
  "hint": {
    "en": "Enter the latitude of your location (e.g. 52.1326)",
    "nl": "Voer de breedtegraad van je locatie in (bijv. 52.1326)"
  },
  "value": "52.1326"
}
```

> **Rule**: Always add a `hint` to `text` and `number` settings. For `dropdown` and `checkbox` settings, only add a hint if the label alone doesn't sufficiently explain what the setting does.

---

## Height Strategies

Pick ONE: a fixed/percentage `height` in `widget.compose.json`, OR runtime `Homey.ready({ height })` + `Homey.setHeight()`. Never both.

### 1. Content-Based Height (clocks, stopwatch, timer, station, daily-forecast, header)

Measure the content (not `body`, to avoid ResizeObserver feedback loops) and only report changes:

```javascript
let lastHeight = 0;
function reportHeight() {
  const h = Math.ceil(document.getElementById("widget").getBoundingClientRect().height);
  if (h === lastHeight) return;
  lastHeight = h;
  Homey.setHeight(h);
}
new ResizeObserver(reportHeight).observe(document.getElementById("widget"));
```

Never put `height: 100%` on `html`/`body` for content-based widgets: the measured height then follows the viewport and can only grow.

### 2. Aspect Ratio Height (video, weather map, rain graph)

Pass a percentage of the widget width, e.g. `Homey.ready({ height: "56.25%" })` for 16:9, and `Homey.setHeight("75%")` when the aspect ratio setting changes.

---

## Init Pattern

```javascript
window.onHomeyReady = async (Homey) => {
  const settings = Homey.getSettings() ?? {};
  const widgetId = await Homey.getWidgetInstanceId(); // may be a Promise
  render(settings);
  Homey.on("settings.set", (key, value) => {
    /* update only what changed */
  });
  Homey.ready({ height: measure() }); // exactly once
};
```

Rules:

- Call `Homey.ready()` exactly once; later size changes go through `Homey.setHeight()`.
- Align ticks to the second/minute boundary, tick only as often as the display changes, and pause on `document.visibilityState === "hidden"` (resync on visible).
- Widget API routes must be declared in `widget.compose.json` `"api"` or `api.js` is unreachable on a real Homey (the sandbox mock does not catch this; unit-test that compose `api` keys match `api.js` exports).
- Only `widgets/<id>/public/` is served to the webview: never reference files outside it. Never load the Homey SDK from a CDN; Homey injects it.
- Open external links with `Homey.popup(url)`, never `target="_blank"`.
- Touch first: no hover-only or swipe-only interactions, touch targets >= 44px, `aria-label` on icon-only buttons, respect `prefers-reduced-motion`.
- Every page starts with `<!doctype html>`, `<html lang="en">`, `<meta charset="utf-8">` and a viewport meta.

---

## Styling

Each widget keeps its CSS in `public/style.css`, linked from the `<head>` of `public/index.html` (Homey serves only `public/`; D-030). Widgets that are not split up yet still have an inline `<style>`; move it out when you work on them. Shared JavaScript helpers (height reporting, tickers that pause when hidden, translation with fallbacks or `{token}`s with `createTranslator`, the page's language with `readLanguage`, "HH:MM" with `formatClock`, content width, polling data on an interval with `createPoller`, error codes to messages with `errorKey`, stale-or-error after a failed load with `failureView`) come from `packages/widget-kit`: load `<script src="vendor/widget-kit.js"></script>` before the widget script, run `pnpm kit:sync` to copy it in, and never edit the vendored copy (D-014). Use `var(--homey-*)` variables for colors, fonts and spacing so light and dark mode work automatically. Homey marks dark mode with the `homey-dark-mode` class on `body`; use `.homey-dark-mode` selectors when a variable is not enough and never `prefers-color-scheme`. Use `--homey-font-family` and don't override it with your own font stacks. Don't draw a second card inside Homey's card.

### Widget code (D-030)

- **Logic** goes in `public/<id>.js`: values, labels (translation keys, with tokens as `{ key, tokens }`), classes, enabled state, the settings with their defaults, which setting refetches or only redraws (`settingEffect`), the status text (`status`) and what a failed load shows (`failure`, on `WidgetKit.failureView`). Every module has `readConfig(settings)`; the page keeps the raw settings only to merge `settings.set` and passes the config on. A widget with a list of items has `view(items, …, config)`: one entry per item with everything the page shows (classes, name, texts, which buttons and whether each is disabled, null for a part that is not there). Pure functions: no DOM, no `Homey`, no timers or `Date.now()`; time comes in as a parameter (`now`, a `Date`, or a `WidgetKit.readClock()` reading). Export only what the page uses; test the rest through it. The file is a plain script in the shape of `widget-kit.js`: `((root, factory) => { if (typeof module === "object" && module.exports) module.exports = factory(require("./vendor/widget-kit.js")); else root.<PascalCaseId> = factory(root.WidgetKit); })(globalThis, ({ pad }) => { ...; return { ... }; });` (without the kit argument when the module needs no kit helper). Load it with `<script src="<id>.js">` after `vendor/widget-kit.js` and declare `<PascalCaseId>` for that page in a `biome.json` override.
- **View and wiring** stay in the inline `<script>` of `index.html`: which elements exist, building them (`createElement` and `textContent`, never `innerHTML`), translating the module's keys, DOM diffing (write only what changed; rebuild when the module's view of an item no longer matches the DOM), element lookups, `Homey.ready`, settings, events, the tick and the state sync. When a branch there decides a value, label, class, enabled state or default, it belongs in the module. Building elements stays out of the module.
- **Tests**: `widgets/<id>/<id>.test.js` loads the module with `createRequire(import.meta.url)("./public/<id>.js")` and table-tests the logic; `widgets/<id>/widget.test.js` runs the real page in jsdom with `loadWidget(import.meta.dirname, { settings, api, language })` from `tests/helpers/loadWidget.js`. Unit tests run in `Europe/Amsterdam` (vitest.config.js), so DST cases use explicit instants.
- A helper that three or more widgets need goes into `packages/widget-kit` (`pnpm kit:sync`), such as `readClock`, `pad`, `readLanguage`, `formatClock`, `spokenTime`, `isHidden`, `failureView` and `createTranslator` (the one translator: `t(key, fallback, tokens)` or `t(key, tokens)`). A helper only two widgets share stays a copy in each, such as `act`, `reconcileCount` and `clampInt` in the timer and stopwatch, `fitScale` in the flip and digital clocks, `resolveLanguage` in the word clocks and `lookup` in the rain graph and weather map.
- `tests/helpers/loadWidget.js` inlines only `<script src="…"></script>` tags (it throws on other forms) and does not load `style.css`: a page test cannot assert what CSS shows or hides; the e2e tests do.

---

## Widget Transparency

| Widget Type                                         | `transparent` | Rationale                                        |
| --------------------------------------------------- | ------------- | ------------------------------------------------ |
| Clock widgets                                       | `false`       | Card background for readability                  |
| Stopwatch, Timer                                    | `false`       | Card background for readability                  |
| Spacer                                              | `true`        | Invisible spacing element, blends with dashboard |
| Embed widgets (rain-radar-5day, weather map, video) | not set       | Iframe handles its own background                |

---

## Color Mapping Pattern

WidgetBox has one color system: Homey palette variables with a hex fallback. The same map is in `.agents/skills/widget-settings-conventions/SKILL.md`; keep the two in sync.

```javascript
const COLOR_MAP = {
  default: "", // inherit var(--homey-text-color) from the stylesheet
  blue: "var(--homey-color-blue-500, #0099ff)",
  green: "var(--homey-color-green-500, #26c281)",
  orange: "var(--homey-color-orange-500, #ff9500)",
  red: "var(--homey-color-red-500, #ff3b30)",
  purple: "var(--homey-color-purple-500, #a855f7)",
};
```

- Homey has no purple palette variable, so purple always uses its fallback.
- For lines and borders, `default` is a mono step such as `var(--homey-color-mono-300, #b3b3b3)`, which flips with light and dark mode.
- Never hardcode Tailwind or Material hex values, and never use `prefers-color-scheme`; Homey sets the `homey-dark-mode` class and updates the variables.

---

## Translations

All runtime text in widgets must use `Homey.__()` with keys defined in `locales/en.json` and `locales/nl.json`.

### Translation key structure

Keys live under `widgets.<widgetId>.<key>`:

```json
{
  "widgets": {
    "rain-graph": {
      "loading": "Loading...",
      "noRain": "No rain expected",
      "error": "Something went wrong"
    },
    "stopwatch": {
      "addStopwatch": "Add Stopwatch",
      "lap": "Lap"
    }
  }
}
```

### Helper pattern

```javascript
const __ = (key) => Homey.__(`widgets.my-widget.${key}`) ?? key;
```

### Rules

- **Never hardcode user-facing text** — always use translation calls
- **Both `en.json` and `nl.json` are required** in every app's `locales/` directory
- Each locale file contains translations for one language only (filename = language)
- Widgets without runtime text still need empty widget entries in locale files

---

## Documentation Maintenance

### When to update

| Trigger                          | What to update                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| New widget added                 | App's `README.txt`, monorepo `README.md` apps table, this skill's Apps Overview table |
| Widget removed                   | App's `README.txt`, monorepo `README.md` apps table, this skill's Apps Overview table |
| Major feature change to a widget | App's `README.txt` (update feature description)                                       |
| New app added to monorepo        | New `README.txt`, monorepo `README.md`, this skill's Apps Overview table              |
| App removed from monorepo        | Remove `README.txt`, update monorepo `README.md`, this skill's Apps Overview table    |

### README.txt format rules

- **Plain text only** — no markdown, no URLs, no changelogs
- **No app name** in the text — it already appears above the README on the store page
- **Describe possibilities** — write a friendly story, not a technical spec
- Every `README.txt` starts with the **shared WidgetBox intro sentence** (see below)
- Every `README.txt` has a natural Dutch `README.nl.txt` next to it
- One or two paragraphs, no feature or settings lists

### Shared intro sentence

Every app's README opens with this short sentence, followed directly (same paragraph) by what the app is about:

```
WidgetBox is a small family of widgets made to feel at home on your Homey dashboard.
```

Dutch (`README.nl.txt`):

```
WidgetBox is een kleine familie widgets die zich thuis voelen op je Homey-dashboard.
```

Keep the whole README to two short paragraphs.

### Description one-liners

The `description` field in `.homeycompose/app.json` is a catchy tagline shown below the app name on the store. Rules:

- Be specific about what the app does (avoid generic "adds support for X")
- Keep it short — one sentence
- Always provide both `en` and `nl` translations

---

### Writing Guidelines

- **Tone**: Friendly, functional, and humble. Avoid salesy or hyperbolic words like "premium", "stunning", "ultimate", "perfectly".
- **Generic Counts**: Use terms like "multiple", "various", or "collection of" instead of specific numbers (e.g., "7 widgets", "6 styles"). This ensures descriptions remain accurate as features are added or removed.
- **Shared Intro**: Always use the standard intro sentence defined above.

---

## New Widget Checklist

When creating a new WidgetBox widget:

1. **Directory structure** (D-030): `widgets/<id>/widget.compose.json`, `public/index.html` (markup, view and wiring), `public/style.css`, `public/<id>.js` (logic, no DOM), `<id>.test.js` and `widget.test.js` next to `public/`
2. **Styles in `public/style.css`** using `--homey-*` variables
3. **Use standard settings** from this document (size, color, alignment, etc.)
4. **Include bilingual labels** (en + nl) for all settings
5. **Add `hint`** to all `text` and `number` settings (bilingual)
6. **Add translations** to `locales/en.json` and `locales/nl.json` for all runtime text
7. **Choose height strategy**: content-based, aspect-ratio, or fixed
8. **Follow init pattern**: getSettings → render → listen for changes → ready
9. **Set `transparent`** based on widget type (see table above)
10. **Add `ResizeObserver`** if height depends on content
11. **Use Homey CSS variables** for all colors, fonts, spacing
12. **Add preview images**: `preview-dark.png` and `preview-light.png` (1024x1024)
13. **Update documentation**: update the app's `README.txt`, monorepo `README.md`, and this skill's Apps Overview table

---

## Sandbox Architecture

The sandbox app (`apps/sandbox/`) is a Vite/React application for previewing and testing widgets locally with e2e tests via Playwright.

### File Structure

```
apps/sandbox/
├── scripts/
│   ├── registry.js             # Registry entries and static-build copies (tested: registry.test.js)
│   ├── generate-registry.js    # Writes src/registry.json (CLI around registry.js)
│   └── build-static.js         # Static copy in dist/ (CLI around registry.js)
├── src/
│   ├── components/
│   │   ├── Icons.jsx            # SVG icon components
│   │   ├── Sidebar.jsx          # Widget list grouped by app
│   │   ├── Toolbar.jsx          # Theme toggle, width presets, reload
│   │   ├── WidgetPreview.jsx    # Iframe preview with Homey card framing
│   │   └── SettingsPanel.jsx    # Settings controls + debug scenarios
│   ├── lib/
│   │   ├── MockHomey.js         # Fake Homey SDK: ready count, translations, settings events, api routing
│   │   ├── homeyStyles.js       # Injects Homey CSS variables into iframe
│   │   ├── scenarios.js         # Debug scenario definitions per widget
│   │   └── mocks/
│   │       ├── weatherMocks.js      # Weather app mock data (Buienradar shapes)
│   │       ├── aquariumMocks.js     # The aquarium's real request handler against localStorage
│   │       └── aquariumScenarios.js # The aquarium's debug saves (fixtures)
│   ├── App.jsx                  # Root component (state + composition only)
│   ├── index.css                # All styles (no inline styles in components)
│   ├── main.jsx                 # React entry point
│   └── registry.json            # Generated (gitignored), do NOT commit
├── index.html
├── package.json
└── vite.config.js
```

### Adding Widget-Specific Mocks

To add mock data for a new widget:

1. Create `src/lib/mocks/<widgetName>Mocks.js` with a handler function and a test next to it
2. Route the widget's calls to it in `MockHomey.api()`
3. Add debug scenarios in `src/lib/scenarios.js`

`src/lib/` and `scripts/registry.js` are unit-tested (`*.test.js` next to them) and inside
coverage, the type check and Stryker; every e2e test relies on `MockHomey`.

### Code Quality Rules

- **No inline styles** in JSX — use CSS classes in `index.css`
- **No icon SVGs** in component files — add to `Icons.jsx`
- **No widget-specific logic** in `MockHomey.js` — delegate to `mocks/` modules
- `registry.json` is **generated** — never edit manually, never commit
- The sandbox uses **Biome** for linting (no ESLint)

---

## E2E Testing

All widgets are tested via Playwright e2e tests against the sandbox.

### Structure

```
tests/
├── e2e/           # Test specs per app/feature
│   ├── widgets.spec.ts          # Sandbox loading tests
│   ├── clocks.spec.ts
│   ├── timers.spec.ts
│   ├── weather.spec.ts
│   ├── weather-map.spec.ts
│   ├── video.spec.ts
│   ├── layout.spec.ts
│   ├── aquarium.spec.ts         # Aquarium game
│   └── sandbox-translations.spec.ts
├── pages/         # Page Object Model
│   ├── SandboxPage.ts           # Base page (goto, selectWidget, settings helpers)
│   ├── ClocksPage.ts
│   ├── TimersPage.ts
│   ├── WeatherPage.ts
│   ├── VideoPage.ts
│   ├── LayoutPage.ts
│   └── AquariumPage.ts
```

### Running Tests

```bash
pnpm lint        # Biome (lint + format check, includes inline widget scripts)
pnpm test        # Vitest unit tests (apps/*/widgets/**/*.test.js, apps/*/lib/**/*.test.js)
pnpm validate    # homey app validate --level publish for every app
pnpm test:e2e    # Playwright against the sandbox

# Run a specific spec
pnpm exec playwright test tests/e2e/clocks.spec.ts
```

Each widget test should wait for the widget to be ready before changing settings. Set `PW_CHROMIUM_PATH` to use a preinstalled Chromium instead of `playwright install`.

### Writing Tests

1. **Extend `SandboxPage`** for widget-specific page objects
2. **Use getters** for element selectors (e.g. `get flipClock()`)
3. **Use `SandboxPage` helpers** for common interactions:
   - `selectWidget(name)` — clicks widget in sidebar
   - `setSettingCheckbox(label, checked)` — toggles checkbox setting
   - `setSettingSelect(label, option)` — selects dropdown option
   - `setSettingInput(label, value)` — fills text/number input
4. **Import only what you need** from `@playwright/test` (avoid unused imports)
