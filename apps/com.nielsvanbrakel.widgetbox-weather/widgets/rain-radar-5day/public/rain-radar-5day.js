/**
 * 5-day radar logic: how to scale Buienradar's fixed-size gadget and when to reload it
 * (docs/decisions.md D-030). Pure functions; the current time is passed in. In the widget page
 * this defines the global `RainRadar5day`; in Node (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RainRadar5day = api;
})(globalThis, () => {
  const GADGET_URL = "https://gadgets.buienradar.nl/gadget/radarfivedays";
  const GADGET_WIDTH = 256;
  const GADGET_HEIGHT = 406;
  const MAX_WIDTH = 360;
  const FOOTER_HEIGHT = 22;
  const REFRESH_MS = 15 * 60 * 1000;

  /**
   * Scales the gadget to the `available` width, capped so it does not get blurry. `height` is
   * the widget's, with the footer and the body's vertical padding `padY`. Null without a width.
   */
  const fit = (available, padY) => {
    const width = Math.min(available, MAX_WIDTH);
    if (width === 0) return null;
    const scale = width / GADGET_WIDTH;
    const frameHeight = Math.round(GADGET_HEIGHT * scale);
    return { width, scale, frameHeight, height: frameHeight + FOOTER_HEIGHT + padY };
  };

  /** The gadget's URL; the stamp changes once per refresh period, so a reload is not cached. */
  const gadgetUrl = (now) => {
    const params = new URLSearchParams({ t: String(Math.floor(now / REFRESH_MS)) });
    return `${GADGET_URL}?${params}`;
  };

  /** How long to wait before the next reload; a third of the period when it never loaded. */
  const refreshDelay = (lastLoad, now) =>
    lastLoad ? Math.max(lastLoad + REFRESH_MS - now, 0) : REFRESH_MS / 3;

  return { GADGET_HEIGHT, GADGET_WIDTH, fit, gadgetUrl, refreshDelay };
});
