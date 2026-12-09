// Security invariants for everything that ships (SECURITY.md). They keep today's good habits from
// eroding: no HTML built from data, a fixed set of outbound hosts, and widget APIs that refuse bad
// input before they store anything.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { APPS_DIR, allWidgets, ROOT } from "./workspace.js";

const require = createRequire(import.meta.url);

// Development files are not checked here.
const SKIP = /(^|\/)(node_modules|\.homeybuild|test)(\/|$)|\.test\.js$|(^|\/)vendor\//;

const shippedFiles = (dir = APPS_DIR, base = APPS_DIR) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    const relative = path.relative(base, full);
    if (SKIP.test(relative) || relative.startsWith("sandbox")) return [];
    if (statSync(full).isDirectory()) return shippedFiles(full, base);
    return /\.(html|js)$/.test(name) ? [relative] : [];
  });

// The widget kit ships too: `pnpm kit:sync` copies it into every widget's vendor/ folder.
const KIT = path.join(ROOT, "packages/widget-kit/src/widget-kit.js");

const files = [
  ...shippedFiles().map((file) => ({
    file,
    source: readFileSync(path.join(APPS_DIR, file), "utf8"),
  })),
  { file: path.relative(ROOT, KIT), source: readFileSync(KIT, "utf8") },
];

// Assignment or `+=` to innerHTML/outerHTML, also in bracket form, and the other HTML parsers.
const HTML_SINK =
  /\.(innerHTML|outerHTML)\s*\+?=(?!=)|\[\s*["'`](innerHTML|outerHTML)["'`]\s*\]\s*\+?=(?!=)|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment|DOMParser|document\.write|srcdoc/g;
const CODE_FROM_STRING = /\beval\s*\(|new\s+Function\s*\(|set(Timeout|Interval)\s*\(\s*["'`]/g;

// Every host an app or widget may talk to or embed.
const ALLOWED_HOSTS = new Set([
  "cdn.buienradar.nl",
  "data.buienradar.nl",
  "forecast.buienradar.nl",
  "gadgets.buienradar.nl",
  "gpsgadget.buienradar.nl",
  "image.buienradar.nl",
  "location.buienradar.nl",
  "observations.buienradar.nl",
  "www.buienradar.nl",
  "embed.windy.com",
  "www.youtube-nocookie.com",
  "i.ytimg.com",
  // XML namespace of inline SVG, never fetched
  "www.w3.org",
]);

describe("REQ-PLAT-011 Security: no HTML or code from strings", () => {
  it("apps and the widget kit found to check", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(files.map((f) => f.file)).toContain("packages/widget-kit/src/widget-kit.js");
  });

  it.each([
    "el.innerHTML = text",
    "el.innerHTML += text",
    "el.outerHTML=text",
    'el["innerHTML"] = text',
    "el['outerHTML'] += text",
    "el.insertAdjacentHTML('beforeend', text)",
    "el.setHTMLUnsafe(text)",
    "range.createContextualFragment(text)",
    "new DOMParser().parseFromString(text, 'text/html')",
    "document.write(text)",
    "frame.srcdoc = text",
  ])("the sink check catches %s", (line) => {
    expect(line.match(HTML_SINK)).not.toBeNull();
  });

  it.each(["el.textContent = text", "if (el.innerHTML === '') return;", "el.innerText = text"])(
    "the sink check allows %s",
    (line) => {
      expect(line.match(HTML_SINK)).toBeNull();
    },
  );

  it.each(files)("$file never builds HTML from a string", ({ source }) => {
    expect(
      source.match(HTML_SINK),
      "innerHTML-style sink: use textContent or DOM nodes",
    ).toBeNull();
  });

  it.each(files)("$file never turns strings into code", ({ source }) => {
    expect(source.match(CODE_FROM_STRING)).toBeNull();
  });
});

describe("REQ-PLAT-012 Security: outbound hosts", () => {
  it.each(files)("$file only references allowed hosts", ({ source }) => {
    const hosts = [...source.matchAll(/\bhttps?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]);
    for (const host of hosts) expect(ALLOWED_HOSTS, `host ${host}`).toContain(host);
  });

  it.each(files)("$file uses https for everything it loads", ({ source }) => {
    const insecure = [...source.matchAll(/\bhttp:\/\/([a-z0-9.-]+)/gi)]
      .map((m) => m[1])
      .filter((host) => host !== "www.w3.org");
    expect(insecure).toEqual([]);
  });

  it.each(files)("$file gives embedded frames a referrer policy", ({ source }) => {
    const frames = source.match(/createElement\(\s*["']iframe["']\s*\)|<iframe\b/g)?.length ?? 0;
    const policies = source.match(/referrerpolicy/gi)?.length ?? 0;
    expect(policies).toBeGreaterThanOrEqual(frames);
  });

  it.each(files)("$file opens new windows with noopener", ({ source }) => {
    for (const link of source.match(/<a\b[^>]*target=["']_blank["'][^>]*>/g) ?? []) {
      expect(link).toMatch(/rel=["'][^"']*noopener/);
    }
  });
});

// Hostile bodies a caller on the local network could send to a widget's write routes.
const HOSTILE_BODIES = [
  null,
  "items",
  {},
  { items: "x" },
  { items: [null] },
  { items: Array.from({ length: 11 }, (_, i) => ({ id: `a${i}` })) },
  { items: [{ id: '"><img src=x onerror=alert(1)>' }] },
  { items: [{ id: "a" }, { id: "a" }] },
  { items: [{ id: "x".repeat(20000) }] },
  JSON.parse('{"items": [{"id": "a", "__proto__": {"polluted": true}}]}'),
];

const writeRoutes = allWidgets().flatMap((widget) =>
  Object.entries(widget.compose.api ?? {})
    .filter(([, route]) => route.method !== "GET")
    // Loaded here, not inside a test: mutation testing then counts the modules' top-level code
    // as loading, not as something these hostile bodies should notice.
    .map(([name]) => ({
      widget: `${widget.app.short}/${widget.id}`,
      name,
      api: require(path.join(widget.dir, "api.js")),
    })),
);

describe("REQ-PLAT-013 Security: widget API write routes", () => {
  it.each(writeRoutes)(
    "$widget $name rejects malformed input and stores nothing",
    async (route) => {
      const homey = {
        settings: { get: () => null, set: vi.fn(), unset: vi.fn(), getKeys: () => [] },
        api: { realtime: vi.fn() },
        error: vi.fn(),
      };
      const query = { widgetId: "a1b2c3d4-0000-4000-8000-abcdefabcdef" };
      for (const body of HOSTILE_BODIES) {
        await expect(
          route.api[route.name]({ homey, query, body }),
          JSON.stringify(body),
        ).rejects.toThrow();
      }
      for (const badQuery of [{}, { widgetId: "../x" }, { widgetId: "x".repeat(100) }]) {
        await expect(
          route.api[route.name]({ homey, query: badQuery, body: { items: [] } }),
        ).rejects.toThrow();
      }
      expect(homey.settings.set).not.toHaveBeenCalled();
      expect(homey.api.realtime).not.toHaveBeenCalled();
      expect({}.polluted).toBeUndefined();
    },
  );
});
