---
name: aquarium-widget-dev
description: Working on the Aquarium widget game in WidgetBox (Homey Pro). Covers the shared engine, catalog, art, scene, UI, save model, sandbox scenarios and tests. Use it for any aquarium feature, bug, balance change or test.
---

# Aquarium widget development

The full design lives in `apps/com.nielsvanbrakel.aquarium/AQUARIUM_SPEC.md`. Read §3 (architecture) and §6 (systems) before changing rules.

## Files

```
apps/com.nielsvanbrakel.aquarium/widgets/aquarium/
  api.js                 load → migrate → simulate → apply actions → persist (aquarium2_<widgetId>)
  widget.compose.json    GET / and POST /, settings dayNight and motion
  public/catalog.js      all content and balance numbers (AquaCatalog, UMD)
  public/engine.js       pure, deterministic rules (AquaEngine, UMD)
  public/art-kit.js      colour helpers, art pixel size, seeded randomness (AquaArtKit)
  public/art-biomes.js   backgrounds, light rays, caustics per biome (AquaArtBiomes)
  public/art-fish.js     fish definitions, sprites, fins, special bodies (AquaArtFish)
  public/art-decor.js    decor drawers, glow, outlines (AquaArtDecor)
  public/art.js          coins, algae, eggs, food, previews; assembles AquaArt
  public/scene-geometry.js  where coins, debris, eggs, algae and decor stand, and what a tap hits (AquaSceneGeometry, UMD)
  public/scene.js        animated tank: agents, food, effects, drawing (AquaScene)
  public/icons.js        pixel icon grids and their SVG shapes (AquaIcons, UMD)
  public/views.js        what the HUD, tray, cards, sheets and messages show, as data (AquaViews, UMD)
  public/ui.js           builds those views as elements, routes taps, i18n (AquaUI)
  public/main.js         Game: Homey wiring, optimistic actions, sync, tap routing
apps/sandbox/src/lib/mocks/aquariumMocks.js   real engine against localStorage
apps/sandbox/src/lib/mocks/aquariumScenarios.js  named scenarios as saves
widgets/aquarium/*.test.js (in the aquarium app)  Vitest: catalog, engine, server, api, scene geometry, views, icons, pacing bot
tests/e2e/aquarium.spec.ts, tests/pages/AquariumPage.ts   Playwright in the sandbox
```

Scripts load in this order: catalog, engine, art-kit, art-biomes, art-fish, art-decor, art,
scene-geometry, scene, icons, views, ui, main. A position or hit-test rule that depends only on
the tank size, the time and ids goes in `scene-geometry.js` with a test in
`scene-geometry.test.js`; agent movement and drawing stay in `scene.js`. There is no
bundler. A new decision about what the interface shows goes in `views.js` with a test in
`views.test.js`; `ui.js` only turns views into elements, with `textContent` and `createElement`,
never `innerHTML`.

## Rules that keep the game correct

- **Deterministic engine.** Never use `Math.random` or `Date.now()` in `engine.js`. Use `rand(save.seed, id, salt)` and the `now` argument. The client and the server must reach the same save.
- **Every state change is an action** in `ACTIONS` (engine.js). Validate everything first and return an error code string _before_ mutating. Tests check that failed actions leave the save untouched.
- **Content is data.** New species, decor, food, goals or achievements go in `catalog.js`. Add the art in `art-fish.js` (`FISH`/`SPECIAL`) or `art-decor.js` (`DECOR` drawers) and the strings in both `locales/en.json` and `locales/nl.json` under `widgets.aquarium`.
- **Removing content is safe.** `migrate()` drops unknown ids. Changing the save shape means adding defaults in `migrate()`. A breaking change bumps `SAVE_VERSION`.
- **Taps only.** No swipe or drag gestures: the dashboard eats them. New interactions are a tap, or a mode from the dock followed by a tap.
- **Fit 4:3** from 280 px wide. Sheets page instead of scrolling. Check 320 px and 480 px.

## Workflow

1. Run the sandbox: `pnpm --filter sandbox dev`, pick **Aquarium**, then pick a scenario (fresh, pond day 2, Amazon, reef, abyss at night, eggs, full tank, away 3 days, rich, and art galleries per tank).
2. In the widget frame, `window.__aquarium` is the running game (`.save`, `.scene`, `.ui`, `.do(action)`). `__aquarium.scene.locate(kind, id)` returns tap coordinates for coins, algae, eggs, fish and slots.
3. After rule or balance changes, run `node`-based unit tests with Vitest (`pnpm test` from the repo root). The pacing test runs a 90-day bot and fails if progression gets much faster or slower.
4. Run `tests/e2e/aquarium.spec.ts` for UI flows.
