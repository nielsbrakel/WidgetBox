// Builds every Homey app with `homey app build` and checks what would be uploaded to the store:
// no development files, and each app within its size budget (scripts/bundle-budgets.json).
// Usage: node scripts/check-bundles.mjs [app-id or short name ...], e.g. "clocks" or
// "com.nielsvanbrakel.aquarium"; no arguments checks every app.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { shortName } from "./release-plan.mjs";

// `homey app build` adds its own node_modules/homey stub (the SDK entry point); anything else in
// node_modules would be a runtime dependency, which apps must not have.
const FORBIDDEN = [
  /\.test\.js$/,
  /\.md$/,
  /(^|\/)(test|docs|sandbox)\//,
  /^node_modules\/(?!homey\/)/,
];

/** @param {string} dir @param {string} [base] @returns {string[]} */
const walk = (dir, base = dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full, base) : [path.relative(base, full)];
  });

/**
 * What is wrong with a built app: development files in it, or more KB than its budget.
 * @param {string} buildDir the app's `.homeybuild` folder
 * @param {number} budgetKb
 */
export const checkBuild = (buildDir, budgetKb) => {
  const files = walk(buildDir);
  const bytes = files.reduce((sum, file) => sum + statSync(path.join(buildDir, file)).size, 0);
  const kb = Math.round(bytes / 1024);
  const problems = files
    .filter((file) => FORBIDDEN.some((pattern) => pattern.test(file)))
    .map((file) => `ships a development file: ${file}`);
  if (kb > budgetKb) problems.push(`bundle is ${kb} KB, budget ${budgetKb} KB`);
  return { files: files.length, kb, problems };
};

// Stryker disable all: runs the real Homey build, which `pnpm test:bundle` and the release do;
// the unit tests pass their own build in.
/** @param {string} appDir */
const homeyBuild = (appDir) =>
  execFileSync("pnpm", ["exec", "homey", "app", "build"], {
    cwd: appDir,
    stdio: "ignore",
    env: { ...process.env, HOMEY_SKIP_STARTUP_NOTIFIERS: "1" },
  });
// Stryker restore all

/**
 * Builds the chosen apps (all when `args` is empty), logs a line per app and returns the exit code.
 * @param {string} root the repository
 * @param {string[]} args app ids or short names
 * @param {(line: string) => void} log
 * @param {(appDir: string) => unknown} [build] fills the app's `.homeybuild` folder
 */
export const main = (root, args, log, build = homeyBuild) => {
  const appsDir = path.join(root, "apps");
  const budgets = JSON.parse(readFileSync(path.join(root, "scripts/bundle-budgets.json"), "utf8"));
  const all = readdirSync(appsDir).filter((name) => name.startsWith("com."));
  const matches = (/** @type {string} */ arg, /** @type {string} */ id) =>
    arg === id || arg === shortName(id);
  const unknown = args.filter((arg) => !all.some((id) => matches(arg, id)));
  if (unknown.length) throw new Error(`Unknown app: ${unknown.join(", ")}`);

  let failed = false;
  for (const app of all.filter((id) => args.length === 0 || args.some((arg) => matches(arg, id)))) {
    const dir = path.join(appsDir, app);
    build(dir);
    const budget = budgets.appKb[app] ?? budgets.appKb.default;
    const { files, kb, problems } = checkBuild(path.join(dir, ".homeybuild"), budget);
    log(`${problems.length ? "✗" : "✓"} ${app}: ${files} files, ${kb} KB`);
    for (const problem of problems) log(`    ${problem}`);
    failed ||= problems.length > 0;
  }
  return failed ? 1 : 0;
};

// Stryker disable all: the command-line entry; the tests call main() and a CI step runs the command.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  process.exitCode = main(root, process.argv.slice(2), console.log);
}
// Stryker restore all
