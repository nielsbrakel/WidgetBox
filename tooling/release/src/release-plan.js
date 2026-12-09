// Decides which Homey apps a release workflow publishes. Prints `apps=<json>` for
// $GITHUB_OUTPUT. Inputs come from the environment:
//   TAGS  the repository's tags, one per line; tag `<app id>@<version>` only after that version
//         was uploaded, so an untagged version is one still to publish
//   APP   the app chosen in a manual run (short name, e.g. "clocks")
//   HOLD  short names never published automatically, comma separated ("none" holds nothing).
//         Unset or empty, it is `releaseHold` of homey-widgets.config.json, so nothing unready
//         is published before the owner sets it.
import path from "node:path";
import { homeyApps, loadConfig, shortName } from "@homey-widgets/workspace";

/**
 * @param {{ apps: { id: string, version: string }[], tags?: string[], dispatchApp?: string,
 *   hold?: string, stripPrefixes?: string[] }} input
 * @returns {{ id: string, short: string, version: string }[]}
 */
export const planRelease = ({ apps, tags, dispatchApp, hold = "", stripPrefixes = [] }) => {
  const short = (/** @type {string} */ id) => shortName(id, stripPrefixes);
  const toEntry = (app) => ({ id: app.id, short: short(app.id), version: app.version });
  if (dispatchApp) {
    const app = apps.find((candidate) => short(candidate.id) === dispatchApp);
    if (!app) throw new Error(`Unknown app "${dispatchApp}"`);
    return [toEntry(app)];
  }
  const onHold = new Set(hold.split(",").map((name) => name.trim().toLowerCase()));
  const tagged = new Set(tags);
  return apps
    .filter((app) => !tagged.has(`${app.id}@${app.version}`))
    .filter((app) => !onHold.has(short(app.id)))
    .map(toEntry);
};

/**
 * Reads the apps under `root` and the workflow's environment and returns the `apps=` output line.
 * @param {string} root
 * @param {Record<string, string | undefined>} env
 */
export const main = (root, env) => {
  const config = loadConfig(root);
  const apps = homeyApps(path.join(root, config.appsDir))
    .filter((app) => app.pkg)
    .map((app) => ({ id: app.pkg.name, version: app.pkg.version }));
  const plan = planRelease({
    apps,
    tags: env.TAGS?.split("\n").map((tag) => tag.trim()),
    dispatchApp: env.APP || undefined,
    // An unset repository variable reaches the workflow as "".
    hold: env.HOLD || config.releaseHold.join(","),
    stripPrefixes: config.stripPrefixes,
  });
  return `apps=${JSON.stringify(plan)}`;
};
