import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const RingClock = require("./public/ring-clock.js");

describe("REQ-CLK-010 readConfig", () => {
  it("defaults to a colorful 24-hour clock with seconds", () => {
    expect(RingClock.readConfig({})).toEqual({
      hour12: false,
      showSeconds: true,
      size: "medium",
      color: "colorful",
      align: "center",
      tickMs: 1000,
    });
  });

  it("ticks once a minute without seconds", () => {
    const config = RingClock.readConfig({
      showSeconds: false,
      clockFormat: "12",
      ringColor: "blue",
    });
    expect(config).toMatchObject({
      hour12: true,
      showSeconds: false,
      color: "blue",
      tickMs: 60000,
    });
  });
});

describe("REQ-CLK-010 rings", () => {
  it("has an hour and a minute ring, and a seconds ring inside them when asked", () => {
    expect(RingClock.rings(false)).toEqual([
      { unit: "hours", radius: 44 },
      { unit: "minutes", radius: 35 },
    ]);
    expect(RingClock.rings(true).at(-1)).toEqual({ unit: "seconds", radius: 26 });
  });
});

describe("REQ-CLK-010 fractions", () => {
  it("fills the hour ring over a day on a 24-hour clock and over 12 hours on a 12-hour one", () => {
    expect(RingClock.fractions({ hours: 18, minutes: 0, seconds: 0 }, false).hours).toBe(0.75);
    expect(RingClock.fractions({ hours: 6, minutes: 0, seconds: 0 }, true).hours).toBe(0.5);
    expect(RingClock.fractions({ hours: 12, minutes: 0, seconds: 0 }, true).hours).toBe(0);
  });

  it("moves the hour and minute rings on smoothly", () => {
    const fractions = RingClock.fractions({ hours: 0, minutes: 30, seconds: 30 }, false);
    expect(fractions.hours).toBeCloseTo(0.5 / 24);
    expect(fractions.minutes).toBeCloseTo(30.5 / 60);
    expect(fractions.seconds).toBe(0.5);
  });
});

describe("REQ-CLK-010 dashOffset", () => {
  it("hides the part of the ring that is still to come", () => {
    const circumference = 2 * Math.PI * 10;
    expect(RingClock.dashOffset(0, 10)).toBe(circumference.toFixed(2));
    expect(RingClock.dashOffset(0.25, 10)).toBe((circumference * 0.75).toFixed(2));
    expect(RingClock.dashOffset(1, 10)).toBe("0.00");
  });
});

describe("REQ-CLK-010 timeText", () => {
  it("pads hours on a 24-hour clock only", () => {
    expect(RingClock.timeText({ hours: 7, minutes: 5 }, false)).toBe("07:05");
    expect(RingClock.timeText({ hours: 7, minutes: 5 }, true)).toBe("7:05");
  });
});

describe("REQ-CLK-010 appClasses", () => {
  it("names the size, color and alignment", () => {
    expect(RingClock.appClasses(RingClock.readConfig({ horizontalAlignment: "left" }))).toEqual([
      "size-medium",
      "color-colorful",
      "align-left",
    ]);
  });
});
