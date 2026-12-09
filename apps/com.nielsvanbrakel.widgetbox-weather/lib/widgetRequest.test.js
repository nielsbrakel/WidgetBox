import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const { WeatherError } = require("./WeatherService");
const { parseLocation } = require("./location");
const {
  answerWidget,
  forecastDays,
  requestLocation,
  stationQuery,
  widgetError,
  widgetLocation,
} = require("./widgetRequest");

const UTRECHT = { lat: 52.09, lon: 5.12 };

const thrown = (fn) => {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("did not throw");
};

describe("REQ-WTH-001 requestLocation", () => {
  it("uses the widget's location settings over the Homey's", () => {
    const homey = vi.fn(() => ({ lat: 1, lon: 2 }));
    expect(requestLocation({ latitude: "52,09", longitude: "5.12" }, homey)).toEqual(UTRECHT);
    expect(homey).not.toHaveBeenCalled();
  });

  it("falls back to the Homey's location without settings", () => {
    expect(requestLocation({}, () => UTRECHT)).toEqual(UTRECHT);
    expect(requestLocation(undefined, () => UTRECHT)).toEqual(UTRECHT);
  });

  it("needs a location from one of them", () => {
    expect(thrown(() => requestLocation({}, () => null))).toMatchObject({
      code: "LOCATION_REQUIRED",
    });
  });

  it("rejects an invalid setting instead of falling back", () => {
    expect(
      thrown(() => requestLocation({ latitude: "x", longitude: "5" }, () => UTRECHT)),
    ).toMatchObject({ code: "INVALID_LOCATION" });
  });
});

describe("stationQuery", () => {
  it.each([
    [{ stationId: "6260" }, "6260"],
    [{ stationId: " 6260 " }, "6260"],
    [{ stationId: 6260 }, "6260"],
  ])("takes the station id of %j and no location", (query, stationId) => {
    const location = vi.fn(() => UTRECHT);
    expect(stationQuery(query, location)).toEqual({ location: null, stationId });
    expect(location).not.toHaveBeenCalled();
  });

  it.each([{}, { stationId: "" }, { stationId: "  " }, { stationId: null }])(
    "looks up the location without a station id in %j",
    (query) => {
      expect(stationQuery(query, () => UTRECHT)).toEqual({ location: UTRECHT, stationId: null });
    },
  );
});

describe("forecastDays", () => {
  it.each([
    [{ days: "3" }, 3],
    [{ days: 7 }, 7],
    [{}, Number.NaN],
  ])("reads the days of %j as %d (the service clamps them)", (query, days) => {
    expect(forecastDays(query)).toBe(days);
  });
});

describe("widgetLocation", () => {
  it("answers the Homey's location as latitude and longitude, or null", () => {
    expect(widgetLocation(UTRECHT)).toEqual({ latitude: 52.09, longitude: 5.12 });
    expect(widgetLocation(null)).toBeNull();
  });
});

describe("REQ-WTH-002 widgetError", () => {
  it.each([
    ["LOCATION_REQUIRED", null],
    ["OUT_OF_RANGE", null],
    ["INVALID_STATION", null],
    ["NO_DATA", null],
    ["NOT_FOUND", null],
    ["UPSTREAM_UNAVAILABLE", "Buienradar request failed"],
  ])("passes the weather error %s on, logged as %j", (code, log) => {
    expect(widgetError(new WeatherError(code))).toEqual({ code, log });
  });

  it("passes an invalid location setting on without logging it", () => {
    const error = thrown(() => parseLocation("abc", "5"));
    expect(widgetError(error)).toEqual({ code: "INVALID_LOCATION", log: null });
  });

  it("hides anything else behind UNKNOWN and logs it", () => {
    for (const error of [
      new TypeError("Cannot read properties of undefined"),
      Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }),
      "a string",
      null,
      undefined,
    ]) {
      expect(widgetError(error)).toEqual({ code: "UNKNOWN", log: "Unexpected weather error" });
    }
  });
});

describe("answerWidget", () => {
  it("answers with the task's result", async () => {
    const logError = vi.fn();
    await expect(answerWidget(async () => ({ points: [] }), logError)).resolves.toEqual({
      points: [],
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it("rejects with the short code only, and logs what is worth logging", async () => {
    const logError = vi.fn();
    const cause = new WeatherError("UPSTREAM_UNAVAILABLE");
    await expect(answerWidget(() => Promise.reject(cause), logError)).rejects.toThrow(
      new Error("UPSTREAM_UNAVAILABLE"),
    );
    expect(logError).toHaveBeenCalledExactlyOnceWith("Buienradar request failed", cause);
  });

  it("does not log an expected failure", async () => {
    const logError = vi.fn();
    await expect(
      answerWidget(() => {
        throw new WeatherError("LOCATION_REQUIRED");
      }, logError),
    ).rejects.toThrow(new Error("LOCATION_REQUIRED"));
    expect(logError).not.toHaveBeenCalled();
  });

  it("answers UNKNOWN for a task that throws null, and logs it", async () => {
    // Reading error.code of a thrown null used to throw a TypeError out of the catch.
    const logError = vi.fn();
    const answer = answerWidget(() => {
      throw null;
    }, logError);
    await expect(answer).rejects.toThrow(new Error("UNKNOWN"));
    expect(logError).toHaveBeenCalledExactlyOnceWith("Unexpected weather error", null);
  });
});
