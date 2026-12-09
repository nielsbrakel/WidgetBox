/**
 * Separator logic: the line's border and margins from the settings (docs/decisions.md D-030).
 * Pure. In the widget page this defines the global `Separator`; in Node (tests) it is a
 * CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Separator = api;
})(globalThis, () => {
  const STYLES = ["solid", "dashed", "dotted"];
  // A Map, so a setting named like an object property ("constructor") is not a color.
  const GREY = "var(--homey-color-mono-300, #b3b3b3)";
  const COLORS = new Map([
    ["default", GREY],
    ["blue", "var(--homey-color-blue-500, #0099ff)"],
    ["green", "var(--homey-color-green-500, #26c281)"],
    ["orange", "var(--homey-color-orange-500, #ff9500)"],
    ["red", "var(--homey-color-red-500, #ff3b30)"],
    ["purple", "var(--homey-color-purple-500, #a855f7)"],
  ]);

  /** The whole-number part of `value` in min..max, or `fallback` when it is not a number. */
  const clampInt = (value, min, max, fallback) => {
    const number = Number.parseInt(String(value), 10);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  };

  /**
   * The line as CSS: `border` for its top border and `margin` for the space left and right.
   * Unknown values fall back to a 1 px solid theme grey line with 16 px margins.
   * @param {Record<string, unknown>} settings
   */
  const readConfig = (settings) => {
    const thickness = clampInt(settings.thickness, 1, 4, 1);
    const style = STYLES.find((name) => name === settings.style) ?? "solid";
    const color = COLORS.get(String(settings.color)) ?? GREY;
    return {
      border: `${thickness}px ${style} ${color}`,
      margin: `0 ${clampInt(settings.margin, 0, 200, 16)}px`,
    };
  };

  return { readConfig };
});
