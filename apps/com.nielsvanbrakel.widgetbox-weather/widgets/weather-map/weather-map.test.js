import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const WeatherMap = createRequire(import.meta.url)("./public/weather-map.js");

const UTRECHT = { lat: 52.09, lon: 5.12 };

describe("REQ-PLAT-008 readConfig", () => {
  it.each([
    ["1:1", "100%"],
    ["4:3", "75%"],
    ["16:9", "56.25%"],
    ["21:9", "42.86%"],
    ["3:1", "33.33%"],
    ["2:1", "56.25%"],
    [undefined, "56.25%"],
    ["constructor", "56.25%"],
  ])("gives the aspect ratio %j a height of %s", (aspectRatio, height) => {
    expect(WeatherMap.readConfig({ aspectRatio }).height).toBe(height);
  });

  it.each([
    ["latitude", "52.1", 52.1],
    ["latitude", "52,1", 52.1],
    ["longitude", " 5 ", 5],
    ["longitude", -74, -74],
    ["latitude", "90", 90],
    ["longitude", "-180", -180],
    ["latitude", "90.01", null],
    ["longitude", "-180.5", null],
    ["latitude", "abc", null],
    ["latitude", "1e999", null],
    ["latitude", "", null],
    ["latitude", "  ", null],
    ["latitude", null, null],
    ["latitude", undefined, null],
  ])("reads the %s %j as %j (null: the pair is invalid)", (setting, value, number) => {
    const other = setting === "latitude" ? "longitude" : "latitude";
    const { location } = WeatherMap.readConfig({ [setting]: value, [other]: "1" });
    expect(location).toEqual(
      number === null ? "invalid" : { [setting.slice(0, 3)]: number, [other.slice(0, 3)]: 1 },
    );
  });

  it("reads a pair", () => {
    expect(WeatherMap.readConfig({ latitude: "52,09", longitude: "5.12" }).location).toEqual(
      UTRECHT,
    );
    expect(WeatherMap.readConfig({ latitude: 52.09, longitude: 5.12 }).location).toEqual(UTRECHT);
  });

  it("has no location, and uses the Homey's, only when both are empty", () => {
    for (const [latitude, longitude] of [
      ["", " "],
      [undefined, null],
    ]) {
      expect(WeatherMap.readConfig({ latitude, longitude })).toMatchObject({
        location: null,
        usesHomeyLocation: true,
      });
    }
    expect(WeatherMap.readConfig({ latitude: "52", longitude: "" })).toMatchObject({
      location: "invalid",
      usesHomeyLocation: false,
    });
  });

  it("is invalid when one is missing or out of range", () => {
    const location = (latitude, longitude) =>
      WeatherMap.readConfig({ latitude, longitude }).location;
    expect(location("52", "")).toBe("invalid");
    expect(location("", "5")).toBe("invalid");
    expect(location("91", "5")).toBe("invalid");
    expect(location("52", "181")).toBe("invalid");
  });
});

describe("homeyLocation", () => {
  it("reads the location the app reports", () => {
    expect(WeatherMap.homeyLocation({ latitude: 52.09, longitude: "5,12" })).toEqual(UTRECHT);
  });

  it("is null when the Homey has none or reports an invalid one", () => {
    expect(WeatherMap.homeyLocation(null)).toBeNull();
    expect(WeatherMap.homeyLocation({ latitude: 91, longitude: 5 })).toBeNull();
    expect(WeatherMap.homeyLocation({})).toBeNull();
  });
});

describe("settingEffect", () => {
  it.each([
    ["aspectRatio", "layout"],
    ["zoom", "redraw"],
    ["latitude", "redraw"],
    ["constructor", "redraw"],
  ])("%s: %s", (key, effect) => {
    expect(WeatherMap.settingEffect(key)).toBe(effect);
  });
});

describe("view", () => {
  const show = (settings, homey = null) => WeatherMap.view(WeatherMap.readConfig(settings), homey);

  it("asks for a location without one in the settings or on the Homey", () => {
    expect(show({})).toEqual({ notice: "common.locationRequired" });
  });

  it("says an invalid location in the settings is invalid, even when the Homey has one", () => {
    expect(show({ latitude: "x", longitude: "5" }, UTRECHT)).toEqual({
      notice: "common.invalidLocation",
    });
  });

  it("prefers the location in the settings over the Homey's", () => {
    const { url } = show({ latitude: "51", longitude: "4" }, UTRECHT);
    expect(new URL(url).searchParams.get("lat")).toBe("51");
  });

  it("uses the Homey's location without one in the settings", () => {
    const { url } = show({}, UTRECHT);
    expect(new URL(url).searchParams.get("lat")).toBe("52.09");
  });
});

describe("view: the map's URL", () => {
  const params = (settings, homey = UTRECHT) =>
    Object.fromEntries(
      new URL(WeatherMap.view(WeatherMap.readConfig(settings), homey).url).searchParams,
    );

  it("loads Windy's embed with defaults for every option", () => {
    expect(WeatherMap.view(WeatherMap.readConfig({}), UTRECHT).url).toMatch(
      /^https:\/\/embed\.windy\.com\/embed\.html\?/,
    );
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

  it.each([
    [7, "7"],
    ["8", "8"],
    [6.6, "7"],
    [1, "3"],
    [30, "11"],
    [3, "3"],
    [11, "11"],
    ["abc", "5"],
    [undefined, "5"],
    [Number.POSITIVE_INFINITY, "5"],
  ])("reads the zoom %j as %s", (zoom, level) => {
    expect(params({ zoom }).zoom).toBe(level);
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
