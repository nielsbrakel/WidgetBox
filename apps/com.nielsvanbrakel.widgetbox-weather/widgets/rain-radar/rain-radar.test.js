import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const RainRadar = createRequire(import.meta.url)("./public/rain-radar.js");

const MINUTE = 60 * 1000;

describe("imageSize", () => {
  it.each([
    [0, 1, 256],
    [200, 1, 256],
    [256, 1, 256],
    [257, 1, 512],
    [300, 2, 768],
    [256, 2, 512],
    [384, 2, 768],
    [500, 2, 768],
    [1000, 3, 768],
    [300, undefined, 512],
    [300, 0, 512],
  ])("is the smallest image of at least %d px at %j dppx: %d", (width, ratio, size) => {
    expect(RainRadar.imageSize(width, ratio)).toBe(size);
  });
});

describe("imageUrl", () => {
  it("asks Buienradar for a square, branded image", () => {
    const url = new URL(RainRadar.imageUrl(512, 0));
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://image.buienradar.nl/2.0/image/single/RadarMapRainNL",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      width: "512",
      height: "512",
      renderBackground: "True",
      renderBranding: "True",
      renderText: "True",
      t: "0",
    });
  });

  it("changes once per 5 minutes, so the browser cache serves repeats", () => {
    const t = (now) => new URL(RainRadar.imageUrl(256, now)).searchParams.get("t");
    expect(t(5 * MINUTE - 1)).toBe("0");
    expect(t(5 * MINUTE)).toBe("1");
    expect(t(Date.UTC(2026, 9, 2, 10, 12))).toBe(
      String(Math.floor(Date.UTC(2026, 9, 2, 10, 12) / (5 * MINUTE))),
    );
  });
});

describe("refreshDelay", () => {
  it.each([
    [0, 0, 5 * MINUTE],
    [0, 2 * MINUTE, 3 * MINUTE],
    [0, 5 * MINUTE, 0],
    [0, 60 * MINUTE, 0],
  ])("after an attempt at %d, at %d waits %d ms", (lastAttempt, now, delay) => {
    expect(RainRadar.refreshDelay(lastAttempt, now)).toBe(delay);
  });
});

describe("failure", () => {
  it("keeps the last image and says it is stale once one loaded", () => {
    expect(RainRadar.failure(Date.UTC(2026, 9, 2, 8, 9))).toEqual({ kind: "stale" });
  });

  it("shows the error before any image loaded", () => {
    expect(RainRadar.failure(0)).toEqual({ kind: "error", key: "common.error" });
  });
});

describe("offlineStatus", () => {
  it("says since when the image is the last good one, in the device's time zone", () => {
    expect(RainRadar.offlineStatus(Date.UTC(2026, 9, 2, 8, 9), "nl")).toEqual({
      key: "common.offline",
      tokens: { time: "10:09" },
    });
  });
});
