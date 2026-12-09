/*
 * Aquarium scene geometry: where things in the tank stand and what a tap hits, from the tank's
 * size and the ids alone. scene.js keeps the agents, the canvas and the clock and asks this
 * module for positions; tests check them without a canvas (docs/decisions.md D-031).
 *
 * A frame is { W, H, sandY } in CSS pixels: the tank's width and height and where the sand
 * starts. Times are scene seconds.
 */
((root, factory) => {
  if (typeof module === "object" && module.exports)
    module.exports = factory(require("./engine.js"));
  else root.AquaSceneGeometry = factory(root.AquaEngine);
})(typeof self !== "undefined" ? self : this, (E) => {
  "use strict";

  /** @typedef {{ W: number, H: number, sandY: number }} Frame */
  /** @typedef {{ x: number, y: number, w: number, h: number }} Box */

  // Where each decor layer stands on the sand (0 waterline .. 1 front glass) and how big it is.
  // spread staggers pieces within a layer so a densely planted tank doesn't stand in a line.
  const ROWS = {
    back: { y: 0.1, scale: 1.1, spread: 0.12 },
    mid: { y: 0.45, scale: 1.12, spread: 0.18 },
    front: { y: 0.8, scale: 1, spread: 0.14 },
  };
  const LAYER_ORDER = ["back", "mid", "front"];
  // A new coin falls from mid-height onto the sand in this many seconds.
  const DROP_FALL = 0.8;

  /** @param {string} row */
  const rowOf = (row) => ROWS[/** @type {keyof typeof ROWS} */ (row)] || ROWS.back;

  /** Decor scale: 1 at a 360 px tall tank. */
  const scale = (/** @type {Frame} */ f) => f.H / 360;

  /** The size most things in the tank are measured in. */
  const unit = (/** @type {Frame} */ f) => Math.min(f.W, (f.H * 4) / 3) * 0.12;

  /** How far from a small target a tap still counts, so coins stay easy to hit with a finger. */
  const hitPad = (/** @type {Frame} */ f) => Math.max(16, unit(f) * 0.45);

  /** Where a piece of decor stands: its own x, its layer's depth plus a small stagger. */
  function decorPos(
    /** @type {Frame} */ f,
    /** @type {{ id: string, x: number, row: string }} */ d,
  ) {
    const depth = f.H - f.sandY;
    const row = rowOf(d.row);
    const k = (E.hash(d.id) % 1000) / 1000 - 0.5;
    return {
      x: d.x * f.W,
      y: f.sandY + depth * (row.y + k * row.spread),
      scale: scale(f) * row.scale * (1 + k * 0.08),
    };
  }

  /** A point on a layer, without stagger: where the place guide is drawn. */
  function layerPoint(/** @type {Frame} */ f, /** @type {string} */ row, /** @type {number} */ x) {
    const r = rowOf(row);
    return {
      x: x * f.W,
      y: f.sandY + (f.H - f.sandY) * r.y,
      scale: scale(f) * r.scale,
    };
  }

  /**
   * The box a piece covers, from its foot upwards, for a piece of `size` ({ w, h } at scale 1).
   * @returns {Box}
   */
  function decorBox(
    /** @type {Frame} */ f,
    /** @type {{ id: string, x: number, row: string }} */ d,
    /** @type {{ w: number, h: number }} */ size,
  ) {
    const p = decorPos(f, d);
    const w = size.w * p.scale;
    const h = size.h * p.scale;
    return { x: p.x - w / 2, y: p.y - h, w, h };
  }

  /**
   * The decor of one layer with its positions, in drawing order: back to front.
   * @template {{ id: string, x: number, row: string }} D
   * @param {Frame} f
   * @param {D[]} decor
   * @param {string} row
   */
  function layerDecor(f, decor, row) {
    return decor
      .filter((d) => d.row === row)
      .map((d) => ({ d, p: decorPos(f, d) }))
      .sort((a, b) => a.p.y - b.p.y);
  }

  /**
   * Where a coin is at time `t`: it falls from mid-height for DROP_FALL seconds after it was
   * first seen (`seenAt`; never seen counts as 0, -Infinity lies on the sand at once), easing
   * in, and then rests at its own depth, bobbing a little.
   */
  function dropPos(
    /** @type {Frame} */ f,
    /** @type {{ id: string, x: number }} */ d,
    /** @type {number | undefined} */ seenAt,
    /** @type {number} */ t,
  ) {
    const depth = f.H - f.sandY;
    const base = f.sandY + depth * (0.32 + E.rand(d.id, "dy") * 0.3);
    const born = seenAt || 0;
    const k = Math.min(1, (t - born) / DROP_FALL);
    const from = f.H * 0.45;
    const y = from + (base - from) * (k * k);
    return { x: d.x * f.W, y: y + Math.sin(t * 2 + d.x * 20) * 1.2 };
  }

  /** Debris rests at its own depth near the back of the sand. */
  const debrisPos = (/** @type {Frame} */ f, /** @type {{ id: string, x: number }} */ d) => {
    const depth = f.H - f.sandY;
    return { x: d.x * f.W, y: f.sandY + depth * (0.2 + E.rand(d.id, "dy") * 0.15) };
  };

  /** A clutch of eggs lies just below the sand line. */
  const eggPos = (/** @type {Frame} */ f, /** @type {{ x: number }} */ e) => ({
    x: e.x * f.W,
    y: f.sandY + (f.H - f.sandY) * 0.12,
  });

  /** Algae grows larger the more hit points it can have. */
  const algaeR = (/** @type {Frame} */ f, /** @type {{ max: number }} */ a) =>
    unit(f) * (0.42 + 0.14 * a.max);

  /**
   * What a tap at (x, y) hits. `groups` are tappable things in order of precedence (coins, then
   * eggs, algae, debris and fish), each as { type, id, x, y, r }: the nearest within reach in the
   * first group that has one wins. Then the first decor box (front to back) that holds the
   * point, else the water.
   * @param {number} x
   * @param {number} y
   * @param {{ type: string, id: string, x: number, y: number, r: number }[][]} groups
   * @param {{ id: string, box: Box }[]} boxes
   */
  function hitTest(x, y, groups, boxes) {
    for (const group of groups) {
      /** @type {{ type: string, id: string, x: number, y: number } | null} */
      let best = null;
      let bestD = Infinity;
      for (const c of group) {
        const d = Math.hypot(x - c.x, y - c.y);
        if (d <= c.r && d < bestD) {
          bestD = d;
          best = { type: c.type, id: c.id, x: c.x, y: c.y };
        }
      }
      if (best) return best;
    }
    for (const { id, box: b } of boxes) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
        return { type: "decor", id, x: b.x + b.w / 2, y: b.y };
    }
    return { type: "water", x, y };
  }

  return {
    LAYER_ORDER,
    ROWS,
    algaeR,
    debrisPos,
    decorBox,
    decorPos,
    dropPos,
    eggPos,
    hitPad,
    hitTest,
    layerDecor,
    layerPoint,
    scale,
    unit,
  };
});
