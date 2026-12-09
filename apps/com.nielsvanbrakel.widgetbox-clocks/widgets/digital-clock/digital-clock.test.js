import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const DigitalClock = require("./public/digital-clock.js");

const LABELS = { am: "AM", pm: "PM" };
const reading = (hours, minutes, seconds, period = "am") => ({ hours, minutes, seconds, period });
const config = (hour12, showSeconds) => ({ ...DigitalClock.readConfig({}), hour12, showSeconds });

describe("labels", () => {
  it("takes each label from the translator, with its default as the fallback", () => {
    const untranslated = (_key, fallback) => fallback;
    expect(DigitalClock.labels(untranslated)).toEqual({ am: "AM", pm: "PM" });
    expect(DigitalClock.labels((key) => `x.${key}`)).toEqual({ am: "x.am", pm: "x.pm" });
  });
});

describe("readConfig", () => {
  it("uses a 24-hour clock without seconds, with the short weekday date, medium, normal, theme colour and centred by default", () => {
    expect(DigitalClock.readConfig({})).toEqual({
      hour12: false,
      showSeconds: false,
      showDate: false,
      dateFormat: "weekday-short",
      size: "medium",
      fontWeight: "normal",
      color: "default",
      align: "center",
      tickMs: 60000,
    });
  });

  it("follows the settings", () => {
    expect(
      DigitalClock.readConfig({
        clockFormat: "12",
        showSeconds: true,
        showDate: true,
        dateFormat: "dmy",
        size: "xlarge",
        fontWeight: "bold",
        color: "green",
        horizontalAlignment: "right",
      }),
    ).toEqual({
      hour12: true,
      showSeconds: true,
      showDate: true,
      dateFormat: "dmy",
      size: "xlarge",
      fontWeight: "bold",
      color: "green",
      align: "right",
      tickMs: 1000,
    });
  });
});

describe("timeText", () => {
  it("pads every part on a 24-hour clock", () => {
    expect(DigitalClock.timeText(reading(7, 5, 3), config(false, true), LABELS)).toEqual({
      hoursMinutes: "07:05",
      seconds: ":03",
      period: "",
    });
  });

  it("does not pad the hour on a 12-hour clock and adds the period", () => {
    expect(DigitalClock.timeText(reading(9, 30, 0, "pm"), config(true, false), LABELS)).toEqual({
      hoursMinutes: "9:30",
      seconds: "",
      period: "PM",
    });
    expect(DigitalClock.timeText(reading(12, 0, 0), config(true, false), LABELS).hoursMinutes).toBe(
      "12:00",
    );
  });
});

describe("formatDate", () => {
  // Friday 2 October 2026, 23:30 in Amsterdam (the test time zone).
  const date = new Date(2026, 9, 2, 23, 30);

  it.each([
    ["dmy", "en", "02/10/2026"],
    ["mdy", "en", "10/02/2026"],
    ["ymd", "en", "2026-10-02"],
    ["long", "en", "October 2, 2026"],
    ["short", "en", "Oct 2, 2026"],
    ["weekday-long", "en", "Friday, October 2"],
    ["weekday-short", "en", "Fri, Oct 2"],
    ["weekday-only", "en", "Friday"],
    ["day-month", "en", "October 2"],
    ["long", "nl", "2 oktober 2026"],
    ["weekday-long", "nl", "Vrijdag 2 oktober"],
    ["weekday-only", "nl", "Vrijdag"],
  ])("writes %s in %s as %s", (format, locale, text) => {
    expect(DigitalClock.formatDate(date, format, locale)).toBe(text);
  });

  it("uses the short weekday format when none or an unknown one is set", () => {
    expect(DigitalClock.formatDate(date, undefined, "en")).toBe("Fri, Oct 2");
    expect(DigitalClock.formatDate(date, "bogus", "en")).toBe("Fri, Oct 2");
  });
});

describe("dateKey", () => {
  it("changes at midnight and with the format, not during the day", () => {
    const key = (date, format = "long") => DigitalClock.dateKey(date, format);
    expect(key(new Date(2026, 9, 2, 0, 0))).toBe(key(new Date(2026, 9, 2, 23, 59)));
    expect(key(new Date(2026, 9, 3, 0, 0))).not.toBe(key(new Date(2026, 9, 2, 23, 59)));
    expect(key(new Date(2026, 9, 2), "dmy")).not.toBe(key(new Date(2026, 9, 2), "ymd"));
  });

  it("is the same date all day when summer time ends", () => {
    // 25 October 2026 has 25 hours in Amsterdam.
    const key = (iso) => DigitalClock.dateKey(new Date(iso), "long");
    expect(key("2026-10-24T22:00:00Z")).toBe(key("2026-10-25T22:59:59Z"));
    expect(key("2026-10-25T23:00:00Z")).not.toBe(key("2026-10-25T22:59:59Z"));
  });
});

describe("appClasses", () => {
  it("uses medium, normal weight, the theme colour and centred by default", () => {
    expect(DigitalClock.appClasses(DigitalClock.readConfig({}))).toEqual([
      "size-medium",
      "weight-normal",
      "color-default",
      "align-center",
    ]);
  });

  it("follows the settings", () => {
    const settings = {
      size: "xlarge",
      fontWeight: "bold",
      color: "green",
      horizontalAlignment: "right",
    };
    expect(DigitalClock.appClasses(DigitalClock.readConfig(settings))).toEqual([
      "size-xlarge",
      "weight-bold",
      "color-green",
      "align-right",
    ]);
  });
});

describe("fitScale", () => {
  it("shrinks the time to the available width and never grows it", () => {
    expect(DigitalClock.fitScale(400, 300)).toBe(0.75);
    expect(DigitalClock.fitScale(300, 300)).toBe(1);
    expect(DigitalClock.fitScale(100, 300)).toBe(1);
  });
});
