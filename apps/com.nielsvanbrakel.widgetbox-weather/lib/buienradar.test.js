import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const {
  amsterdamDate,
  findNearestStation,
  intensityToMmPerHour,
  normalizeForecastDays,
  normalizeStation,
  parseRaintext,
  trimFeed,
  trimForecast,
} = require("./buienradar");

const ICONS = "https://cdn.buienradar.nl/resources/images/icons/weather/96x96/";

// As gpsgadget.buienradar.nl/data/raintext serves it: CRLF lines, zero-padded intensities.
const RAINTEXT = [
  "000|23:45",
  "000|23:50",
  "077|23:55",
  "109|00:00",
  "141|00:05",
  "000|00:10",
  "",
].join("\r\n");

// Trimmed from data.buienradar.nl/2.0/feed/json (actual.stationmeasurements).
const ARCEN = {
  $id: "2",
  stationid: 6391,
  stationname: "Meetstation Arcen",
  lat: 51.5,
  lon: 6.2,
  regio: "Venlo",
  timestamp: "2026-10-02T23:10:00",
  weatherdescription: "Zwaar bewolkt",
  iconurl: "https://www.buienradar.nl/resources/images/icons/weather/30x30/c.png",
  fullIconUrl: `${ICONS}C.png`,
  graphUrl: "https://www.buienradar.nl/nederland/weerbericht/weergrafieken/c",
  winddirection: "ZW",
  temperature: 9.4,
  groundtemperature: 8.7,
  feeltemperature: 8.1,
  windgusts: 4.6,
  windspeed: 2.4,
  windspeedBft: 2,
  humidity: 93,
  precipitation: 0,
  sunpower: 0,
  rainFallLast24Hour: 3.2,
  rainFallLastHour: 0.2,
  winddirectiondegrees: 225,
};
const DE_BILT = {
  ...ARCEN,
  $id: "3",
  stationid: 6260,
  stationname: "Meetstation De Bilt",
  lat: 52.1,
  lon: 5.18,
  regio: "Utrecht",
};
// Coastal stations often report wind only.
const WIJDENES = {
  $id: "4",
  stationid: 6248,
  stationname: "Meetstation Wijdenes",
  lat: 52.63,
  lon: 5.17,
  regio: "Hoorn",
  timestamp: "2026-10-02T23:10:00",
  windspeedBft: 4,
  winddirectiondegrees: 230,
};
const FEED = {
  $id: "1",
  buienradar: { copyright: "(C)opyright Buienradar / RTL. Alle rechten voorbehouden" },
  actual: {
    actualradarurl: "https://api.buienradar.nl/image/1.0/RadarMapNL?w=500&h=512",
    sunrise: "2026-10-02T07:41:00",
    stationmeasurements: [WIJDENES, ARCEN, DE_BILT],
  },
  forecast: { weatherreport: { text: "Bewolkt met af en toe regen." } },
};

// Trimmed from forecast.buienradar.nl/2.0/forecast/<id>.
const FORECAST = {
  location: { name: "Utrecht", lat: 52.09, lon: 5.12 },
  days: [
    {
      date: "2026-10-01T00:00:00",
      mintemperature: 7,
      maxtemperature: 14,
      precipitation: 10,
      precipitationmm: 0.2,
      iconcode: "b",
      hours: [{ hour: 0, temperature: 9 }],
    },
    {
      date: "2026-10-02T00:00:00",
      mintemperature: 8,
      maxtemperature: 15,
      precipitation: 60,
      precipitationmm: 2.4,
      iconcode: "q",
      sunshinechance: 10,
    },
    {
      date: "2026-10-03T00:00:00",
      mintemperature: "6",
      maxtemperature: 13.5,
      precipitation: 0,
      precipitationmm: 0,
      iconcode: "a",
    },
    {
      date: "2026-10-04T00:00:00",
      mintemperature: null,
      maxtemperature: "",
      iconcode: "../../x",
    },
  ],
};

describe("intensityToMmPerHour", () => {
  it.each([
    [0, 0],
    [-5, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
    [1, 0],
    [77, 0.1],
    [109, 1],
    [141, 10],
    [173, 100],
    [255, 36517.41],
  ])("reads intensity %d as %d mm/h", (value, mm) => {
    expect(intensityToMmPerHour(value)).toBe(mm);
  });

  it("rounds to hundredths", () => {
    expect(intensityToMmPerHour(100)).toBe(0.52);
    expect(intensityToMmPerHour(120)).toBe(2.21);
  });
});

describe("parseRaintext", () => {
  it("reads one point per line, past midnight", () => {
    expect(parseRaintext(RAINTEXT)).toEqual([
      { time: "23:45", mmPerHour: 0 },
      { time: "23:50", mmPerHour: 0 },
      { time: "23:55", mmPerHour: 0.1 },
      { time: "00:00", mmPerHour: 1 },
      { time: "00:05", mmPerHour: 10 },
      { time: "00:10", mmPerHour: 0 },
    ]);
  });

  it("accepts LF line ends and spaces around the time", () => {
    expect(parseRaintext("109| 10:05 \n000|10:10")).toEqual([
      { time: "10:05", mmPerHour: 1 },
      { time: "10:10", mmPerHour: 0 },
    ]);
  });

  it("skips lines without an intensity or a HH:MM time", () => {
    expect(
      parseRaintext(
        ["garbage", "|10:00", "abc|10:05", "109|", "109|1:05", "109|10:05:00", "109|10:15"].join(
          "\n",
        ),
      ),
    ).toEqual([{ time: "10:15", mmPerHour: 1 }]);
  });

  it("reads anything but text as no points", () => {
    expect(parseRaintext(undefined)).toEqual([]);
    expect(parseRaintext(null)).toEqual([]);
    expect(parseRaintext({ text: RAINTEXT })).toEqual([]);
    expect(parseRaintext("")).toEqual([]);
  });
});

describe("REQ-WTH-002 normalizeStation", () => {
  it("reads a feed station, without the 'Meetstation' prefix", () => {
    expect(normalizeStation(DE_BILT, null)).toEqual({
      id: 6260,
      name: "De Bilt",
      region: "Utrecht",
      observedAt: "2026-10-02T23:10:00",
      temperature: 9.4,
      feelTemperature: 8.1,
      humidity: 93,
      windBft: 2,
      windDirectionDegrees: 225,
      rainLastHour: 0.2,
      iconUrl: `${ICONS}C.png`,
      distanceKm: null,
    });
  });

  it("adds the rounded distance from the origin", () => {
    expect(normalizeStation(DE_BILT, { lat: 52.09, lon: 5.12 }).distanceKm).toBe(4);
    expect(normalizeStation(ARCEN, { lat: 52.09, lon: 5.12 }).distanceKm).toBe(99);
  });

  it("leaves the distance out when the station has no coordinates", () => {
    const station = { ...DE_BILT, lat: undefined, lon: "5.18" };
    expect(normalizeStation(station, { lat: 52.09, lon: 5.12 }).distanceKm).toBeNull();
  });

  it("reads missing, empty and non-numeric measurements as null and numeric text as numbers", () => {
    const station = normalizeStation(
      {
        stationid: "6260",
        temperature: "9.4",
        humidity: "",
        windspeedBft: "-",
        feeltemperature: null,
      },
      null,
    );
    expect(station).toMatchObject({
      id: 6260,
      name: "",
      region: "",
      observedAt: null,
      temperature: 9.4,
      humidity: null,
      windBft: null,
      feelTemperature: null,
      rainLastHour: null,
      iconUrl: null,
    });
  });

  it("only keeps a full icon URL on Buienradar's CDN, and builds one from an icon code", () => {
    const elsewhere = { ...DE_BILT, fullIconUrl: "https://evil.example/c.png", iconcode: "cc" };
    expect(normalizeStation(elsewhere, null).iconUrl).toBe(`${ICONS}CC.png`);
    const lookalike = { ...DE_BILT, fullIconUrl: "https://cdn.buienradar.nl.evil.example/c.png" };
    expect(normalizeStation(lookalike, null).iconUrl).toBeNull();
    for (const iconcode of ["../x", "abc", "1", "", 42, ["c"]]) {
      expect(normalizeStation({ iconcode }, null).iconUrl).toBeNull();
    }
  });

  it("only strips 'Meetstation' at the start of the name, with all the space after it", () => {
    expect(normalizeStation({ stationname: "Meetstation  De Bilt" }, null).name).toBe("De Bilt");
    expect(normalizeStation({ stationname: "Oud Meetstation Zuid" }, null).name).toBe(
      "Oud Meetstation Zuid",
    );
  });

  it("keeps a station name that is not text out", () => {
    expect(normalizeStation({ stationname: { html: "<b>" }, regio: 5 }, null)).toMatchObject({
      name: "",
      region: "",
    });
  });

  it("reads the observations API, which has the same field names", () => {
    const observation = {
      stationid: 6260,
      stationname: "Meetstation De Bilt",
      timestamp: "2026-10-02T23:10:00",
      temperature: 9,
      iconcode: "c",
    };
    expect(normalizeStation(observation, null)).toMatchObject({
      id: 6260,
      name: "De Bilt",
      temperature: 9,
      humidity: null,
      iconUrl: `${ICONS}C.png`,
      distanceKm: null,
    });
  });
});

describe("findNearestStation", () => {
  it("picks the closest station that reports a temperature", () => {
    // Wijdenes is closer to Hoorn but has no temperature.
    expect(findNearestStation(FEED, { lat: 52.64, lon: 5.06 })).toBe(DE_BILT);
    expect(findNearestStation(FEED, { lat: 51.4, lon: 6.1 })).toBe(ARCEN);
  });

  it("keeps the first of two stations at the same distance", () => {
    const twin = { ...DE_BILT, stationid: 9999 };
    const feed = { actual: { stationmeasurements: [DE_BILT, twin] } };
    expect(findNearestStation(feed, { lat: 52.09, lon: 5.12 })).toBe(DE_BILT);
  });

  it("skips stations without coordinates", () => {
    const feed = { actual: { stationmeasurements: [{ ...DE_BILT, lat: null }, ARCEN] } };
    expect(findNearestStation(feed, { lat: 52.09, lon: 5.12 })).toBe(ARCEN);
  });

  it("skips stations whose coordinates are text", () => {
    const text = (lat, lon) => ({ ...DE_BILT, lat, lon });
    for (const station of [text("52.1", DE_BILT.lon), text(DE_BILT.lat, "5.18")]) {
      const feed = { actual: { stationmeasurements: [station, ARCEN] } };
      expect(findNearestStation(feed, { lat: 52.09, lon: 5.12 })).toBe(ARCEN);
    }
  });

  it("is null when no station qualifies or the feed is malformed", () => {
    expect(
      findNearestStation({ actual: { stationmeasurements: [WIJDENES] } }, { lat: 52, lon: 5 }),
    ).toBeNull();
    expect(
      findNearestStation({ actual: { stationmeasurements: "x" } }, { lat: 52, lon: 5 }),
    ).toBeNull();
    expect(findNearestStation({}, { lat: 52, lon: 5 })).toBeNull();
    expect(findNearestStation(null, { lat: 52, lon: 5 })).toBeNull();
  });
});

describe("amsterdamDate", () => {
  it.each([
    ["2026-10-02T21:59:59Z", "2026-10-02"],
    ["2026-10-02T22:00:00Z", "2026-10-03"],
    ["2026-12-31T22:59:59Z", "2026-12-31"],
    ["2026-12-31T23:00:00Z", "2027-01-01"],
  ])("reads %s as %s in Amsterdam", (iso, date) => {
    expect(amsterdamDate(new Date(iso))).toBe(date);
  });
});

describe("normalizeForecastDays", () => {
  it("reads the days from today on, as dates without a time", () => {
    expect(normalizeForecastDays(FORECAST, 2, "2026-10-02")).toEqual([
      {
        date: "2026-10-02",
        min: 8,
        max: 15,
        rainChance: 60,
        rainMm: 2.4,
        iconUrl: `${ICONS}Q.png`,
      },
      {
        date: "2026-10-03",
        min: 6,
        max: 13.5,
        rainChance: 0,
        rainMm: 0,
        iconUrl: `${ICONS}A.png`,
      },
    ]);
  });

  it("stops at the requested number of days or the end of the forecast", () => {
    expect(normalizeForecastDays(FORECAST, 1, "2026-10-01")).toHaveLength(1);
    expect(normalizeForecastDays(FORECAST, 7, "2026-10-01")).toHaveLength(4);
    expect(normalizeForecastDays(FORECAST, 7, "2026-10-05")).toEqual([]);
  });

  it("keeps every day when no date is given", () => {
    expect(normalizeForecastDays(FORECAST, 7)).toHaveLength(4);
  });

  it("reads missing values as null and refuses icon codes that are not one or two letters", () => {
    expect(normalizeForecastDays(FORECAST, 7, "2026-10-04")).toEqual([
      { date: "2026-10-04", min: null, max: null, rainChance: null, rainMm: null, iconUrl: null },
    ]);
  });

  it("keeps a day without a date, with a null date", () => {
    const days = normalizeForecastDays({ days: [{ mintemperature: 3 }] }, 5, "2026-10-02");
    expect(days).toEqual([
      { date: null, min: 3, max: null, rainChance: null, rainMm: null, iconUrl: null },
    ]);
  });

  it("reads a forecast without days as empty", () => {
    expect(normalizeForecastDays({}, 5, "2026-10-02")).toEqual([]);
    expect(normalizeForecastDays(null, 5, "2026-10-02")).toEqual([]);
    expect(normalizeForecastDays({ days: "x" }, 5, "2026-10-02")).toEqual([]);
  });
});

describe("trimFeed", () => {
  it("keeps only the station fields the widgets read", () => {
    const trimmed = trimFeed(FEED);
    expect(Object.keys(trimmed)).toEqual(["actual"]);
    expect(Object.keys(trimmed.actual)).toEqual(["stationmeasurements"]);
    expect(trimmed.actual.stationmeasurements[1]).toEqual({
      stationid: 6391,
      stationname: "Meetstation Arcen",
      regio: "Venlo",
      lat: 51.5,
      lon: 6.2,
      timestamp: "2026-10-02T23:10:00",
      temperature: 9.4,
      feeltemperature: 8.1,
      humidity: 93,
      windspeedBft: 2,
      winddirectiondegrees: 225,
      rainFallLastHour: 0.2,
      fullIconUrl: `${ICONS}C.png`,
    });
    // Fields a station does not have stay absent rather than undefined.
    expect(Object.keys(trimmed.actual.stationmeasurements[0])).not.toContain("temperature");
  });

  it("drops entries that are not objects and reads a malformed feed as empty", () => {
    const feed = { actual: { stationmeasurements: [null, "x", 5, DE_BILT] } };
    expect(trimFeed(feed).actual.stationmeasurements).toHaveLength(1);
    expect(trimFeed({ actual: {} })).toEqual({ actual: { stationmeasurements: [] } });
    expect(trimFeed({})).toEqual({ actual: { stationmeasurements: [] } });
    expect(trimFeed(null)).toEqual({ actual: { stationmeasurements: [] } });
  });

  it("gives the same nearest station as the full feed", () => {
    const origin = { lat: 52.09, lon: 5.12 };
    expect(normalizeStation(findNearestStation(trimFeed(FEED), origin), origin)).toEqual(
      normalizeStation(findNearestStation(FEED, origin), origin),
    );
  });
});

describe("trimForecast", () => {
  it("keeps only the day fields the widgets read", () => {
    const trimmed = trimForecast(FORECAST);
    expect(Object.keys(trimmed)).toEqual(["days"]);
    expect(trimmed.days[0]).toEqual({
      date: "2026-10-01T00:00:00",
      mintemperature: 7,
      maxtemperature: 14,
      precipitation: 10,
      precipitationmm: 0.2,
      iconcode: "b",
    });
    expect(normalizeForecastDays(trimmed, 7, "2026-10-01")).toEqual(
      normalizeForecastDays(FORECAST, 7, "2026-10-01"),
    );
  });

  it("drops entries that are not objects and reads a malformed forecast as empty", () => {
    expect(trimForecast({ days: [null, 1, FORECAST.days[1]] }).days).toHaveLength(1);
    expect(trimForecast({ days: "x" })).toEqual({ days: [] });
    expect(trimForecast(undefined)).toEqual({ days: [] });
  });
});
