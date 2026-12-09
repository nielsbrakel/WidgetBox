import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const BinaryClock = require("./public/binary-clock.js");

describe("groups", () => {
  it("has a column per digit, with as many dots as the digit needs", () => {
    expect(BinaryClock.groups(false)).toEqual([
      { unit: "hours", bits: [2, 4] },
      { unit: "minutes", bits: [3, 4] },
    ]);
    expect(BinaryClock.groups(true).at(-1)).toEqual({ unit: "seconds", bits: [3, 4] });
  });
});

describe("digits", () => {
  it("gives each column its decimal digit", () => {
    expect(BinaryClock.digits({ hours: 9, minutes: 5, seconds: 47 })).toEqual({
      hours: [0, 9],
      minutes: [0, 5],
      seconds: [4, 7],
    });
    expect(BinaryClock.digits({ hours: 23, minutes: 59, seconds: 0 }).hours).toEqual([2, 3]);
  });
});

describe("dots", () => {
  it.each([
    [0, 4, [false, false, false, false]],
    [1, 4, [true, false, false, false]],
    [5, 4, [true, false, true, false]],
    [9, 4, [true, false, false, true]],
    [2, 2, [false, true]],
    [7, 3, [true, true, true]],
  ])("lights %i on %i dots, lowest bit first", (value, bits, lit) => {
    expect(BinaryClock.dots(value, bits)).toEqual(lit);
  });
});

describe("labels", () => {
  it("takes each label from the translator, with its default as the fallback", () => {
    const untranslated = (_key, fallback) => fallback;
    expect(BinaryClock.labels(untranslated)).toEqual({
      hours: "H",
      minutes: "M",
      seconds: "S",
      am: "AM",
      pm: "PM",
    });
    expect(BinaryClock.labels((key) => `x.${key}`)).toEqual({
      hours: "x.hours",
      minutes: "x.minutes",
      seconds: "x.seconds",
      am: "x.am",
      pm: "x.pm",
    });
  });
});

describe("readConfig", () => {
  it("uses a 24-hour clock without seconds, labels, horizontal, medium, orange and centred by default", () => {
    expect(BinaryClock.readConfig({})).toEqual({
      hour12: false,
      showSeconds: false,
      showLabels: true,
      vertical: false,
      size: "medium",
      color: "orange",
      align: "center",
      tickMs: 60000,
    });
  });

  it("follows the settings", () => {
    expect(
      BinaryClock.readConfig({
        clockFormat: "12",
        showSeconds: true,
        showLabels: false,
        orientation: "vertical",
        size: "small",
        color: "default",
        horizontalAlignment: "right",
      }),
    ).toEqual({
      hour12: true,
      showSeconds: true,
      showLabels: false,
      vertical: true,
      size: "small",
      color: "default",
      align: "right",
      tickMs: 1000,
    });
  });
});

describe("appClasses", () => {
  it("uses medium, orange, centred, horizontal and labels by default", () => {
    expect(BinaryClock.appClasses(BinaryClock.readConfig({}))).toEqual([
      "size-medium",
      "color-orange",
      "align-center",
      "layout-horizontal",
    ]);
  });

  it("follows the settings", () => {
    const config = BinaryClock.readConfig({
      size: "small",
      color: "default",
      horizontalAlignment: "right",
      orientation: "vertical",
      showLabels: false,
    });
    expect(BinaryClock.appClasses(config)).toEqual([
      "size-small",
      "color-default",
      "align-right",
      "layout-vertical",
      "hide-labels",
    ]);
  });
});

describe("REQ-CLK-007 nextFit", () => {
  it("shrinks the scale by the overflow, rounded down to a thousandth", () => {
    expect(BinaryClock.nextFit(1, 300, 400)).toBe(0.75);
    expect(BinaryClock.nextFit(1, 100, 300)).toBe(0.333);
    expect(BinaryClock.nextFit(0.75, 300, 310)).toBe(0.725);
  });
});
