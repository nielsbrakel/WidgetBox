/**
 * Flip clock logic: the settings, what the cards show and when they flip. No DOM, no clock:
 * callers pass a reading from WidgetKit.readClock().
 * Loaded by index.html as a plain script after vendor/widget-kit.js (global `FlipClock`) and by
 * the unit tests with require().
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.FlipClock = factory(root.WidgetKit);
})(globalThis, (/** @type {typeof import("./vendor/widget-kit.js")} */ { pad }) => {
  /**
   * @typedef {{ am: string, pm: string }} PeriodLabels
   * @typedef {ReturnType<typeof readConfig>} Config
   */

  /** Normalises the widget settings; anything missing falls back to the default. */
  const readConfig = (settings) => {
    const showSeconds = Boolean(settings.showSeconds);
    return {
      hour12: settings.clockFormat === "12",
      showSeconds,
      showColons: settings.showColons !== false,
      size: settings.size || "medium",
      color: settings.color || "default",
      align: settings.horizontalAlignment || "center",
      tickMs: showSeconds ? 1000 : 60000,
    };
  };

  /**
   * The text of each card: two digits for hours, minutes and seconds, and the am/pm label on a
   * 12-hour clock (null on a 24-hour clock).
   * @param {{ hours: number, minutes: number, seconds: number, period: "am" | "pm" }} reading
   * @param {boolean} hour12
   * @param {PeriodLabels} labels
   */
  const cards = (reading, hour12, labels) => ({
    hours: pad(reading.hours),
    minutes: pad(reading.minutes),
    seconds: pad(reading.seconds),
    period: hour12 ? labels[reading.period] : null,
  });

  /** The longer period label: an invisible copy keeps the card's width when it flips. */
  const periodSizer = (/** @type {PeriodLabels} */ labels) =>
    labels.am.length >= labels.pm.length ? labels.am : labels.pm;

  /** Classes for #app. */
  const appClasses = (/** @type {Config} */ config) => [
    `size-${config.size}`,
    `color-${config.color}`,
    `align-${config.align}`,
    ...(config.showColons ? [] : ["hide-colons"]),
  ];

  /** A changed card flips with two flaps; with reduced motion, or while hidden, it just changes. */
  const animates = (/** @type {{ reducedMotion: boolean, hidden: boolean }} */ page) =>
    !page.reducedMotion && !page.hidden;

  /** Scale that shrinks the clock to the available width; never grows it. */
  const fitScale = (/** @type {number} */ natural, /** @type {number} */ available) =>
    natural > available ? available / natural : 1;

  /**
   * The clock's labels, translated with `t(key, fallback)`; the fallback is the label's default.
   * @param {(key: string, fallback: string) => string} t
   */
  const labels = (t) => ({
    am: t("am", "AM"),
    pm: t("pm", "PM"),
  });

  return { animates, appClasses, cards, fitScale, labels, periodSizer, readConfig };
});
