/*
 * Aquarium controls: what the widget's settings mean, what counts as a tap and what a tap does
 * in each mode. main.js reads the pointer, asks the scene what lies under the finger and carries
 * out the answer; the rules are here so tests can check them (docs/decisions.md D-031).
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AquaControls = factory();
})(typeof self !== "undefined" ? self : this, () => {
  "use strict";

  // A press that moves further or lasts longer than this is not a tap.
  const TAP_SLOP = 14;
  const TAP_MS = 800;
  // Without input for this long the tank is on display, not played with.
  const IDLE_MS = 20000;
  // Refusals the interface already explains (a card, a greyed button), so no toast.
  const SILENT_ERRORS = new Set(["gone", "tired", "noBits", "invalid", "notReady", "unknown"]);
  const CHORES = new Set(["egg", "algae", "debris"]);
  const CHORE_ACTION = { egg: "hatch", algae: "scrub", debris: "vacuum" };

  /**
   * @param {{ dayNight?: string, motion?: string } | null | undefined} settings
   * @returns {{ lightMode: string, battery: boolean }}
   */
  const readSettings = (settings) => ({
    lightMode: settings?.dayNight || "auto",
    battery: settings?.motion === "battery",
  });

  /**
   * Smooth motion while someone is playing; save battery when the tank is just on display.
   * @param {boolean} battery  Battery saver is on
   * @param {number} sinceInput  milliseconds since the last tap
   */
  const frameRate = (battery, sinceInput) => (battery || sinceInput > IDLE_MS ? 30 : 60);

  /**
   * @typedef {{ x: number, y: number, t: number, id: number }} Press
   * @param {Press | null} down
   * @param {Press} up
   */
  const isTap = (down, up) =>
    down !== null &&
    down.id === up.id &&
    Math.hypot(up.x - down.x, up.y - down.y) <= TAP_SLOP &&
    up.t - down.t <= TAP_MS;

  /** @param {string} mode */
  const placing = (mode) => mode === "place" || mode === "move";

  /**
   * Where along the tank a piece of decor goes, as a fraction of the width, off the glass.
   * @param {number} x  @param {number} width
   */
  const placeX = (x, width) => Math.max(0.03, Math.min(0.97, x / width));

  /**
   * What a tap does outside the place and move modes. Coins and chores stay tappable while
   * feeding or playing; only the rest of the water drops food or a toy.
   * @param {string} mode  look, feed or play
   * @param {string} hit  what lies under the finger (scene-geometry.js hitTest)
   * @returns {string} collect, hatch, scrub, vacuum, feed, toy, fish, decor or water
   */
  const tapAction = (mode, hit) => {
    if (hit === "drop") return "collect";
    if (CHORES.has(hit)) return CHORE_ACTION[/** @type {keyof typeof CHORE_ACTION} */ (hit)];
    if (mode === "feed") return "feed";
    if (mode === "play") return "toy";
    // fish, decor or water
    return hit;
  };

  /**
   * The tapped coin and the coins lying close to it, which come along.
   * @template {{ id: unknown }} D
   * @param {D[]} drops
   * @param {{ id: unknown, x: number, y: number }} hit
   * @param {number} width  the tank's width
   * @param {(drop: D) => { x: number, y: number }} posOf
   */
  const coinsNear = (drops, hit, width, posOf) => {
    const reach = width * 0.12;
    return drops.filter((d) => {
      const p = posOf(d);
      return d.id === hit.id || Math.hypot(p.x - hit.x, p.y - hit.y) < reach;
    });
  };

  /** @param {string} error  @param {boolean} [quiet] */
  const showsError = (error, quiet) => !quiet && !SILENT_ERRORS.has(error);

  return { coinsNear, frameRate, isTap, placeX, placing, readSettings, showsError, tapAction };
});
