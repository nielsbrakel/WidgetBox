import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const Station = createRequire(import.meta.url)("./public/station.js");

const EN_COMPASS = "N,NE,E,SE,S,SW,W,NW";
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

describe("readConfig", () => {
  it.each([
    [{}, "widget align-left style-default"],
    [{ horizontalAlignment: "center" }, "widget align-center style-default"],
    [{ horizontalAlignment: "right", style: "compact" }, "widget align-right style-compact"],
    [{ horizontalAlignment: "middle", style: "huge" }, "widget align-left style-default"],
  ])("lays out %j as %s", (settings, className) => {
    expect(Station.readConfig(settings).layoutClass).toBe(className);
  });

  it.each([
    [{}, "latitude=&longitude=&stationId="],
    [{ latitude: "52,1", longitude: 5.1 }, "latitude=52%2C1&longitude=5.1&stationId="],
    [{ stationId: " 6260 " }, "latitude=&longitude=&stationId=6260"],
    [{ stationId: 6260 }, "latitude=&longitude=&stationId=6260"],
    [{ stationId: null }, "latitude=&longitude=&stationId="],
    [{ stationId: { id: 1 } }, "latitude=&longitude=&stationId="],
    [{ stationId: ["6260"] }, "latitude=&longitude=&stationId="],
  ])("asks the API for the station of %j", (settings, query) => {
    expect(Station.readConfig(settings).query).toBe(query);
  });
});

describe("settingEffect", () => {
  it.each([
    ["latitude", "refetch"],
    ["longitude", "refetch"],
    ["stationId", "refetch"],
    ["horizontalAlignment", "layout"],
    ["style", "layout"],
  ])("%s: %s", (key, effect) => {
    expect(Station.settingEffect(key)).toBe(effect);
  });
});

describe("the wind's compass point", () => {
  const wind = (windDirectionDegrees, compass = EN_COMPASS) =>
    Station.readings({ name: "X", windBft: 3, windDirectionDegrees }, "en", compass).wind;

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
    expect(wind(degrees)).toBe(`3 Bft ${point}`);
  });

  it("is left out for an unknown direction or a short list of points", () => {
    expect(wind(null)).toBe("3 Bft");
    expect(wind(undefined)).toBe("3 Bft");
    expect(wind(90, "N")).toBe("3 Bft");
  });

  it("reads the translated points", () => {
    expect(wind(90, "N,NO,O,ZO,Z,ZW,W,NW")).toBe("3 Bft O");
  });
});

describe("readings", () => {
  it("formats every measurement", () => {
    expect(Station.readings(DE_BILT, "en", EN_COMPASS)).toEqual({
      name: "De Bilt · 4 km",
      temperature: "9.4°",
      feels: { key: "widgets.station.feelsLike", tokens: { value: "8" } },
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

describe("status", () => {
  it.each([
    ["2026-10-02T23:10:00", false, { text: "23:10" }],
    ["2026-10-02T07:05:59", false, { text: "07:05" }],
    ["2026-10-02T23:10:00", true, { key: "widgets.station.offline", tokens: { time: "23:10" } }],
  ])("shows the measurement time of %j, failed %j", (observedAt, failed, text) => {
    expect(Station.status({ ...DE_BILT, observedAt }, failed)).toEqual({
      text,
      title: { key: "widgets.station.observedAt", tokens: { time: text.text ?? "23:10" } },
    });
  });

  it.each([null, undefined, 1234, "", "2026-10-02"])(
    "is empty for a measurement time of %j",
    (observedAt) => {
      for (const failed of [false, true]) {
        expect(Station.status({ ...DE_BILT, observedAt }, failed)).toEqual({
          text: { text: "" },
          title: null,
        });
      }
    },
  );

  it("is empty without a station", () => {
    expect(Station.status(undefined, true)).toEqual({ text: { text: "" }, title: null });
  });
});

describe("failure", () => {
  it.each([
    ["INVALID_STATION", null, { kind: "error", key: "widgets.station.invalidStation" }],
    ["LOCATION_REQUIRED", null, { kind: "error", key: "common.locationRequired" }],
    ["INVALID_LOCATION", null, { kind: "error", key: "common.invalidLocation" }],
    ["UNKNOWN", null, { kind: "error", key: "common.error" }],
    ["INVALID_STATION", { station: DE_BILT }, { kind: "stale" }],
  ])("shows %s with data %j as %j", (code, data, view) => {
    expect(Station.failure(new Error(code), data)).toEqual(view);
  });
});
