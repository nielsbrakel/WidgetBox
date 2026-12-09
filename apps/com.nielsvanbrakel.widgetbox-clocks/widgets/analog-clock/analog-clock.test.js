import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const AnalogClock = require("./public/analog-clock.js");

const kinds = (marks) => marks.map((mark) => mark.className ?? "number");
const count = (marks, kind) => kinds(marks).filter((k) => k === kind).length;

describe("dialMarks", () => {
  it.each([
    ["minimal", 4, 0, 0],
    ["modern", 12, 0, 0],
    ["classic", 0, 48, 12],
    ["swiss", 12, 48, 0],
    ["default", 12, 48, 0],
  ])(
    "draws the %s dial: %i hour marks, %i minute marks, %i numbers",
    (style, major, minor, numbers) => {
      const marks = AnalogClock.dialMarks(style, false);
      expect(count(marks, "marker major")).toBe(major);
      expect(count(marks, "marker minor")).toBe(minor);
      expect(count(marks, "number")).toBe(numbers);
    },
  );

  it("puts a straight hour mark at 12 o'clock with the style's length", () => {
    expect(AnalogClock.dialMarks("modern", false)[0]).toEqual({
      x1: "50.00",
      y1: "5.00",
      x2: "50.00",
      y2: "13.00",
      className: "marker major",
    });
    expect(AnalogClock.dialMarks("swiss", false)[0]).toMatchObject({ y1: "4.00", y2: "15.00" });
    expect(AnalogClock.dialMarks("minimal", false)[0]).toMatchObject({ y1: "5.00", y2: "11.00" });
    expect(AnalogClock.dialMarks("other", false)[0]).toMatchObject({ y1: "4.00", y2: "10.00" });
  });

  it("places minute marks and numbers around the dial", () => {
    // 3 o'clock is minute 15: 90 degrees, to the right of the centre.
    const modern = AnalogClock.dialMarks("modern", false);
    expect(modern[3]).toMatchObject({ x1: "95.00", y1: "50.00", x2: "87.00", y2: "50.00" });
    const swiss = AnalogClock.dialMarks("swiss", false);
    expect(swiss[1]).toMatchObject({ x1: "54.81", y1: "4.25", x2: "54.39", y2: "8.23" });
    expect(swiss[1].className).toBe("marker minor");
    const classic = AnalogClock.dialMarks("classic", false);
    expect(classic[0]).toEqual({ x: "50.00", y: "13.00", text: "12" });
    expect(classic.find((mark) => mark.text === "6")).toEqual({
      x: "50.00",
      y: "87.00",
      text: "6",
    });
    expect(classic[1]).toMatchObject({ y1: "4.25", y2: "6.24", className: "marker minor" });
  });

  it("leaves 3 o'clock free for the date", () => {
    const marks = AnalogClock.dialMarks("classic", true);
    expect(marks.map((mark) => mark.text).filter(Boolean)).not.toContain("3");
    expect(marks).toHaveLength(59);
    expect(AnalogClock.dialMarks("minimal", true)).toHaveLength(3);
  });
});

describe("handAngles", () => {
  it.each([
    [
      { hours: 12, minutes: 0, seconds: 0 },
      { hour: 0, minute: 0, second: 0 },
    ],
    [
      { hours: 0, minutes: 0, seconds: 0 },
      { hour: 0, minute: 0, second: 0 },
    ],
    [
      { hours: 3, minutes: 0, seconds: 15 },
      { hour: 90, minute: 0, second: 90 },
    ],
    [
      { hours: 15, minutes: 30, seconds: 45 },
      { hour: 105, minute: 180, second: 270 },
    ],
    [
      { hours: 23, minutes: 59, seconds: 59 },
      { hour: 359.5, minute: 354, second: 354 },
    ],
  ])("turns %o into %o degrees", (reading, angles) => {
    expect(AnalogClock.handAngles(reading)).toEqual(angles);
  });
});

describe("readConfig", () => {
  it("uses modern without seconds or date, medium, red and centred by default", () => {
    expect(AnalogClock.readConfig({})).toEqual({
      style: "modern",
      showSeconds: false,
      showDate: false,
      showSecondTip: false,
      size: "medium",
      color: "red",
      align: "center",
      tickMs: 60000,
    });
  });

  it("follows the settings", () => {
    expect(
      AnalogClock.readConfig({
        style: "swiss",
        showSeconds: true,
        showDate: true,
        size: "large",
        color: "default",
        horizontalAlignment: "left",
      }),
    ).toEqual({
      style: "swiss",
      showSeconds: true,
      showDate: true,
      showSecondTip: true,
      size: "large",
      color: "default",
      align: "left",
      tickMs: 1000,
    });
  });

  it("shows the date when asked, except on the two smallest sizes", () => {
    const showDate = (settings) => AnalogClock.readConfig(settings).showDate;
    expect(showDate({ showDate: true })).toBe(true);
    expect(showDate({ showDate: true, size: "large" })).toBe(true);
    expect(showDate({ showDate: true, size: "small" })).toBe(false);
    expect(showDate({ showDate: true, size: "xsmall" })).toBe(false);
    expect(showDate({})).toBe(false);
  });

  it("gives only the swiss style the red tip on the second hand", () => {
    expect(AnalogClock.readConfig({ style: "classic" }).showSecondTip).toBe(false);
  });
});

describe("appClasses", () => {
  it("uses modern, medium, red and centred by default", () => {
    expect(AnalogClock.appClasses(AnalogClock.readConfig({}))).toEqual([
      "style-modern",
      "size-medium",
      "color-red",
      "align-center",
    ]);
  });

  it("follows the settings", () => {
    const config = AnalogClock.readConfig({
      style: "swiss",
      size: "large",
      color: "default",
      horizontalAlignment: "left",
      showSeconds: true,
    });
    expect(AnalogClock.appClasses(config)).toEqual([
      "style-swiss",
      "size-large",
      "color-default",
      "align-left",
      "has-seconds",
    ]);
  });
});
