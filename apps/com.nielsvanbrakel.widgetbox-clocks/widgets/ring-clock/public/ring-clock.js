/**
 * Ring clock logic: the settings, the rings and how far each is filled. No DOM, no clock:
 * callers pass a reading from WidgetKit.readClock(). The rings are circles in a 100 x 100 SVG
 * around 50,50, filled clockwise from 12 o'clock with a stroke dash.
 * Loaded by index.html as a plain script (global `RingClock`) and by the unit tests with
 * require().
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RingClock = api;
})(globalThis, () => {
  /**
   * @typedef {"hours" | "minutes" | "seconds"} Unit
   * @typedef {{ hours: number, minutes: number, seconds: number }} Reading
   * @typedef {ReturnType<typeof readConfig>} Config
   */

  /** Normalises the widget settings; anything missing falls back to the default. */
  const readConfig = (settings) => {
    const showSeconds = settings.showSeconds !== false;
    return {
      hour12: settings.clockFormat === "12",
      showSeconds,
      size: settings.size || "medium",
      color: settings.ringColor || "colorful",
      align: settings.horizontalAlignment || "center",
      tickMs: showSeconds ? 1000 : 60000,
    };
  };

  /**
   * The rings from the outside in: hours, minutes and, when shown, seconds.
   * @returns {{ unit: Unit, radius: number }[]}
   */
  const rings = (/** @type {boolean} */ showSeconds) => [
    { unit: "hours", radius: 44 },
    { unit: "minutes", radius: 35 },
    ...(showSeconds ? [{ unit: /** @type {Unit} */ ("seconds"), radius: 26 }] : []),
  ];

  /**
   * How far each ring is filled, 0 to 1. The hour ring fills over a day on a 24-hour clock and
   * over 12 hours on a 12-hour one; hours and minutes move on with the unit below them.
   */
  const fractions = (/** @type {Reading} */ reading, /** @type {boolean} */ hour12) => {
    const hours = reading.hours + reading.minutes / 60;
    return {
      hours: hour12 ? (hours % 12) / 12 : hours / 24,
      minutes: (reading.minutes + reading.seconds / 60) / 60,
      seconds: reading.seconds / 60,
    };
  };

  /** The stroke-dashoffset that shows `fraction` of a ring with `radius` (dash = circumference). */
  const dashOffset = (/** @type {number} */ fraction, /** @type {number} */ radius) =>
    (2 * Math.PI * radius * (1 - fraction)).toFixed(2);

  /** The time in the middle: hours padded on a 24-hour clock only. */
  const timeText = (
    /** @type {{ hours: number, minutes: number }} */ reading,
    /** @type {boolean} */ hour12,
  ) =>
    `${hour12 ? reading.hours : String(reading.hours).padStart(2, "0")}:${String(reading.minutes).padStart(2, "0")}`;

  /** Classes for #app. */
  const appClasses = (/** @type {Config} */ config) => [
    `size-${config.size}`,
    `color-${config.color}`,
    `align-${config.align}`,
  ];

  /**
   * The clock's labels, translated with `t(key, fallback)`.
   * @param {(key: string, fallback: string) => string} t
   */
  const labels = (t) => ({ am: t("am", "AM"), pm: t("pm", "PM") });

  return { appClasses, dashOffset, fractions, labels, readConfig, rings, timeText };
});
