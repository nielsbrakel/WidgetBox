// The Vite plugin that connects the sandbox UI to a repository: four virtual modules the UI
// imports, built from the repository at `root`.
//   virtual:widget-sandbox/apps      every app with widgets, for the picker (apps.js)
//   virtual:widget-sandbox/registry  every widget (registry.js)
//   virtual:widget-sandbox/plugins   each app's `sandbox/index.js`, by app folder
//   virtual:widget-sandbox/config    the languages and short-name prefixes of the repository
import { existsSync } from "node:fs";
import path from "node:path";
import { appFolders, loadConfig } from "@homey-widgets/workspace";
import { generateApps } from "./apps.js";
import { generateRegistry } from "./registry.js";

export const APPS = "virtual:widget-sandbox/apps";
export const REGISTRY = "virtual:widget-sandbox/registry";
export const PLUGINS = "virtual:widget-sandbox/plugins";
export const CONFIG = "virtual:widget-sandbox/config";
const IDS = [APPS, REGISTRY, PLUGINS, CONFIG];

/**
 * The sandbox plugin file of every app that has one.
 * @param {string} appsDir
 * @returns {{ app: string, file: string }[]}
 */
export function pluginFiles(appsDir) {
  return appFolders(appsDir)
    .map((app) => ({ app, file: path.join(appsDir, app, "sandbox", "index.js") }))
    .filter(({ file }) => existsSync(file));
}

/** The source of the plugins module: imports every plugin file and exports them by app. */
export function pluginsModule(files) {
  const imports = files.map(({ file }, i) => `import p${i} from ${JSON.stringify(file)};`);
  const entries = files.map(({ app }, i) => `${JSON.stringify(app)}: p${i}`);
  return `${imports.join("\n")}\nexport default { ${entries.join(", ")} };\n`;
}

/**
 * @param {{ root: string, isStatic?: boolean }} options `isStatic`: registry URLs for a static
 *   build (registry.js) instead of the dev server's /@fs/ URLs
 * @returns {import("vite").Plugin}
 */
export function widgetSandbox({ root, isStatic = false }) {
  const config = loadConfig(root);
  const appsDir = path.join(root, config.appsDir);
  return {
    name: "widget-sandbox",
    resolveId: (id) => (IDS.includes(id) ? `\0${id}` : undefined),
    load(id) {
      if (id === `\0${APPS}`) {
        return `export default ${JSON.stringify(generateApps(appsDir, { isStatic }))};`;
      }
      if (id === `\0${REGISTRY}`) {
        return `export default ${JSON.stringify(generateRegistry(appsDir, { isStatic }))};`;
      }
      if (id === `\0${PLUGINS}`) return pluginsModule(pluginFiles(appsDir));
      if (id === `\0${CONFIG}`) {
        const { languages, stripPrefixes } = config;
        return `export default ${JSON.stringify({ languages, stripPrefixes })};`;
      }
      return undefined;
    },
  };
}
