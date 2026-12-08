import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const RainRadar5day = createRequire(import.meta.url)("./public/rain-radar-5day.js");

const MINUTE = 60 * 1000;

describe("fit", () => {
  it("scales the 256 × 406 gadget to the width and adds the footer and padding", () => {
    expect(RainRadar5day.fit(256, 0)).toEqual({
      width: 256,
      scale: 1,
      frameHeight: 406,
      height: 428,
    });
    expect(RainRadar5day.fit(128, 0)).toEqual({
      width: 128,
      scale: 0.5,
      frameHeight: 203,
      height: 225,
    });
    expect(RainRadar5day.fit(300, 16)).toEqual({
      width: 300,
      scale: 300 / 256,
      frameHeight: 476,
      height: 476 + 22 + 16,
    });
  });

  it("caps the width at 360 px so the gadget does not get blurry", () => {
    expect(RainRadar5day.fit(720, 0)).toEqual({
      width: 360,
      scale: 360 / 256,
      frameHeight: 571,
      height: 593,
    });
    expect(RainRadar5day.fit(360, 0).width).toBe(360);
  });

  it("rounds the frame height to whole pixels", () => {
    expect(RainRadar5day.fit(100, 0).frameHeight).toBe(159); // 158.59
    expect(RainRadar5day.fit(101, 0).frameHeight).toBe(160); // 160.18
  });

  it("is null without a width", () => {
    expect(RainRadar5day.fit(0, 0)).toBeNull();
  });
});

describe("gadgetUrl", () => {
  it("loads Buienradar's gadget with a stamp that changes every 15 minutes", () => {
    expect(RainRadar5day.gadgetUrl(0)).toBe(
      "https://gadgets.buienradar.nl/gadget/radarfivedays?t=0",
    );
    expect(RainRadar5day.gadgetUrl(15 * MINUTE - 1)).toMatch(/\?t=0$/);
    expect(RainRadar5day.gadgetUrl(15 * MINUTE)).toMatch(/\?t=1$/);
  });
});

describe("refreshDelay", () => {
  it.each([
    [1000, 1000, 15 * MINUTE],
    [1000, 1000 + 10 * MINUTE, 5 * MINUTE],
    [1000, 1000 + 15 * MINUTE, 0],
    [1000, 1000 + 60 * MINUTE, 0],
  ])("after a load at %d, at %d waits %d ms", (lastLoad, now, delay) => {
    expect(RainRadar5day.refreshDelay(lastLoad, now)).toBe(delay);
  });

  it("tries again after 5 minutes when it never loaded", () => {
    expect(RainRadar5day.refreshDelay(0, 123456789)).toBe(5 * MINUTE);
  });
});

describe("failure", () => {
  it("keeps the last gadget and says it is stale once one loaded", () => {
    expect(RainRadar5day.failure(Date.UTC(2026, 9, 2, 8, 9))).toEqual({ kind: "stale" });
  });

  it("shows the error before any gadget loaded", () => {
    expect(RainRadar5day.failure(0)).toEqual({ kind: "error", key: "common.error" });
  });
});

describe("status", () => {
  const lastLoad = Date.UTC(2026, 9, 2, 8, 9);

  it.each([
    [false, "common.updated"],
    [true, "common.offline"],
  ])("failed %j: %s with the last load's time", (failed, key) => {
    expect(RainRadar5day.status(lastLoad, failed, "en")).toEqual({
      key,
      tokens: { time: "10:09" },
    });
  });
});
