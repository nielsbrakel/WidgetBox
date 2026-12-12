import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const Timer = require("./public/timer.js");

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 9, 2, 10, 0, 0);

const config = (overrides = {}) => ({ ...Timer.readConfig({}), ...overrides });
const idle = (id, durationMs = 5 * MINUTE) => ({
  id,
  status: "idle",
  durationMs,
  remainingMs: durationMs,
  startedAt: null,
  isNew: false,
});
const running = (
  id,
  { durationMs = 5 * MINUTE, remainingMs = durationMs, startedAt = T0 } = {},
) => ({
  ...idle(id, durationMs),
  status: "running",
  remainingMs,
  startedAt,
});
const paused = (id, remainingMs, durationMs = 5 * MINUTE) => ({
  ...idle(id, durationMs),
  status: "paused",
  remainingMs,
});
let ids = 0;
const context = (overrides = {}) => ({
  now: T0,
  config: config(),
  createId: () => `new-${++ids}`,
  ...overrides,
});

describe("readConfig", () => {
  it("uses five minutes, a sound, adding on, one timer and at most three by default", () => {
    expect(Timer.readConfig({})).toEqual({
      defaultDurationMs: 5 * MINUTE,
      playSound: true,
      allowAdding: true,
      initialCount: 1,
      maxCount: 3,
    });
  });

  it("adds hours, minutes and seconds into the default duration", () => {
    const settings = { defaultHours: 1, defaultMinutes: 2, defaultSeconds: 3 };
    expect(Timer.readConfig(settings).defaultDurationMs).toBe(HOUR + 2 * MINUTE + 3 * SECOND);
  });

  it.each([
    ["numbers given as text", { defaultHours: "2", defaultMinutes: "0" }, 2 * HOUR],
    ["fractions, rounded", { defaultMinutes: 1.6 }, 2 * MINUTE],
    [
      "values above the maximum, clamped",
      { defaultHours: 99, defaultMinutes: 99, defaultSeconds: 99 },
      23 * HOUR + 59 * MINUTE + 59 * SECOND,
    ],
    ["negative values, clamped to zero", { defaultMinutes: -5, defaultSeconds: -1 }, 0],
    [
      "null and empty text, as the default",
      { defaultHours: null, defaultMinutes: "", defaultSeconds: null },
      5 * MINUTE,
    ],
    [
      "text that is no number, as the default",
      { defaultHours: "x", defaultMinutes: "y", defaultSeconds: "z" },
      5 * MINUTE,
    ],
  ])("reads %s", (_, settings, expected) => {
    expect(Timer.readConfig(settings).defaultDurationMs).toBe(expected);
  });

  it("turns the sound off only when it is unchecked", () => {
    expect(Timer.readConfig({ playSound: false }).playSound).toBe(false);
    expect(Timer.readConfig({ playSound: null }).playSound).toBe(true);
  });

  it.each([
    [1, 3, true],
    [2, 2, false],
    [3, 1, false],
  ])(
    "allows adding only when %j timers may grow to the maximum %j",
    (initialTimers, maxTimers, allowAdding) => {
      expect(Timer.readConfig({ initialTimers, maxTimers }).allowAdding).toBe(allowAdding);
    },
  );

  it.each([
    ["missing", undefined, undefined, 1, 3],
    ["text", "4", "6", 4, 6],
    ["zero, as 1", 0, 0, 1, 1],
    ["below 1, as 1", 0.4, -2, 1, 1],
    ["null, as the default", null, null, 1, 3],
    ["empty text, as the default", "", " ", 1, 3],
    ["an object or true, as the default", {}, true, 1, 3],
    ["not a number, as the default", "x", "y", 1, 3],
    ["above 10, clamped", 50, 50, 10, 10],
    ["fractions, rounded", 1.6, 2.4, 2, 2],
  ])("reads counts that are %s", (_, initialTimers, maxTimers, initialCount, maxCount) => {
    expect(Timer.readConfig({ initialTimers, maxTimers })).toMatchObject({
      initialCount,
      maxCount,
    });
  });

  it("keeps the timer counts between 1 and 10", () => {
    expect(Timer.readConfig({ initialTimers: 0, maxTimers: 50 })).toMatchObject({
      initialCount: 1,
      maxCount: 10,
    });
    expect(Timer.readConfig({ initialTimers: 4, maxTimers: "x" })).toMatchObject({
      initialCount: 4,
      maxCount: 4,
      allowAdding: false,
    });
  });
});

describe("createTimer", () => {
  it("starts idle at the default duration and marked new", () => {
    expect(Timer.createTimer("a", config({ defaultDurationMs: 90 * SECOND }))).toEqual({
      id: "a",
      status: "idle",
      durationMs: 90 * SECOND,
      remainingMs: 90 * SECOND,
      startedAt: null,
      isNew: true,
    });
  });
});

/** What the widget shows for `timer` at `now`, as the only timer or within `list`. */
const shown = (timer, now = T0, list = [timer], cfg = config()) =>
  Timer.view(list, now, cfg).items[list.indexOf(timer)];

describe("view: the countdown", () => {
  it("shows a paused timer's stored remaining time", () => {
    expect(shown(paused("a", 42 * SECOND), T0 + HOUR).countdown).toBe("00:42");
  });

  it("counts down from the start while running", () => {
    expect(shown(running("a"), T0 + 61 * SECOND).countdown).toBe("03:59");
  });

  it("rounds up while counting down, so it never shows 00:00 before the end", () => {
    expect(shown(running("a"), T0 + 1).countdown).toBe("05:00");
    expect(shown(running("a"), T0 + 1000).countdown).toBe("04:59");
    expect(shown(running("a"), T0 + 5 * MINUTE - 1).countdown).toBe("00:01");
  });

  it("shows the overtime with a minus sign once time is up", () => {
    expect(shown(running("a"), T0 + 5 * MINUTE).countdown).toBe("−00:00");
    expect(shown(running("a"), T0 + 5 * MINUTE + 999).countdown).toBe("−00:00");
    expect(shown(running("a"), T0 + 6 * MINUTE + 5 * SECOND).countdown).toBe("−01:05");
  });

  it("never counts more than the remaining time when the clock is behind the start", () => {
    // Homey's clock jitters between devices: a start a little in the future must not add time.
    expect(shown(running("a"), T0 - 2 * SECOND).countdown).toBe("05:00");
  });

  it("counts only while the status is running, whatever else the item holds", () => {
    const stray = { ...paused("a", 42 * SECOND), startedAt: T0 };
    expect(shown(stray, T0 + 10 * SECOND).countdown).toBe("00:42");
    expect(shown(stray, T0 + HOUR).finished).toBe(false);
  });

  it.each([
    [9, "00:09"],
    [59, "00:59"],
    [60, "01:00"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3661, "1:01:01"],
    [86399, "23:59:59"],
  ])("writes %i seconds as %s", (seconds, text) => {
    expect(shown(paused("a", seconds * SECOND, 24 * HOUR)).countdown).toBe(text);
  });

  it("has no countdown for an idle timer, which shows the stepper", () => {
    const item = shown(idle("a"));
    expect(item.countdown).toBeNull();
    expect(item.stepper).toEqual(Timer.stepper(idle("a")));
    expect(shown(paused("a", MINUTE)).stepper).toBeNull();
  });
});

describe("REQ-TMR-003 view: finished", () => {
  it("is a running timer at or past zero, never an idle or paused one", () => {
    expect(shown(running("a"), T0 + 5 * MINUTE - 1).finished).toBe(false);
    expect(shown(running("a"), T0 + 5 * MINUTE).finished).toBe(true);
    expect(shown(running("a"), T0 + HOUR).finished).toBe(true);
    expect(shown(paused("a", 0), T0 + HOUR).finished).toBe(false);
    expect(shown(idle("a", 0), T0 + HOUR).finished).toBe(false);
  });

  it("marks the item finished, and new until it has been shown once", () => {
    expect(shown(running("a"), T0).classes).toEqual(["item"]);
    expect(shown(running("a"), T0 + HOUR).classes).toEqual(["item", "finished"]);
    expect(shown({ ...running("a"), isNew: true }, T0 + HOUR).classes).toEqual([
      "item",
      "finished",
      "is-new",
    ]);
  });
});

describe("view: the progress bar", () => {
  it("is the part of the duration left, as a scale from 1 down", () => {
    expect(shown(running("a"), T0).progress).toBe("1.0000");
    expect(shown(running("a", { durationMs: 4 * SECOND }), T0 + SECOND).progress).toBe("0.7500");
    expect(shown(running("a", { durationMs: 3 * SECOND }), T0 + SECOND).progress).toBe("0.6667");
    expect(shown(paused("a", MINUTE), T0).progress).toBe("0.2000");
  });

  it("is 0 for a timer without a duration", () => {
    expect(shown(paused("a", 0, 0), T0).progress).toBe("0.0000");
  });

  it("is never below 0, even for a stored timer with negative time left", () => {
    expect(shown(paused("a", -30 * SECOND, MINUTE), T0).progress).toBe("0.0000");
  });

  it("is not there while idle or once time is up", () => {
    expect(shown(idle("a"), T0).progress).toBeNull();
    expect(shown(running("a"), T0 + HOUR).progress).toBeNull();
  });
});

describe("view: names and the list", () => {
  it("names a single timer plainly and numbers them when there are more", () => {
    expect(shown(idle("a")).name).toEqual({ key: "name", number: 1 });
    const list = [idle("a"), idle("b")];
    expect(Timer.view(list, T0, config()).items.map((item) => item.name)).toEqual([
      { key: "nameNumbered", number: 1 },
      { key: "nameNumbered", number: 2 },
    ]);
  });

  it("gives each item its timer's id", () => {
    expect(shown(idle("a")).id).toBe("a");
  });

  it("offers adding below the maximum, and never with adding off", () => {
    const cfg = config({ maxCount: 2 });
    expect(Timer.view([idle("a")], T0, cfg).canAdd).toBe(true);
    expect(Timer.view([idle("a"), idle("b")], T0, cfg).canAdd).toBe(false);
    expect(Timer.view([idle("a")], T0, config({ allowAdding: false })).canAdd).toBe(false);
  });
});

describe("REQ-TMR-002 stepper and step", () => {
  it("splits a duration into the stepper's hours, minutes and seconds, two digits each", () => {
    expect(Timer.stepper(idle("a", 13 * HOUR + 2 * MINUTE + 3 * SECOND))).toEqual({
      units: [
        { field: "hours", value: "13" },
        { field: "minutes", value: "02" },
        { field: "seconds", value: "03" },
      ],
      startDisabled: false,
    });
  });

  it("disables start at a duration of zero", () => {
    expect(Timer.stepper(idle("a", 0)).startDisabled).toBe(true);
    expect(Timer.stepper(idle("a", SECOND)).startDisabled).toBe(false);
  });

  it.each([
    ["minutes", 1, 5 * MINUTE, 6 * MINUTE],
    ["minutes", -1, 5 * MINUTE, 4 * MINUTE],
    ["seconds", 1, 59 * SECOND, 0],
    ["seconds", -1, 0, 59 * SECOND],
    ["minutes", -1, HOUR, HOUR + 59 * MINUTE],
    ["hours", 1, 23 * HOUR + 5 * MINUTE, 5 * MINUTE],
    ["hours", -1, 5 * MINUTE, 23 * HOUR + 5 * MINUTE],
  ])("steps %s by %i and wraps within the unit (%i → %i ms)", (field, delta, from, to) => {
    expect(Timer.step(idle("a", from), field, delta)).toMatchObject({
      durationMs: to,
      remainingMs: to,
    });
  });

  it("only changes an idle timer", () => {
    expect(Timer.step(paused("a", MINUTE), "minutes", 1)).toBeNull();
    expect(Timer.step(running("a"), "minutes", 1)).toBeNull();
  });

  it("ignores an unknown unit", () => {
    expect(Timer.step(idle("a"), "days", 1)).toBeNull();
  });

  it("does not change the timer it was given", () => {
    const timer = idle("a");
    Timer.step(timer, "minutes", 1);
    expect(timer.durationMs).toBe(5 * MINUTE);
  });
});

describe("REQ-TMR-006 reconcileCount", () => {
  const create = (cfg) => {
    let n = 0;
    return () => Timer.createTimer(`n${++n}`, cfg);
  };

  it("creates the initial number of timers for a new widget", () => {
    const cfg = config({ initialCount: 2 });
    expect(Timer.reconcileCount([], cfg, create(cfg)).map((t) => t.id)).toEqual(["n1", "n2"]);
  });

  it("keeps the timers a user added, up to the maximum", () => {
    const cfg = config({ initialCount: 1, maxCount: 3 });
    const timers = [idle("a"), idle("b")];
    expect(Timer.reconcileCount(timers, cfg, create(cfg))).toBe(timers);
  });

  it("keeps existing timers when the maximum is lowered, as long as adding is on", () => {
    const cfg = config({ maxCount: 1 });
    const timers = [idle("a"), idle("b")];
    expect(Timer.reconcileCount(timers, cfg, create(cfg))).toBe(timers);
  });

  it("with adding off, fixes the count to the initial number", () => {
    const cfg = config({ allowAdding: false, initialCount: 3 });
    expect(Timer.reconcileCount([idle("a")], cfg, create(cfg)).map((t) => t.id)).toEqual([
      "a",
      "n1",
      "n2",
    ]);
  });

  it("with adding off, removes idle timers from the end but never a running one", () => {
    const cfg = config({ allowAdding: false, initialCount: 1 });
    const timers = [idle("a"), running("b"), idle("c")];
    expect(Timer.reconcileCount(timers, cfg, create(cfg)).map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("returns the same list when nothing changes", () => {
    const cfg = config({ allowAdding: false, initialCount: 1 });
    const timers = [idle("a")];
    expect(Timer.reconcileCount(timers, cfg, create(cfg))).toBe(timers);
  });
});

describe("REQ-TMR-007 applyNewDefault", () => {
  it("moves idle timers that still show the old default to the new one", () => {
    const timers = [idle("a", 5 * MINUTE), idle("b", 7 * MINUTE), paused("c", MINUTE)];
    const next = Timer.applyNewDefault(timers, 5 * MINUTE, 10 * MINUTE);
    expect(next.map((t) => [t.id, t.durationMs, t.remainingMs])).toEqual([
      ["a", 10 * MINUTE, 10 * MINUTE],
      ["b", 7 * MINUTE, 7 * MINUTE],
      ["c", 5 * MINUTE, MINUTE],
    ]);
  });

  it("returns the same list when no timer follows the default", () => {
    const timers = [idle("b", 7 * MINUTE)];
    expect(Timer.applyNewDefault(timers, 5 * MINUTE, 10 * MINUTE)).toBe(timers);
  });
});

describe("act", () => {
  const one = (timers, id) => timers.find((timer) => timer.id === id);

  it("starts an idle timer at Homey's now", () => {
    const next = Timer.act([idle("a")], "toggle", "a", context({ now: T0 + 5 }));
    expect(one(next, "a")).toMatchObject({ status: "running", startedAt: T0 + 5 });
  });

  it("does not start a timer without time left, and returns the same list", () => {
    const timers = [idle("a", 0)];
    expect(Timer.act(timers, "toggle", "a", context())).toBe(timers);
  });

  it("pauses a running timer and keeps the time left", () => {
    const next = Timer.act([running("a")], "toggle", "a", context({ now: T0 + 61 * SECOND }));
    expect(one(next, "a")).toMatchObject({
      status: "paused",
      remainingMs: 5 * MINUTE - 61 * SECOND,
      startedAt: null,
    });
  });

  it("resumes a paused timer where it stopped", () => {
    const next = Timer.act([paused("a", 42 * SECOND)], "toggle", "a", context({ now: T0 + HOUR }));
    expect(one(next, "a")).toMatchObject({
      status: "running",
      remainingMs: 42 * SECOND,
      startedAt: T0 + HOUR,
    });
    expect(shown(one(next, "a"), T0 + HOUR + 2 * SECOND).countdown).toBe("00:40");
  });

  it("pauses with no more than the duration and no less than zero (the Homey rejects both)", () => {
    const early = Timer.act([running("a")], "toggle", "a", context({ now: T0 - SECOND }));
    expect(one(early, "a").remainingMs).toBe(5 * MINUTE);
    const late = Timer.act([running("a")], "toggle", "a", context({ now: T0 + HOUR }));
    expect(one(late, "a").remainingMs).toBe(0);
  });

  it.each(["reset", "done"])("%s puts the timer back to idle at its duration", (action) => {
    const next = Timer.act([running("a")], action, "a", context({ now: T0 + HOUR }));
    expect(one(next, "a")).toEqual(idle("a"));
  });

  it("restarts a finished timer from its full duration", () => {
    const next = Timer.act([running("a")], "restart", "a", context({ now: T0 + HOUR }));
    expect(one(next, "a")).toMatchObject({
      status: "running",
      remainingMs: 5 * MINUTE,
      startedAt: T0 + HOUR,
    });
  });

  it("removes a timer", () => {
    const next = Timer.act([idle("a"), idle("b")], "remove", "a", context());
    expect(next.map((t) => t.id)).toEqual(["b"]);
  });

  it("adds a new idle timer at the default duration, up to the maximum", () => {
    const cfg = config({ maxCount: 2, defaultDurationMs: MINUTE });
    const next = Timer.act([idle("a")], "add", undefined, context({ config: cfg }));
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ status: "idle", durationMs: MINUTE, isNew: true });
    expect(Timer.act(next, "add", undefined, context({ config: cfg }))).toBe(next);
  });

  it("leaves the other timers as they were", () => {
    const b = idle("b");
    const next = Timer.act([idle("a"), b], "toggle", "a", context());
    expect(next[1]).toBe(b);
  });

  it("does not change the timers it was given", () => {
    const timers = [running("a")];
    Timer.act(timers, "toggle", "a", context({ now: T0 + SECOND }));
    expect(timers).toEqual([running("a")]);
  });

  it("returns null for an unknown action or a timer that is gone", () => {
    expect(Timer.act([idle("a")], "explode", "a", context())).toBeNull();
    expect(Timer.act([idle("a")], "toggle", "gone", context())).toBeNull();
    expect(Timer.act([idle("a")], "toggle", undefined, context())).toBeNull();
  });
});

describe("view: buttons", () => {
  const actions = (timer, now = T0, list = [timer]) =>
    shown(timer, now, list).buttons.map((button) => button.action);

  it("shows only start for an idle timer, disabled at zero", () => {
    expect(shown(idle("a")).buttons).toEqual([
      { action: "toggle", icon: "play", label: "start", variant: "btn-primary", disabled: false },
    ]);
    expect(shown(idle("a", 0)).buttons[0].disabled).toBe(true);
  });

  it("shows reset and pause while running, reset and start while paused", () => {
    expect(shown(running("a")).buttons).toEqual([
      { action: "reset", icon: "reset", label: "reset", variant: "", disabled: false },
      { action: "toggle", icon: "pause", label: "pause", variant: "btn-primary", disabled: false },
    ]);
    expect(shown(paused("a", 0)).buttons[1]).toMatchObject({
      icon: "play",
      label: "start",
      disabled: false,
    });
  });

  it("shows restart and done once time is up", () => {
    expect(shown(running("a"), T0 + HOUR).buttons).toEqual([
      { action: "restart", icon: "reset", label: "restart", variant: "", disabled: false },
      { action: "done", icon: "done", label: "done", variant: "btn-primary", disabled: false },
    ]);
  });

  it("adds a remove button last when there is more than one timer and adding is on", () => {
    const b = idle("b");
    expect(actions(idle("a"))).toEqual(["toggle"]);
    expect(actions(b, T0, [idle("a"), b])).toEqual(["toggle", "remove"]);
    const finished = running("a");
    expect(actions(finished, T0 + HOUR, [finished, b])).toEqual(["restart", "done", "remove"]);
    expect(shown(b, T0, [idle("a"), b]).buttons[1]).toEqual({
      action: "remove",
      icon: "close",
      label: "remove",
      variant: "btn-ghost",
      disabled: false,
    });
    const fixed = config({ allowAdding: false });
    expect(shown(b, T0, [idle("a"), b], fixed).buttons.map((x) => x.action)).toEqual(["toggle"]);
  });
});

describe("nextTickDelay", () => {
  it("is null when no timer runs", () => {
    expect(Timer.nextTickDelay([idle("a"), paused("b", MINUTE)], T0)).toBeNull();
  });

  it("waits until the shown second changes, plus a little slack", () => {
    expect(Timer.nextTickDelay([running("a")], T0 + 300)).toBe(700 + 5);
    expect(Timer.nextTickDelay([running("a")], T0)).toBe(1000 + 5);
  });

  it("also ticks on whole seconds of overtime", () => {
    expect(Timer.nextTickDelay([running("a", { durationMs: SECOND })], T0 + 1300)).toBe(700 + 5);
  });

  it("takes the soonest of all running timers", () => {
    const timers = [running("a"), running("b", { startedAt: T0 + 900 }), idle("c")];
    expect(Timer.nextTickDelay(timers, T0 + 950)).toBe(50 + 5);
  });
});

describe("REQ-TMR-004 alerts", () => {
  it("on the first look, counts every finished timer as seen and alerts none", () => {
    const timers = [running("a"), running("b", { startedAt: T0 + HOUR }), idle("c")];
    expect(Timer.alerts(null, timers, T0 + 10 * MINUTE)).toEqual({
      seen: [`a:${T0}`],
      alerts: 0,
    });
  });

  it("alerts once for a timer that finished within the last five seconds", () => {
    const timers = [running("a")];
    const before = Timer.alerts([], timers, T0 + 5 * MINUTE - 1);
    expect(before.alerts).toBe(0);
    const due = Timer.alerts(before.seen, timers, T0 + 5 * MINUTE);
    expect(due).toEqual({ seen: [`a:${T0}`], alerts: 1 });
    expect(Timer.alerts(due.seen, timers, T0 + 5 * MINUTE + SECOND).alerts).toBe(0);
  });

  it("does not alert for a timer that finished longer ago, as after a wake", () => {
    expect(Timer.alerts([], [running("a")], T0 + 5 * MINUTE + 5 * SECOND).alerts).toBe(1);
    expect(Timer.alerts([], [running("a")], T0 + 5 * MINUTE + 5 * SECOND + 1)).toEqual({
      seen: [],
      alerts: 0,
    });
  });

  it("alerts for each timer, and again after a restart", () => {
    const timers = [running("a"), running("b")];
    const first = Timer.alerts([], timers, T0 + 5 * MINUTE);
    expect(first.alerts).toBe(2);
    const restarted = [running("a", { startedAt: T0 + 5 * MINUTE }), timers[1]];
    expect(Timer.alerts(first.seen, restarted, T0 + 10 * MINUTE).alerts).toBe(1);
  });

  it("returns the same list of seen runs when nothing is new", () => {
    const seen = [`a:${T0}`];
    expect(Timer.alerts(seen, [running("a"), idle("b")], T0 + 5 * MINUTE).seen).toBe(seen);
  });
});

describe("canonical", () => {
  it("keeps the stored fields in a fixed order with whole milliseconds", () => {
    const timer = { ...running("a", { remainingMs: 1000.4 }), isNew: true, extra: 1 };
    expect(JSON.stringify(Timer.canonical([timer]))).toBe(
      JSON.stringify([
        { id: "a", status: "running", durationMs: 5 * MINUTE, remainingMs: 1000, startedAt: T0 },
      ]),
    );
  });
});
