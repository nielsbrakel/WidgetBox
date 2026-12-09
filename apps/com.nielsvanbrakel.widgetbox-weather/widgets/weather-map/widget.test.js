import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-WTH-001 REQ-WTH-010 REQ-WTH-012 REQ-PLAT-015 weather-map widget", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function load(options = {}) {
    const widget = loadWidget(import.meta.dirname, {
      api: vi.fn().mockResolvedValue({ latitude: 52.09, longitude: 5.12 }),
      ...options,
    });
    await vi.advanceTimersByTimeAsync(0);
    return widget;
  }

  function embedUrl(document) {
    return new URL(document.querySelector("iframe").src);
  }

  it("falls back to the Homey location and never sends undefined", async () => {
    const { document, Homey } = await load();
    expect(Homey.api).toHaveBeenCalledWith("GET", "/location");
    const url = embedUrl(document);
    expect(url.searchParams.get("lat")).toBe("52.09");
    expect(url.searchParams.get("zoom")).toBe("5");
    expect(url.searchParams.get("overlay")).toBe("wind");
    expect(url.toString()).not.toContain("undefined");
    expect(document.getElementById("notice").hidden).toBe(true);
  });

  it("uses and validates the configured settings", async () => {
    const { document, Homey } = await load({
      settings: {
        latitude: "40,71",
        longitude: "-74",
        zoom: 30,
        overlay: "bogus",
        metricWind: "kmh",
      },
    });
    expect(Homey.api).not.toHaveBeenCalled();
    const url = embedUrl(document);
    expect(url.searchParams.get("lat")).toBe("40.71");
    expect(url.searchParams.get("lon")).toBe("-74");
    expect(url.searchParams.get("zoom")).toBe("11");
    expect(url.searchParams.get("overlay")).toBe("wind");
    expect(url.searchParams.get("metricWind")).toBe("km/h");
  });

  it("shows an empty state without any location", async () => {
    const { $ } = await load({ api: vi.fn().mockResolvedValue(null) });
    expect($("iframe")).toBeNull();
    expect($("#notice-title").textContent).toBe("Set a location in the widget settings");
  });

  it("shows an error for an invalid location", async () => {
    const { $ } = await load({ settings: { latitude: "abc", longitude: "5" } });
    expect($("iframe")).toBeNull();
    expect($("#notice-title").textContent).toContain("not valid");
  });

  it("debounces reloads and only reloads when the URL changed", async () => {
    const { document, setSetting } = await load();
    const first = document.querySelector("iframe");
    setSetting("zoom", 7);
    await vi.advanceTimersByTimeAsync(400);
    setSetting("zoom", 8);
    await vi.advanceTimersByTimeAsync(400);
    expect(document.querySelector("iframe")).toBe(first);
    await vi.advanceTimersByTimeAsync(200);
    const second = document.querySelector("iframe");
    expect(second).not.toBe(first);
    expect(embedUrl(document).searchParams.get("zoom")).toBe("8");
    setSetting("aspectRatio", "16:9");
    await vi.advanceTimersByTimeAsync(600);
    expect(document.querySelector("iframe")).toBe(second);
  });

  it("locks the map behind a visible hint and unlocks on tap", async () => {
    const { $ } = await load();
    expect($("#shield").hidden).toBe(false);
    expect($("#hint").textContent).toBe("Tap to interact");
    $("#shield").click();
    expect($("#shield").hidden).toBe(true);
    expect($("#lock").hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(30 * 1000);
    expect($("#shield").hidden).toBe(false);
  });

  it("passes every map option, with defaults for unknown values", async () => {
    const { document } = await load({
      settings: {
        latitude: "52",
        longitude: "5",
        detailLatitude: "51,5",
        detailLongitude: "4.5",
        openDetailsByDefault: true,
        product: "gfs",
        level: "850h",
        metricRain: "in",
        metricTemp: "°F",
        metricWind: "bogus",
        pressure: true,
        marker: false,
        message: false,
      },
    });
    expect(Object.fromEntries(embedUrl(document).searchParams)).toEqual({
      type: "map",
      location: "coordinates",
      lat: "52",
      lon: "5",
      detailLat: "51.5",
      detailLon: "4.5",
      detail: "true",
      zoom: "5",
      overlay: "wind",
      product: "gfs",
      level: "850h",
      metricRain: "in",
      metricTemp: "°F",
      metricWind: "default",
      pressure: "true",
      marker: "false",
      message: "false",
    });
  });

  it("passes only listed wind units, also for a value named like an object property", async () => {
    for (const metricWind of ["constructor", "__proto__", "toString"]) {
      const { document } = await load({ settings: { latitude: "52", longitude: "5", metricWind } });
      expect(embedUrl(document).searchParams.get("metricWind")).toBe("default");
    }
  });

  it("puts the detail on the map location when the detail location is empty or invalid", async () => {
    const { document } = await load({
      settings: { latitude: "52", longitude: "5", detailLatitude: "x", detailLongitude: "4" },
    });
    const params = embedUrl(document).searchParams;
    expect([params.get("detailLat"), params.get("detailLon")]).toEqual(["52", "5"]);
    expect(params.get("detail")).toBe("false");
    expect(params.get("marker")).toBe("true");
    expect(params.get("message")).toBe("true");
    expect(params.get("pressure")).toBe("false");
  });

  it("uses the height of the chosen aspect ratio and updates it", async () => {
    const { Homey, setSetting } = await load({ settings: { aspectRatio: "21:9" } });
    expect(Homey.ready).toHaveBeenCalledWith({ height: "42.86%" });
    setSetting("aspectRatio", "bogus");
    expect(Homey.setHeight).toHaveBeenCalledWith("56.25%");
    setSetting("aspectRatio", "constructor");
    expect(Homey.setHeight).toHaveBeenLastCalledWith("56.25%");
  });

  it("asks the Homey for its location only once", async () => {
    const { Homey, setSetting } = await load();
    setSetting("zoom", 7);
    await vi.advanceTimersByTimeAsync(600);
    expect(Homey.api).toHaveBeenCalledTimes(1);
  });

  it("asks for a location when the Homey's is unknown, invalid or cannot be read", async () => {
    for (const api of [
      vi.fn().mockRejectedValue(new Error("offline")),
      vi.fn().mockResolvedValue({ latitude: 95, longitude: 5 }),
    ]) {
      const { $ } = await load({ api });
      expect($("iframe")).toBeNull();
      expect($("#notice-title").textContent).toBe("Set a location in the widget settings");
      expect($("#notice-text").hidden).toBe(true);
    }
  });

  it("names the map and shows the loading text before the location is known", () => {
    const { $ } = loadWidget(import.meta.dirname, { api: () => new Promise(() => {}) });
    expect($("#notice-title").textContent).toBe("Loading…");
    expect($("#lock").getAttribute("aria-label")).toBe("Lock map");
  });

  it("locks again with the lock button", async () => {
    const { $ } = await load();
    $("#shield").click();
    $("#lock").click();
    expect($("#shield").hidden).toBe(false);
    expect($("#lock").hidden).toBe(true);
    expect($("iframe").title).toBe("Weather map");
  });

  it("locks when hidden, unloads after a minute and loads again when shown", async () => {
    const { document, window, $ } = await load();
    const setVisibility = (state) => {
      Object.defineProperty(window.document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new window.Event("visibilitychange"));
    };
    $("#shield").click();
    setVisibility("hidden");
    expect($("#shield").hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(60 * 1000 - 1);
    expect($("iframe")).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect($("iframe")).toBeNull();
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(0);
    expect($("iframe")).not.toBeNull();
    expect($("#shield").hidden).toBe(false);
  });

  it("keeps the map when shown again within a minute", async () => {
    const { document, window, $ } = await load();
    const first = $("iframe");
    const setVisibility = (state) => {
      Object.defineProperty(window.document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new window.Event("visibilitychange"));
    };
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(30 * 1000);
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect($("iframe")).toBe(first);
  });

  it("shows the iOS notice for an iPhone or an iPad that reports itself as a Mac", async () => {
    for (const [userAgent, platform, maxTouchPoints] of [
      ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", "iPhone", 5],
      ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5],
    ]) {
      const { $ } = await load({
        beforeReady(window) {
          Object.defineProperty(window.navigator, "userAgent", { value: userAgent });
          Object.defineProperty(window.navigator, "platform", { value: platform });
          Object.defineProperty(window.navigator, "maxTouchPoints", { value: maxTouchPoints });
        },
      });
      expect($("iframe")).toBeNull();
      expect($("#notice-text").hidden).toBe(false);
    }
  });

  it("shows the map on a Mac without touch", async () => {
    const { $ } = await load({
      beforeReady(window) {
        Object.defineProperty(window.navigator, "platform", { value: "MacIntel" });
        Object.defineProperty(window.navigator, "maxTouchPoints", { value: 0 });
      },
    });
    expect($("iframe")).not.toBeNull();
  });

  it("shows a translated notice on iOS", async () => {
    const { $ } = await load({
      beforeReady(window) {
        window.__SIMULATE_IOS__ = true;
      },
    });
    expect($("iframe")).toBeNull();
    expect($("#notice-title").textContent).toBe("The weather map is not available on iOS");
  });
});
