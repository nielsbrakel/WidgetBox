import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

const STATION = {
  station: {
    id: 6260,
    name: "De Bilt",
    observedAt: "2026-10-02T23:10:00",
    temperature: 9.4,
    feelTemperature: 8.2,
    humidity: 93,
    windBft: 3,
    windDirectionDegrees: 225,
    rainLastHour: 0.2,
    iconUrl: "https://cdn.buienradar.nl/resources/images/icons/weather/96x96/CC.png",
    distanceKm: 4,
  },
  updatedAt: "2026-10-02T21:12:00.000Z",
};

describe("REQ-WTH-001 REQ-WTH-003 REQ-WTH-004 REQ-WTH-006 REQ-PLAT-001 station widget", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function load(options = {}) {
    const widget = loadWidget(import.meta.dirname, {
      api: vi.fn().mockResolvedValue(STATION),
      ...options,
    });
    await vi.advanceTimersByTimeAsync(0);
    return widget;
  }

  it("renders the measurements with translated labels", async () => {
    const { $ } = await load();
    expect($("#name").textContent).toBe("De Bilt · 4 km");
    expect($("#temperature").textContent).toBe("9.4°");
    expect($("#feels").textContent).toBe("Feels like 8°");
    expect($("#wind").textContent).toBe("3 Bft SW");
    expect($("#rain").textContent).toBe("0.2 mm");
    expect($("#humidity").textContent).toBe("93%");
    expect($("#humidity-label").textContent).toBe("Humidity");
    expect($("#status").textContent).toBe("23:10");
    expect($("#icon").hidden).toBe(false);
  });

  it("shows a dash for missing values and ignores icons from other hosts", async () => {
    const api = vi.fn().mockResolvedValue({
      station: { name: "X", temperature: null, iconUrl: "https://evil.example/x.png" },
      updatedAt: STATION.updatedAt,
    });
    const { $ } = await load({ api });
    expect($("#temperature").textContent).toBe("—");
    expect($("#wind").textContent).toBe("—");
    expect($("#humidity").textContent).toBe("—");
    expect($("#icon").hidden).toBe(true);
    expect($("#app").innerHTML).not.toContain("undefined");
  });

  it("passes the station id and location to the backend", async () => {
    const { Homey } = await load({
      settings: { latitude: "52.1", longitude: "5.1", stationId: " 6260 " },
    });
    expect(Homey.api).toHaveBeenCalledWith("GET", "/?latitude=52.1&longitude=5.1&stationId=6260");
  });

  it("shows a readable error instead of the station name", async () => {
    const { $ } = await load({ api: vi.fn().mockRejectedValue(new Error("INVALID_STATION")) });
    expect($("#message").hidden).toBe(false);
    expect($("#message").textContent).toContain("Station not found");
    expect($("#details").hidden).toBe(true);
  });

  it("applies alignment and layout without refetching", async () => {
    const { $, Homey, setSetting } = await load();
    setSetting("horizontalAlignment", "right");
    setSetting("style", "compact");
    await vi.advanceTimersByTimeAsync(1000);
    expect($("#app").className).toBe("widget align-right style-compact");
    expect(Homey.api).toHaveBeenCalledTimes(1);
  });

  it("names the wind direction in Dutch and leaves it out when unknown", async () => {
    const dutch = await load({ language: "nl" });
    expect(dutch.$("#wind").textContent).toBe("3 Bft ZW");
    expect(dutch.$("#rain").textContent).toBe("0,2 mm");
    const calm = { ...STATION.station, windDirectionDegrees: null };
    const unknown = await load({ api: vi.fn().mockResolvedValue({ ...STATION, station: calm }) });
    expect(unknown.$("#wind").textContent).toBe("3 Bft");
  });

  it("leaves out the distance of a station chosen by id and a missing feels-like", async () => {
    const station = { ...STATION.station, distanceKm: null, feelTemperature: null };
    const { $ } = await load({ api: vi.fn().mockResolvedValue({ ...STATION, station }) });
    expect($("#name").textContent).toBe("De Bilt");
    expect($("#feels").textContent).toBe("");
  });

  it("shows the measurement time as a tooltip and marks old data offline", async () => {
    const api = vi.fn().mockResolvedValueOnce(STATION).mockRejectedValue(new Error("UPSTREAM"));
    const { $ } = await load({ api });
    expect($("#status").title).toBe("Measured 23:10");
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect($("#status").textContent).toBe("Offline · 23:10");
    expect($("#temperature").textContent).toBe("9.4°");
  });

  it("explains a missing or invalid location and other errors", async () => {
    const missing = await load({ api: vi.fn().mockRejectedValue(new Error("LOCATION_REQUIRED")) });
    expect(missing.$("#message").textContent).toBe("Set a location in the widget settings");
    expect(missing.$("#name").textContent).toBe("");
    expect(missing.$("#current").hidden).toBe(true);
    const invalid = await load({ api: vi.fn().mockRejectedValue(new Error("INVALID_LOCATION")) });
    expect(invalid.$("#message").textContent).toContain("not valid");
    const other = await load({ api: vi.fn().mockRejectedValue(new Error("UPSTREAM")) });
    expect(other.$("#message").textContent).toBe(
      "Could not load weather data. Retrying automatically.",
    );
    expect(other.$("#status").textContent).toBe("");
  });

  it("shows the loading text and the default layout before the data arrives", () => {
    const { $ } = loadWidget(import.meta.dirname, {
      api: () => new Promise(() => {}),
      settings: { horizontalAlignment: "bogus", style: "bogus" },
    });
    expect($("#name").textContent).toBe("Loading…");
    expect($("#app").className).toBe("widget align-left style-default");
    expect($("#wind-label").textContent).toBe("Wind");
  });

  it("refetches after a location or station change", async () => {
    const { Homey, setSetting } = await load();
    setSetting("stationId", "6240");
    await vi.advanceTimersByTimeAsync(599);
    expect(Homey.api).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(Homey.api).toHaveBeenLastCalledWith("GET", "/?latitude=&longitude=&stationId=6240");
  });

  it("waits for a burst of setting changes to settle before refetching", async () => {
    const { Homey, setSetting } = await load();
    setSetting("stationId", "6240");
    await vi.advanceTimersByTimeAsync(400);
    setSetting("stationId", "6250");
    await vi.advanceTimersByTimeAsync(400);
    expect(Homey.api).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(Homey.api).toHaveBeenCalledTimes(2);
    expect(Homey.api).toHaveBeenLastCalledWith("GET", "/?latitude=&longitude=&stationId=6250");
  });

  it("hides the icon of the last reading when a new one has none", async () => {
    const api = vi
      .fn()
      .mockResolvedValueOnce(STATION)
      .mockResolvedValue({ ...STATION, station: { ...STATION.station, iconUrl: null } });
    const { $ } = await load({ api });
    expect($("#icon").hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(api).toHaveBeenCalledTimes(2);
    expect($("#icon").hidden).toBe(true);
  });

  it("opens the Buienradar credit in a popup", async () => {
    const { $, Homey } = await load();
    $("#credit").click();
    expect(Homey.popup).toHaveBeenCalledWith("https://www.buienradar.nl");
  });

  it("hides an icon that fails to load", async () => {
    const { $, window } = await load();
    $("#icon").dispatchEvent(new window.Event("error"));
    expect($("#icon").hidden).toBe(true);
  });

  it("refreshes when shown after the interval, not before", async () => {
    const { document, window, Homey } = await load();
    const setVisibility = (state) => {
      Object.defineProperty(window.document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new window.Event("visibilitychange"));
    };
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    setVisibility("visible");
    expect(Homey.api).toHaveBeenCalledTimes(1);
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    setVisibility("visible");
    expect(Homey.api).toHaveBeenCalledTimes(2);
  });

  it("calls ready exactly once", async () => {
    const { Homey } = await load();
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(Homey.ready).toHaveBeenCalledTimes(1);
    expect(Homey.api).toHaveBeenCalledTimes(2);
  });
});
