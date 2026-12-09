import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const Server = require("./public/server.js");
const E = require("./public/engine.js");

const NOW = Date.UTC(2026, 9, 2, 8, 0, 0);
const MINUTE = 60 * 1000;
const query = { widgetId: "w1" };

/** A settings store like homey.settings, with spies and copies in and out. */
function memoryStore(initial = {}) {
  const data = structuredClone(initial);
  return {
    data,
    get: vi.fn((key) => (key in data ? structuredClone(data[key]) : null)),
    set: vi.fn((key, value) => {
      data[key] = structuredClone(value);
    }),
    unset: vi.fn((key) => {
      delete data[key];
    }),
  };
}

/** A store that already holds a save for w1, last simulated at `at`. */
const storeWithSave = (at = NOW, change = (save) => save) =>
  memoryStore({ aquarium2_w1: change(E.createSave(at)) });

describe("widget ids", () => {
  it.each([
    ["no query", undefined],
    ["no widget id", {}],
    ["an empty id", { widgetId: "" }],
    ["a number", { widgetId: 7 }],
    ["a space", { widgetId: "w 1" }],
    ["a slash at the end", { widgetId: "w1/" }],
    ["a slash at the start", { widgetId: "/w1" }],
    ["65 characters", { widgetId: "a".repeat(65) }],
  ])("refuses %s before touching the store", (_, badQuery) => {
    const store = memoryStore();
    expect(() => Server.getState(store, badQuery, NOW)).toThrow("Invalid or missing widgetId");
    expect(() => Server.doAction(store, badQuery, { actions: [] }, NOW)).toThrow(
      "Invalid or missing widgetId",
    );
    expect(store.get).not.toHaveBeenCalled();
    expect(store.set).not.toHaveBeenCalled();
  });

  it.each([["w1"], ["a"], ["A-z_09"], ["a".repeat(64)]])("accepts %j", (widgetId) => {
    const store = memoryStore();
    Server.getState(store, { widgetId }, NOW);
    expect(Object.keys(store.data)).toEqual([`aquarium2_${widgetId}`]);
  });
});

describe("REQ-PLAT-013 request bodies", () => {
  it.each([
    ["nothing", undefined, "Invalid body"],
    ["false", false, "Invalid body"],
    ["text", "actions", "Invalid body"],
    ["a list", [{ type: "feed" }], "Invalid body"],
    ["a reset that is not true", { reset: "yes" }, "Invalid reset"],
    ["a reset of false", { reset: false }, "Invalid reset"],
    ["no actions", {}, "Invalid actions"],
    ["actions that are not a list", { actions: { type: "feed" } }, "Invalid actions"],
    ["a batch id that is a number", { batch: 5, actions: [] }, "Invalid batch"],
    ["an empty batch id", { batch: "", actions: [] }, "Invalid batch"],
    ["a batch id with a slash at the end", { batch: "b1/", actions: [] }, "Invalid batch"],
    ["a batch id with a slash at the start", { batch: "/b1", actions: [] }, "Invalid batch"],
    ["a batch id of 33 characters", { batch: "b".repeat(33), actions: [] }, "Invalid batch"],
  ])("refuses %s and stores nothing", (_, body, message) => {
    const store = storeWithSave();
    store.set.mockClear();
    expect(() => Server.doAction(store, query, body, NOW)).toThrow(message);
    expect(store.set).not.toHaveBeenCalled();
  });

  it.each([["b"], ["B-z_09"], ["b".repeat(32)]])("accepts the batch id %j", (batch) => {
    const store = storeWithSave();
    const res = Server.doAction(store, query, { batch, actions: [] }, NOW);
    expect(res.save.batches).toEqual([batch]);
  });

  it("applies at most MAX_ACTIONS actions of one request", () => {
    const store = storeWithSave();
    const actions = Array.from({ length: Server.MAX_ACTIONS + 5 }, () => ({ type: "nope" }));
    const res = Server.doAction(store, query, { actions }, NOW);
    expect(Server.MAX_ACTIONS).toBe(50);
    expect(res.results).toHaveLength(50);
  });
});

describe("loading a save", () => {
  it("starts a new save, stores it and says so", () => {
    const store = memoryStore();
    const res = Server.getState(store, query, NOW);
    expect(res.created).toBe(true);
    expect(res.now).toBe(NOW);
    expect(res.save.coins).toBe(E.createSave(NOW).coins);
    expect(res.save.pearls).toBe(E.createSave(NOW).pearls);
    expect(store.data.aquarium2_w1).toEqual(res.save);
    expect(store.unset).not.toHaveBeenCalled();
  });

  it("gives a first-version player 250 coins and 5 pearls on top, and drops the old save", () => {
    const store = memoryStore({ aquarium_w1: { coins: 3 } });
    const res = Server.getState(store, query, NOW);
    const fresh = E.createSave(NOW);
    expect(res.save.coins).toBe(fresh.coins + 250);
    expect(res.save.pearls).toBe(fresh.pearls + 5);
    expect(store.unset).toHaveBeenCalledWith("aquarium_w1");
    expect(store.data).not.toHaveProperty("aquarium_w1");
  });

  it("keeps a save the engine cannot read aside, and starts over", () => {
    const broken = { v: 2, tanks: 5 };
    const store = memoryStore({ aquarium2_w1: broken });
    const migrate = vi.spyOn(E, "migrate").mockImplementationOnce(() => {
      throw new Error("unreadable");
    });
    const res = Server.getState(store, query, NOW);
    migrate.mockRestore();
    expect(store.data.aquarium2bad_w1).toEqual(broken);
    expect(res.created).toBe(true);
    expect(res.save.coins).toBe(E.createSave(NOW).coins);
    expect(store.unset).toHaveBeenCalledWith("aquarium_w1");
  });

  it("reads an existing save without calling it new", () => {
    const store = storeWithSave(NOW, (save) => ({ ...save, coins: 77 }));
    const res = Server.getState(store, query, NOW);
    expect(res.created).toBe(false);
    expect(res.save.coins).toBe(77);
  });
});

describe("REQ-AQ-003 catching up idle time", () => {
  it.each([
    [29, false],
    [30, true],
    [31, true],
  ])("after %i minutes away, writes the save back: %s", (minutes, written) => {
    const store = storeWithSave(NOW);
    Server.getState(store, query, NOW + minutes * MINUTE);
    expect(store.set).toHaveBeenCalledTimes(written ? 1 : 0);
  });

  it("reports what happened while away", () => {
    const store = storeWithSave(NOW);
    const { away } = Server.getState(store, query, NOW + 60 * MINUTE);
    expect(Object.keys(away)).toEqual(["hours", "coins", "algae", "debris", "eggs"]);
    expect(away.hours).toBe(1);
  });
});

describe("REQ-AQ-002 actions", () => {
  it("catches up idle time before applying the actions", () => {
    const store = storeWithSave(NOW);
    const res = Server.doAction(store, query, { actions: [] }, NOW + 60 * MINUTE);
    expect(res.save).toEqual(Server.getState(storeWithSave(NOW), query, NOW + 60 * MINUTE).save);
    expect(store.data.aquarium2_w1).toEqual(res.save);
  });

  it("reports each action's result and keeps going after one the engine throws on", () => {
    const store = storeWithSave();
    const throwing = {
      get type() {
        throw new Error("broken action");
      },
    };
    const res = Server.doAction(
      store,
      query,
      { actions: [throwing, { type: "nope" }, { type: "buyFood", food: "flakes" }] },
      NOW,
    );
    expect(res.results).toEqual([
      { ok: false, error: "invalid" },
      { ok: false, error: "unknown" },
      { ok: true },
    ]);
    expect(res.now).toBe(NOW);
  });

  it("resets to a fresh save and stores it", () => {
    const store = storeWithSave(NOW, (save) => ({ ...save, coins: 999 }));
    const res = Server.doAction(store, query, { reset: true }, NOW);
    expect(res).toEqual({ save: E.createSave(NOW), now: NOW, results: [] });
    expect(store.data.aquarium2_w1).toEqual(E.createSave(NOW));
  });

  it("answers a batch seen before with the save as it is, applying nothing", () => {
    const store = storeWithSave(NOW, (save) => ({ ...save, batches: ["b1"] }));
    store.set.mockClear();
    const res = Server.doAction(
      store,
      query,
      { batch: "b1", actions: [{ type: "buyFood", food: "flakes" }] },
      NOW,
    );
    expect(res.duplicate).toBe(true);
    expect(res.results).toEqual([]);
    expect(store.set).not.toHaveBeenCalled();
  });

  it("remembers the batch of the very first request, on a save that is new", () => {
    const store = memoryStore();
    const res = Server.doAction(store, query, { batch: "b1", actions: [] }, NOW);
    expect(res.save.batches).toEqual(["b1"]);
  });

  it("remembers the last eight batch ids, and none for a request without one", () => {
    const store = storeWithSave();
    Server.doAction(store, query, { actions: [] }, NOW);
    expect(store.data.aquarium2_w1.batches ?? []).toEqual([]);
    for (let i = 1; i <= 9; i++)
      Server.doAction(store, query, { batch: `b${i}`, actions: [] }, NOW);
    expect(store.data.aquarium2_w1.batches).toEqual([
      "b2",
      "b3",
      "b4",
      "b5",
      "b6",
      "b7",
      "b8",
      "b9",
    ]);
  });
});
