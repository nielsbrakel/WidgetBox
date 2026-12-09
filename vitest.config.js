import { defineConfig } from "vitest/config";

// One time zone for every run, with summer time, so clock tests read the same wall clock on
// every machine. Set here, before the test workers start: a worker thread cannot change it.
process.env.TZ = "Europe/Amsterdam";

export default defineConfig({
  test: {
    include: [
      "apps/*/widgets/**/*.test.js",
      "apps/*/lib/**/*.test.js",
      "packages/*/**/*.test.js",
      "scripts/**/*.test.js",
      "tests/helpers/**/*.test.js",
      "tests/repo/**/*.test.js",
      "apps/sandbox/src/lib/**/*.test.js",
      "apps/sandbox/scripts/**/*.test.js",
    ],
    exclude: ["**/node_modules/**", "**/.homeybuild/**"],
    coverage: {
      provider: "v8",
      // Coverage counts testable modules only: code inside widget HTML runs in jsdom and is not
      // attributed to the .html file, so widget logic belongs in public/*.js modules.
      include: [
        "apps/*/lib/**/*.js",
        "apps/*/widgets/*/public/*.js",
        "apps/sandbox/src/lib/**/*.js",
        "apps/sandbox/scripts/**/*.js",
        "packages/*/src/**/*.js",
        "scripts/**/*.mjs",
      ],
      exclude: [
        "**/*.test.js",
        // Aquarium modules that only draw on a canvas or wire the DOM; jsdom has no canvas, and
        // tests/e2e/aquarium.spec.ts drives them in a browser. Game rules (engine.js, catalog.js,
        // server.js), what the interface shows (views.js, icons.js), where things stand in the
        // tank (scene-geometry.js), the save sync (sync.js) and the tap rules (controls.js) are
        // counted.
        "apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/art*.js", // pixel-art sprites
        "apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/scene.js", // canvas renderer
        "apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/ui.js", // builds views.js's views
        "apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/main.js", // Homey wiring
        // Command-line shells around the tested registry.js: they write files and run Vite.
        "apps/sandbox/scripts/{build-static,generate-registry}.js",
        "scripts/install-hooks.mjs",
      ],
      reporter: ["text-summary", "html"],
      thresholds: { lines: 95, statements: 90, functions: 95, branches: 85 },
    },
  },
});
