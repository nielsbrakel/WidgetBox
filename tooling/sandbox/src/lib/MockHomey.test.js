import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MockHomey, { translate } from "./MockHomey.js";

const LOCALE = {
  common: { loading: "Loading…", offline: "Offline since {time}" },
  widgets: { clock: { title: "Clock" } },
};

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 9, 2, 8, 0) });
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
      await homey.popup("https://example.com/radar");
      expect(homey.lastPopupUrl).toBe("https://example.com/radar");
    });
  });

  describe("widget APIs", () => {
    const plugin = {
      scenarios: {
        station: {
          default: { label: "Normal", type: "mock" },
          down: { label: "Down", type: "error" },
          empty: { label: "Empty", type: "mock" },
        },
      },
      api: vi.fn(async ({ widgetId, endpoint, scenarioId }) =>
        widgetId === "station" && scenarioId !== "empty" ? { endpoint, scenarioId } : undefined,
      ),
    };
    beforeEach(() => {
      plugin.api.mockClear();
    });

    it("fails every call in a widget's error scenario, without asking the plugin", async () => {
      const homey = create({ widgetId: "station", plugin });
      homey.setScenario("down");
      await expect(homey.api("GET", "/station")).rejects.toThrow(
        "Simulated API Error (Debug Scenario)",
      );
      expect(plugin.api).not.toHaveBeenCalled();
    });

    it("asks the app's plugin, with the call and the active scenario", async () => {
      const homey = create({ widgetId: "station", plugin });
      expect(await homey.api("PUT", "/station", { a: 1 })).toEqual({
        endpoint: "/station",
        scenarioId: "default",
      });
      expect(plugin.api).toHaveBeenCalledWith({
        widgetId: "station",
        method: "PUT",
        endpoint: "/station",
        body: { a: 1 },
        scenarioId: "default",
        scenario: { label: "Normal", type: "mock" },
      });
    });

    it("passes an unknown scenario on as a mock", async () => {
      const homey = create({ widgetId: "station", plugin });
      homey.setScenario("constructor");
      expect(await homey.api("GET", "/x")).toEqual({ endpoint: "/x", scenarioId: "constructor" });
      expect(plugin.api).toHaveBeenLastCalledWith(
        expect.objectContaining({ scenario: { label: "", type: "mock" } }),
      );
    });

    it("answers with a placeholder when the plugin has no answer", async () => {
      const homey = create({ widgetId: "station", plugin });
      homey.setScenario("empty");
      expect(await homey.api("GET", "/x")).toEqual({ mock: true, message: "Mock response" });
    });

    it("answers with a placeholder without a plugin, also for an unknown scenario", async () => {
      const homey = create({ widgetId: "video" });
      homey.setScenario("no-such-scenario");
      expect(await homey.api("GET", "/anything")).toEqual({
        mock: true,
        message: "Mock response",
      });
    });
  });
});
