import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const FlipClock = require("./public/flip-clock.js");

const LABELS = { am: "a.m.", pm: "p.m." };
const reading = (hours, minutes, seconds, period = hours < 12 ? "am" : "pm") => ({
  hours,
  minutes,
  seconds,
  period,
  minuteKey: 0,
});

describe("cards", () => {
  it("shows every part as two digits", () => {
    expect(FlipClock.cards(reading(9, 5, 7), false, LABELS)).toEqual({
      hours: "09",
      minutes: "05",
      seconds: "07",
      period: null,
    });
  });

  it("adds the period card on a 12-hour clock", () => {
    expect(FlipClock.cards(reading(12, 0, 0, "am"), true, LABELS)).toMatchObject({
      hours: "12",
      period: "a.m.",
    });
    expect(FlipClock.cards(reading(1, 30, 0, "pm"), true, LABELS)).toMatchObject({
      hours: "01",
      period: "p.m.",
    });
  });
});

describe("periodSizer", () => {
  it("is the longer of the two labels, so the card does not resize at noon", () => {
    expect(FlipClock.periodSizer({ am: "vm", pm: "nm." })).toBe("nm.");
    expect(FlipClock.periodSizer({ am: "AM", pm: "PM" })).toBe("AM");
    expect(FlipClock.periodSizer({ am: "a.m.", pm: "PM" })).toBe("a.m.");
  });
});

describe("appClasses", () => {
  it("uses medium, the theme colour, centred and colons by default", () => {
    expect(FlipClock.appClasses({})).toBe("size-medium color-default align-center ");
  });

  it("follows the settings", () => {
    expect(
      FlipClock.appClasses({
        size: "xlarge",
        color: "blue",
        horizontalAlignment: "left",
        showColons: false,
      }),
    ).toBe("size-xlarge color-blue align-left hide-colons");
  });
});

describe("fitScale", () => {
  it.each([
    [200, 300, 1],
    [300, 300, 1],
    [400, 300, 0.75],
    [900, 300, 1 / 3],
  ])("scales a clock %i px wide into %i px by %d, never up", (natural, available, scale) => {
    expect(FlipClock.fitScale(natural, available)).toBeCloseTo(scale, 10);
  });
});
