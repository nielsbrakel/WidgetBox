// The apps the sandbox's picker shows (a virtual module, see vite-plugin.js): every Homey app in
// <apps>/ that has widgets, with the name, description, brand colour and icon of its manifest and
// the widget categories of its `sandbox/categories.json` (catalog.js). The categories are data,
// not code, so a test or tool can read them without running the app's sandbox plugin.
import { existsSync } from "node:fs";
import path from "node:path";
import { homeyApps, readJson, widgetFolders } from "@homey-widgets/workspace";

const ICON = path.join("assets", "icon.svg");
const CATEGORIES = path.join("sandbox", "categories.json");

/** The picker's apps, sorted by folder. */
export function generateApps(appsDir, { isStatic = false } = {}) {
  return homeyApps(appsDir)
    .filter((app) => widgetFolders(app.dir).length > 0)
    .map(({ folder, dir, manifest, compose }) => {
      const source = manifest ?? compose ?? {};
      const icon = path.join(dir, ICON);
      const categories = path.join(dir, CATEGORIES);
      return {
        app: folder,
        name: source.name ?? { en: folder },
        description: source.description ?? {},
        brandColor: source.brandColor ?? null,
        icon: existsSync(icon) ? (isStatic ? `apps/${folder}/icon.svg` : `/@fs${icon}`) : null,
        categories: existsSync(categories) ? readJson(categories) : [],
      };
    });
}

/**
 * What to copy into `dist` so the static icon URLs resolve.
 * @param {{ app: string, icon: string | null }[]} apps
 * @returns {{ from: string, to: string }[]}
 */
export function appCopies(apps, appsDir, dist) {
  return apps
    .filter(({ icon }) => icon)
    .map(({ app }) => ({
      from: path.join(appsDir, app, ICON),
      to: path.join(dist, "apps", app, "icon.svg"),
    }));
}
