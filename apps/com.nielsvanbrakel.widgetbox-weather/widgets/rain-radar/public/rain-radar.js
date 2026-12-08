/**
 * Rain radar logic: which image to load and when, and what a failed load shows
 * (docs/decisions.md D-030). Pure functions; the current time is passed in. Loaded by index.html
 * after vendor/widget-kit.js (global `RainRadar`) and by the unit tests with require().
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.RainRadar = factory(root.WidgetKit);
})(globalThis, (/** @type {typeof import("./vendor/widget-kit.js")} */ kit) => {
  const IMAGE_URL = "https://image.buienradar.nl/2.0/image/single/RadarMapRainNL";
  const REFRESH_MS = 5 * 60 * 1000;
  const SIZES = [256, 512, 768];

  /** Smallest image size that is sharp at `width` CSS pixels and the device's pixel density. */
  const imageSize = (width, pixelRatio) => {
    const pixels = width * (pixelRatio || 1);
    return SIZES.find((size) => size >= pixels) ?? SIZES[SIZES.length - 1];
  };

  /** The URL only changes once per refresh period, so the browser cache can be used. */
  const imageUrl = (size, now) => {
    const params = new URLSearchParams({
      width: String(size),
      height: String(size),
      renderBackground: "True",
      renderBranding: "True",
      renderText: "True",
      t: String(Math.floor(now / REFRESH_MS)),
    });
    return `${IMAGE_URL}?${params}`;
  };

  /** How long to wait before the next image, counted from the last attempt. */
  const refreshDelay = (lastAttempt, now) => Math.max(lastAttempt + REFRESH_MS - now, 0);

  /**
   * A failed load keeps the last image with an offline badge; before any image loaded (`lastLoad`
   * is 0) it shows the error.
   * @param {number} lastLoad
   */
  const failure = (lastLoad) => kit.failureView(null, lastLoad > 0, {}, "common.error");

  /**
   * The offline badge: since when the image is the last good one.
   * @param {number} lastLoad
   * @param {string} language
   */
  const offlineStatus = (lastLoad, language) => ({
    key: "common.offline",
    tokens: { time: kit.formatClock(lastLoad, language) },
  });

  return { failure, imageSize, imageUrl, offlineStatus, refreshDelay };
});
