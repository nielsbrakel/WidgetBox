import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const WeatherMap = createRequire(import.meta.url)("./public/weather-map.js");

const UTRECHT = { lat: 52.09, lon: 5.12 };

describe("height", () => {
  it.each([
    ["1:1", "100%"],
    ["4:3", "75%"],
    ["16:9", "56.25%"],
    ["21:9", "42.86%"],
    ["3:1", "33.33%"],
    ["2:1", "56.25%"],
    [undefined, "56.25%"],
    ["constructor", "56.25%"],
  ])("gives the aspect ratio %j a height of %s", (ratio, height) => {
    expect(WeatherMap.height(ratio)).toBe(height);
  });
});

describe("parseCoordinate", () => {
  it.each([
    ["52.1", 90, 52.1],
    ["52,1", 90, 52.1],
    [" 5 ", 180, 5],
    [-74, 180, -74],
    ["90", 90, 90],
    ["-180", 180, -180],
    ["90.01", 90, null],
    ["-180.5", 180, null],
    ["abc", 90, null],
    ["1e999", 90, null],
    ["", 90, null],
    ["  ", 90, null],
    [null, 90, null],
    [undefined, 90, null],
  ])("reads %j (limit %d) as %j", (value, limit, number) => {
    expect(WeatherMap.parseCoordinate(value, limit)).toBe(number);
  });
});

describe("readLocation", () => {
  it("reads a pair", () => {
    expect(WeatherMap.readLocation("52,09", "5.12")).toEqual(UTRECHT);
    expect(WeatherMap.readLocation(52.09, 5.12)).toEqual(UTRECHT);
  });

  it("is null when both are empty", () => {
    expect(WeatherMap.readLocation("", " ")).toBeNull();
    expect(WeatherMap.readLocation(undefined, null)).toBeNull();
  });

  it("is invalid when one is missing or out of range", () => {
    expect(WeatherMap.readLocation("52", "")).toBe("invalid");
    expect(WeatherMap.readLocation("", "5")).toBe("invalid");
    expect(WeatherMap.readLocation("91", "5")).toBe("invalid");
    expect(WeatherMap.readLocation("52", "181")).toBe("invalid");
  });
});

describe("zoomLevel", () => {
  it.each([
    [7, 7],
    ["8", 8],
    [6.6, 7],
    [1, 3],
    [30, 11],
    [3, 3],
    [11, 11],
    ["abc", 5],
    [undefined, 5],
    [Number.POSITIVE_INFINITY, 5],
  ])("reads the zoom %j as %d", (value, zoom) => {
    expect(WeatherMap.zoomLevel(value)).toBe(zoom);
  });
});

describe("embedUrl", () => {
  const params = (settings, location = UTRECHT) =>
    Object.fromEntries(new URL(WeatherMap.embedUrl(settings, location)).searchParams);

  it("loads Windy's embed with defaults for every option", () => {
    expect(WeatherMap.embedUrl({}, UTRECHT)).toMatch(/^https:\/\/embed\.windy\.com\/embed\.html\?/);
    expect(params({})).toEqual({
      type: "map",
      location: "coordinates",
      lat: "52.09",
      lon: "5.12",
      detailLat: "52.09",
      detailLon: "5.12",
      detail: "false",
      zoom: "5",
      overlay: "wind",
      product: "ecmwf",
      level: "surface",
      metricRain: "default",
      metricTemp: "default",
      metricWind: "default",
      pressure: "false",
      marker: "true",
      message: "true",
    });
  });

  it("passes the chosen options", () => {
    expect(
      params({
        detailLatitude: "51",
        detailLongitude: "4",
        openDetailsByDefault: true,
        zoom: 9,
        overlay: "rain",
        product: "nam",
        level: "500h",
        metricRain: "mm",
        metricTemp: "°C",
        metricWind: "knots",
        pressure: true,
        marker: false,
        message: false,
      }),
    ).toMatchObject({
      detailLat: "51",
      detailLon: "4",
      detail: "true",
      zoom: "9",
      overlay: "rain",
      product: "nam",
      level: "500h",
      metricRain: "mm",
      metricTemp: "°C",
      metricWind: "kt",
      pressure: "true",
      marker: "false",
      message: "false",
    });
  });

  it.each([
    ["kmh", "km/h"],
    ["mph", "mph"],
    ["ms", "m/s"],
    ["knots", "kt"],
    ["default", "default"],
    ["bogus", "default"],
    ["constructor", "default"],
  ])("reads the wind unit %s as %s", (setting, unit) => {
    expect(params({ metricWind: setting }).metricWind).toBe(unit);
  });

  it("only passes values from the allow-lists", () => {
    const hostile = '"><script>alert(1)</script>';
    expect(
      params({
        overlay: hostile,
        product: hostile,
        level: hostile,
        metricRain: hostile,
        metricTemp: hostile,
        metricWind: "__proto__",
        openDetailsByDefault: "true",
        pressure: "true",
        marker: "false",
        message: 0,
      }),
    ).toMatchObject({
      overlay: "wind",
      product: "ecmwf",
      level: "surface",
      metricRain: "default",
      metricTemp: "default",
      metricWind: "default",
      detail: "false",
      pressure: "false",
      marker: "true",
      message: "true",
    });
  });

  it("puts the detail on the map location when the detail location is invalid", () => {
    expect(params({ detailLatitude: "x", detailLongitude: "4" })).toMatchObject({
      detailLat: "52.09",
      detailLon: "5.12",
    });
  });
});

describe("isIOS", () => {
  it.each([
    [{ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" }, true],
    [{ userAgent: "Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)" }, true],
    [{ userAgent: "Mozilla/5.0 (iPod touch)" }, true],
    [{ userAgent: "Mac", platform: "MacIntel", maxTouchPoints: 5 }, true],
    [{ userAgent: "Mac", platform: "MacIntel", maxTouchPoints: 1 }, false],
    [{ userAgent: "Mac", platform: "MacIntel", maxTouchPoints: 0 }, false],
    [{ userAgent: "Mozilla/5.0 (Linux; Android 14)", platform: "Linux", maxTouchPoints: 5 }, false],
  ])("reads %j as iOS: %s", (navigator, ios) => {
    expect(WeatherMap.isIOS(navigator)).toBe(ios);
  });
});
