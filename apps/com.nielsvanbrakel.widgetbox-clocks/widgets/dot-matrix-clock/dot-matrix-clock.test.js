import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const DotMatrixClock = require("./public/dot-matrix-clock.js");

describe("REQ-CLK-011 readConfig", () => {
  it("defaults to an orange 24-hour clock without seconds", () => {
    expect(DotMatrixClock.readConfig({})).toEqual({
      hour12: false,
      showSeconds: false,
      size: "medium",
      color: "orange",
      align: "center",
      tickMs: 60000,
    });
    expect(DotMatrixClock.readConfig({ showSeconds: true }).tickMs).toBe(1000);
  });
});

describe("REQ-CLK-011 timeText", () => {
  it("pads hours on a 24-hour clock only and adds seconds when asked", () => {
    const reading = { hours: 7, minutes: 5, seconds: 9 };
    expect(DotMatrixClock.timeText(reading, false, false)).toBe("07:05");
    expect(DotMatrixClock.timeText(reading, true, false)).toBe("7:05");
    expect(DotMatrixClock.timeText(reading, false, true)).toBe("07:05:09");
  });
});

describe("REQ-CLK-011 matrix", () => {
  it("draws every digit in five by seven dots", () => {
    for (const digit of "0123456789") {
      const { rows, columns } = DotMatrixClock.matrix(digit);
      expect(rows).toHaveLength(7);
      expect(columns).toBe(5);
      expect(rows.every((row) => row.length === 5)).toBe(true);
    }
  });

  it("draws a one-dot-wide colon and leaves a blank column between characters", () => {
    const { rows, columns } = DotMatrixClock.matrix("1:2");
    expect(columns).toBe(5 + 1 + 1 + 1 + 5);
    expect(rows.map((row) => row[6])).toEqual([false, false, true, false, true, false, false]);
    expect(rows.every((row) => row[5] === false && row[7] === false)).toBe(true);
  });

  it("lights the shape of a 1", () => {
    const { rows } = DotMatrixClock.matrix("1");
    const art = rows.map((row) => row.map((lit) => (lit ? "#" : ".")).join(""));
    expect(art).toEqual(["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."]);
  });

  it("ignores characters it has no glyph for", () => {
    expect(DotMatrixClock.matrix("1?").columns).toBe(5);
  });
});

describe("REQ-CLK-011 appClasses", () => {
  it("names the size, color and alignment", () => {
    expect(DotMatrixClock.appClasses(DotMatrixClock.readConfig({}))).toEqual([
      "size-medium",
      "color-orange",
      "align-center",
    ]);
  });
});
