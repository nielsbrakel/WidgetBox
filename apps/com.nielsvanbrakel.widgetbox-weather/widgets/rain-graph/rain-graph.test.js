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

const BARS = RainGraph.readConfig({});
const LINE = RainGraph.readConfig({ graphStyle: "line" });
const SMOOTH = RainGraph.readConfig({ graphStyle: "smooth" });

/** Height in % of `mm` on a scale that tops out at `maxMm`: a power scale, so drizzle shows. */
const scaled = (mm, maxMm) => (mm / maxMm) ** 0.7 * 100;

const view = (values, config = BARS, start = "10:00") =>
  RainGraph.view({ points: points(values, start) }, config);

describe("REQ-PLAT-008 readConfig", () => {
  it.each([
    ["1:1", "100%"],
    ["4:3", "75%"],
    ["16:9", "56.25%"],
    ["2:1", "50%"],
    ["21:9", "56.25%"],
    [undefined, "56.25%"],
    ["constructor", "56.25%"],
    ["__proto__", "56.25%"],
  ])("gives the aspect ratio %j a height of %s", (aspectRatio, height) => {
    expect(RainGraph.readConfig({ aspectRatio }).height).toBe(height);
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
    expect(RainGraph.readConfig({ color }).accent).toBe(css);
  });

  it.each([
    ["900", 900000],
    [1800, 1800000],
    ["300", 300000],
    ["60", 300000],
    ["", 300000],
    ["abc", 300000],
    [undefined, 300000],
  ])("refreshes every %j seconds as %d ms, at least every 5 minutes", (refreshInterval, ms) => {
    expect(RainGraph.readConfig({ refreshInterval }).refreshMs).toBe(ms);
  });

  it.each([
    ["line", true, false],
    ["smooth", true, true],
    ["bars", false, false],
    [undefined, false, false],
  ])("draws the style %j as a line: %j, smooth: %j", (graphStyle, line, smooth) => {
    expect(RainGraph.readConfig({ graphStyle })).toMatchObject({ line, smooth });
  });

  it.each([
    [{}, "latitude=&longitude="],
    [{ latitude: "52,1", longitude: 5.1 }, "latitude=52%2C1&longitude=5.1"],
  ])("asks the API for the forecast of %j", (settings, query) => {
    expect(RainGraph.readConfig(settings).query).toBe(query);
  });
});

describe("settingEffect", () => {
  it.each([
    ["aspectRatio", "layout"],
    ["refreshInterval", "reschedule"],
    ["latitude", "refetch"],
    ["longitude", "refetch"],
    ["graphStyle", "redraw"],
    ["color", "redraw"],
    ["constructor", "redraw"],
  ])("%s: %s", (key, effect) => {
    expect(RainGraph.settingEffect(key)).toBe(effect);
  });

  it("waits half a second for more typing before a refetch, and redraws at once", () => {
    expect(RainGraph.settingsDelay(true)).toBe(500);
    expect(RainGraph.settingsDelay(false)).toBe(0);
  });
});

describe("view", () => {
  it("is null without points", () => {
    expect(RainGraph.view(null, BARS)).toBeNull();
    expect(RainGraph.view({}, BARS)).toBeNull();
    expect(RainGraph.view({ points: [] }, BARS)).toBeNull();
  });

  it("says no rain is expected only when the whole forecast is dry", () => {
    expect(view([0, 0, 0]).message).toBe("widgets.rain-graph.noRain");
    expect(view([0, 0.1, 0]).message).toBeNull();
  });

  it("places the light, moderate and heavy lines on a scale of at least 9 mm/h", () => {
    for (const values of [
      [0, 1, 6, 2],
      [0, 0],
    ]) {
      expect(view(values).levels).toEqual([
        { key: "widgets.rain-graph.light", top: 100 - scaled(1, 9) },
        { key: "widgets.rain-graph.moderate", top: 100 - scaled(4, 9) },
        { key: "widgets.rain-graph.heavy", top: 100 - scaled(8, 9) },
      ]);
    }
  });

  it("tops the scale out 10 % above a higher peak", () => {
    expect(view([0, 20, 2]).levels.map((level) => level.top)).toEqual([
      100 - scaled(1, 22),
      100 - scaled(4, 22),
      100 - scaled(8, 22),
    ]);
  });

  it("keeps drizzle visible: the scale grows faster than linear at the bottom", () => {
    expect(view([0.9, 0]).plot.bars[0].height).toBeGreaterThan(10);
  });
});

describe("view: axis", () => {
  it("labels every sixth point (half an hour), every other label minor", () => {
    expect(view(Array(25).fill(0)).axis).toEqual([
      { text: "10:00", left: 0, minor: false },
      { text: "10:30", left: 25, minor: true },
      { text: "11:00", left: 50, minor: false },
      { text: "11:30", left: 75, minor: true },
      { text: "12:00", left: 100, minor: false },
    ]);
  });

  it("stops before the end when the points are a multiple of six", () => {
    const labels = view(Array(24).fill(0)).axis;
    expect(labels.map((label) => label.text)).toEqual(["10:00", "10:30", "11:00", "11:30"]);
  });

  it("keeps the times of a forecast that passes midnight", () => {
    const labels = view(Array(13).fill(0), BARS, "23:50").axis;
    expect(labels.map((label) => label.text)).toEqual(["23:50", "00:20", "00:50"]);
  });
});

describe("view: bars", () => {
  it("gives every point a bar of 76 % of its slot, centred", () => {
    const { plot } = view([9, 0, 4.5, 0]);
    expect(plot.kind).toBe("bars");
    const { bars } = plot;
    expect(bars).toHaveLength(4);
    expect(bars[0]).toMatchObject({ x: 3, width: 19 });
    expect(bars[0].height).toBeCloseTo(scaled(9, 9.9), 10);
    expect(bars[0].y).toBeCloseTo(100 - scaled(9, 9.9), 10);
    expect(bars[1]).toEqual({ x: 28, width: 19, y: 100, height: 0 });
    expect(bars[2].x).toBe(53);
    expect(bars[2].height).toBeCloseTo(scaled(4.5, 9.9), 10);
  });

  it("draws any rain at least 1.5 % high, and no rain not at all", () => {
    const [wet, dry, below] = view([0.0001, 0, -1]).plot.bars;
    expect(wet).toMatchObject({ height: 1.5, y: 98.5 });
    expect(dry).toMatchObject({ height: 0, y: 100 });
    expect(below).toMatchObject({ height: 0, y: 100 });
  });
});

describe("view: lines", () => {
  it("draws straight segments through every point and closes the area along the bottom", () => {
    const top = 100 - scaled(9, 9.9);
    expect(view([0, 9, 0], LINE).plot).toEqual({
      kind: "line",
      stroke: `M0,100 L50,${top} L100,100`,
      area: `M0,100 L50,${top} L100,100 L100,100 L0,100 Z`,
    });
  });

  it("puts rain below zero on the bottom of the plot", () => {
    expect(view([-1, 0], LINE).plot.stroke).toBe("M0,100 L100,100");
  });

  it("draws a curve through the same points for the smooth style", () => {
    const { stroke, area } = view([0, 9, 0], SMOOTH).plot;
    const top = 100 - scaled(9, 9.9);
    expect(stroke).toMatch(new RegExp(`^M0,100 C[^ ]+ [^ ]+ 50,${top} C[^ ]+ [^ ]+ 100,100$`));
    expect(area).toBe(`${stroke} L100,100 L0,100 Z`);
  });
});

describe("smoothPath", () => {
  // Exported for these tests: the control points are only checkable by hand with chosen
  // coordinates; through the view they come from the power scale.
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

describe("nowPosition", () => {
  const forecast = points(Array(24).fill(0));

  it.each([
    ["2026-10-02T08:12:00Z", "10:12"], // summer time, UTC+2
    ["2026-12-02T08:12:00Z", "09:12"], // winter time, UTC+1
    ["2026-03-29T00:59:00Z", "01:59"], // just before the clocks go forward
    ["2026-03-29T01:00:00Z", "03:00"], // just after
    ["2026-10-25T00:30:00Z", "02:30"], // the first 02:30
    ["2026-10-25T01:30:00Z", "02:30"], // the repeated 02:30
    ["2026-10-02T22:00:00Z", "00:00"], // midnight
  ])("reads %s as %s in Amsterdam, the time zone of the forecast", (iso, time) => {
    expect(RainGraph.nowPosition(points([0, 0], time), new Date(iso))).toBe(0);
  });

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

  it("is at the right edge for a forecast of a single point, at its time only", () => {
    // Chosen behaviour: the old page divided by zero here (NaN %, ignored by the browser).
    const single = points([0]);
    expect(RainGraph.nowPosition(single, new Date("2026-10-02T08:00:00Z"))).toBe(100);
    expect(RainGraph.nowPosition(single, new Date("2026-10-02T08:01:00Z"))).toBeNull();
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

  it("counts a forecast that starts at midnight from 0 minutes", () => {
    const hourly = Array.from({ length: 14 }, (_, i) => ({
      time: `${String(i).padStart(2, "0")}:00`,
      mmPerHour: 0,
    }));
    // 12:30 is more than 12 hours after the first point and still inside the forecast.
    expect(RainGraph.nowPosition(hourly, new Date("2026-10-02T10:30:00Z"))).toBeCloseTo(
      (12.5 / 13) * 100,
      10,
    );
  });

  it("keeps equal times equal instead of reading the second as the next day", () => {
    const repeated = [
      { time: "10:00", mmPerHour: 0 },
      { time: "10:00", mmPerHour: 0 },
      { time: "10:05", mmPerHour: 0 },
    ];
    expect(RainGraph.nowPosition(repeated, new Date("2026-10-02T08:02:00Z"))).toBeCloseTo(70, 10);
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

describe("nowLineDelay", () => {
  it.each([
    [0, 60000],
    [1, 59999],
    [59999, 1],
    [Date.UTC(2026, 9, 2, 8, 12, 30), 30000],
  ])("at %d waits %d ms for the next minute", (now, delay) => {
    expect(RainGraph.nowLineDelay(now)).toBe(delay);
  });
});

describe("tooltipAt", () => {
  const data = points([0, 9, 4.5, 0]);

  it("picks the bar under the tap and points at the middle of its top", () => {
    const tip = RainGraph.tooltipAt(data, 0.3, BARS, "en");
    expect(tip.label).toEqual({
      key: "widgets.rain-graph.tooltip",
      tokens: { time: "10:05", value: "9" },
    });
    expect(tip.x).toBe(37.5);
    // The scale tops out 10 % above the 9 mm/h peak.
    expect(tip.y).toBeCloseTo(100 - scaled(9, 9.9), 10);
  });

  it("shows the rain with at most one decimal in the language's format", () => {
    const wet = points([0, 1.25, 12345.67]);
    const value = (ratio, language) =>
      RainGraph.tooltipAt(wet, ratio, BARS, language).label.tokens.value;
    expect(value(0.5, "nl")).toBe("1,3");
    expect(value(1, "en")).toBe("12,345.7");
  });

  it("picks the last bar at the right edge", () => {
    const time = (ratio) => RainGraph.tooltipAt(data, ratio, BARS, "en").label.tokens.time;
    expect(time(1)).toBe("10:15");
    expect(time(0.99)).toBe("10:15");
    expect(time(0.74)).toBe("10:10");
  });

  it("picks the nearest point of a line", () => {
    const tip = RainGraph.tooltipAt(data, 0.5, SMOOTH, "en");
    expect(tip.label.tokens.time).toBe("10:10");
    expect(tip.x).toBeCloseTo(200 / 3, 10);
    expect(tip.y).toBeCloseTo(100 - scaled(4.5, 9.9), 10);
    expect(RainGraph.tooltipAt(data, 0.49, LINE, "en").label.tokens.time).toBe("10:05");
  });

  it("clamps a tap outside the chart to its edges", () => {
    expect(RainGraph.tooltipAt(data, -0.5, BARS, "en").label.tokens.time).toBe("10:00");
    expect(RainGraph.tooltipAt(data, 1.5, LINE, "en").label.tokens.time).toBe("10:15");
  });

  it("puts a dry point on the bottom of the scale", () => {
    expect(RainGraph.tooltipAt(data, 0, LINE, "en")).toMatchObject({ x: 0, y: 100 });
  });
});

describe("tooltipLeft", () => {
  it.each([
    [50, 300, 100, 150],
    [0, 300, 100, 50],
    [10, 300, 100, 50],
    [100, 300, 100, 250],
    [95, 300, 60, 270],
  ])(
    "centres a tooltip over %d %% of %d px, %d px wide, inside the chart: %d px",
    (x, width, tip, left) => {
      expect(RainGraph.tooltipLeft(x, width, tip)).toBe(left);
    },
  );
});

describe("status", () => {
  const data = { points: points([0]), updatedAt: "2026-10-02T08:09:00Z" };

  it.each([
    [false, "common.updated"],
    [true, "common.offline"],
  ])("failed %j: %s with the time of the forecast", (failed, key) => {
    expect(RainGraph.status(data, failed, "en")).toEqual({ key, tokens: { time: "10:09" } });
  });

  it("is empty before the first answer", () => {
    expect(RainGraph.status(null, true, "en")).toBeNull();
  });
});

describe("failure", () => {
  it.each([
    ["OUT_OF_RANGE", null, { kind: "error", key: "widgets.rain-graph.outOfRange" }],
    ["LOCATION_REQUIRED", null, { kind: "error", key: "common.locationRequired" }],
    ["INVALID_LOCATION", null, { kind: "error", key: "common.invalidLocation" }],
    ["UNKNOWN", null, { kind: "error", key: "common.error" }],
    ["OUT_OF_RANGE", { points: [] }, { kind: "stale" }],
  ])("shows %s with data %j as %j", (code, data, view) => {
    expect(RainGraph.failure(new Error(code), data)).toEqual(view);
  });
});
