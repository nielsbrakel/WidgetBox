/**
 * Rain radar logic: which image to load and when (docs/decisions.md D-030). Pure functions; the
 * current time is passed in. In the widget page this defines the global `RainRadar`; in Node
 * (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RainRadar = api;
})(globalThis, () => {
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

  return { imageSize, imageUrl, refreshDelay };
});
