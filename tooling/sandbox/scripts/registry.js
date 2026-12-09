// The sandbox's widget registry (a virtual module, see vite-plugin.js): every widget in
// <apps>/*/widgets/*/ with its name, settings, size and the URLs of its page and locales. In a
// static build (`widget-sandbox build`) the URLs point at copies in the build folder, which
// `staticCopies` lists.
import fs from "node:fs";
import path from "node:path";

/**
 * The registry entry of one widget.
 * @param {{ app: string, id: string, compose: Record<string, any>, widgetDir: string,
 *   localeFiles: string[], isStatic: boolean }} widget
 */
function registryEntry({ app, id, compose, widgetDir, localeFiles, isStatic }) {
  const localesDir = path.resolve(widgetDir, "../../locales");
  const url = (staticPath, file) => (isStatic ? staticPath : `/@fs${file}`);
  return {
    id,
    app,
    name: compose.name,
    settings: compose.settings || [],
    isTransparent: Boolean(compose.isTransparent || compose.transparent),
    height: compose.platforms?.web?.height || compose.height || 160,
    width: compose.platforms?.web?.width || compose.width,
    path: url(`widgets/${app}/${id}/index.html`, path.join(widgetDir, "public", "index.html")),
    absolutePath: isStatic ? undefined : widgetDir,
    locales: Object.fromEntries(
      localeFiles
        .filter((file) => file.endsWith(".json"))
        .map((file) => [
          path.basename(file, ".json"),
          url(`widgets/${app}/locales/${file}`, path.join(localesDir, file)),
        ]),
    ),
  };
}

/** The registry of every widget under `appsDir`, sorted by app and widget id. */
export function generateRegistry(appsDir, { isStatic = false } = {}) {
  // Sorted: globSync gives no order guarantee, and the registry should be the same on every run.
  return fs
    .globSync("*/widgets/*/widget.compose.json", { cwd: appsDir })
    .sort()
    .map((file) => {
      const [app, , id] = file.split(path.sep);
      const widgetDir = path.join(appsDir, path.dirname(file));
      const localesDir = path.join(appsDir, app, "locales");
      return registryEntry({
        app,
        id,
        compose: JSON.parse(fs.readFileSync(path.join(appsDir, file), "utf-8")),
        widgetDir,
        localeFiles: fs.existsSync(localesDir) ? fs.readdirSync(localesDir) : [],
        isStatic,
      });
    });
}

/**
 * What to copy into `dist` so the registry's static URLs resolve: each app's locales folder once
 * and each widget's public/ folder.
 * @param {{ id: string, app: string }[]} registry
 * @returns {{ from: string, to: string }[]}
 */
export function staticCopies(registry, appsDir, dist) {
  const apps = [...new Set(registry.map((widget) => widget.app))];
  return [
    ...apps.map((app) => ({
      from: path.join(appsDir, app, "locales"),
      to: path.join(dist, "widgets", app, "locales"),
    })),
    ...registry.map(({ app, id }) => ({
      from: path.join(appsDir, app, "widgets", id, "public"),
      to: path.join(dist, "widgets", app, id),
    })),
  ];
}
