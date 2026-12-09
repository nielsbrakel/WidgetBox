import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MockHomey, { translate } from "./MockHomey.js";

// The game modules are page scripts that the sandbox imports by their root-relative path. Load
// them as CommonJS, as the Homey and the aquarium's own tests do: a second, Vite-transformed copy
// would split their unit coverage in two.
vi.mock("/apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/catalog.js", () => ({}));
vi.mock("/apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/engine.js", async () => ({
  default: (await import("node:module")).createRequire(import.meta.url)(
    "../../../com.nielsvanbrakel.aquarium/widgets/aquarium/public/engine.js",
  ),
}));
vi.mock("/apps/com.nielsvanbrakel.aquarium/widgets/aquarium/public/server.js", async () => ({
  default: (await import("node:module")).createRequire(import.meta.url)(
    "../../../com.nielsvanbrakel.aquarium/widgets/aquarium/public/server.js",
  ),
}));

const LOCALE = {
  common: { loading: "Loading…", offline: "Offline since {time}" },
  widgets: { clock: { title: "Clock" } },
};

/** localStorage as the browser has it, for the state and aquarium endpoints. */
const memoryStorage = () => {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
    keys: () => [...items.keys()],
  };
};

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 9, 2, 8, 0) });
  vi.stubGlobal("localStorage", memoryStorage());
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("REQ-SBX-003 translate", () => {
  it.each([
    ["common.loading", undefined, "Loading…"],
    ["widgets.clock.title", undefined, "Clock"],
    ["common.offline", { time: "10:00" }, "Offline since 10:00"],
    ["common.offline", { other: 1 }, "Offline since {time}"],
    ["common.offline", { time: 0 }, "Offline since 0"],
    ["common.offline", undefined, "Offline since {time}"],
    ["common.offline", { constructor: undefined }, "Offline since {time}"],
    ["common.offline", { time: null }, "Offline since {time}"],
  ])("%s with %j is %j", (key, tokens, text) => {
    expect(translate(LOCALE, key, tokens)).toBe(text);
  });

  it.each([
    ["common"],
    ["common.missing"],
    ["common.loading.more"],
    ["common.loading.0"],
    ["widgets.clock"],
    ["constructor"],
    ["common.toString"],
    ["__proto__.hasOwnProperty"],
    [""],
  ])("finds no text at %j", (key) => {
    expect(translate(LOCALE, key)).toBeNull();
  });

  it("fills a token named like an object property only from the tokens given", () => {
    expect(translate({ text: "{constructor}" }, "text", {})).toBe("{constructor}");
  });

  it("finds nothing before the locale is loaded", () => {
    expect(translate(null, "common.loading")).toBeNull();
  });
});

describe("REQ-SBX-002 REQ-SBX-003 MockHomey", () => {
  const create = (options = {}) => new MockHomey({ widgetId: "clock", ...options });

  describe("ready and height", () => {
    it("counts every ready() call, so a test can see a widget that is ready twice or never", () => {
      const homey = create();
      expect(homey.readyCount).toBe(0);
      homey.ready();
      homey.ready({ height: 80 });
      expect(homey.readyCount).toBe(2);
    });

    it("reports the height of ready() and setHeight() to the sandbox", () => {
      const onHeightChange = vi.fn();
      const homey = create({ onHeightChange });
      homey.ready();
      homey.ready({});
      expect(onHeightChange).not.toHaveBeenCalled();
      homey.ready({ height: 0 });
      homey.ready({ height: "56.25%" });
      homey.setHeight(120);
      expect(onHeightChange.mock.calls).toEqual([[0], ["56.25%"], [120]]);
    });

    it("works without a height listener", () => {
      const homey = create();
      expect(() => {
        homey.ready({ height: 10 });
        homey.setHeight(20);
      }).not.toThrow();
    });
  });

  describe("translations", () => {
    it("translates from the loaded locale", () => {
      const homey = create();
      homey.setLocaleData(LOCALE);
      expect(homey.__("common.offline", { time: "9:00" })).toBe("Offline since 9:00");
      expect([...homey.missingTranslations]).toEqual([]);
    });

    it("shows a missing key as itself and records it once", () => {
      const homey = create();
      expect(homey.__("common.loading")).toBe("common.loading");
      homey.setLocaleData(LOCALE);
      expect(homey.__("widgets.clock.subtitle")).toBe("widgets.clock.subtitle");
      expect(homey.__("widgets.clock.subtitle")).toBe("widgets.clock.subtitle");
      expect([...homey.missingTranslations]).toEqual(["common.loading", "widgets.clock.subtitle"]);
      expect(console.warn).toHaveBeenCalledWith(
        "[MockHomey] Missing translation: widgets.clock.subtitle",
      );
    });
  });

  describe("settings", () => {
    it("gives a copy of the settings", () => {
      const homey = create();
      homey.settings = { size: "large" };
      const settings = homey.getSettings();
      settings.size = "small";
      expect(homey.getSettings()).toEqual({ size: "large" });
    });

    it("sends settings.set for every changed key to every listener, in order", () => {
      const homey = create();
      homey.settings = { size: "large", color: "red" };
      const first = vi.fn();
      const second = vi.fn();
      homey.on("settings.set", first);
      homey.on("settings.set", second);
      homey.updateSettings({ size: "small", text: "Hi" });
      expect(first.mock.calls).toEqual([
        ["size", "small"],
        ["text", "Hi"],
      ]);
      expect(second).toHaveBeenCalledTimes(2);
      expect(homey.getSettings()).toEqual({ size: "small", color: "red", text: "Hi" });
    });

    it("updates the settings before the first listener runs", () => {
      const homey = create();
      const seen = [];
      homey.on("settings.set", () => seen.push(homey.getSettings()));
      homey.updateSettings({ a: 1, b: 2 });
      expect(seen).toEqual([
        { a: 1, b: 2 },
        { a: 1, b: 2 },
      ]);
    });

    it("returns itself from on(), like the SDK's event emitter", () => {
      const homey = create();
      expect(homey.on("settings.set", () => {})).toBe(homey);
    });

    it("changes settings of a page that does not listen", () => {
      const homey = create();
      homey.updateSettings({ size: "small" });
      expect(homey.getSettings()).toEqual({ size: "small" });
    });
  });

  describe("other SDK calls", () => {
    it("has one fixed instance id", async () => {
      expect(await create().getWidgetInstanceId()).toBe("mock-widget-id-12345");
    });

    it("remembers the last popup URL for the tests", async () => {
      const homey = create();
      await homey.popup("https://www.buienradar.nl");
      expect(homey.lastPopupUrl).toBe("https://www.buienradar.nl");
    });
  });

  describe("state API", () => {
    const STATE = "/state?widgetId=mock-widget-id-12345";

    it("stores the state with its time and returns it with Homey's clock", async () => {
      const homey = create({ widgetId: "timer" });
      expect(await homey.api("GET", STATE)).toBeNull();
      const now = Date.now();
      expect(await homey.api("PUT", STATE, { timers: [1] })).toEqual({
        timers: [1],
        updatedAt: now,
        serverNow: now,
      });
      vi.advanceTimersByTime(5000);
      expect(await homey.api("GET", STATE)).toEqual({
        timers: [1],
        updatedAt: now,
        serverNow: now + 5000,
      });
      expect(localStorage.keys()).toEqual(["mock_state_timer_mock-widget-id-12345"]);
    });

    it("keeps the state per widget type and instance", async () => {
      await create({ widgetId: "timer" }).api("PUT", "/state?widgetId=a", { n: 1 });
      await create({ widgetId: "stopwatch" }).api("PUT", "/state?widgetId=a", { n: 2 });
      await create({ widgetId: "timer" }).api("PUT", "/state?widgetId=b", { n: 3 });
      expect((await create({ widgetId: "timer" }).api("GET", "/state?widgetId=a")).n).toBe(1);
      expect((await create({ widgetId: "stopwatch" }).api("GET", "/state?widgetId=a")).n).toBe(2);
      expect((await create({ widgetId: "timer" }).api("GET", "/state?widgetId=b")).n).toBe(3);
    });

    it("forgets the state on DELETE", async () => {
      const homey = create({ widgetId: "timer" });
      await homey.api("PUT", STATE, { n: 1 });
      expect(await homey.api("DELETE", STATE)).toBeNull();
      expect(await homey.api("GET", STATE)).toBeNull();
    });

    it("leaves the state alone on a method it does not know", async () => {
      const homey = create({ widgetId: "timer" });
      await homey.api("PUT", STATE, { n: 1 });
      expect(await homey.api("POST", STATE, { n: 2 })).toBeNull();
      expect((await homey.api("GET", STATE)).n).toBe(1);
    });

    it("keeps working in the API error scenario", async () => {
      const homey = create({ widgetId: "rain-graph" });
      homey.setScenario("error");
      await homey.api("PUT", STATE, { n: 1 });
      expect((await homey.api("GET", STATE)).n).toBe(1);
    });
  });

  describe("widget APIs", () => {
    it("fails every call in a widget's error scenario", async () => {
      const homey = create({ widgetId: "station" });
      homey.setScenario("error");
      await expect(homey.api("GET", "/station")).rejects.toThrow(
        "Simulated API Error (Debug Scenario)",
      );
    });

    it("answers a weather widget with its mock data", async () => {
      const homey = create({ widgetId: "rain-graph" });
      expect(await homey.api("GET", "/location")).toEqual({ latitude: 52.09, longitude: 5.12 });
      const forecast = await homey.api("GET", "/rain?latitude=52.09&longitude=5.12");
      expect(forecast.points).toHaveLength(24);
      homey.setScenario("no-location");
      expect(await homey.api("GET", "/location")).toBeNull();
    });

    it("passes the scenario to the weather mocks", async () => {
      const homey = create({ widgetId: "rain-graph" });
      homey.setScenario("no-rain");
      const forecast = await homey.api("GET", "/rain");
      expect(forecast.points.every((point) => point.mmPerHour === 0)).toBe(true);
    });

    it("runs the aquarium on the real game rules, from the scenario's save", async () => {
      const homey = create({ widgetId: "aquarium" });
      homey.setScenario("rich");
      const state = await homey.api("GET", "/?widgetId=x");
      expect(state.save.tanks.abyss.unlocked).toBe(true);
    });

    it("loads a fresh aquarium save when the scenario changes", async () => {
      const homey = create({ widgetId: "aquarium" });
      homey.setScenario("default");
      expect((await homey.api("GET", "/?widgetId=x")).save.tanks.amazon.unlocked).toBe(false);
      homey.setScenario("amazon");
      expect((await homey.api("GET", "/?widgetId=x")).save.tanks.amazon.unlocked).toBe(true);
    });

    it("starts in the default scenario, so choosing it keeps the aquarium's progress", async () => {
      const homey = create({ widgetId: "aquarium" });
      expect((await homey.api("GET", "/?widgetId=x")).created).toBe(true);
      homey.setScenario("default");
      expect((await homey.api("GET", "/?widgetId=x")).created).toBe(false);
    });

    it("answers a widget without debug scenarios with a placeholder", async () => {
      expect(await create({ widgetId: "no-scenarios" }).api("GET", "/anything")).toEqual({
        mock: true,
        message: "Mock response",
      });
    });

    it("answers any other widget with a placeholder, also for an unknown scenario", async () => {
      const homey = create({ widgetId: "video" });
      homey.setScenario("no-such-scenario");
      expect(await homey.api("GET", "/anything")).toEqual({
        mock: true,
        message: "Mock response",
      });
    });
  });
});
