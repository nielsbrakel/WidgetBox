// Decides which Homey apps a release workflow publishes. Prints `apps=<json>` for
// $GITHUB_OUTPUT. Inputs come from the environment:
//   PUBLISHED  changesets/action's published-packages output (after a version merge)
//   APP        the app chosen in a manual run (short name, e.g. "clocks")
//   HOLD       short names never published automatically, comma separated
import path from "node:path";
import { homeyApps, loadConfig, shortName } from "@homey-widgets/workspace";

/**
 * @param {{ apps: { id: string, version: string }[], published?: { name: string, version: string }[],
 *   dispatchApp?: string, hold?: string, stripPrefixes?: string[] }} options
 * @returns {{ id: string, short: string, version: string }[]}
 */
export const planRelease = ({
  apps,
  published = [],
  dispatchApp,
  hold = "",
  stripPrefixes = [],
}) => {
  const short = (/** @type {string} */ id) => shortName(id, stripPrefixes);
  const toEntry = (app) => ({ id: app.id, short: short(app.id), version: app.version });
  if (dispatchApp) {
    const app = apps.find((candidate) => short(candidate.id) === dispatchApp);
    if (!app) throw new Error(`Unknown app "${dispatchApp}"`);
    return [toEntry(app)];
  }
  const onHold = new Set(
    hold
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean),
  );
  const tagged = new Set(published.map((pkg) => `${pkg.name}@${pkg.version}`));
  return apps
    .filter((app) => tagged.has(`${app.id}@${app.version}`))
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
    published: JSON.parse(env.PUBLISHED || "[]"),
    dispatchApp: env.APP || undefined,
    hold: env.HOLD ?? "",
    stripPrefixes: config.stripPrefixes,
  });
  return `apps=${JSON.stringify(plan)}`;
};
