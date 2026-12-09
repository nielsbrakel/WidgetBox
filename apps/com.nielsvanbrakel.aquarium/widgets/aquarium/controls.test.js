import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const C = require("./public/controls.js");

describe("REQ-AQ-010 settings", () => {
  it("follows the time of day unless the setting says day or night", () => {
    expect(C.readSettings({}).lightMode).toBe("auto");
    expect(C.readSettings({ dayNight: "" }).lightMode).toBe("auto");
    expect(C.readSettings({ dayNight: "night" }).lightMode).toBe("night");
  });

  it("saves battery only when the motion setting asks for it", () => {
    expect(C.readSettings({ motion: "battery" }).battery).toBe(true);
    expect(C.readSettings({ motion: "smooth" }).battery).toBe(false);
    expect(C.readSettings({}).battery).toBe(false);
  });

  it("reads missing settings as the defaults", () => {
    expect(C.readSettings(null)).toEqual({ lightMode: "auto", battery: false });
  });
});

describe("REQ-AQ-010 frame rate", () => {
  it("runs at 60 fps while someone plays and at 30 once the tank is left alone for 20 s", () => {
    expect(C.frameRate(false, 0)).toBe(60);
    expect(C.frameRate(false, 20000)).toBe(60);
    expect(C.frameRate(false, 20001)).toBe(30);
  });

  it("stays at 30 fps with Battery saver, played or not", () => {
    expect(C.frameRate(true, 0)).toBe(30);
    expect(C.frameRate(true, 60000)).toBe(30);
  });
});

describe("REQ-AQ-001 what counts as a tap", () => {
  const down = { x: 100, y: 100, t: 1000, id: 1 };

  it("accepts a short press that stays within 14 px", () => {
    expect(C.isTap(down, { x: 100, y: 100, t: 1100, id: 1 })).toBe(true);
    expect(C.isTap(down, { x: 114, y: 100, t: 1800, id: 1 })).toBe(true);
  });

  it("refuses a drag, a long press, another finger, or a lift without a press", () => {
    expect(C.isTap(down, { x: 111, y: 109, t: 1100, id: 1 })).toBe(false);
    expect(C.isTap(down, { x: 100, y: 100, t: 1801, id: 1 })).toBe(false);
    expect(C.isTap(down, { x: 100, y: 100, t: 1100, id: 2 })).toBe(false);
    expect(C.isTap(null, { x: 100, y: 100, t: 1100, id: 1 })).toBe(false);
  });
});

describe("REQ-AQ-001 placing decor", () => {
  it("places and moves decor in the place and move modes, whatever is under the finger", () => {
    expect(C.placing("place")).toBe(true);
    expect(C.placing("move")).toBe(true);
    for (const mode of ["look", "feed", "play"]) expect(C.placing(mode)).toBe(false);
  });

  it("keeps decor off the glass: 3 % to 97 % of the width", () => {
    expect(C.placeX(240, 480)).toBe(0.5);
    expect(C.placeX(0, 480)).toBe(0.03);
    expect(C.placeX(480, 480)).toBe(0.97);
    expect(C.placeX(14.4, 480)).toBeCloseTo(0.03);
    expect(C.placeX(20, 480)).toBeCloseTo(20 / 480);
    expect(C.placeX(460, 480)).toBeCloseTo(460 / 480);
  });
});

describe("REQ-AQ-009 what a tap does", () => {
  it("collects a coin in every mode", () => {
    for (const mode of ["look", "feed", "play"]) expect(C.tapAction(mode, "drop")).toBe("collect");
  });

  it("does the chore under the finger in every mode", () => {
    for (const mode of ["look", "feed", "play"]) {
      expect(C.tapAction(mode, "egg")).toBe("hatch");
      expect(C.tapAction(mode, "algae")).toBe("scrub");
      expect(C.tapAction(mode, "debris")).toBe("vacuum");
    }
  });

  it("drops food or a toy anywhere else while feeding or playing", () => {
    for (const hit of ["fish", "decor", "water"]) {
      expect(C.tapAction("feed", hit)).toBe("feed");
      expect(C.tapAction("play", hit)).toBe("toy");
    }
  });

  it("opens a fish's or a decor's card, or ripples the water, when just looking", () => {
    expect(C.tapAction("look", "fish")).toBe("fish");
    expect(C.tapAction("look", "decor")).toBe("decor");
    expect(C.tapAction("look", "water")).toBe("water");
  });
});

describe("REQ-AQ-009 coins that come along", () => {
  const pos = (d) => ({ x: d.x, y: d.y });
  const drops = [
    { id: 1, x: 100, y: 300 },
    { id: 2, x: 157, y: 300 },
    { id: 3, x: 158, y: 300 },
    { id: 4, x: 100, y: 342 },
    { id: 5, x: 400, y: 300 },
  ];

  it("takes the tapped coin and every coin closer than 12 % of the tank's width", () => {
    // 12 % of 480 is 57.6 px.
    const near = C.coinsNear(drops, { id: 1, x: 100, y: 300 }, 480, pos);
    expect(near.map((d) => d.id)).toEqual([1, 2, 4]);
  });

  it("leaves a coin exactly at the edge of the reach", () => {
    // 12 % of 500 is 60 px.
    const edge = [
      { id: 1, x: 100, y: 300 },
      { id: 2, x: 160, y: 300 },
      { id: 3, x: 159.9, y: 300 },
    ];
    const near = C.coinsNear(edge, { id: 1, x: 100, y: 300 }, 500, pos);
    expect(near.map((d) => d.id)).toEqual([1, 3]);
  });

  it("always takes the tapped coin, even when the finger landed beside it", () => {
    const near = C.coinsNear(drops, { id: 5, x: 0, y: 0 }, 480, pos);
    expect(near.map((d) => d.id)).toEqual([5]);
  });
});

describe("REQ-AQ-002 which refusals are shown", () => {
  it("shows a refusal the player can act on", () => {
    expect(C.showsError("coins", false)).toBe(true);
  });

  it("keeps quiet about refusals that explain themselves, and when asked to", () => {
    for (const code of ["gone", "tired", "noBits", "invalid", "notReady", "unknown"]) {
      expect(C.showsError(code, false)).toBe(false);
    }
    expect(C.showsError("coins", true)).toBe(false);
  });
});
