import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const { DAY_MS, STALE_AFTER_MS, createStateApi, pruneStaleStates } = require("./widgetState");
const stopwatchApi = require("../widgets/stopwatch/api");
const timerApi = require("../widgets/timer/api");

const createFakeHomey = () => {
  const store = new Map();
  return {
    store,
    settings: {
      get: (key) => store.get(key) ?? null,
      set: (key, value) => store.set(key, structuredClone(value)),
      unset: (key) => store.delete(key),
      getKeys: () => [...store.keys()],
    },
    api: { realtime: vi.fn() },
    error: vi.fn(),
  };
};

const widgetId = "a1b2c3d4-0000-4000-8000-abcdefabcdef";
const query = { widgetId };

const stopwatch = (overrides = {}) => ({
  id: "sw1",
  elapsedMs: 1500,
  startedAt: null,
  laps: [500, 1200],
  ...overrides,
});

const timer = (overrides = {}) => ({
  id: "t1",
  status: "idle",
  durationMs: 300000,
  remainingMs: 300000,
  startedAt: null,
  ...overrides,
});

describe.each([
  ["stopwatch", stopwatchApi],
  ["timer", timerApi],
])("%s widget.compose.json api block", (name, api) => {
  it("declares exactly the functions exported by api.js", () => {
    const composePath = path.resolve(__dirname, `../widgets/${name}/widget.compose.json`);
    const compose = JSON.parse(readFileSync(composePath, "utf8"));
    expect(Object.keys(compose.api).sort()).toEqual(Object.keys(api).sort());
  });
});

describe("REQ-TMR-005 REQ-PLAT-013 stopwatch state api", () => {
  let homey;
  beforeEach(() => {
    homey = createFakeHomey();
  });

  it("returns null when nothing is stored", async () => {
    expect(await stopwatchApi.getState({ homey, query })).toBeNull();
  });

  it("stores a validated copy, stamps updatedAt and broadcasts it", async () => {
    const body = { items: [stopwatch({ extra: "dropped" })], junk: true };
    const saved = await stopwatchApi.setState({ homey, query, body });

    const stored = homey.store.get(`stopwatch_${widgetId}`);
    expect(stored.items).toEqual([stopwatch()]);
    expect(stored).not.toHaveProperty("junk");
    expect(typeof stored.updatedAt).toBe("number");
    expect(saved.serverNow).toBeTypeOf("number");
    expect(homey.api.realtime).toHaveBeenCalledWith("stopwatch:state", {
      widgetId,
      state: expect.objectContaining({ items: stored.items }),
    });

    const loaded = await stopwatchApi.getState({ homey, query });
    expect(loaded.items).toEqual(stored.items);
    expect(loaded.serverNow).toBeTypeOf("number");
  });

  it("validates stored state again on read and returns nothing when it no longer passes", async () => {
    // Stored by an older app version, or edited by hand: never trust it on the way out either.
    homey.store.set(`stopwatch_${widgetId}`, {
      items: [stopwatch({ id: '"><img src=x onerror=alert(1)>' })],
      updatedAt: Date.now(),
    });
    expect(await stopwatchApi.getState({ homey, query })).toBeNull();
  });

  it("drops unknown stored fields on read", async () => {
    homey.store.set(`stopwatch_${widgetId}`, {
      items: [stopwatch({ extra: "<b>old</b>" })],
      updatedAt: 1234,
    });
    const loaded = await stopwatchApi.getState({ homey, query });
    expect(loaded.items).toEqual([stopwatch()]);
    expect(loaded.updatedAt).toBe(1234);
  });

  it("returns items in the same key order as the widgets serialize them (id first)", async () => {
    const saved = await stopwatchApi.setState({ homey, query, body: { items: [stopwatch()] } });
    expect(JSON.stringify(saved.items)).toBe(JSON.stringify([stopwatch()]));
    const timers = await timerApi.setState({ homey, query, body: { items: [timer()] } });
    expect(JSON.stringify(timers.items)).toBe(JSON.stringify([timer()]));
  });

  it("still saves when the realtime broadcast fails", async () => {
    homey.api.realtime.mockImplementation(() => {
      throw new Error("offline");
    });
    await stopwatchApi.setState({ homey, query, body: { items: [stopwatch()] } });
    expect(homey.store.size).toBe(1);
    expect(homey.error).toHaveBeenCalledWith(
      "Failed to broadcast stopwatch state",
      expect.any(Error),
    );
  });

  it.each([
    ["missing widgetId", {}, { items: [] }],
    ["malformed widgetId", { widgetId: "../etc" }, { items: [] }],
    ["overlong widgetId", { widgetId: "x".repeat(65) }, { items: [] }],
  ])("rejects %s", async (_, badQuery, body) => {
    await expect(stopwatchApi.setState({ homey, query: badQuery, body })).rejects.toThrow();
    await expect(stopwatchApi.getState({ homey, query: badQuery })).rejects.toThrow();
    expect(homey.store.size).toBe(0);
  });

  it.each([
    ["a non-object body", "nope"],
    ["missing items", {}],
    ["too many items", { items: Array.from({ length: 11 }, (_, i) => stopwatch({ id: `s${i}` })) }],
    ["duplicate ids", { items: [stopwatch(), stopwatch()] }],
    ["a bad item id", { items: [stopwatch({ id: "<script>" })] }],
    ["negative elapsed", { items: [stopwatch({ elapsedMs: -1 })] }],
    ["string elapsed", { items: [stopwatch({ elapsedMs: "10" })] }],
    ["a far future start", { items: [stopwatch({ startedAt: Date.now() + 2 * DAY_MS })] }],
    ["too many laps", { items: [stopwatch({ laps: Array(100).fill(1) })] }],
    ["non-numeric laps", { items: [stopwatch({ laps: ["x"] })] }],
  ])("rejects %s", async (_, body) => {
    await expect(stopwatchApi.setState({ homey, query, body })).rejects.toThrow(/Invalid state/);
    expect(homey.store.size).toBe(0);
  });
});

describe("REQ-TMR-005 REQ-PLAT-013 timer state api", () => {
  let homey;
  beforeEach(() => {
    homey = createFakeHomey();
  });

  it("accepts idle, running and paused timers", async () => {
    const items = [
      timer(),
      timer({ id: "t2", status: "running", startedAt: Date.now(), remainingMs: 1000 }),
      timer({ id: "t3", status: "paused", remainingMs: 12345 }),
    ];
    await timerApi.setState({ homey, query, body: { items } });
    expect(homey.store.get(`timer_${widgetId}`).items).toEqual(items);
  });

  it("keeps timer and stopwatch state of the same instance id apart", async () => {
    await timerApi.setState({ homey, query, body: { items: [timer()] } });
    expect(await stopwatchApi.getState({ homey, query })).toBeNull();
  });

  it.each([
    ["an unknown status", timer({ status: "finished" })],
    ["running without a start", timer({ status: "running" })],
    ["paused with a start", timer({ status: "paused", startedAt: Date.now() })],
    ["remaining above duration", timer({ remainingMs: 300001 })],
    ["a duration of 24 hours", timer({ durationMs: 24 * 3600 * 1000, remainingMs: 0 })],
  ])("rejects %s", async (_, item) => {
    await expect(timerApi.setState({ homey, query, body: { items: [item] } })).rejects.toThrow(
      /Invalid state/,
    );
  });
});

describe("REQ-TMR-005 REQ-PLAT-013 state validation at its limits", () => {
  let homey;
  beforeEach(() => {
    homey = createFakeHomey();
  });
  const save = (body, api = stopwatchApi, q = query) => api.setState({ homey, query: q, body });

  it.each([
    ["no body", null, "expected { items: [] }"],
    ["an item that is null", { items: [null] }, "item is not an object"],
    ["an item that is a string", { items: ["sw1"] }, "item is not an object"],
    ["a numeric item id", { items: [stopwatch({ id: 5 })] }, "item id"],
    [
      "11 items",
      { items: Array.from({ length: 11 }, (_, i) => stopwatch({ id: `s${i}` })) },
      "more than 10 items",
    ],
    ["duplicate ids", { items: [stopwatch(), stopwatch()] }, "duplicate ids"],
    ["string elapsed", { items: [stopwatch({ elapsedMs: "10" })] }, "elapsedMs is not a number"],
    ["negative elapsed", { items: [stopwatch({ elapsedMs: -1 })] }, "elapsedMs is out of range"],
    [
      "an endless elapsed",
      { items: [stopwatch({ elapsedMs: Infinity })] },
      "elapsedMs is not a number",
    ],
    [
      "a start in two days",
      { items: [stopwatch({ startedAt: Date.now() + 2 * DAY_MS })] },
      "startedAt is out of range",
    ],
    ["laps that are no list", { items: [stopwatch({ laps: "1,2" })] }, "laps"],
    ["100 laps", { items: [stopwatch({ laps: Array(100).fill(1) })] }, "laps"],
    ["a lap that is no number", { items: [stopwatch({ laps: ["x"] })] }, "lap is not a number"],
  ])("names what is wrong with %s", async (_, body, message) => {
    await expect(save(body)).rejects.toThrow(`Invalid state: ${message}`);
    expect(homey.store.size).toBe(0);
  });

  it.each([
    ["an unknown status", timer({ status: "finished" }), "status"],
    [
      "a duration over 23:59:59",
      timer({ durationMs: 24 * 3600 * 1000 }),
      "durationMs is out of range",
    ],
    ["running without a start", timer({ status: "running" }), "startedAt"],
    [
      "a start in two days",
      timer({ status: "running", startedAt: Date.now() + 2 * DAY_MS }),
      "startedAt is out of range",
    ],
    ["remaining above duration", timer({ remainingMs: 300001 }), "remainingMs is out of range"],
  ])("names what is wrong with a timer with %s", async (_, item, message) => {
    await expect(save({ items: [item] }, timerApi)).rejects.toThrow(`Invalid state: ${message}`);
  });

  it("accepts exactly the limits: 10 items, 99 laps, zero and 23:59:59", async () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      stopwatch({ id: `s${i}`, elapsedMs: 0, laps: i === 0 ? Array(99).fill(0) : [] }),
    );
    expect((await save({ items })).items).toHaveLength(10);
    const longest = timer({ durationMs: 86399000, remainingMs: 0 });
    expect((await save({ items: [longest] }, timerApi)).items).toEqual([longest]);
  });

  it("rounds fractions and treats a missing start as not running", async () => {
    const { startedAt, ...withoutStart } = stopwatch({ elapsedMs: 1499.6 });
    const saved = await save({ items: [withoutStart] });
    expect(saved.items[0]).toMatchObject({ elapsedMs: 1500, startedAt: null });
    expect(startedAt).toBeNull();
  });

  it("names a missing or malformed widget id", async () => {
    await expect(stopwatchApi.setState({ homey, body: { items: [] } })).rejects.toThrow(
      "Invalid or missing widgetId",
    );
    await expect(stopwatchApi.getState({ homey })).rejects.toThrow("Invalid or missing widgetId");
  });

  it("refuses a state over 16 KB and keeps one of exactly 16 KB", async () => {
    // The stopwatch and timer limits stay under 16 KB; the cap guards any widget built on it.
    vi.useFakeTimers({ now: 1_800_000_000_000 });
    const notesApi = createStateApi({ prefix: "notes", sanitizeItem: ({ note }) => ({ note }) });
    const body = (length) => ({ items: [{ id: "n1", note: "x".repeat(length) }] });
    const overhead = JSON.stringify({ ...body(0), updatedAt: Date.now() }).length;
    try {
      await expect(save(body(16 * 1024 - overhead), notesApi)).resolves.toBeTruthy();
      await expect(save(body(16 * 1024 - overhead + 1), notesApi)).rejects.toThrow(
        "Invalid state: state is too large",
      );
      expect(homey.store.get(`notes_${widgetId}`).items[0].note).toHaveLength(16 * 1024 - overhead);
    } finally {
      vi.useRealTimers();
    }
  });

  it("still saves when the broadcast fails on a Homey without an error log", async () => {
    homey.api.realtime.mockImplementation(() => {
      throw new Error("offline");
    });
    delete homey.error;
    await save({ items: [stopwatch()] });
    expect(homey.store.size).toBe(1);
  });
});

describe("REQ-TMR-008 pruneStaleStates", () => {
  it("keeps a state written exactly at the limit and removes an empty one", () => {
    const homey = createFakeHomey();
    const now = Date.now();
    homey.store.set("stopwatch_edge", { items: [], updatedAt: now - STALE_AFTER_MS });
    homey.store.set("timer_empty", null);
    expect(pruneStaleStates(homey, now)).toBe(1);
    expect([...homey.store.keys()]).toEqual(["stopwatch_edge"]);
  });

  it("removes stale and malformed widget states and keeps everything else", () => {
    const homey = createFakeHomey();
    const now = Date.now();
    homey.store.set("stopwatch_fresh", { items: [], updatedAt: now - DAY_MS });
    homey.store.set("timer_stale", { items: [], updatedAt: now - STALE_AFTER_MS - 1 });
    homey.store.set("timer_legacy", { timers: [] });
    homey.store.set("timer_text", { items: [], updatedAt: String(now) });
    homey.store.set("unrelated_setting", { updatedAt: 0 });

    expect(pruneStaleStates(homey, now)).toBe(3);
    expect([...homey.store.keys()].sort()).toEqual(["stopwatch_fresh", "unrelated_setting"]);
  });
});
