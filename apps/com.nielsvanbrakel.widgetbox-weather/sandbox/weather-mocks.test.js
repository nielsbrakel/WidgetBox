import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleWeatherApi } from "./weather-mocks.js";

const mock = (id) => ({ id, type: "mock" });
const real = { id: "real", type: "real" };
const ICONS = "https://cdn.buienradar.nl/resources/images/icons/weather/96x96/";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-10-02T21:58:00Z") }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("REQ-SBX-004 weather mocks", () => {
  it("gives the Homey a location, except in the no-location scenario", async () => {
    expect(await handleWeatherApi("weather-map", mock("default"), "/location")).toEqual({
      latitude: 52.09,
      longitude: 5.12,
    });
    expect(await handleWeatherApi("weather-map", mock("no-location"), "/location")).toBeNull();
    expect(await handleWeatherApi("weather-map", mock("default"), "/other")).toBeNull();
    expect(await handleWeatherApi("weather-map", mock("default"), "/other/location")).toBeNull();
  });

  it.each([
    ["no-location", "LOCATION_REQUIRED"],
    ["out-of-range", "OUT_OF_RANGE"],
  ])("fails a data call in the %s scenario with %s", async (id, code) => {
    await expect(handleWeatherApi("rain-graph", mock(id), "/rain")).rejects.toThrow(code);
  });

  it("forecasts two hours of rain in 5-minute steps from now, Amsterdam time", async () => {
    const { points, updatedAt } = await handleWeatherApi("rain-graph", mock("default"), "/rain");
    expect(points).toHaveLength(24);
    expect(points[0].time).toBe("23:55");
    expect(points[1].time).toBe("00:00");
    expect(points[23].time).toBe("01:50");
    expect(updatedAt).toBe("2026-10-02T21:58:00.000Z");
    expect(points.some((point) => point.mmPerHour > 0)).toBe(true);
  });

  it("shows a shower in the default scenario: dry, up to 5 mm/h around 45 minutes, dry again", async () => {
    const { points } = await handleWeatherApi("rain-graph", mock("default"), "/rain");
    const rain = points.map((point) => point.mmPerHour);
    expect(rain.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
    expect(rain.slice(5, 14)).toEqual([1.8, 3.2, 4.2, 4.8, 5, 4.8, 4.2, 3.2, 1.8]);
    expect(rain.slice(14)).toEqual(Array(10).fill(0));
  });

  it("varies the light and heavy rain from step to step", async () => {
    const rain = async (id) =>
      (await handleWeatherApi("rain-graph", mock(id), "/rain")).points.map((p) => p.mmPerHour);
    expect((await rain("light-rain")).slice(0, 5)).toEqual([0.1, 0.3, 0.5, 0.2, 0.4]);
    expect((await rain("heavy-rain")).slice(0, 5)).toEqual([3, 7, 11, 6, 10]);
  });

  it.each([
    ["no-rain", 0, 0],
    ["light-rain", 0.1, 0.5],
    ["heavy-rain", 3, 11],
  ])("in the %s scenario rains between %d and %d mm/h", async (id, min, max) => {
    const { points } = await handleWeatherApi("rain-graph", mock(id), "/rain");
    for (const { mmPerHour } of points) {
      expect(mmPerHour).toBeGreaterThanOrEqual(min);
      expect(mmPerHour).toBeLessThanOrEqual(max);
    }
  });

  it("measures at De Bilt", async () => {
    const { station } = await handleWeatherApi("station", mock("default"), "/station");
    expect(station).toMatchObject({
      id: 6260,
      name: "De Bilt",
      region: "Utrecht",
      iconUrl: `${ICONS}C.png`,
    });
    expect(station.observedAt).toBe("2026-10-02T21:58:00");
  });

  it.each([
    ["/forecast", 5],
    ["/forecast?days=7", 7],
    ["/forecast?days=x", 5],
  ])("%s forecasts %d days from today in Amsterdam", async (endpoint, count) => {
    // 22:30 UTC on the 2nd is 00:30 on the 3rd in Amsterdam.
    vi.setSystemTime(new Date("2026-10-02T22:30:00Z"));
    const { place, days } = await handleWeatherApi("daily-forecast", mock("default"), endpoint);
    expect(place).toBe("Utrecht");
    expect(days).toHaveLength(count);
    expect(days[0].date).toBe("2026-10-03");
    expect(days[1].date).toBe("2026-10-04");
    for (const day of days) expect(day.max).toBeGreaterThan(day.min);
  });

  it("varies the forecast from day to day within what Buienradar reports", async () => {
    const { days } = await handleWeatherApi("daily-forecast", mock("default"), "/forecast?days=7");
    expect(days.map((day) => day.iconUrl)).toEqual(
      ["A", "B", "C", "F", "Q", "J", "R"].map((code) => `${ICONS}${code}.png`),
    );
    expect(days.map((day) => [day.min, day.max])).toEqual([
      [6, 12],
      [9, 17],
      [7, 14],
      [10, 19],
      [8, 16],
      [6, 13],
      [9, 18],
    ]);
    expect(days.map((day) => day.rainChance)).toEqual([0, 23, 46, 69, 2, 25, 48]);
    expect(days.map((day) => Math.round(day.rainMm * 10) / 10)).toEqual([
      0, 1.3, 2.6, 3.9, 1.2, 2.5, 3.8,
    ]);
  });
});

describe("live data scenario", () => {
  const respond = (body, status = 200) => ({
    ok: status < 400,
    status,
    text: async () => body,
    json: async () => body,
  });

  it("reads Buienradar's rain text for the rounded location", async () => {
    const fetch = vi.fn(async () =>
      respond(
        "000|10:00\r\n109|10:05\n141|10:10\nbad|line\n077|10:15 \n200\n100|110:20\n100|10:205\n",
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const result = await handleWeatherApi(
      "rain-graph",
      real,
      "/rain?latitude=52,123&longitude=5,126",
    );
    expect(fetch).toHaveBeenCalledWith(
      "https://gpsgadget.buienradar.nl/data/raintext/?lat=52.12&lon=5.13",
    );
    expect(result.points).toEqual([
      { time: "10:00", mmPerHour: 0 },
      { time: "10:05", mmPerHour: 1 },
      { time: "10:10", mmPerHour: 10 },
      { time: "10:15", mmPerHour: 0.1 },
    ]);
  });

  it.each([
    [404, "OUT_OF_RANGE"],
    [503, "UPSTREAM_UNAVAILABLE"],
  ])("turns a rain answer %d into %s", async (status, code) => {
    vi.stubGlobal("fetch", async () => respond("", status));
    await expect(handleWeatherApi("rain-graph", real, "/rain")).rejects.toThrow(code);
  });

  it("picks the nearest station that measures a temperature", async () => {
    const station = (id, lat, lon, temperature) => ({
      stationid: id,
      stationname: `Meetstation ${id}`,
      lat,
      lon,
      temperature,
    });
    const fetch = vi.fn(async () =>
      respond({
        actual: {
          stationmeasurements: [
            station("Far", 53, 6, 10),
            station("Near", 52.1, 5.1, 12),
            station("Nearest", 52.09, 5.12, null),
            station("Further", 51, 4, 11),
          ],
        },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const result = await handleWeatherApi("station", real, "/station");
    expect(fetch).toHaveBeenCalledWith("https://data.buienradar.nl/2.0/feed/json");
    expect(result.station).toMatchObject({ id: "Near", name: "Near", temperature: 12 });
    expect(result.station.distanceKm).toBe(2);
  });

  it("drops only a leading 'Meetstation' from the station's name", async () => {
    const named = (stationname) => ({
      stationid: "x",
      stationname,
      lat: 52,
      lon: 5,
      temperature: 9,
    });
    const nameOf = async (stationname) => {
      vi.stubGlobal("fetch", async () =>
        respond({ actual: { stationmeasurements: [named(stationname)] } }),
      );
      return (await handleWeatherApi("station", real, "/station")).station.name;
    };
    expect(await nameOf("Meetstation  De Bilt")).toBe("De Bilt");
    expect(await nameOf("Hoek Meetstation Oost")).toBe("Hoek Meetstation Oost");
  });

  it("fails the station when Buienradar is down", async () => {
    vi.stubGlobal("fetch", async () => respond({}, 500));
    await expect(handleWeatherApi("station", real, "/station")).rejects.toThrow(
      "UPSTREAM_UNAVAILABLE",
    );
  });

  it("forecasts the place Buienradar finds for the location", async () => {
    const fetch = vi.fn(async (url) =>
      url.includes("location.buienradar.nl")
        ? respond({ id: 2745912, name: "Utrecht" })
        : respond({
            days: [1, 2, 3].map((n) => ({
              date: `2026-10-0${n}T00:00:00`,
              mintemperature: n,
              maxtemperature: n + 10,
              precipitation: 20,
              precipitationmm: 0.5,
              iconcode: "c",
            })),
          }),
    );
    vi.stubGlobal("fetch", fetch);
    const result = await handleWeatherApi("daily-forecast", real, "/forecast?days=2");
    expect(fetch).toHaveBeenLastCalledWith("https://forecast.buienradar.nl/2.0/forecast/2745912");
    expect(result.place).toBe("Utrecht");
    expect(result.days).toEqual([
      {
        date: "2026-10-01",
        min: 1,
        max: 11,
        rainChance: 20,
        rainMm: 0.5,
        iconUrl: `${ICONS}C.png`,
      },
      {
        date: "2026-10-02",
        min: 2,
        max: 12,
        rainChance: 20,
        rainMm: 0.5,
        iconUrl: `${ICONS}C.png`,
      },
    ]);
  });

  it("has no live data for the weather map", async () => {
    expect(await handleWeatherApi("weather-map", real, "/other")).toBeNull();
  });
});
