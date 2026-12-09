import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const DailyForecast = createRequire(import.meta.url)("./public/daily-forecast.js");

const day = (date, min, max) => ({ date, min, max, rainChance: 0, iconUrl: null });
const LABELS = { today: "Today", tomorrow: "Tomorrow" };
const ICON = "https://cdn.buienradar.nl/resources/images/icons/weather/96x96/J.png";
const FRIDAY = new Date("2026-10-02T10:00:00Z"); // Friday 2 October in Amsterdam

/** The rows the widget shows for `days`, seen at `now`, at most `count` of them. */
const rows = (days, { now = FRIDAY, language = "en", labels = LABELS, count = "7" } = {}) =>
  DailyForecast.view({ days }, now, DailyForecast.readConfig({ days: count }), language, labels);
const PLACEHOLDER = {
  long: "—",
  short: "—",
  iconUrl: null,
  rain: "",
  rainTitle: null,
  min: "—",
  max: "—",
  fill: null,
};

describe("readConfig", () => {
  it.each([
    ["3", 3],
    [5, 5],
    ["7", 7],
    ["4", 5],
    ["", 5],
    [undefined, 5],
    ["abc", 5],
  ])("shows %j days as %d", (setting, count) => {
    expect(DailyForecast.readConfig({ days: setting }).days).toBe(count);
  });

  it.each([
    [{}, "latitude=&longitude=&days=5"],
    [{ latitude: "52,1", longitude: 5.1, days: "3" }, "latitude=52%2C1&longitude=5.1&days=3"],
  ])("asks the API for the forecast of %j", (settings, query) => {
    expect(DailyForecast.readConfig(settings).query).toBe(query);
  });
});

describe("skeleton", () => {
  it("has a placeholder row for every day the setting asks for", () => {
    expect(DailyForecast.skeleton(DailyForecast.readConfig({ days: "3" }))).toEqual([
      PLACEHOLDER,
      PLACEHOLDER,
      PLACEHOLDER,
    ]);
  });
});

describe("view: which days", () => {
  it.each([
    ["2026-10-02T07:00:00Z", "2026-10-02"],
    ["2026-10-02T21:59:59Z", "2026-10-02"], // 23:59:59 in summer time
    ["2026-10-02T22:00:00Z", "2026-10-03"], // midnight in Amsterdam, still the 2nd in UTC
    ["2026-12-31T22:59:59Z", "2026-12-31"], // winter time, UTC+1
    ["2026-12-31T23:00:00Z", "2027-01-01"],
    ["2026-03-29T00:30:00Z", "2026-03-29"], // the night the clocks go forward
    ["2026-10-25T01:30:00Z", "2026-10-25"], // the repeated hour
  ])("at %s, today in Amsterdam is %s", (iso, today) => {
    const days = ["2026-03-28", "2026-03-29", "2026-10-02", "2026-10-03", "2026-10-25"];
    const dates = ["2026-12-31", "2027-01-01"];
    const all = [...days, ...dates].map((date) => day(date, 1, 2));
    const shown = rows(all, { now: new Date(iso) });
    expect(shown[0].long).toBe("Today");
    expect(shown).toHaveLength(all.filter((d) => d.date >= today).length);
  });

  const days = [
    day("2026-10-01", 1, 2),
    day("2026-10-02", 1, 2),
    day("2026-10-03", 1, 2),
    day("2026-10-04", 1, 2),
  ];

  it("starts at today and keeps the requested number of days", () => {
    expect(rows(days, { count: "3" }).map((row) => row.long)).toEqual([
      "Today",
      "Tomorrow",
      "Sunday",
    ]);
    expect(rows([...days, day("2026-10-05", 1, 2)], { count: "3" })).toHaveLength(3);
  });

  it("keeps fewer days when the forecast is shorter", () => {
    expect(rows(days, { now: new Date("2026-10-03T10:00:00Z"), count: "5" })).toHaveLength(2);
  });

  it("drops days without a date and reads a missing list as empty", () => {
    expect(rows([{ date: null }, day("2026-10-02")])).toHaveLength(1);
    // Remote data: a date that is not text is dropped, even one that reads like a date.
    expect(rows([{ date: ["2026-10-03"] }, { date: { y: 2026 } }, day("2026-10-02")])).toHaveLength(
      1,
    );
    expect(DailyForecast.view(null, FRIDAY, DailyForecast.readConfig({}), "en", LABELS)).toEqual(
      [],
    );
  });
});

describe("view: day names", () => {
  it.each([
    ["2026-10-02", ["Today", "Today"]],
    ["2026-10-03", ["Tomorrow", "Sat"]],
    ["2026-10-04", ["Sunday", "Sun"]],
    ["2026-10-08", ["Thursday", "Thu"]],
  ])("names %s from Friday 2 October as %j", (date, [long, short]) => {
    expect(rows([day(date, 1, 2)])[0]).toMatchObject({ long, short });
  });

  it("capitalises Dutch weekdays and drops the dot of short names", () => {
    const labels = { today: "Vandaag", tomorrow: "Morgen" };
    const shown = rows([day("2026-10-03"), day("2026-10-04")], { language: "nl", labels });
    expect(shown.map(({ long, short }) => [long, short])).toEqual([
      ["Morgen", "Za"],
      ["Zondag", "Zo"],
    ]);
  });

  it("drops the dot of abbreviated weekdays", () => {
    // Some locales abbreviate with a dot ("sam."), as older browsers do for Dutch ("za.").
    expect(rows([day("2026-10-04")], { language: "fr" })[0]).toMatchObject({
      long: "Dimanche",
      short: "Dim",
    });
  });

  it("counts calendar days across a change of summer time", () => {
    // 25 October has 25 hours; the 26th is still the day after tomorrow, not tomorrow.
    const october = rows([day("2026-10-25"), day("2026-10-26")], {
      now: new Date("2026-10-24T10:00:00Z"),
    });
    expect(october.map((row) => row.long)).toEqual(["Tomorrow", "Monday"]);
    const march = rows([day("2026-03-30")], { now: new Date("2026-03-29T10:00:00Z") });
    expect(march[0].long).toBe("Tomorrow");
  });
});

describe("view: temperatures", () => {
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
    expect(rows([day("2026-10-02", value, value)], { language })[0]).toMatchObject({
      min: text,
      max: text,
    });
  });

  it("places each day's range on the scale of the days shown (left and right in %)", () => {
    const shown = rows([day("2026-10-02", 5, 15), day("2026-10-03", 0, 20)]);
    expect(shown.map((row) => row.fill)).toEqual([
      { left: 25, right: 25 },
      { left: 0, right: 0 },
    ]);
  });

  it("takes the lowest minimum and highest maximum, skipping missing temperatures", () => {
    const shown = rows([
      day("2026-10-02", 5, 15),
      day("2026-10-03", 3, null),
      day("2026-10-04", null, 23),
    ]);
    expect(shown.map((row) => row.fill)).toEqual([{ left: 10, right: 40 }, null, null]);
  });

  it("uses at least a 1 degree scale", () => {
    expect(rows([day("2026-10-02", 7, 7)])[0].fill).toEqual({ left: 0, right: 0 });
    // Half a degree between the coldest and warmest day still spans 1 degree.
    const shown = rows([day("2026-10-02", 7.25, 7.5), day("2026-10-03", 7, 7)]);
    expect(shown[0].fill).toEqual({ left: 25, right: 0 });
  });

  it("has no range without temperatures", () => {
    expect(rows([day("2026-10-02", null, null)])[0].fill).toBeNull();
  });
});

describe("view: rain and icon", () => {
  it.each([
    [40, "40%", "widgets.daily-forecast.rainChance"],
    [12.6, "13%", "widgets.daily-forecast.rainChance"],
    [0, "", null],
    [null, "", null],
    [undefined, "", null],
  ])("shows a chance of rain of %j as %j", (rainChance, rain, rainTitle) => {
    expect(rows([{ ...day("2026-10-02", 1, 2), rainChance }])[0]).toMatchObject({
      rain,
      rainTitle,
    });
  });

  it.each([
    [ICON, ICON],
    ["https://cdn.buienradar.nl.evil.example/J.png", null],
    ["http://cdn.buienradar.nl/J.png", null],
    ["javascript:alert(1)", null],
    [null, null],
    [undefined, null],
  ])("takes %j as the icon: %j", (iconUrl, shown) => {
    expect(rows([{ ...day("2026-10-02", 1, 2), iconUrl }])[0].iconUrl).toBe(shown);
  });
});

describe("status", () => {
  const updatedAt = "2026-10-02T08:09:00Z";

  it.each([
    [{ updatedAt, place: "Utrecht" }, false, { text: "Utrecht · 10:09" }],
    [{ updatedAt, place: "" }, false, { text: "10:09" }],
    [{ updatedAt, place: "Utrecht" }, true, { key: "common.offline", tokens: { time: "10:09" } }],
  ])("shows %j, failed %j, as %j", (data, failed, status) => {
    expect(DailyForecast.status(data, failed, "en")).toEqual(status);
  });

  it("is empty before the first answer", () => {
    expect(DailyForecast.status(null, true, "en")).toBeNull();
  });
});

describe("failure", () => {
  it.each([
    ["LOCATION_REQUIRED", null, { kind: "error", key: "common.locationRequired" }],
    ["INVALID_LOCATION", null, { kind: "error", key: "common.invalidLocation" }],
    ["UNKNOWN", null, { kind: "error", key: "common.error" }],
    ["LOCATION_REQUIRED", { days: [] }, { kind: "stale" }],
  ])("shows %s with data %j as %j", (code, data, view) => {
    expect(DailyForecast.failure(new Error(code), data)).toEqual(view);
  });
});
