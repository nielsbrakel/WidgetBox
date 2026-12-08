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

describe("appClasses", () => {
  it("uses medium, orange, centred, horizontal and labels by default", () => {
    expect(BinaryClock.appClasses({})).toBe(
      "size-medium color-orange align-center layout-horizontal ",
    );
  });

  it("follows the settings", () => {
    expect(
      BinaryClock.appClasses({
        size: "small",
        color: "default",
        horizontalAlignment: "right",
        orientation: "vertical",
        showLabels: false,
      }),
    ).toBe("size-small color-default align-right layout-vertical hide-labels");
  });
});

describe("nextFit", () => {
  it("shrinks the scale by the overflow, rounded down to a thousandth", () => {
    expect(BinaryClock.nextFit(1, 300, 400)).toBe(0.75);
    expect(BinaryClock.nextFit(1, 100, 300)).toBe(0.333);
    expect(BinaryClock.nextFit(0.75, 300, 310)).toBe(0.725);
  });
});
