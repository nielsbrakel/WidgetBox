// Decides which Homey apps the release workflow publishes (.github/workflows/release.yml).
// Prints `apps=<json>` for $GITHUB_OUTPUT. Inputs come from the environment:
//   TAGS  the repository's tags, one per line; the workflow tags `<app id>@<version>` only after
//         that version was uploaded, so an untagged version is one still to publish
//   APP   the app chosen in a manual run (short name, e.g. "clocks")
//   HOLD  repository variable HOMEY_RELEASE_HOLD: short names never published automatically.
//         Unset, it is DEFAULT_HOLD, so nothing unready is published before the owner sets it.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Short names drop the publisher and the family prefix: "clocks", "weather", ..., "aquarium".
// The one definition: scripts/check-bundles.mjs and the repo tests import it.
const PREFIX = "com.nielsvanbrakel.";
/** @param {string} id */
export const shortName = (id) => id.slice(PREFIX.length).replace(/^widgetbox-/, "");

/** Held until the owner sets HOMEY_RELEASE_HOLD (docs/releasing.md); "none" holds nothing. */
export const DEFAULT_HOLD = "weather,aquarium";

const toEntry = (app) => ({ id: app.id, short: shortName(app.id), version: app.version });

/**
 * @param {{ apps: { id: string, version: string }[], tags?: string[], dispatchApp?: string, hold?: string }} input
 * @returns {{ id: string, short: string, version: string }[]}
 */
export const planRelease = ({ apps, tags, dispatchApp, hold = DEFAULT_HOLD }) => {
  if (dispatchApp) {
    const app = apps.find((candidate) => shortName(candidate.id) === dispatchApp);
    if (!app) throw new Error(`Unknown app "${dispatchApp}"`);
    return [toEntry(app)];
  }
  const onHold = new Set(hold.split(",").map((name) => name.trim().toLowerCase()));
  const tagged = new Set(tags);
  return apps
    .filter((app) => !tagged.has(`${app.id}@${app.version}`))
    .filter((app) => !onHold.has(shortName(app.id)))
    .map(toEntry);
};

const APPS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../apps");

/** Reads the apps and the workflow's environment and returns the `apps=` output line. */
export const main = (env = process.env, appsDir = APPS_DIR) => {
  const apps = readdirSync(appsDir)
    .filter((name) => name.startsWith(PREFIX))
    .map((name) => JSON.parse(readFileSync(path.join(appsDir, name, "package.json"), "utf8")))
    .map((pkg) => ({ id: pkg.name, version: pkg.version }));
  const plan = planRelease({
    apps,
    tags: env.TAGS?.split("\n").map((tag) => tag.trim()),
    dispatchApp: env.APP || undefined,
    // An unset repository variable reaches the workflow as "".
    hold: env.HOLD || undefined,
  });
  return `apps=${JSON.stringify(plan)}`;
};

// Stryker disable all: the command-line entry; the tests call main() and a CI step runs the command.
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(main());
// Stryker restore all
