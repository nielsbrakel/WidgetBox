import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const Stopwatch = require("./public/stopwatch.js");

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 9, 2, 10, 0, 0);

const config = (overrides = {}) => ({ ...Stopwatch.readConfig({}), ...overrides });
const stopped = (id, elapsedMs = 0, laps = []) => ({
  id,
  elapsedMs,
  startedAt: null,
  laps,
  isNew: false,
});
const running = (id, { elapsedMs = 0, startedAt = T0, laps = [] } = {}) => ({
  ...stopped(id, elapsedMs, laps),
  startedAt,
});
let ids = 0;
const context = (overrides = {}) => ({
  now: T0,
  config: config(),
  createId: () => `new-${++ids}`,
  ...overrides,
});

describe("readConfig", () => {
  it("shows hundredths, hides laps, allows adding, one stopwatch and at most three by default", () => {
    expect(Stopwatch.readConfig({})).toEqual({
      showMilliseconds: true,
      showLaps: false,
      allowAdding: true,
      initialCount: 1,
      maxCount: 3,
    });
  });

  it("turns options on or off only for real checkbox values", () => {
    expect(
      Stopwatch.readConfig({
        showMilliseconds: false,
        showLaps: true,
        allowAddingStopwatches: false,
      }),
    ).toMatchObject({ showMilliseconds: false, showLaps: true, allowAdding: false });
    expect(Stopwatch.readConfig({ showMilliseconds: 0, showLaps: "true" })).toMatchObject({
      showMilliseconds: true,
      showLaps: false,
    });
  });

  it.each([
    ["missing", undefined, undefined, 1, 3],
    ["text", "4", "6", 4, 6],
    ["zero, as the default", 0, 0, 1, 3],
    ["not a number, as the default", "x", "y", 1, 3],
    ["above 10, clamped", 50, 50, 10, 10],
    ["below 1, clamped", -2, -2, 1, 1],
    ["fractions, rounded", 1.6, 2.4, 2, 2],
  ])("reads counts that are %s", (_, initial, max, initialCount, maxCount) => {
    expect(
      Stopwatch.readConfig({ initialStopwatches: initial, maxStopwatches: max }),
    ).toMatchObject({ initialCount, maxCount });
  });
});

describe("createStopwatch", () => {
  it("starts stopped at zero without laps, marked new", () => {
    expect(Stopwatch.createStopwatch("a")).toEqual({
      id: "a",
      elapsedMs: 0,
      startedAt: null,
      laps: [],
      isNew: true,
    });
  });
});

describe("elapsedMs", () => {
  it("is the stored time while stopped", () => {
    expect(Stopwatch.elapsedMs(stopped("a", 1234), T0 + HOUR)).toBe(1234);
  });

  it("adds the time since the start while running", () => {
    expect(Stopwatch.elapsedMs(running("a", { elapsedMs: 500 }), T0 + 2500)).toBe(3000);
  });

  it("never counts backwards when the clock is behind the start", () => {
    expect(Stopwatch.elapsedMs(running("a", { elapsedMs: 500 }), T0 - 2000)).toBe(500);
  });

  it("follows a state restored from the Homey with the Homey's clock", () => {
    // Started on another device at Homey time T0; now() is the Homey's time on this device.
    expect(Stopwatch.elapsedMs(running("a"), T0 + 90 * SECOND)).toBe(90 * SECOND);
  });

  it("counts real time across the end of summer time", () => {
    const start = Date.parse("2026-10-25T00:30:00Z"); // 02:30 summer time in Amsterdam
    const sw = running("a", { startedAt: start });
    expect(Stopwatch.elapsedMs(sw, Date.parse("2026-10-25T01:30:00Z"))).toBe(HOUR);
  });
});

describe("isUntouched", () => {
  it("is true only for a stopped stopwatch at zero", () => {
    expect(Stopwatch.isUntouched(stopped("a"))).toBe(true);
    expect(Stopwatch.isUntouched(stopped("a", 1))).toBe(false);
    expect(Stopwatch.isUntouched(running("a"))).toBe(false);
  });
});

describe("formatting", () => {
  it.each([
    [0, "00:00", ".00"],
    [9, "00:00", ".00"],
    [10, "00:00", ".01"],
    [999, "00:00", ".99"],
    [61_230, "01:01", ".23"],
    [HOUR - 1, "59:59", ".99"],
    [HOUR, "1:00:00", ".00"],
    [25 * HOUR + 61_000, "25:01:01", ".00"],
  ])("splits %i ms into %s and %s", (ms, main, fraction) => {
    expect(Stopwatch.formatParts(ms)).toEqual({ main, fraction });
  });

  it("shows hundredths only when asked", () => {
    expect(Stopwatch.formatText(61_230, true)).toBe("01:01.23");
    expect(Stopwatch.formatText(61_230, false)).toBe("01:01");
  });
});

describe("act", () => {
  const one = (list, id) => list.find((sw) => sw.id === id);

  it("starts a stopped stopwatch at Homey's now", () => {
    const next = Stopwatch.act([stopped("a", 500)], "toggle", "a", context({ now: T0 + 7 }));
    expect(one(next, "a")).toMatchObject({ elapsedMs: 500, startedAt: T0 + 7 });
  });

  it("stops a running stopwatch and keeps the time", () => {
    const next = Stopwatch.act(
      [running("a", { elapsedMs: 500 })],
      "toggle",
      "a",
      context({ now: T0 + 1000 }),
    );
    expect(one(next, "a")).toMatchObject({ elapsedMs: 1500, startedAt: null });
  });

  it("resets to zero and clears the laps", () => {
    const next = Stopwatch.act([running("a", { laps: [1, 2] })], "reset", "a", context());
    expect(one(next, "a")).toEqual(stopped("a"));
  });

  it("records a lap as the total time while running", () => {
    const next = Stopwatch.act(
      [running("a", { laps: [400] })],
      "lap",
      "a",
      context({ now: T0 + 900 }),
    );
    expect(one(next, "a").laps).toEqual([400, 900]);
  });

  it("records no lap while stopped or after 99 laps", () => {
    const stoppedNext = Stopwatch.act([stopped("a", 5)], "lap", "a", context());
    expect(one(stoppedNext, "a").laps).toEqual([]);
    const laps = Array.from({ length: 99 }, (_, i) => i);
    const full = Stopwatch.act([running("a", { laps })], "lap", "a", context({ now: T0 + HOUR }));
    expect(one(full, "a").laps).toHaveLength(99);
  });

  it("removes a stopwatch", () => {
    const next = Stopwatch.act([stopped("a"), stopped("b")], "remove", "b", context());
    expect(next.map((sw) => sw.id)).toEqual(["a"]);
  });

  it("adds a new stopwatch up to the maximum", () => {
    const cfg = config({ maxCount: 2 });
    const next = Stopwatch.act([stopped("a")], "add", undefined, context({ config: cfg }));
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ elapsedMs: 0, startedAt: null, isNew: true });
    expect(Stopwatch.act(next, "add", undefined, context({ config: cfg }))).toHaveLength(2);
  });

  it("does not change the list or stopwatches it was given", () => {
    const list = [running("a", { laps: [1] })];
    Stopwatch.act(list, "lap", "a", context({ now: T0 + 5 }));
    Stopwatch.act(list, "toggle", "a", context({ now: T0 + 5 }));
    expect(list).toEqual([running("a", { laps: [1] })]);
  });

  it("leaves the other stopwatches as they were", () => {
    const b = stopped("b");
    expect(Stopwatch.act([stopped("a"), b], "toggle", "a", context())[1]).toBe(b);
  });

  it("returns null for an unknown action or a stopwatch that is gone", () => {
    expect(Stopwatch.act([stopped("a")], "explode", "a", context())).toBeNull();
    expect(Stopwatch.act([stopped("a")], "toggle", "gone", context())).toBeNull();
  });
});

describe("reconcileCount", () => {
  const create = () => {
    let n = 0;
    return () => Stopwatch.createStopwatch(`n${++n}`);
  };

  it("creates the initial number for a new widget", () => {
    const next = Stopwatch.reconcileCount([], config({ initialCount: 2 }), create());
    expect(next.map((sw) => sw.id)).toEqual(["n1", "n2"]);
  });

  it("keeps added stopwatches while adding is on, also above a lowered maximum", () => {
    const list = [stopped("a"), stopped("b")];
    expect(Stopwatch.reconcileCount(list, config({ maxCount: 1 }), create())).toBe(list);
  });

  it("with adding off, fixes the count and removes only untouched ones from the end", () => {
    const cfg = config({ allowAdding: false, initialCount: 1 });
    const list = [stopped("a"), stopped("b", 5), stopped("c")];
    expect(Stopwatch.reconcileCount(list, cfg, create()).map((sw) => sw.id)).toEqual(["a", "b"]);
    const grow = config({ allowAdding: false, initialCount: 2 });
    expect(Stopwatch.reconcileCount([stopped("a")], grow, create()).map((sw) => sw.id)).toEqual([
      "a",
      "n1",
    ]);
  });

  it("returns the same list when nothing changes", () => {
    const list = [stopped("a")];
    expect(Stopwatch.reconcileCount(list, config(), create())).toBe(list);
  });
});

describe("lapRows", () => {
  it("lists the newest three laps first with split and total times", () => {
    const rows = Stopwatch.lapRows([1000, 2500, 3000, 6000]);
    expect(rows).toEqual([
      { number: 4, split: 3000, total: 6000, mark: "slowest" },
      { number: 3, split: 500, total: 3000, mark: "fastest" },
      { number: 2, split: 1500, total: 2500, mark: "" },
    ]);
  });

  it("marks fastest and slowest only from three laps on", () => {
    expect(Stopwatch.lapRows([1000, 3000]).map((row) => row.mark)).toEqual(["", ""]);
    expect(Stopwatch.lapRows([1000, 3000, 3500]).map((row) => row.mark)).toEqual([
      "fastest",
      "slowest",
      "",
    ]);
  });

  it("compares all laps, also those no longer shown", () => {
    const rows = Stopwatch.lapRows([100, 1100, 2100, 3100, 4100]);
    expect(rows.map((row) => row.mark)).toEqual(["slowest", "slowest", "slowest"]);
  });

  it("is empty without laps", () => {
    expect(Stopwatch.lapRows([])).toEqual([]);
  });
});

describe("buttons", () => {
  const cfg = config();

  it("shows reset (disabled when untouched) and start for a stopped stopwatch", () => {
    expect(Stopwatch.buttons(stopped("a"), cfg, false)).toEqual([
      { action: "reset", icon: "reset", label: "reset", variant: "", disabled: true },
      { action: "toggle", icon: "play", label: "start", variant: "btn-primary", disabled: false },
    ]);
    expect(Stopwatch.buttons(stopped("a", 5), cfg, false)[0].disabled).toBe(false);
  });

  it("shows reset and pause while running without laps", () => {
    expect(Stopwatch.buttons(running("a"), cfg, false)).toEqual([
      { action: "reset", icon: "reset", label: "reset", variant: "", disabled: false },
      { action: "toggle", icon: "pause", label: "pause", variant: "btn-primary", disabled: false },
    ]);
  });

  it("shows lap instead of reset while running with laps on, disabled after 99", () => {
    const laps = config({ showLaps: true });
    expect(Stopwatch.buttons(running("a"), laps, false)[0]).toEqual({
      action: "lap",
      icon: "lap",
      label: "lap",
      variant: "",
      disabled: false,
    });
    const full = running("a", { laps: Array.from({ length: 99 }, (_, i) => i) });
    expect(Stopwatch.buttons(full, laps, false)[0].disabled).toBe(true);
    expect(Stopwatch.buttons(stopped("a", 5), laps, false)[0].action).toBe("reset");
  });

  it("adds a remove button last when the list can be edited", () => {
    expect(Stopwatch.buttons(stopped("a"), cfg, true)[2]).toEqual({
      action: "remove",
      icon: "close",
      label: "remove",
      variant: "btn-ghost",
      disabled: false,
    });
  });
});

describe("canAdd and canRemove", () => {
  it("follow the maximum and the adding setting", () => {
    const cfg = config({ maxCount: 2 });
    expect(Stopwatch.canAdd([stopped("a")], cfg)).toBe(true);
    expect(Stopwatch.canAdd([stopped("a"), stopped("b")], cfg)).toBe(false);
    expect(Stopwatch.canRemove([stopped("a")], cfg)).toBe(false);
    expect(Stopwatch.canRemove([stopped("a"), stopped("b")], cfg)).toBe(true);
    const fixed = config({ allowAdding: false });
    expect(Stopwatch.canAdd([], fixed)).toBe(false);
    expect(Stopwatch.canRemove([stopped("a"), stopped("b")], fixed)).toBe(false);
  });
});

describe("nextTickDelay", () => {
  it("is null when nothing runs", () => {
    expect(Stopwatch.nextTickDelay([stopped("a", 5)], T0, true)).toBeNull();
  });

  it("ticks at 20 Hz while hundredths are shown", () => {
    expect(Stopwatch.nextTickDelay([running("a")], T0 + 123, true)).toBe(50);
  });

  it("otherwise waits for the next whole second of the soonest stopwatch", () => {
    const list = [running("a"), running("b", { elapsedMs: 500 }), stopped("c", 990)];
    expect(Stopwatch.nextTickDelay(list, T0 + 300, false)).toBe(200 + 5);
    expect(Stopwatch.nextTickDelay([running("a")], T0, false)).toBe(1000 + 5);
  });
});

describe("canonical", () => {
  it("keeps the stored fields in a fixed order with whole milliseconds", () => {
    const sw = { ...running("a", { elapsedMs: 10.6, laps: [1.4, 2.5] }), isNew: true, x: 1 };
    expect(JSON.stringify(Stopwatch.canonical([sw]))).toBe(
      JSON.stringify([{ id: "a", elapsedMs: 11, startedAt: T0, laps: [1, 3] }]),
    );
  });
});
