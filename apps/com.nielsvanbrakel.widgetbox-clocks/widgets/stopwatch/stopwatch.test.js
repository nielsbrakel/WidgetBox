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
      }),
    ).toMatchObject({ showMilliseconds: false, showLaps: true });
    expect(Stopwatch.readConfig({ showMilliseconds: 0, showLaps: "true" })).toMatchObject({
      showMilliseconds: true,
      showLaps: false,
    });
  });

  it.each([
    ["missing", undefined, undefined, 1, 3],
    ["text", "4", "6", 4, 6],
    ["zero, as 1", 0, 0, 1, 1],
    ["below 1, as 1", 0.4, 0.4, 1, 1],
    ["null, as the default", null, null, 1, 3],
    ["empty text, as the default", "", " ", 1, 3],
    ["an object or true, as the default", {}, true, 1, 3],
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

describe("readConfig counts", () => {
  it.each([
    [1, 3, true, 3],
    [2, 2, false, 2],
    [3, 1, false, 3],
  ])(
    "with %j stopwatches and a maximum of %j allows adding: %j (maximum %j)",
    (initialStopwatches, maxStopwatches, allowAdding, maxCount) => {
      expect(Stopwatch.readConfig({ initialStopwatches, maxStopwatches })).toMatchObject({
        allowAdding,
        maxCount,
      });
    },
  );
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

describe("shownTime", () => {
  const shown = (sw, now = T0, cfg = config()) => Stopwatch.shownTime(sw, now, cfg);

  it("is the stored time while stopped", () => {
    expect(shown(stopped("a", 1234), T0 + HOUR)).toEqual({ main: "00:01", fraction: ".23" });
  });

  it("adds the time since the start while running", () => {
    expect(shown(running("a", { elapsedMs: 500 }), T0 + 2500)).toEqual({
      main: "00:03",
      fraction: ".00",
    });
  });

  it("never counts backwards when the clock is behind the start", () => {
    expect(shown(running("a", { elapsedMs: 500 }), T0 - 2000)).toEqual({
      main: "00:00",
      fraction: ".50",
    });
  });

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
    expect(shown(stopped("a", ms))).toEqual({ main, fraction });
  });

  it("shows hundredths only when asked", () => {
    const whole = config({ showMilliseconds: false });
    expect(shown(stopped("a", 61_230), T0, whole)).toEqual({ main: "01:01", fraction: "" });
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

  it("records no lap while stopped or after 99 laps, and returns the same list", () => {
    const list = [stopped("a", 5)];
    expect(Stopwatch.act(list, "lap", "a", context())).toBe(list);
    const laps = Array.from({ length: 99 }, (_, i) => i);
    const full = [running("a", { laps })];
    expect(Stopwatch.act(full, "lap", "a", context({ now: T0 + HOUR }))).toBe(full);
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
    expect(Stopwatch.act(next, "add", undefined, context({ config: cfg }))).toBe(next);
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

/** What the widget shows for `sw`, as the only stopwatch or within `list`. */
const item = (sw, cfg = config(), list = [sw]) => Stopwatch.view(list, cfg).items[list.indexOf(sw)];

describe("REQ-TMR-001 view: laps", () => {
  const laps = config({ showLaps: true });
  const rows = (totals, cfg = laps) => item(stopped("a", 0, totals), cfg).laps;

  it("lists the newest three laps first with split and total times", () => {
    expect(rows([1000, 2500, 3000, 6000])).toEqual([
      { number: 4, split: "00:03.00", total: "00:06.00", mark: "slowest" },
      { number: 3, split: "00:00.50", total: "00:03.00", mark: "fastest" },
      { number: 2, split: "00:01.50", total: "00:02.50", mark: "" },
    ]);
  });

  it("writes lap times in whole seconds when hundredths are off", () => {
    const whole = config({ showLaps: true, showMilliseconds: false });
    expect(rows([1500], whole)).toEqual([{ number: 1, split: "00:01", total: "00:01", mark: "" }]);
  });

  it("marks fastest and slowest only from three laps on", () => {
    expect(rows([1000, 3000]).map((row) => row.mark)).toEqual(["", ""]);
    expect(rows([1000, 3000, 3500]).map((row) => row.mark)).toEqual(["fastest", "slowest", ""]);
  });

  it("compares all laps, also those no longer shown", () => {
    expect(rows([100, 1100, 2100, 3100, 4100]).map((row) => row.mark)).toEqual([
      "slowest",
      "slowest",
      "slowest",
    ]);
  });

  it("shows no lap list without laps or with laps turned off", () => {
    expect(rows([])).toBeNull();
    expect(rows([1000], config())).toBeNull();
  });
});

describe("view: the item", () => {
  it("marks a running stopwatch, and a new one until it has been shown once", () => {
    expect(item(stopped("a")).classes).toEqual(["item"]);
    expect(item(running("a")).classes).toEqual(["item", "running"]);
    expect(item({ ...running("a"), isNew: true }).classes).toEqual(["item", "running", "is-new"]);
  });

  it("names a single stopwatch plainly and numbers them when there are more", () => {
    expect(item(stopped("a"))).toMatchObject({ id: "a", name: { key: "name", number: 1 } });
    const list = [stopped("a"), stopped("b")];
    expect(Stopwatch.view(list, config()).items.map((one) => one.name)).toEqual([
      { key: "nameNumbered", number: 1 },
      { key: "nameNumbered", number: 2 },
    ]);
  });

  it("offers adding below the maximum, and never with adding off", () => {
    const cfg = config({ maxCount: 2 });
    expect(Stopwatch.view([stopped("a")], cfg).canAdd).toBe(true);
    expect(Stopwatch.view([stopped("a"), stopped("b")], cfg).canAdd).toBe(false);
    expect(Stopwatch.view([], config({ allowAdding: false })).canAdd).toBe(false);
  });
});

describe("view: buttons", () => {
  const cfg = config();
  const buttons = (sw, c = cfg, list = [sw]) => item(sw, c, list).buttons;

  it("shows reset (disabled when untouched) and start for a stopped stopwatch", () => {
    expect(buttons(stopped("a"))).toEqual([
      { action: "reset", icon: "reset", label: "reset", variant: "", disabled: true },
      { action: "toggle", icon: "play", label: "start", variant: "btn-primary", disabled: false },
    ]);
    expect(buttons(stopped("a", 5))[0].disabled).toBe(false);
  });

  it("shows reset and pause while running without laps", () => {
    expect(buttons(running("a"))).toEqual([
      { action: "reset", icon: "reset", label: "reset", variant: "", disabled: false },
      { action: "toggle", icon: "pause", label: "pause", variant: "btn-primary", disabled: false },
    ]);
  });

  it("shows lap instead of reset while running with laps on, disabled after 99", () => {
    const laps = config({ showLaps: true });
    expect(buttons(running("a"), laps)[0]).toEqual({
      action: "lap",
      icon: "lap",
      label: "lap",
      variant: "",
      disabled: false,
    });
    const full = running("a", { laps: Array.from({ length: 99 }, (_, i) => i) });
    expect(buttons(full, laps)[0].disabled).toBe(true);
    expect(buttons(stopped("a", 5), laps)[0].action).toBe("reset");
  });

  it("adds a remove button last when there is more than one stopwatch and adding is on", () => {
    const b = stopped("b");
    expect(buttons(b)).toHaveLength(2);
    expect(buttons(b, cfg, [stopped("a"), b])[2]).toEqual({
      action: "remove",
      icon: "close",
      label: "remove",
      variant: "btn-ghost",
      disabled: false,
    });
    expect(buttons(b, config({ allowAdding: false }), [stopped("a"), b])).toHaveLength(2);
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
