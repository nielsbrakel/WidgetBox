import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import plugin from "./index.js";

/** localStorage as the browser has it. */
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
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const STATE = "/state?widgetId=instance-1";
const api = (widgetId, method, endpoint, body) =>
  plugin.api({ widgetId, method, endpoint, body, scenarioId: "default" });

describe("REQ-SBX-004 the clocks' sandbox state API", () => {
  it("stores the state with its time and returns it with Homey's clock", () => {
    expect(api("timer", "GET", STATE)).toBeNull();
    const now = Date.now();
    expect(api("timer", "PUT", STATE, { timers: [1] })).toEqual({
      timers: [1],
      updatedAt: now,
      serverNow: now,
    });
    vi.advanceTimersByTime(5000);
    expect(api("timer", "GET", STATE)).toEqual({
      timers: [1],
      updatedAt: now,
      serverNow: now + 5000,
    });
    expect(localStorage.keys()).toEqual(["mock_state_timer_instance-1"]);
  });

  it("keeps the state per widget type and instance", () => {
    api("timer", "PUT", "/state?widgetId=a", { n: 1 });
    api("stopwatch", "PUT", "/state?widgetId=a", { n: 2 });
    api("timer", "PUT", "/state?widgetId=b", { n: 3 });
    expect(api("timer", "GET", "/state?widgetId=a").n).toBe(1);
    expect(api("stopwatch", "GET", "/state?widgetId=a").n).toBe(2);
    expect(api("timer", "GET", "/state?widgetId=b").n).toBe(3);
  });

  it("forgets the state on DELETE, and answers other methods with nothing", () => {
    api("timer", "PUT", STATE, { n: 1 });
    expect(api("timer", "DELETE", STATE)).toBeNull();
    expect(api("timer", "GET", STATE)).toBeNull();
    api("timer", "PUT", STATE, { n: 2 });
    expect(api("timer", "POST", STATE)).toBeNull();
    expect(api("timer", "GET", STATE).n).toBe(2);
  });

  it("leaves every other endpoint to the sandbox", () => {
    expect(api("timer", "GET", "/other")).toBeUndefined();
    expect(plugin.scenarios).toEqual({});
  });
});
