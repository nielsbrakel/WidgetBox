/**
 * 5-day radar logic: how to scale Buienradar's fixed-size gadget, when to reload it and what the
 * status says (docs/decisions.md D-030). Pure functions; the current time is passed in. Loaded by
 * index.html after vendor/widget-kit.js (global `RainRadar5day`) and by the unit tests with
 * require().
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.RainRadar5day = factory(root.WidgetKit);
})(globalThis, (/** @type {typeof import("./vendor/widget-kit.js")} */ kit) => {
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

  /**
   * A failed load keeps the last gadget with an offline status; before any gadget loaded
   * (`lastLoad` is 0) it shows the error.
   * @param {number} lastLoad
   */
  const failure = (lastLoad) => kit.failureView(null, lastLoad > 0, {}, "common.error");

  /**
   * The footer status: when the gadget last loaded, and whether the latest reload failed.
   * @param {number} lastLoad
   * @param {boolean} failed
   * @param {string} language
   */
  const status = (lastLoad, failed, language) => ({
    key: failed ? "common.offline" : "common.updated",
    tokens: { time: kit.formatClock(lastLoad, language) },
  });

  return { GADGET_HEIGHT, GADGET_WIDTH, failure, fit, gadgetUrl, refreshDelay, status };
});
