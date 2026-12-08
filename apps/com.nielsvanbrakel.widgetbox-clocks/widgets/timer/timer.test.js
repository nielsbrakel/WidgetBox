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
      "text that is no number, as the default",
      { defaultHours: "x", defaultMinutes: "y", defaultSeconds: "z" },
      5 * MINUTE,
    ],
  ])("reads %s", (_, settings, expected) => {
    expect(Timer.readConfig(settings).defaultDurationMs).toBe(expected);
  });

  it("turns the sound and adding off only when they are unchecked", () => {
    expect(Timer.readConfig({ playSound: false, allowAddingTimers: false })).toMatchObject({
      playSound: false,
      allowAdding: false,
    });
    expect(Timer.readConfig({ playSound: null, allowAddingTimers: 0 })).toMatchObject({
      playSound: true,
      allowAdding: true,
    });
  });

  it("keeps the timer counts between 1 and 10", () => {
    expect(Timer.readConfig({ initialTimers: 0, maxTimers: 50 })).toMatchObject({
      initialCount: 1,
      maxCount: 10,
    });
    expect(Timer.readConfig({ initialTimers: 4, maxTimers: "x" })).toMatchObject({
      initialCount: 4,
      maxCount: 3,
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

describe("remaining time", () => {
  it("is the stored remaining time while idle or paused", () => {
    expect(Timer.remainingMs(idle("a"), T0 + HOUR)).toBe(5 * MINUTE);
    expect(Timer.remainingMs(paused("a", 42 * SECOND), T0 + HOUR)).toBe(42 * SECOND);
  });

  it("counts down from the start while running", () => {
    expect(Timer.remainingMs(running("a"), T0 + 61 * SECOND)).toBe(5 * MINUTE - 61 * SECOND);
  });

  it("goes negative once a running timer has passed zero (overtime)", () => {
    expect(Timer.remainingMs(running("a"), T0 + 6 * MINUTE)).toBe(-MINUTE);
  });

  it("never counts more than the remaining time when the clock is behind the start", () => {
    // Homey's clock jitters between devices: a start a little in the future must not add time.
    expect(Timer.remainingMs(running("a"), T0 - 2 * SECOND)).toBe(5 * MINUTE);
  });

  it("counts real time across a change to or from summer time", () => {
    const start = Date.parse("2026-10-25T00:30:00Z"); // 02:30 summer time in Amsterdam
    const timer = running("a", { durationMs: HOUR, startedAt: start });
    // 02:30 winter time again, an hour later on the wall clock that read the same.
    expect(Timer.remainingMs(timer, Date.parse("2026-10-25T01:30:00Z"))).toBe(0);
  });

  it("follows a state restored from the Homey with the Homey's clock, not the device's", () => {
    // Started on another device at Homey time T0; this device's clock is 30 s behind, so the
    // wiring passes now() = Date.now() + offset, which is what is counted.
    const timer = running("a", { durationMs: MINUTE });
    const homeyNow = T0 + 20 * SECOND;
    expect(Timer.remainingMs(timer, homeyNow)).toBe(40 * SECOND);
    expect(Timer.countdownText(timer, homeyNow)).toBe("00:40");
  });
});

describe("isFinished", () => {
  it("is true for a running timer at or past zero, and never for idle or paused ones", () => {
    expect(Timer.isFinished(running("a"), T0 + 5 * MINUTE - 1)).toBe(false);
    expect(Timer.isFinished(running("a"), T0 + 5 * MINUTE)).toBe(true);
    expect(Timer.isFinished(running("a"), T0 + HOUR)).toBe(true);
    expect(Timer.isFinished(paused("a", 0), T0 + HOUR)).toBe(false);
    expect(Timer.isFinished(idle("a", 0), T0 + HOUR)).toBe(false);
  });
});

describe("formatSeconds", () => {
  it.each([
    [0, "00:00"],
    [9, "00:09"],
    [59, "00:59"],
    [60, "01:00"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3661, "1:01:01"],
    [86399, "23:59:59"],
  ])("shows %i seconds as %s", (seconds, text) => {
    expect(Timer.formatSeconds(seconds)).toBe(text);
  });
});

describe("countdownText", () => {
  it("rounds up while counting down, so it never shows 00:00 before the end", () => {
    expect(Timer.countdownText(running("a"), T0 + 1)).toBe("05:00");
    expect(Timer.countdownText(running("a"), T0 + 1000)).toBe("04:59");
    expect(Timer.countdownText(running("a"), T0 + 5 * MINUTE - 1)).toBe("00:01");
  });

  it("shows the overtime with a minus sign once time is up", () => {
    expect(Timer.countdownText(running("a"), T0 + 5 * MINUTE)).toBe("−00:00");
    expect(Timer.countdownText(running("a"), T0 + 5 * MINUTE + 999)).toBe("−00:00");
    expect(Timer.countdownText(running("a"), T0 + 6 * MINUTE + 5 * SECOND)).toBe("−01:05");
  });

  it("shows a paused timer's remaining time", () => {
    expect(Timer.countdownText(paused("a", HOUR + 1), T0)).toBe("1:00:01");
  });
});

describe("progress", () => {
  it("is the fraction of the duration left, from 1 down to 0", () => {
    expect(Timer.progress(running("a"), T0)).toBe(1);
    expect(Timer.progress(running("a", { durationMs: 4 * SECOND }), T0 + SECOND)).toBe(0.75);
    expect(Timer.progress(running("a"), T0 + HOUR)).toBe(0);
  });

  it("is 0 for a timer without a duration", () => {
    expect(Timer.progress(paused("a", 0, 0), T0)).toBe(0);
  });
});

describe("unitValues and step", () => {
  it("splits a duration into the stepper's hours, minutes and seconds", () => {
    expect(Timer.unitValues(HOUR + 2 * MINUTE + 3 * SECOND)).toEqual({
      hours: 1,
      minutes: 2,
      seconds: 3,
    });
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

describe("reconcileCount", () => {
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

describe("applyNewDefault", () => {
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

  it("does not start a timer without time left", () => {
    const next = Timer.act([idle("a", 0)], "toggle", "a", context());
    expect(one(next, "a")).toMatchObject({ status: "idle", startedAt: null });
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
    expect(Timer.remainingMs(one(next, "a"), T0 + HOUR + 2 * SECOND)).toBe(40 * SECOND);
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
    expect(Timer.act(next, "add", undefined, context({ config: cfg }))).toHaveLength(2);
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

describe("buttons", () => {
  const actions = (timer, now = T0, canRemove = false) =>
    Timer.buttons(timer, now, canRemove).map((button) => button.action);

  it("shows only start for an idle timer, disabled at zero", () => {
    expect(Timer.buttons(idle("a"), T0, false)).toEqual([
      { action: "toggle", icon: "play", label: "start", variant: "btn-primary", disabled: false },
    ]);
    expect(Timer.buttons(idle("a", 0), T0, false)[0].disabled).toBe(true);
  });

  it("shows reset and pause while running, reset and start while paused", () => {
    expect(Timer.buttons(running("a"), T0, false)).toEqual([
      { action: "reset", icon: "reset", label: "reset", variant: "", disabled: false },
      { action: "toggle", icon: "pause", label: "pause", variant: "btn-primary", disabled: false },
    ]);
    expect(Timer.buttons(paused("a", 0), T0, false)[1]).toMatchObject({
      icon: "play",
      label: "start",
      disabled: false,
    });
  });

  it("shows restart and done once time is up", () => {
    expect(Timer.buttons(running("a"), T0 + HOUR, false)).toEqual([
      { action: "restart", icon: "reset", label: "restart", variant: "", disabled: false },
      { action: "done", icon: "done", label: "done", variant: "btn-primary", disabled: false },
    ]);
  });

  it("adds a remove button last when the list can be edited", () => {
    expect(actions(idle("a"), T0, true)).toEqual(["toggle", "remove"]);
    expect(actions(running("a"), T0 + HOUR, true)).toEqual(["restart", "done", "remove"]);
    expect(Timer.buttons(idle("a"), T0, true)[1]).toEqual({
      action: "remove",
      icon: "close",
      label: "remove",
      variant: "btn-ghost",
      disabled: false,
    });
  });
});

describe("canAdd and canRemove", () => {
  it("allows adding below the maximum and removing when more than one timer is left", () => {
    const cfg = config({ maxCount: 2 });
    expect(Timer.canAdd([idle("a")], cfg)).toBe(true);
    expect(Timer.canAdd([idle("a"), idle("b")], cfg)).toBe(false);
    expect(Timer.canRemove([idle("a")], cfg)).toBe(false);
    expect(Timer.canRemove([idle("a"), idle("b")], cfg)).toBe(true);
  });

  it("allows neither when adding is off", () => {
    const cfg = config({ allowAdding: false });
    expect(Timer.canAdd([idle("a")], cfg)).toBe(false);
    expect(Timer.canRemove([idle("a"), idle("b")], cfg)).toBe(false);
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

describe("alerts", () => {
  it("alerts only for a timer that finished within the last five seconds", () => {
    expect(Timer.justFinished(running("a"), T0 + 5 * MINUTE - 1)).toBe(false);
    expect(Timer.justFinished(running("a"), T0 + 5 * MINUTE)).toBe(true);
    expect(Timer.justFinished(running("a"), T0 + 5 * MINUTE + 5 * SECOND)).toBe(true);
    expect(Timer.justFinished(running("a"), T0 + 5 * MINUTE + 5 * SECOND + 1)).toBe(false);
  });

  it("keys an alert by timer and run, so a restart alerts again", () => {
    expect(Timer.alertKey(running("a"))).toBe(`a:${T0}`);
    expect(Timer.alertKey(running("a", { startedAt: T0 + 1 }))).not.toBe(
      Timer.alertKey(running("a")),
    );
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
