import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  APPS,
  CONFIG,
  PLUGINS,
  pluginFiles,
  pluginsModule,
  REGISTRY,
  widgetSandbox,
} from "./vite-plugin.js";

let root;
const write = (file, text = "{}") => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "vite-plugin-"));
  write("apps/com.b/app.json");
  write("apps/com.b/sandbox/index.js", "export default {};");
  write("apps/com.a/app.json");
  write("apps/com.a/widgets/clock/widget.compose.json", JSON.stringify({ name: { en: "Clock" } }));
  write("apps/preview/sandbox/index.js", "export default {};");
});

describe("REQ-SBX-001 the sandbox's Vite plugin", () => {
  it("finds the sandbox plugin of every Homey app that has one", () => {
    expect(pluginFiles(path.join(root, "apps"))).toEqual([
      { app: "com.b", file: path.join(root, "apps/com.b/sandbox/index.js") },
    ]);
  });

  it("imports the plugins and exports them by app", () => {
    expect(pluginsModule([{ app: "com.b", file: "/x/index.js" }])).toBe(
      'import p0 from "/x/index.js";\nexport default { "com.b": p0 };\n',
    );
    expect(pluginsModule([])).toBe("\nexport default {  };\n");
  });

  it("serves the apps, the registry, the plugins and the config as virtual modules", () => {
    write("homey-widgets.config.json", JSON.stringify({ languages: ["en", "nl"] }));
    const plugin = widgetSandbox({ root });
    const load = (id) => plugin.load(plugin.resolveId(id));
    expect(plugin.resolveId("react")).toBeUndefined();
    expect(plugin.load("react")).toBeUndefined();
    expect(load(APPS)).toBe(
      'export default [{"app":"com.a","name":{"en":"com.a"},"description":{},"brandColor":null,"icon":null,"categories":[]}];',
    );
    expect(load(REGISTRY)).toMatch(/^export default \[\{"id":"clock","app":"com.a"/);
    expect(load(PLUGINS)).toContain(`"com.b": p0`);
    expect(load(CONFIG)).toBe('export default {"languages":["en","nl"],"stripPrefixes":[]};');
  });

  it("points the registry at the static copies for a static build", () => {
    const plugin = widgetSandbox({ root, isStatic: true });
    expect(plugin.load(plugin.resolveId(REGISTRY))).toContain(
      '"path":"widgets/com.a/clock/index.html"',
    );
  });
});
