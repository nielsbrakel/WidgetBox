// This repository's Homey apps for the repo-wide tests, read with @homey-widgets/workspace.
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  homeyApps as findApps,
  loadConfig,
  readJson,
  shortName,
  widgetsOf,
} from "@homey-widgets/workspace";

export { flatten, imageSize, readJson } from "@homey-widgets/workspace";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const CONFIG = loadConfig(ROOT);
export const APPS_DIR = path.join(ROOT, CONFIG.appsDir);

/** Every Homey app folder (not the sandbox), with its parsed manifests. */
export const homeyApps = () =>
  findApps(APPS_DIR).map((app) => ({
    ...app,
    id: app.folder,
    short: shortName(app.folder, CONFIG.stripPrefixes),
    pkg: readJson(path.join(app.dir, "package.json")),
    compose: readJson(path.join(app.dir, ".homeycompose/app.json")),
    manifest: readJson(path.join(app.dir, "app.json")),
  }));

export const allWidgets = () => homeyApps().flatMap(widgetsOf);
