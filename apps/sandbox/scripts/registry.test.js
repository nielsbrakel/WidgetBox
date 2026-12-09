import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateRegistry, staticCopies } from "./registry.js";

const APPS = path.resolve(import.meta.dirname, "../..");

describe("REQ-SBX-001 generateRegistry of a made-up repo", () => {
  let apps;
  const widget = (app, id, compose) => {
    const dir = path.join(apps, app, "widgets", id);
    mkdirSync(path.join(dir, "public"), { recursive: true });
    writeFileSync(path.join(dir, "widget.compose.json"), JSON.stringify(compose));
  };

  beforeAll(() => {
    apps = mkdtempSync(path.join(os.tmpdir(), "registry-"));
    widget("com.example", "clock", {
      name: { en: "Clock" },
      settings: [{ id: "size" }],
      height: 120,
    });
    widget("com.example", "alarm", { platforms: { web: { height: 200, width: 4 } }, height: 80 });
    widget("com.example", "bell", { platforms: {}, height: 90, width: 2, transparent: true });
    widget("com.bare", "dot", { isTransparent: true });
    mkdirSync(path.join(apps, "com.example", "locales"));
    for (const file of ["en.json", "nl.json", "README.md"]) {
      writeFileSync(path.join(apps, "com.example", "locales", file), "{}");
    }
    writeFileSync(path.join(apps, "com.example", "app.json"), "{}");
  });
  afterAll(() => rmSync(apps, { recursive: true }));

  const byId = (registry) => Object.fromEntries(registry.map((entry) => [entry.id, entry]));

  it("lists every widget, sorted by app and widget", () => {
    expect(generateRegistry(apps).map(({ app, id }) => `${app}/${id}`)).toEqual([
      "com.bare/dot",
      "com.example/alarm",
      "com.example/bell",
      "com.example/clock",
    ]);
  });

  it("points the dev server at the widget's own files", () => {
    const { clock } = byId(generateRegistry(apps));
    const dir = path.join(apps, "com.example/widgets/clock");
    expect(clock).toEqual({
      id: "clock",
      app: "com.example",
      name: { en: "Clock" },
      settings: [{ id: "size" }],
      isTransparent: false,
      height: 120,
      width: undefined,
      path: `/@fs${dir}/public/index.html`,
      absolutePath: dir,
      locales: {
        en: `/@fs${apps}/com.example/locales/en.json`,
        nl: `/@fs${apps}/com.example/locales/nl.json`,
      },
    });
  });

  it("points a static build at the copies in dist/", () => {
    const { clock } = byId(generateRegistry(apps, { isStatic: true }));
    expect(clock.path).toBe("widgets/com.example/clock/index.html");
    expect(clock.absolutePath).toBeUndefined();
    expect(clock.locales).toEqual({
      en: "widgets/com.example/locales/en.json",
      nl: "widgets/com.example/locales/nl.json",
    });
  });

  it("sizes a widget from its web platform first, then its own size, else 160 high", () => {
    const { alarm, bell, dot } = byId(generateRegistry(apps));
    expect([alarm.height, alarm.width]).toEqual([200, 4]);
    expect([bell.height, bell.width]).toEqual([90, 2]);
    expect([dot.height, dot.width]).toEqual([160, undefined]);
  });

  it("knows both ways to mark a widget transparent, and gives it no settings by default", () => {
    const { bell, dot, alarm } = byId(generateRegistry(apps));
    expect([bell.isTransparent, dot.isTransparent, alarm.isTransparent]).toEqual([
      true,
      true,
      false,
    ]);
    expect(dot.settings).toEqual([]);
  });

  it("lists no locales for an app without them", () => {
    expect(byId(generateRegistry(apps)).dot.locales).toEqual({});
  });
});

describe("generateRegistry of this repo", () => {
  it("lists each widget once, with a page and English and Dutch texts that exist", () => {
    const registry = generateRegistry(APPS);
    expect(registry.length).toBeGreaterThan(15);
    expect(new Set(registry.map(({ app, id }) => `${app}/${id}`)).size).toBe(registry.length);
    for (const widget of registry) {
      expect(existsSync(widget.path.replace(/^\/@fs/, "")), widget.id).toBe(true);
      expect(Object.keys(widget.locales).sort(), widget.id).toEqual(["en", "nl"]);
      for (const url of Object.values(widget.locales)) {
        expect(existsSync(url.replace(/^\/@fs/, ""))).toBe(true);
      }
    }
  });
});

describe("REQ-SBX-008 staticCopies", () => {
  const dist = "/dist";

  it("copies each app's locales once and each widget's public folder", () => {
    const registry = [
      { app: "com.a", id: "one" },
      { app: "com.a", id: "two" },
      { app: "com.b", id: "three" },
    ];
    expect(staticCopies(registry, "/apps", dist)).toEqual([
      { from: "/apps/com.a/locales", to: "/dist/widgets/com.a/locales" },
      { from: "/apps/com.b/locales", to: "/dist/widgets/com.b/locales" },
      { from: "/apps/com.a/widgets/one/public", to: "/dist/widgets/com.a/one" },
      { from: "/apps/com.a/widgets/two/public", to: "/dist/widgets/com.a/two" },
      { from: "/apps/com.b/widgets/three/public", to: "/dist/widgets/com.b/three" },
    ]);
  });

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
