import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const RainGraph = createRequire(import.meta.url)("./public/rain-graph.js");

/** Points every 5 minutes from `start` ("HH:MM"), with the given mm/h. */
function points(values, start = "10:00") {
  const [h, m] = start.split(":").map(Number);
  return values.map((mmPerHour, i) => {
    const minutes = h * 60 + m + i * 5;
    const hh = String(Math.floor(minutes / 60) % 24).padStart(2, "0");
    return { time: `${hh}:${String(minutes % 60).padStart(2, "0")}`, mmPerHour };
  });
}

describe("settings", () => {
  it.each([
    ["1:1", "100%"],
    ["4:3", "75%"],
    ["16:9", "56.25%"],
    ["2:1", "50%"],
    ["21:9", "56.25%"],
    [undefined, "56.25%"],
    ["constructor", "56.25%"],
    ["__proto__", "56.25%"],
  ])("gives the aspect ratio %j a height of %s", (ratio, height) => {
    expect(RainGraph.height(ratio)).toBe(height);
  });

  it.each([
    ["green", "var(--homey-color-green-500, #26c281)"],
    ["orange", "var(--homey-color-orange-500, #ff9500)"],
    ["red", "var(--homey-color-red-500, #ff3b30)"],
    ["purple", "var(--homey-color-purple-500, #a855f7)"],
    ["blue", "var(--homey-color-blue-500, #0099ff)"],
    ["default", "var(--homey-color-blue-500, #0099ff)"],
    ["bogus", "var(--homey-color-blue-500, #0099ff)"],
    [undefined, "var(--homey-color-blue-500, #0099ff)"],
    ["toString", "var(--homey-color-blue-500, #0099ff)"],
    ["__proto__", "var(--homey-color-blue-500, #0099ff)"],
  ])("draws in the colour %j as %s", (color, css) => {
    expect(RainGraph.accent(color)).toBe(css);
  });

  it.each([
    ["900", 900000],
    [1800, 1800000],
    ["300", 300000],
    ["60", 300000],
    ["", 300000],
    ["abc", 300000],
    [undefined, 300000],
  ])("refreshes every %j seconds as %d ms, at least every 5 minutes", (seconds, ms) => {
    expect(RainGraph.refreshMs(seconds)).toBe(ms);
  });

  it("refetches only for the location settings", () => {
    expect(RainGraph.isDataSetting("latitude")).toBe(true);
    expect(RainGraph.isDataSetting("longitude")).toBe(true);
    expect(RainGraph.isDataSetting("graphStyle")).toBe(false);
    expect(RainGraph.isDataSetting("refreshInterval")).toBe(false);
  });

  it("draws lines for the line and smooth styles and bars for anything else", () => {
    expect(RainGraph.isLine("line")).toBe(true);
    expect(RainGraph.isLine("smooth")).toBe(true);
    expect(RainGraph.isLine("bars")).toBe(false);
    expect(RainGraph.isLine(undefined)).toBe(false);
  });
});

describe("scale", () => {
  it.each([
    [0, 9, 0],
    [9, 9, 100],
    [18, 9, 100],
    [-1, 9, 0],
    [1, 9, (1 / 9) ** 0.7 * 100],
    [4.5, 9, 0.5 ** 0.7 * 100],
  ])("puts %d mm/h on a %d mm/h scale at %d %% of the height", (mm, max, percent) => {
    expect(RainGraph.scale(mm, max)).toBeCloseTo(percent, 10);
  });

  it("keeps drizzle visible: the scale grows faster than linear at the bottom", () => {
    expect(RainGraph.scale(0.9, 9)).toBeGreaterThan(10);
  });

  it("tops the scale out at 9 mm/h, or 10 % above the peak", () => {
    expect(RainGraph.chartScale(points([0, 1, 6, 2]))).toEqual({ peak: 6, maxMm: 9 });
    expect(RainGraph.chartScale(points([0, 20, 2]))).toEqual({ peak: 20, maxMm: 22 });
    expect(RainGraph.chartScale(points([0, 0]))).toEqual({ peak: 0, maxMm: 9 });
  });
});

describe("levels", () => {
  it("places the light, moderate and heavy lines on the scale", () => {
    expect(RainGraph.levels(9)).toEqual([
      { key: "light", top: 100 - RainGraph.scale(1, 9) },
      { key: "moderate", top: 100 - RainGraph.scale(4, 9) },
      { key: "heavy", top: 100 - RainGraph.scale(8, 9) },
    ]);
  });

  it("leaves out lines at or above the top of the scale", () => {
    expect(RainGraph.levels(8).map((level) => level.key)).toEqual(["light", "moderate"]);
    expect(RainGraph.levels(4).map((level) => level.key)).toEqual(["light"]);
  });
});

describe("axisLabels", () => {
  it("labels every sixth point (half an hour), every other label minor", () => {
    const labels = RainGraph.axisLabels(points(Array(25).fill(0)));
    expect(labels).toEqual([
      { text: "10:00", left: 0, minor: false },
      { text: "10:30", left: 25, minor: true },
      { text: "11:00", left: 50, minor: false },
      { text: "11:30", left: 75, minor: true },
      { text: "12:00", left: 100, minor: false },
    ]);
  });

  it("stops before the end when the points are a multiple of six", () => {
    const labels = RainGraph.axisLabels(points(Array(24).fill(0)));
    expect(labels.map((label) => label.text)).toEqual(["10:00", "10:30", "11:00", "11:30"]);
  });

  it("keeps the times of a forecast that passes midnight", () => {
    const labels = RainGraph.axisLabels(points(Array(13).fill(0), "23:50"));
    expect(labels.map((label) => label.text)).toEqual(["23:50", "00:20", "00:50"]);
  });
});

describe("bars", () => {
  it("gives every point a bar of 76 % of its slot, centred", () => {
    const bars = RainGraph.bars(points([9, 0, 4.5, 0]), 9);
    expect(bars).toHaveLength(4);
    expect(bars[0]).toEqual({ x: 3, width: 19, y: 0, height: 100 });
    expect(bars[1]).toEqual({ x: 28, width: 19, y: 100, height: 0 });
    expect(bars[2].x).toBe(53);
    expect(bars[2].height).toBeCloseTo(0.5 ** 0.7 * 100, 10);
    expect(bars[2].y).toBeCloseTo(100 - 0.5 ** 0.7 * 100, 10);
  });

  it("draws any rain at least 1.5 % high", () => {
    const [bar] = RainGraph.bars(points([0.0001, 0]), 9);
    expect(bar.height).toBe(1.5);
    expect(bar.y).toBe(98.5);
  });
});

describe("linePaths", () => {
  const data = points([0, 9, 0]);

  it("draws straight segments through every point and closes the area along the bottom", () => {
    expect(RainGraph.linePaths(data, 9, false)).toEqual({
      stroke: "M0,100 L50,0 L100,100",
      area: "M0,100 L50,0 L100,100 L100,100 L0,100 Z",
    });
  });

  it("draws a curve for the smooth style", () => {
    const { stroke, area } = RainGraph.linePaths(data, 9, true);
    expect(stroke).toBe(
      RainGraph.smoothPath([
        [0, 100],
        [50, 0],
        [100, 100],
      ]),
    );
    expect(area).toBe(`${stroke} L100,100 L0,100 Z`);
  });
});

describe("smoothPath", () => {
  it("is a Catmull-Rom spline that starts and ends on the outer points", () => {
    expect(
      RainGraph.smoothPath([
        [0, 60],
        [30, 0],
        [60, 60],
        [90, 30],
      ]),
    ).toBe("M0,60 C5,50 20,0 30,0 C40,0 50,55 60,60 C70,65 85,35 90,30");
  });

  it("clamps the control points to the plot", () => {
    const low = RainGraph.smoothPath([
      [0, 50],
      [10, 0],
      [20, 0],
    ]);
    // Unclamped, the first control point after the peak would be at y = -8.33.
    expect(low).toContain(" C13.333333333333334,0 18.333333333333332,0 20,0");
    const high = RainGraph.smoothPath([
      [0, 50],
      [10, 100],
      [20, 100],
    ]);
    expect(high).toContain(" C13.333333333333334,100 18.333333333333332,100 20,100");
  });

  it("is a single move for a single point", () => {
    expect(RainGraph.smoothPath([[0, 50]])).toBe("M0,50");
  });
});

describe("toTimeline", () => {
  it("counts minutes from midnight and keeps counting after midnight", () => {
    expect(RainGraph.toTimeline(points([0, 0, 0], "23:55"))).toEqual([1435, 1440, 1445]);
    expect(RainGraph.toTimeline(points([0, 0], "10:00"))).toEqual([600, 605]);
  });

  it("starts a forecast at midnight at 0", () => {
    expect(RainGraph.toTimeline(points([0, 0], "00:00"))).toEqual([0, 5]);
  });

  it("keeps equal times equal", () => {
    expect(
      RainGraph.toTimeline([
        { time: "10:00", mmPerHour: 0 },
        { time: "10:00", mmPerHour: 0 },
      ]),
    ).toEqual([600, 600]);
  });
});

describe("amsterdamMinutes", () => {
  it.each([
    ["2026-10-02T08:12:00Z", 10 * 60 + 12], // summer time, UTC+2
    ["2026-12-02T08:12:00Z", 9 * 60 + 12], // winter time, UTC+1
    ["2026-03-29T00:59:00Z", 1 * 60 + 59], // just before the clocks go forward
    ["2026-03-29T01:00:00Z", 3 * 60], // just after
    ["2026-10-25T00:30:00Z", 2 * 60 + 30], // the first 02:30
    ["2026-10-25T01:30:00Z", 2 * 60 + 30], // the repeated 02:30
    ["2026-10-02T22:00:00Z", 0], // midnight
  ])("reads %s as %d minutes after midnight in Amsterdam", (iso, minutes) => {
    expect(RainGraph.amsterdamMinutes(new Date(iso))).toBe(minutes);
  });
});

describe("nowPosition", () => {
  const forecast = points(Array(24).fill(0));

  it.each([
    ["2026-10-02T08:00:00Z", 0],
    ["2026-10-02T08:05:00Z", (1 / 23) * 100],
    ["2026-10-02T08:12:00Z", (2.4 / 23) * 100],
    ["2026-10-02T09:55:00Z", 100],
  ])("puts %s at %d %% of the width", (iso, left) => {
    const position = RainGraph.nowPosition(forecast, new Date(iso));
    expect(position).not.toBeNull();
    expect(position).toBeCloseTo(left, 10);
  });

  it("is null before or after the forecast", () => {
    expect(RainGraph.nowPosition(forecast, new Date("2026-10-02T07:59:00Z"))).toBeNull();
    expect(RainGraph.nowPosition(forecast, new Date("2026-10-02T09:56:00Z"))).toBeNull();
  });

  it("finds a time after midnight in a forecast that started before it", () => {
    const late = points(Array(24).fill(0), "23:50");
    // 00:05 in Amsterdam (CEST) is the third step after 23:50.
    expect(RainGraph.nowPosition(late, new Date("2026-10-02T22:05:00Z"))).toBeCloseTo(
      (3 / 23) * 100,
      10,
    );
    // 23:55 is the first step.
    expect(RainGraph.nowPosition(late, new Date("2026-10-02T21:55:00Z"))).toBeCloseTo(
      (1 / 23) * 100,
      10,
    );
  });

  it("does not read a time half a day before the forecast as the next day", () => {
    const morning = points(Array(24).fill(0), "11:00");
    // 23:30 the evening before is not inside an 11:00-12:55 forecast.
    expect(RainGraph.nowPosition(morning, new Date("2026-10-01T21:30:00Z"))).toBeNull();
    // 22:59 is just under 12 hours before 11:00; read as the next day it is after the forecast.
    expect(RainGraph.nowPosition(morning, new Date("2026-10-01T20:59:00Z"))).toBeNull();
  });

  it("reads a time exactly 12 hours before the first point as the same day", () => {
    // An (unusually long) hourly forecast from 12:00 to 01:00: midnight is not "tomorrow".
    const hourly = Array.from({ length: 14 }, (_, i) => ({
      time: `${String((12 + i) % 24).padStart(2, "0")}:00`,
      mmPerHour: 0,
    }));
    expect(RainGraph.nowPosition(hourly, new Date("2026-10-02T22:00:00Z"))).toBeNull();
    expect(RainGraph.nowPosition(hourly, new Date("2026-10-02T22:01:00Z"))).toBeNull();
    expect(RainGraph.nowPosition(hourly, new Date("2026-10-02T21:59:00Z"))).toBeCloseTo(
      ((11 + 59 / 60) / 13) * 100,
      10,
    );
  });

  it("interpolates between points that are not evenly spaced", () => {
    const uneven = [
      { time: "10:00", mmPerHour: 0 },
      { time: "10:10", mmPerHour: 0 },
      { time: "10:15", mmPerHour: 0 },
    ];
    expect(RainGraph.nowPosition(uneven, new Date("2026-10-02T08:05:00Z"))).toBeCloseTo(25, 10);
    expect(RainGraph.nowPosition(uneven, new Date("2026-10-02T08:12:00Z"))).toBeCloseTo(70, 10);
  });
});

describe("tooltipAt", () => {
  const data = points([0, 9, 4.5, 0]);

  it("picks the bar under the tap and points at the middle of its top", () => {
    const tip = RainGraph.tooltipAt(data, 0.3, "bars");
    expect(tip.point).toBe(data[1]);
    expect(tip.x).toBe(37.5);
    // The scale tops out 10 % above the 9 mm/h peak.
    expect(tip.y).toBeCloseTo(100 - (9 / 9.9) ** 0.7 * 100, 10);
  });

  it("picks the last bar at the right edge", () => {
    expect(RainGraph.tooltipAt(data, 1, "bars").point).toBe(data[3]);
    expect(RainGraph.tooltipAt(data, 0.99, "bars").point).toBe(data[3]);
    expect(RainGraph.tooltipAt(data, 0.74, "bars").point).toBe(data[2]);
  });

  it("picks the nearest point of a line", () => {
    const tip = RainGraph.tooltipAt(data, 0.5, "smooth");
    expect(tip.point).toBe(data[2]);
    expect(tip.x).toBeCloseTo(200 / 3, 10);
    expect(tip.y).toBeCloseTo(100 - (4.5 / 9.9) ** 0.7 * 100, 10);
    expect(RainGraph.tooltipAt(data, 0.49, "line").point).toBe(data[1]);
  });

  it("clamps a tap outside the chart to its edges", () => {
    expect(RainGraph.tooltipAt(data, -0.5, "bars").point).toBe(data[0]);
    expect(RainGraph.tooltipAt(data, 1.5, "line").point).toBe(data[3]);
  });

  it("puts a dry point on the bottom of the scale", () => {
    expect(RainGraph.tooltipAt(data, 0, "line")).toMatchObject({ x: 0, y: 100 });
  });
});
