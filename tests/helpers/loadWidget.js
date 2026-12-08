// Loads a widget page in jsdom with a mocked Homey SDK, for the `widget.test.js` file next to a
// widget (apps/*/widgets/<id>/widget.test.js). Shared by every app; the page itself stays as it
// ships. Only scripts are loaded: `style.css` is not, and jsdom does no layout, so a page test
// cannot assert what CSS shows or hides (the e2e tests do).
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { vi } from "vitest";

/** `<script src="…">` with a path inside the widget's public/ folder, which jsdom does not fetch. */
const LOCAL_SCRIPT = /<script\s+src="(?![a-z]+:|\/)([^"]+)"\s*><\/script>/g;
/** Any other script tag with a local `src`: it would silently not run, so loading fails. */
const OTHER_LOCAL_SCRIPT = /<script\b[^>]*\ssrc\s*=\s*(?!["']?(?:[a-z]+:|\/))[^>]*>/i;

const readLocale = (appDir, language) =>
  JSON.parse(fs.readFileSync(path.join(appDir, "locales", `${language}.json`), "utf8"));

/**
 * Loads `<widgetDir>/public/index.html`, with the scripts it loads from its own folder inlined so
 * they run in order, and calls the page's `onHomeyReady` with a mocked Homey.
 * Call vi.useFakeTimers() first: the page's timers and `Date` then run on the fake clock.
 *
 * - `settings`: what `Homey.getSettings()` returns.
 * - `api`: `Homey.api(method, path, body)`.
 * - `language`: the locale `Homey.__()` reads (`en` or `nl`).
 * - `beforeReady(window)`: runs after the page's scripts and before `onHomeyReady`.
 *
 * Returns the window, the Homey mock, `ready` (what `onHomeyReady` returned, awaitable),
 * `emit(event, ...args)` for realtime events and `setSetting(key, value)`.
 */
export function loadWidget(
  widgetDir,
  {
    settings = {},
    api = vi.fn(),
    language = "en",
    instanceId = "instance-1",
    reducedMotion = false,
    beforeReady,
  } = {},
) {
  const publicDir = path.join(widgetDir, "public");
  const locale = readLocale(path.resolve(widgetDir, "../.."), language);
  const html = fs
    .readFileSync(path.join(publicDir, "index.html"), "utf8")
    .replace(
      LOCAL_SCRIPT,
      (_, src) => `<script>${fs.readFileSync(path.join(publicDir, src), "utf8")}</script>`,
    );
  const skipped = html.match(OTHER_LOCAL_SCRIPT);
  if (skipped) {
    throw new Error(
      `loadWidget cannot inline ${skipped[0]}: write it as <script src="…"></script>`,
    );
  }

  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    url: "http://localhost/",
    pretendToBeVisual: true,
    beforeParse(window) {
      // The page's timers and clock follow vi.useFakeTimers().
      Object.assign(window, { Date, setTimeout, clearTimeout, setInterval, clearInterval });
      window.ResizeObserver = class {
        observe() {}
        disconnect() {}
      };
      window.matchMedia = (query) => ({
        matches: reducedMotion && query.includes("prefers-reduced-motion: reduce"),
        media: query,
        addEventListener() {},
        removeEventListener() {},
      });
    },
  });
  const { window } = dom;

  const translate = (key) => {
    const value = key.split(".").reduce((node, part) => node?.[part], locale);
    return typeof value === "string" ? value : key;
  };
  const listeners = new Map();
  const emit = (event, ...args) => {
    for (const listener of listeners.get(event) ?? []) listener(...args);
  };
  const Homey = {
    ready: vi.fn(),
    setHeight: vi.fn(),
    popup: vi.fn(),
    hapticFeedback: vi.fn(),
    api,
    getWidgetInstanceId: vi.fn(async () => instanceId),
    getSettings: () => ({ ...settings }),
    on: (event, listener) => listeners.set(event, [...(listeners.get(event) ?? []), listener]),
    __: vi.fn(translate),
  };

  beforeReady?.(window);
  const ready = window.onHomeyReady(Homey);

  return {
    window,
    document: window.document,
    Homey,
    ready,
    $: (selector) => window.document.querySelector(selector),
    $$: (selector) => [...window.document.querySelectorAll(selector)],
    emit,
    setSetting: (key, value) => emit("settings.set", key, value),
  };
}
