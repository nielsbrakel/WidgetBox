import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const G = require("./public/scene-geometry.js");
const E = require("./public/engine.js");

// A 480 × 360 tank with the sand starting at 80 % of the height, as art-biomes.js draws it.
const frame = { W: 480, H: 360, sandY: 288 };
const DEPTH = frame.H - frame.sandY;

describe("sizes", () => {
  it("scales decor to the tank height and the unit to the smaller side", () => {
    expect(G.scale(frame)).toBe(1);
    expect(G.scale({ ...frame, H: 720 })).toBe(2);
    expect(G.unit(frame)).toBeCloseTo(480 * 0.12);
    expect(G.unit({ W: 1000, H: 300, sandY: 240 })).toBeCloseTo(400 * 0.12);
  });

  it("pads touch targets to at least 16 px", () => {
    expect(G.hitPad(frame)).toBeCloseTo(480 * 0.12 * 0.45);
    expect(G.hitPad({ W: 100, H: 60, sandY: 48 })).toBe(16);
  });

  it("draws algae larger the more it has grown", () => {
    expect(G.algaeR(frame, { max: 1 })).toBeCloseTo(57.6 * 0.56);
    expect(G.algaeR(frame, { max: 3 })).toBeCloseTo(57.6 * 0.84);
  });
});

describe("decorPos", () => {
  it("puts a piece at its own x, in its layer's band of sand, staggered by its id", () => {
    const p = G.decorPos(frame, { id: "d1", x: 0.25, row: "mid" });
    expect(p).toEqual({ x: 120, y: 315.74736, scale: 1.0878336000000002 });
    for (const row of ["back", "mid", "front"]) {
      const { y } = G.decorPos(frame, { id: "d1", x: 0, row });
      const band = G.ROWS[row];
      expect(y).toBeGreaterThanOrEqual(frame.sandY + DEPTH * (band.y - band.spread / 2));
      expect(y).toBeLessThanOrEqual(frame.sandY + DEPTH * (band.y + band.spread / 2));
    }
  });

  it("stands a piece in an unknown layer at the back", () => {
    expect(G.decorPos(frame, { id: "d1", x: 0.25, row: "nowhere" })).toEqual(
      G.decorPos(frame, { id: "d1", x: 0.25, row: "back" }),
    );
  });

  it("staggers pieces with different ids apart", () => {
    const ys = ["a", "b", "c", "d"].map((id) => G.decorPos(frame, { id, x: 0, row: "mid" }).y);
    expect(new Set(ys).size).toBeGreaterThan(1);
  });
});

describe("layerPoint and decorBox", () => {
  it("marks a layer at its depth without stagger", () => {
    expect(G.layerPoint(frame, "front", 0.5)).toEqual({ x: 240, y: 288 + 72 * 0.8, scale: 1 });
    expect(G.layerPoint(frame, "nowhere", 0)).toEqual(G.layerPoint(frame, "back", 0));
  });

  it("draws the middle layer's guide 1.12 times the tank's scale", () => {
    const tall = { W: 480, H: 720, sandY: 576 };
    expect(G.layerPoint(tall, "mid", 0.5).scale).toBeCloseTo(2 * 1.12);
  });

  it("boxes a piece from its foot upwards, centred on its x", () => {
    const d = { id: "d1", x: 0.25, row: "mid" };
    const p = G.decorPos(frame, d);
    expect(G.decorBox(frame, d, { w: 20, h: 40 })).toEqual({
      x: p.x - (20 * p.scale) / 2,
      y: p.y - 40 * p.scale,
      w: 20 * p.scale,
      h: 40 * p.scale,
    });
  });

  it("orders a layer's decor back to front", () => {
    const decor = ["a", "b", "c", "d", "e"].map((id) => ({ id, x: 0.5, row: "mid" }));
    decor.push({ id: "f", x: 0.5, row: "front" });
    const order = G.layerDecor(frame, decor, "mid");
    expect(order.map(({ d }) => d.row)).toEqual(["mid", "mid", "mid", "mid", "mid"]);
    const ys = order.map(({ p }) => p.y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(order[0].p).toEqual(G.decorPos(frame, order[0].d));
  });
});

describe("dropPos: coins fall in and lie on the sand", () => {
  const coin = { id: "c1", x: 0.5 };
  const BASE = 315.99608381498604;
  const wobble = (t) => Math.sin(t * 2 + 0.5 * 20) * 1.2;

  it("lies on the sand at once when it was seen at -Infinity (already in the tank)", () => {
    for (const t of [0, 0.1, 12]) {
      const p = G.dropPos(frame, coin, -Infinity, t);
      expect(p.y).toBeGreaterThan(frame.sandY);
      expect(p.y).toBeCloseTo(BASE + wobble(t), 10);
    }
  });

  it("starts at mid-height when it appears and lands after 0.8 s, faster towards the end", () => {
    expect(G.dropPos(frame, coin, 5, 5)).toEqual({ x: 240, y: frame.H * 0.45 + wobble(5) });
    const half = G.dropPos(frame, coin, 5, 5.4).y - wobble(5.4);
    expect(half).toBeCloseTo(frame.H * 0.45 + (BASE - frame.H * 0.45) * 0.25, 10);
    expect(G.dropPos(frame, coin, 5, 5.8).y).toBeCloseTo(BASE + wobble(5.8), 10);
    expect(G.dropPos(frame, coin, 5, 9).y).toBeCloseTo(BASE + wobble(9), 10);
  });

  it("counts a coin never seen as seen at time 0", () => {
    expect(G.dropPos(frame, coin, undefined, 0.4)).toEqual(G.dropPos(frame, coin, 0, 0.4));
  });

  it("rests each coin at its own depth in the front half of the sand", () => {
    for (const id of ["a", "b", "c", "d"]) {
      const { y } = G.dropPos(frame, { id, x: 0 }, -Infinity, 0);
      expect(y).toBeGreaterThanOrEqual(frame.sandY + DEPTH * 0.32 - 1.2);
      expect(y).toBeLessThanOrEqual(frame.sandY + DEPTH * 0.62 + 1.2);
    }
  });
});

describe("debrisPos and eggPos", () => {
  it("puts debris at its own depth near the back of the sand", () => {
    expect(G.debrisPos(frame, { id: "j1", x: 0.1 })).toEqual({ x: 48, y: 308.06206809924913 });
    expect(G.debrisPos(frame, { id: "j1", x: 0.1 }).y).toBe(
      frame.sandY + DEPTH * (0.2 + E.rand("j1", "dy") * 0.15),
    );
  });

  it("lays eggs just below the sand line", () => {
    expect(G.eggPos(frame, { x: 0.75 })).toEqual({ x: 360, y: 288 + 72 * 0.12 });
  });
});

describe("REQ-AQ-009 hitTest", () => {
  const at = (type, id, x, y, r = 10) => ({ type, id, x, y, r });

  it("takes the nearest target within reach of the first group that has one", () => {
    const groups = [
      [at("drop", "far", 100, 100), at("drop", "near", 104, 100)],
      [at("egg", "e", 102, 100)],
    ];
    expect(G.hitTest(103, 100, groups, [])).toEqual({ type: "drop", id: "near", x: 104, y: 100 });
    const nearFirst = [[at("drop", "near", 104, 100), at("drop", "far", 100, 100)]];
    expect(G.hitTest(103, 100, nearFirst, []).id).toBe("near");
  });

  it("takes the first of two targets at the same distance", () => {
    const groups = [[at("drop", "left", 96, 100), at("drop", "right", 104, 100)]];
    expect(G.hitTest(100, 100, groups, []).id).toBe("left");
  });

  it("lets an earlier group win over a closer target in a later one", () => {
    const groups = [[at("drop", "d", 108, 100)], [at("egg", "e", 100, 100)]];
    expect(G.hitTest(100, 100, groups, []).type).toBe("drop");
    expect(G.hitTest(100, 100, [[], [at("egg", "e", 100, 100)]], []).type).toBe("egg");
  });

  it("reaches exactly as far as a target's radius", () => {
    expect(G.hitTest(110, 100, [[at("drop", "d", 100, 100)]], []).type).toBe("drop");
    expect(G.hitTest(110.01, 100, [[at("drop", "d", 100, 100)]], []).type).toBe("water");
  });

  it("then takes the first decor box that holds the point, else water", () => {
    const boxes = [
      { id: "front", box: { x: 0, y: 0, w: 10, h: 10 } },
      { id: "back", box: { x: 0, y: 0, w: 50, h: 50 } },
    ];
    expect(G.hitTest(5, 5, [[]], boxes)).toEqual({ type: "decor", id: "front", x: 5, y: 0 });
    expect(G.hitTest(10, 10, [], boxes).id).toBe("front");
    expect(G.hitTest(20, 50, [], boxes)).toEqual({ type: "decor", id: "back", x: 25, y: 0 });
    expect(G.hitTest(51, 5, [], boxes)).toEqual({ type: "water", x: 51, y: 5 });
    expect(G.hitTest(5, -1, [], boxes)).toEqual({ type: "water", x: 5, y: -1 });
  });

  it("counts a box's edges as inside it", () => {
    const boxes = [{ id: "rock", box: { x: 10, y: 20, w: 30, h: 40 } }];
    const hit = (x, y) => G.hitTest(x, y, [], boxes).type;
    expect([hit(10, 30), hit(40, 30), hit(20, 20), hit(20, 60)]).toEqual(Array(4).fill("decor"));
    expect([hit(9.9, 30), hit(40.1, 30), hit(20, 19.9), hit(20, 60.1)]).toEqual(
      Array(4).fill("water"),
    );
  });

  it("goes through the groups before any decor", () => {
    const boxes = [{ id: "rock", box: { x: 0, y: 0, w: 50, h: 50 } }];
    expect(G.hitTest(5, 5, [[at("fish", "f", 6, 6)]], boxes).type).toBe("fish");
  });
});

describe("REQ-AQ-011 eel body along a path", () => {
  const path = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it("places points at equal spacing along the path from a start distance", () => {
    expect(G.walkPath(path, 0, 3, 5)).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
    ]);
    const bent = G.walkPath(path, 8, 3, 4);
    expect(bent[0]).toEqual({ x: 8, y: 0 });
    expect(bent[1].x).toBeCloseTo(10);
    expect(bent[1].y).toBeCloseTo(2);
    expect(bent[2].y).toBeCloseTo(6);
  });

  it("carries on straight past the end of the path", () => {
    const pts = G.walkPath(path, 15, 3, 5);
    expect(pts[0]).toEqual({ x: 10, y: 5 });
    expect(pts[1]).toEqual({ x: 10, y: 10 });
    expect(pts[2]).toEqual({ x: 10, y: 15 });
  });

  it("measures a path's length", () => {
    expect(G.pathLength(path)).toBe(20);
    expect(G.pathLength([{ x: 1, y: 1 }])).toBe(0);
  });
});

describe("REQ-AQ-011 eel through the cave opening", () => {
  const body = Array.from({ length: 5 }, (_, i) => ({ x: i * 10, y: 0 }));

  it("draws the head end in front when the head is out", () => {
    const cut = G.eelCut(body, 15, 10, true);
    expect(cut.from).toBe(0);
    expect(cut.pts).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 15, y: 0 },
    ]);
  });

  it("draws the tail end in front when the head is in", () => {
    const cut = G.eelCut(body, 15, 10, false);
    expect(cut.from).toBe(1);
    expect(cut.pts).toEqual([
      { x: 15, y: 0 },
      { x: 20, y: 0 },
      { x: 30, y: 0 },
      { x: 40, y: 0 },
    ]);
  });

  it("draws nothing in front when the whole body is on the inside", () => {
    expect(G.eelCut(body, 0, 10, true).pts).toEqual([]);
    expect(G.eelCut(body, 45, 10, false).pts).toEqual([]);
  });

  it("draws the whole body in front once it is all out", () => {
    expect(G.eelCut(body, 45, 10, true).pts).toEqual(body);
    expect(G.eelCut(body, 0, 10, false).pts).toEqual(body);
  });

  it("moves the head towards the peek target no faster than it can swim", () => {
    expect(G.approach(0, 10, 0.5, 2)).toBe(2);
    expect(G.approach(10, 0, 0.5, 2)).toBe(8);
    expect(G.approach(0, 1, 0.5, 100)).toBe(0.5);
    expect(G.approach(1, 1, 0.5, 2)).toBe(1);
  });
});
