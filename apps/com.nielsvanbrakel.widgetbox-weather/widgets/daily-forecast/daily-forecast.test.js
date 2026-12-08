import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const DailyForecast = createRequire(import.meta.url)("./public/daily-forecast.js");

const day = (date, min, max) => ({ date, min, max, rainChance: 0, iconUrl: null });
const LABELS = { today: "Today", tomorrow: "Tomorrow" };

describe("dayCount", () => {
  it.each([
    ["3", 3],
    [5, 5],
    ["7", 7],
    ["4", 5],
    ["", 5],
    [undefined, 5],
    ["abc", 5],
  ])("shows %j days as %d", (setting, count) => {
    expect(DailyForecast.dayCount(setting)).toBe(count);
  });
});

describe("amsterdamDate", () => {
  it.each([
    ["2026-10-02T07:00:00Z", "2026-10-02"],
    ["2026-10-02T21:59:59Z", "2026-10-02"], // 23:59:59 in summer time
    ["2026-10-02T22:00:00Z", "2026-10-03"], // midnight in Amsterdam, still the 2nd in UTC
    ["2026-12-31T22:59:59Z", "2026-12-31"], // winter time, UTC+1
    ["2026-12-31T23:00:00Z", "2027-01-01"],
    ["2026-03-29T00:30:00Z", "2026-03-29"], // the night the clocks go forward
    ["2026-10-25T01:30:00Z", "2026-10-25"], // the repeated hour
  ])("reads %s as %s", (iso, date) => {
    expect(DailyForecast.amsterdamDate(new Date(iso))).toBe(date);
  });
});

describe("visibleDays", () => {
  const days = [
    day("2026-10-01", 1, 2),
    day("2026-10-02", 1, 2),
    day("2026-10-03", 1, 2),
    day("2026-10-04", 1, 2),
  ];

  it("starts at today and keeps the requested number of days", () => {
    const visible = DailyForecast.visibleDays(days, "2026-10-02", 2);
    expect(visible.map((d) => d.date)).toEqual(["2026-10-02", "2026-10-03"]);
  });

  it("keeps fewer days when the forecast is shorter", () => {
    expect(DailyForecast.visibleDays(days, "2026-10-03", 5)).toHaveLength(2);
  });

  it("drops days without a date and reads a missing list as empty", () => {
    expect(DailyForecast.visibleDays([{ date: null }, day("2026-10-02")], "2026-10-02", 5)).toEqual(
      [day("2026-10-02")],
    );
    expect(DailyForecast.visibleDays(undefined, "2026-10-02", 5)).toEqual([]);
  });
});

describe("temperatureBounds", () => {
  it("is the lowest minimum and highest maximum of the days shown", () => {
    expect(
      DailyForecast.temperatureBounds([day("a", 8, 15), day("b", -2, 11), day("c", 4, 19)]),
    ).toEqual({ min: -2, max: 19 });
  });

  it("skips missing temperatures, and is null without any", () => {
    expect(DailyForecast.temperatureBounds([day("a", null, 15), day("b", 3, null)])).toEqual({
      min: 3,
      max: 15,
    });
    expect(DailyForecast.temperatureBounds([day("a", null, null)])).toBeNull();
    expect(DailyForecast.temperatureBounds([])).toBeNull();
  });
});

describe("rangeFill", () => {
  const bounds = { min: 0, max: 20 };

  it("places the day's range on the scale of the days shown (left and right in %)", () => {
    expect(DailyForecast.rangeFill(day("a", 5, 15), bounds)).toEqual({ left: 25, right: 25 });
    expect(DailyForecast.rangeFill(day("a", 0, 20), bounds)).toEqual({ left: 0, right: 0 });
  });

  it("uses at least a 1 degree scale", () => {
    expect(DailyForecast.rangeFill(day("a", 7, 7), { min: 7, max: 7 })).toEqual({
      left: 0,
      right: 0,
    });
    // Half a degree between the coldest and warmest day still spans 1 degree.
    expect(DailyForecast.rangeFill(day("a", 7.25, 7.5), { min: 7, max: 7.5 })).toEqual({
      left: 25,
      right: 0,
    });
  });

  it("is null without both temperatures or without bounds", () => {
    expect(DailyForecast.rangeFill(day("a", null, 15), bounds)).toBeNull();
    expect(DailyForecast.rangeFill(day("a", 5, null), bounds)).toBeNull();
    expect(DailyForecast.rangeFill(day("a", 5, 15), null)).toBeNull();
  });
});

describe("dayNames", () => {
  it.each([
    ["2026-10-02", ["Today", "Today"]],
    ["2026-10-03", ["Tomorrow", "Sat"]],
    ["2026-10-04", ["Sunday", "Sun"]],
    ["2026-10-08", ["Thursday", "Thu"]],
  ])("names %s from Friday 2 October as %j", (date, names) => {
    expect(DailyForecast.dayNames(date, "2026-10-02", "en", LABELS)).toEqual(names);
  });

  it("capitalises Dutch weekdays and drops the dot of short names", () => {
    const labels = { today: "Vandaag", tomorrow: "Morgen" };
    expect(DailyForecast.dayNames("2026-10-04", "2026-10-02", "nl", labels)).toEqual([
      "Zondag",
      "Zo",
    ]);
    expect(DailyForecast.dayNames("2026-10-03", "2026-10-02", "nl", labels)).toEqual([
      "Morgen",
      "Za",
    ]);
  });

  it("drops the dot of abbreviated weekdays", () => {
    // Some locales abbreviate with a dot ("sam."), as older browsers do for Dutch ("za.").
    expect(DailyForecast.dayNames("2026-10-04", "2026-10-02", "fr", LABELS)).toEqual([
      "Dimanche",
      "Dim",
    ]);
  });

  it("counts calendar days across a change of summer time", () => {
    // 25 October has 25 hours; the 26th is still the day after tomorrow, not tomorrow.
    expect(DailyForecast.dayNames("2026-10-26", "2026-10-24", "en", LABELS)).toEqual([
      "Monday",
      "Mon",
    ]);
    expect(DailyForecast.dayNames("2026-10-25", "2026-10-24", "en", LABELS)[0]).toBe("Tomorrow");
    expect(DailyForecast.dayNames("2026-03-30", "2026-03-29", "en", LABELS)[0]).toBe("Tomorrow");
  });

  it("names a day in the past by its weekday", () => {
    expect(DailyForecast.dayNames("2026-10-01", "2026-10-02", "en", LABELS)).toEqual([
      "Thursday",
      "Thu",
    ]);
  });
});

describe("temperature", () => {
  it.each([
    [12.4, "en", "12°"],
    [12.5, "en", "13°"],
    [-3.2, "en", "-3°"],
    [0, "en", "0°"],
    [1234, "nl", "1.234°"],
    [null, "en", "—"],
    [undefined, "en", "—"],
    [Number.NaN, "en", "—"],
  ])("shows %j (%s) as %s", (value, language, text) => {
    expect(DailyForecast.temperature(value, language)).toBe(text);
  });
});

describe("rainChance", () => {
  it.each([
    [40, "40%"],
    [12.6, "13%"],
    [0, null],
    [null, null],
    [undefined, null],
  ])("shows %j as %j", (value, text) => {
    expect(DailyForecast.rainChance(value, "en")).toBe(text);
  });
});

describe("isIconUrl", () => {
  it.each([
    ["https://cdn.buienradar.nl/resources/images/icons/weather/96x96/J.png", true],
    ["https://cdn.buienradar.nl.evil.example/J.png", false],
    ["http://cdn.buienradar.nl/J.png", false],
    ["javascript:alert(1)", false],
    [null, false],
    [undefined, false],
  ])("accepts %j as an icon: %s", (url, ok) => {
    expect(DailyForecast.isIconUrl(url)).toBe(ok);
  });
});
