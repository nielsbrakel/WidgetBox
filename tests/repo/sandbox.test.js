// The sandbox (tooling/sandbox) finds every widget of this repository, and its static build has
// every page and locale it points at.
import { existsSync } from "node:fs";
import path from "node:path";
import { generateApps } from "@homey-widgets/sandbox/apps";
import { categoryProblems } from "@homey-widgets/sandbox/catalog";
import { generateRegistry, staticCopies } from "@homey-widgets/sandbox/registry";
import { describe, expect, it } from "vitest";
import { APPS_DIR as APPS, CONFIG } from "./workspace.js";

describe("REQ-SBX-009 the sandbox's apps and categories in this repo", () => {
  const apps = generateApps(APPS);

  it("offers every app with its English and Dutch store name, colour and icon", () => {
    expect(apps.length).toBeGreaterThan(1);
    for (const app of apps) {
      expect(Object.keys(app.name).sort(), app.app).toEqual([...CONFIG.languages].sort());
      expect(app.brandColor, app.app).toMatch(/^#[0-9a-f]{6}$/i);
      expect(existsSync(app.icon.replace(/^\/@fs/, "")), app.app).toBe(true);
    }
  });

  it.each(apps)("puts each widget of $app in one category", ({ app, categories }) => {
    const ids = generateRegistry(APPS)
      .filter((widget) => widget.app === app)
      .map(({ id }) => id);
    expect(categories.length, "sandbox/categories.json").toBeGreaterThan(0);
    expect(categoryProblems(categories, ids)).toEqual([]);
  });
});

describe("generateRegistry of this repo", () => {
  it("lists each widget once, with a page and English and Dutch texts that exist", () => {
    const registry = generateRegistry(APPS);
    expect(registry.length).toBeGreaterThan(15);
    expect(new Set(registry.map(({ app, id }) => `${app}/${id}`)).size).toBe(registry.length);
    for (const widget of registry) {
      expect(existsSync(widget.path.replace(/^\/@fs/, "")), widget.id).toBe(true);
      expect(Object.keys(widget.locales).sort(), widget.id).toEqual([...CONFIG.languages].sort());
      for (const url of Object.values(widget.locales)) {
        expect(existsSync(url.replace(/^\/@fs/, ""))).toBe(true);
      }
    }
  });
});

describe("REQ-SBX-008 the static sandbox of this repo", () => {
  const dist = "/dist";

  it("puts every page and locale of this repo where the static registry points", () => {
    const registry = generateRegistry(APPS, { isStatic: true });
    const copies = staticCopies(registry, APPS, dist);
    /** Where a dist/ URL's file comes from in the repo, through the copy that covers it. */
    const source = (url) => {
      const target = path.join(dist, url);
      const copy = copies.find(({ to }) => target.startsWith(`${to}/`));
      return copy && path.join(copy.from, path.relative(copy.to, target));
    };
    for (const widget of registry) {
      expect(existsSync(source(widget.path)), widget.path).toBe(true);
      for (const url of Object.values(widget.locales))
        expect(existsSync(source(url)), url).toBe(true);
    }
  });
});
