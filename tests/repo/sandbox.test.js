// The sandbox (tooling/sandbox) finds every widget of this repository, and its static build has
// every page and locale it points at.
import { existsSync } from "node:fs";
import path from "node:path";
import { generateRegistry, staticCopies } from "@homey-widgets/sandbox/registry";
import { describe, expect, it } from "vitest";
import { APPS_DIR as APPS, CONFIG } from "./workspace.js";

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
