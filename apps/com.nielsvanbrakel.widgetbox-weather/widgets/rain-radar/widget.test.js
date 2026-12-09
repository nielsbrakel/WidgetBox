import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-WTH-003 REQ-WTH-008 REQ-WTH-011 REQ-PLAT-015 rain-radar widget", () => {
  let images;

  beforeEach(() => {
    vi.useFakeTimers();
    images = [];
  });
  afterEach(() => vi.useRealTimers());

  function load() {
    return loadWidget(import.meta.dirname, {
      beforeReady(window) {
        window.Image = function createImage() {
          const image = window.document.createElement("img");
          images.push(image);
          return image;
        };
      },
    });
  }

  it("keeps the Buienradar branding and caches per 5-minute period", () => {
    const { Homey } = load();
    expect(Homey.ready).toHaveBeenCalledTimes(1);
    const url = new URL(images[0].src);
    expect(url.searchParams.get("renderBranding")).toBe("True");
    expect(url.searchParams.get("t")).toBe(String(Math.floor(Date.now() / 300000)));
  });

  it("swaps the image only after it loaded", () => {
    const { $ } = load();
    expect($("#radar").hidden).toBe(true);
    images[0].onload();
    expect($("#radar")).toBe(images[0]);
    expect($("#message").hidden).toBe(true);
  });

  it("keeps the last image and shows an offline badge when a refresh fails", async () => {
    const { $ } = load();
    images[0].onload();
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    images[1].onerror();
    expect($("#radar")).toBe(images[0]);
    expect($("#offline").hidden).toBe(false);
    expect($("#offline").textContent).toMatch(/^Offline/);

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    images[2].onload();
    expect($("#radar")).toBe(images[2]);
    expect($("#offline").hidden).toBe(true);
  });

  it("keeps an image that loaded in time", async () => {
    const { $ } = load();
    images[0].onload();
    await vi.advanceTimersByTimeAsync(20 * 1000);
    expect($("#radar").getAttribute("src")).toBe(images[0].src);
    expect($("#offline").hidden).toBe(true);
  });

  it("gives up on an image that hangs and tries again on schedule", async () => {
    const { $ } = load();
    images[0].onload();
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(images).toHaveLength(2);

    // The refresh never answers (flaky Wi-Fi): it is abandoned and the next one still runs.
    await vi.advanceTimersByTimeAsync(20 * 1000);
    expect(images[1].getAttribute("src")).toBeNull();
    expect($("#offline").hidden).toBe(false);
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(images).toHaveLength(3);
  });

  it("asks for the smallest image that is sharp at the width and pixel density", () => {
    const sizes = [];
    for (const [width, ratio] of [
      [200, 1],
      [300, 1],
      [300, 2],
      [500, 2],
    ]) {
      images = [];
      loadWidget(import.meta.dirname, {
        beforeReady(window) {
          Object.defineProperty(window.document.body, "clientWidth", { value: width });
          window.devicePixelRatio = ratio;
          window.Image = function createImage() {
            const image = window.document.createElement("img");
            images.push(image);
            return image;
          };
        },
      });
      sizes.push(new URL(images[0].src).searchParams.get("width"));
    }
    expect(sizes).toEqual(["256", "512", "768", "768"]);
    expect(images[0].src).toMatch(
      /^https:\/\/image\.buienradar\.nl\/2\.0\/image\/single\/RadarMapRainNL\?width=768&height=768&/,
    );
  });

  it("shows the loading text, then an error when the first image fails", () => {
    const { $ } = load();
    expect($("#message").textContent).toBe("Loading…");
    images[0].onerror();
    expect($("#message").textContent).toBe("Could not load weather data. Retrying automatically.");
    expect($("#offline").hidden).toBe(true);
  });

  it("describes the radar image once it loaded", () => {
    const { $ } = load();
    images[0].onload();
    expect($("#radar").alt).toBe("Rain radar map of the Netherlands");
    expect($("#radar").className).toBe("radar");
  });

  it("waits while hidden and loads again when shown after the interval", async () => {
    const { document, window } = load();
    images[0].onload();
    const setVisibility = (state) => {
      Object.defineProperty(window.document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new window.Event("visibilitychange"));
    };
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(images).toHaveLength(1);
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(0);
    expect(images).toHaveLength(2);

    // An image that finishes loading while hidden schedules nothing either.
    setVisibility("hidden");
    images[1].onload();
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(images).toHaveLength(2);
  });

  it("always shows the credit and opens it in a popup", () => {
    const { $, Homey } = load();
    $("#credit").click();
    expect(Homey.popup).toHaveBeenCalledWith("https://www.buienradar.nl");
  });
});
