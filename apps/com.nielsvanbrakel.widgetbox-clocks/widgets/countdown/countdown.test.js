import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const Countdown = require("./public/countdown.js");

const DEFAULTS = {
  title: "",
  target: null,
  display: "days",
  countUp: false,
  size: "medium",
  color: "default",
  align: "center",
  tickMs: 60000,
};

describe("REQ-CLK-009 REQ-PLAT-008 readConfig", () => {
  it("has no date, counts whole days, stops at the date, medium, theme colour and centred by default", () => {
    expect(Countdown.readConfig({})).toEqual(DEFAULTS);
  });

  it("follows the settings", () => {
    expect(
      Countdown.readConfig({
        title: "  Summer holiday ",
        date: "2027-07-14",
        time: "08:30",
        display: "detailed",
        countUp: true,
        size: "xlarge",
        color: "green",
        horizontalAlignment: "left",
      }),
    ).toEqual({
      title: "Summer holiday",
      target: { year: 2027, month: 7, day: 14, hours: 8, minutes: 30 },
      display: "detailed",
      countUp: true,
      size: "xlarge",
      color: "green",
      align: "left",
      tickMs: 60000,
    });
  });

  it("starts the day at midnight when no time is set", () => {
    expect(Countdown.readConfig({ date: "2026-12-24" }).target).toEqual({
      year: 2026,
      month: 12,
      day: 24,
      hours: 0,
      minutes: 0,
    });
  });

  it.each([
    ["", "no date"],
    ["2026-02-30", "a day the month does not have"],
    ["2026-13-01", "a thirteenth month"],
    ["24-12-2026", "the wrong order"],
    ["2026-1-5", "missing zeros"],
    [" 2026-12-24 x", "extra text"],
  ])("has no target for %j (%s)", (date) => {
    expect(Countdown.readConfig({ date }).target).toBeNull();
  });

  it("ignores a time that is not HH:MM", () => {
    for (const time of ["24:00", "7:5", "noon", "12:60"]) {
      expect(Countdown.readConfig({ date: "2026-12-24", time }).target).toMatchObject({
        hours: 0,
        minutes: 0,
      });
    }
  });

  it("treats unknown values, also object property names, as the default", () => {
    expect(
      Countdown.readConfig({
        display: "toString",
        size: "constructor",
        color: "__proto__",
        horizontalAlignment: "middle",
        countUp: "yes",
        title: 42,
      }),
    ).toEqual(DEFAULTS);
  });
});

describe("REQ-CLK-009 status", () => {
  const config = (settings) => Countdown.readConfig({ date: "2026-12-24", ...settings });
  // Saturday 12 December 2026, 11:30 in Amsterdam (the test time zone).
  const now = new Date(2026, 11, 12, 11, 30);

  it("has nothing to count without a date", () => {
    expect(Countdown.status(now, Countdown.readConfig({}))).toEqual({ kind: "unset" });
  });

  it("counts calendar days, whatever the time of day", () => {
    expect(Countdown.status(now, config())).toEqual({ kind: "until", days: 12 });
    expect(Countdown.status(new Date(2026, 11, 23, 23, 59), config())).toEqual({
      kind: "until",
      days: 1,
    });
    expect(Countdown.status(new Date(2026, 11, 24, 0, 0), config())).toEqual({ kind: "today" });
    expect(Countdown.status(new Date(2026, 11, 24, 23, 59), config())).toEqual({ kind: "today" });
  });

  it("is done after the day, or counts up when asked", () => {
    const later = new Date(2026, 11, 27, 9, 0);
    expect(Countdown.status(later, config())).toEqual({ kind: "done" });
    expect(Countdown.status(later, config({ countUp: true }))).toEqual({ kind: "since", days: 3 });
  });

  it("counts whole days across a change to summer time", () => {
    // 28 March 2027 has 23 hours in Amsterdam.
    const easter = Countdown.readConfig({ date: "2027-03-29" });
    expect(Countdown.status(new Date(2027, 2, 27, 12, 0), easter)).toEqual({
      kind: "until",
      days: 2,
    });
  });

  it("counts days, hours and minutes up to the moment, rounding up", () => {
    const detailed = config({ display: "detailed", time: "18:00" });
    expect(Countdown.status(now, detailed)).toEqual({
      kind: "until",
      days: 12,
      hours: 6,
      minutes: 30,
    });
    expect(Countdown.status(new Date(2026, 11, 24, 17, 59, 1), detailed)).toEqual({
      kind: "until",
      days: 0,
      hours: 0,
      minutes: 1,
    });
  });

  it("is done at the moment, or counts the time since it when asked", () => {
    const at = new Date(2026, 11, 24, 18, 0);
    expect(Countdown.status(at, config({ display: "detailed", time: "18:00" }))).toEqual({
      kind: "done",
    });
    const after = new Date(2026, 11, 25, 20, 15, 59);
    expect(
      Countdown.status(after, config({ display: "detailed", time: "18:00", countUp: true })),
    ).toEqual({ kind: "since", days: 1, hours: 2, minutes: 15 });
  });
});

describe("REQ-CLK-009 texts", () => {
  const LABELS = {
    setDate: "Choose a date in the widget settings",
    today: "Today",
    done: "It's here",
    dayToGo: "day to go",
    daysToGo: "days to go",
    dayAgo: "day ago",
    daysAgo: "days ago",
    toGo: "to go",
    ago: "ago",
    daysShort: "d",
    hoursShort: "h",
    minutesShort: "m",
  };
  const t = (key) => LABELS[key];

  it.each([
    [{ kind: "unset" }, { value: "", caption: "Choose a date in the widget settings" }],
    [{ kind: "today" }, { value: "Today", caption: "" }],
    [{ kind: "done" }, { value: "It's here", caption: "" }],
    [
      { kind: "until", days: 12 },
      { value: "12", caption: "days to go" },
    ],
    [
      { kind: "until", days: 1 },
      { value: "1", caption: "day to go" },
    ],
    [
      { kind: "since", days: 1 },
      { value: "1", caption: "day ago" },
    ],
    [
      { kind: "since", days: 40 },
      { value: "40", caption: "days ago" },
    ],
  ])("writes %o as %o", (status, text) => {
    expect(Countdown.texts(status, t)).toEqual(text);
  });

  it("writes days, hours and minutes, leaving out zero days", () => {
    expect(Countdown.texts({ kind: "until", days: 12, hours: 6, minutes: 5 }, t)).toEqual({
      value: "12d 6h 05m",
      caption: "to go",
    });
    expect(Countdown.texts({ kind: "since", days: 0, hours: 2, minutes: 15 }, t)).toEqual({
      value: "2h 15m",
      caption: "ago",
    });
  });

  it("takes each label from the translator, with its English default as the fallback", () => {
    const untranslated = (_key, fallback) => fallback;
    expect(Countdown.texts({ kind: "until", days: 2 }, untranslated)).toEqual({
      value: "2",
      caption: "days to go",
    });
    expect(Countdown.texts({ kind: "done" }, untranslated).value).toBe("It's here");
  });
});

describe("REQ-CLK-009 spokenText", () => {
  it("reads the title, the value and the caption as one sentence", () => {
    expect(Countdown.spokenText("Holiday", { value: "12", caption: "days to go" })).toBe(
      "Holiday: 12 days to go",
    );
    expect(Countdown.spokenText("", { value: "Today", caption: "" })).toBe("Today");
  });
});

describe("REQ-CLK-009 appClasses", () => {
  it("uses medium, the theme colour and centred by default", () => {
    expect(Countdown.appClasses(Countdown.readConfig({}))).toEqual([
      "size-medium",
      "color-default",
      "align-center",
    ]);
  });

  it("follows the settings", () => {
    const config = Countdown.readConfig({
      size: "small",
      color: "red",
      horizontalAlignment: "right",
    });
    expect(Countdown.appClasses(config)).toEqual(["size-small", "color-red", "align-right"]);
  });
});
