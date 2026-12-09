/**
 * Header logic: the text and its look from the settings (docs/decisions.md D-030). Pure. In the
 * widget page this defines the global `Header`; in Node (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Header = api;
})(globalThis, () => {
  // Maps, so a setting named like an object property ("constructor") is not a known value.
  // Each size: the Homey font it uses, that font's fallback size and line height, and the widget
  // height that fits one line of it.
  const MEDIUM = { font: "large", px: 20, line: 28, height: 40 };
  const SIZES = new Map([
    ["xsmall", { font: "small", px: 14, line: 20, height: 24 }],
    ["small", { font: "default", px: 17, line: 24, height: 32 }],
    ["medium", MEDIUM],
    ["large", { font: "xlarge", px: 24, line: 32, height: 48 }],
    ["xlarge", { font: "xxlarge", px: 32, line: 40, height: 56 }],
  ]);
  const WEIGHTS = new Map([
    ["thin", "300"],
    ["normal", "normal"],
    ["bold", "bold"],
  ]);
  const ALIGNMENTS = ["left", "center", "right"];
  // "" leaves the color to the stylesheet: the Homey text color, light or dark.
  const COLORS = new Map([
    ["blue", "var(--homey-color-blue-500, #0099ff)"],
    ["green", "var(--homey-color-green-500, #26c281)"],
    ["orange", "var(--homey-color-orange-500, #ff9500)"],
    ["red", "var(--homey-color-red-500, #ff3b30)"],
    ["purple", "var(--homey-color-purple-500, #a855f7)"],
  ]);

  /**
   * The header as the page shows it: its text, the widget height and the CSS of the text.
   * Unknown values fall back to medium, bold, left-aligned text in the Homey text color.
   * @param {Record<string, unknown>} settings
   */
  const readConfig = (settings) => {
    const size = SIZES.get(String(settings.size)) ?? MEDIUM;
    return {
      text: String(settings.text || ""),
      height: size.height,
      fontSize: `var(--homey-font-size-${size.font}, ${size.px}px)`,
      lineHeight: `var(--homey-line-height-${size.font}, ${size.line}px)`,
      fontWeight: WEIGHTS.get(String(settings.fontWeight)) ?? "bold",
      textAlign: ALIGNMENTS.find((align) => align === settings.horizontalAlignment) ?? "left",
      color: COLORS.get(String(settings.color)) ?? "",
    };
  };

  return { readConfig };
});
