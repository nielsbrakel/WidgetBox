import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const Station = createRequire(import.meta.url)("./public/station.js");

const EN_COMPASS = "N,NE,E,SE,S,SW,W,NW".split(",");
const ICON = "https://cdn.buienradar.nl/resources/images/icons/weather/96x96/CC.png";
const DE_BILT = {
  name: "De Bilt",
  observedAt: "2026-10-02T23:10:00",
  temperature: 9.4,
  feelTemperature: 8.2,
  humidity: 93,
  windBft: 3,
  windDirectionDegrees: 225,
  rainLastHour: 0.2,
  iconUrl: ICON,
  distanceKm: 4,
};

describe("layoutClass", () => {
  it.each([
    [{}, "widget align-left style-default"],
    [{ horizontalAlignment: "center" }, "widget align-center style-default"],
    [{ horizontalAlignment: "right", style: "compact" }, "widget align-right style-compact"],
    [{ horizontalAlignment: "middle", style: "huge" }, "widget align-left style-default"],
  ])("lays out %j as %s", (settings, className) => {
    expect(Station.layoutClass(settings)).toBe(className);
  });
});

describe("isDataSetting", () => {
  it.each([
    ["latitude", true],
    ["longitude", true],
    ["stationId", true],
    ["horizontalAlignment", false],
    ["style", false],
  ])("refetches for %s: %s", (key, refetch) => {
    expect(Station.isDataSetting(key)).toBe(refetch);
  });
});

describe("compass", () => {
  it.each([
    [0, "N"],
    [22.4, "N"],
    [22.5, "NE"],
    [90, "E"],
    [180, "S"],
    [225, "SW"],
    [315, "NW"],
    [337.4, "NW"],
    [337.5, "N"],
    [360, "N"],
    [405, "NE"],
    [-45, "NW"],
    [-90, "W"],
  ])("names %d degrees %s", (degrees, point) => {
    expect(Station.compass(degrees, EN_COMPASS)).toBe(point);
  });

  it("is empty for an unknown direction or a short list of points", () => {
    expect(Station.compass(null, EN_COMPASS)).toBe("");
    expect(Station.compass(undefined, EN_COMPASS)).toBe("");
    expect(Station.compass(90, ["N"])).toBe("");
  });
});

describe("readings", () => {
  it("formats every measurement", () => {
    expect(Station.readings(DE_BILT, "en", EN_COMPASS)).toEqual({
      name: "De Bilt · 4 km",
      temperature: "9.4°",
      feels: "8",
      wind: "3 Bft SW",
      rain: "0.2 mm",
      humidity: "93%",
      iconUrl: ICON,
    });
  });

  it("uses the language's number format", () => {
    const station = { ...DE_BILT, distanceKm: 1234.4, temperature: -0.5, rainLastHour: 12 };
    expect(Station.readings(station, "nl", EN_COMPASS)).toMatchObject({
      name: "De Bilt · 1.234 km",
      temperature: "-0,5°",
      rain: "12,0 mm",
    });
  });

  it("shows dashes for missing measurements", () => {
    expect(Station.readings({ name: "X" }, "en", EN_COMPASS)).toEqual({
      name: "X",
      temperature: "—",
      feels: null,
      wind: "—",
      rain: "—",
      humidity: "—",
      iconUrl: null,
    });
  });

  it("leaves out a zero distance (a station chosen by id) and an unknown wind direction", () => {
    const station = { ...DE_BILT, distanceKm: 0, windDirectionDegrees: null };
    expect(Station.readings(station, "en", EN_COMPASS)).toMatchObject({
      name: "De Bilt",
      wind: "3 Bft",
    });
  });

  it("only takes icons from the Buienradar CDN", () => {
    for (const iconUrl of ["https://evil.example/x.png", "javascript:alert(1)", 42]) {
      expect(Station.readings({ ...DE_BILT, iconUrl }, "en", EN_COMPASS).iconUrl).toBeNull();
    }
  });
});

describe("statusTime", () => {
  it.each([
    ["2026-10-02T23:10:00", "23:10"],
    ["2026-10-02T07:05:59", "07:05"],
    [null, ""],
    [undefined, ""],
    [1234, ""],
  ])("reads the measurement time of %j as %j", (observedAt, time) => {
    expect(Station.statusTime(observedAt)).toBe(time);
  });
});
