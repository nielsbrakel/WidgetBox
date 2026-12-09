/**
 * Spacer logic: the height from the settings (docs/decisions.md D-030). Pure. In the widget page
 * this defines the global `Spacer`; in Node (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Spacer = api;
})(globalThis, () => {
  // At least 8 px so the spacer stays findable in edit mode.
  const HEIGHT = { min: 8, max: 200, fallback: 32 };

  /**
   * The widget height in pixels: the setting in 8..200, 32 when it is not a number.
   * @param {Record<string, unknown>} settings
   */
  const readConfig = (settings) => {
    const height = Number.parseInt(String(settings.height), 10);
    return {
      height: Number.isFinite(height)
        ? Math.min(HEIGHT.max, Math.max(HEIGHT.min, height))
        : HEIGHT.fallback,
    };
  };

  return { readConfig };
});
