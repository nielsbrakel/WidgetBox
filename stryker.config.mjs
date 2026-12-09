// Mutation testing of the logic modules (docs/decisions.md D-025). Runs on pushes to `main` that
// change what it measures (.github/workflows/mutation.yml, whose `paths` mirror `mutate` below)
// and locally with `pnpm mutation`; narrow a local run with
// `pnpm mutation --mutate scripts/sync-kit.mjs`. Below a 90 % mutation score the run fails (D-035).

export default {
  packageManager: "pnpm",
  plugins: ["@stryker-mutator/vitest-runner"],
  testRunner: "vitest",
  // Widget and game modules are loaded with require() or as page scripts, outside Vite's module
  // graph, so `related` would miss their tests; per-test coverage picks the tests instead.
  vitest: { configFile: "vitest.mutation.config.js", related: false },
  coverageAnalysis: "perTest",
  // Stryker rewrites tsconfig.json in its sandbox with the TypeScript 5 compiler API, which
  // TypeScript 7 no longer has. The unit tests are JavaScript and never read it.
  ignorePatterns: ["/tsconfig*.json"],
  // The modules unit coverage counts (vitest.config.js), plus the widget APIs.
  mutate: [
    "apps/*/lib/**/*.js",
    "apps/*/widgets/*/api.js",
    "apps/*/widgets/*/public/*.js",
    "apps/sandbox/src/lib/**/*.js",
    "apps/sandbox/scripts/*.js",
    "packages/*/src/**/*.js",
    "scripts/*.mjs",
    "!**/*.test.js",
    // Game data (species, prices, colours), not logic; like SiteMark's public-suffix list.
    "!apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/catalog.js",
    // Canvas drawing and DOM wiring, driven by tests/e2e/aquarium.spec.ts instead; what the
    // interface shows is decided in views.js and icons.js, where things stand in the tank in
    // scene-geometry.js, and how saves sync and what a tap does in sync.js and controls.js,
    // which are mutated.
    "!apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/{art*,scene,ui,main}.js",
    // Git hook installer: no unit tests, run as it is by `pnpm install`.
    "!scripts/install-hooks.mjs",
    // Command-line shells around apps/sandbox/scripts/registry.js: they write files and run Vite.
    "!apps/sandbox/scripts/{build-static,generate-registry}.js",
    // The aquarium's debug saves: sandbox fixtures, loaded one by one in aquariumMocks.test.js.
    "!apps/sandbox/src/lib/mocks/aquariumScenarios.js",
  ],
  // Mutants in module-level data (word clock grids, constant tables) can't be traced to a test, so
  // each one reruns the whole suite: they took half the run time, spent on table entries. This
  // leaves module-level constants and regexes in the logic modules unmeasured.
  ignoreStatic: true,
  thresholds: { high: 90, low: 60, break: 90 },
  // Reuses earlier results for unchanged code and tests; git-ignored, like the reports, and
  // cached between CI runs by mutation.yml.
  incremental: true,
  incrementalFile: "reports/mutation/stryker-incremental.json",
  reporters: ["html", "json", "clear-text", "progress"],
  htmlReporter: { fileName: "reports/mutation/index.html" },
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  clearTextReporter: { allowEmojis: false, reportTests: false },
  tempDirName: ".stryker-tmp",
  cleanTempDir: "always",
};
