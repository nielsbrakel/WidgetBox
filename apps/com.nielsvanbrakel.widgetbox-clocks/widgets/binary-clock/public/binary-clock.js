/**
 * Binary clock logic: the settings and which dots light up. No DOM, no clock: callers pass a
 * reading from WidgetKit.readClock().
 * Loaded by index.html as a plain script (global `BinaryClock`) and by the unit tests with
 * require().
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BinaryClock = api;
})(globalThis, () => {
  /**
   * @typedef {"hours" | "minutes" | "seconds"} Unit
   * @typedef {ReturnType<typeof readConfig>} Config
   */

  /** Normalises the widget settings; anything missing falls back to the default. */
  const readConfig = (settings) => {
    const showSeconds = Boolean(settings.showSeconds);
    return {
      hour12: settings.clockFormat === "12",
      showSeconds,
      showLabels: settings.showLabels !== false,
      vertical: settings.orientation === "vertical",
      size: settings.size || "medium",
      color: settings.color || "orange",
      align: settings.horizontalAlignment || "center",
      tickMs: showSeconds ? 1000 : 60000,
    };
  };

  /**
   * The groups of columns, one column per decimal digit, with the dots each digit needs
   * (tens of hours go up to 2, tens of minutes and seconds up to 5).
   * @returns {{ unit: Unit, bits: number[] }[]}
   */
  const groups = (/** @type {boolean} */ showSeconds) => [
    { unit: "hours", bits: [2, 4] },
    { unit: "minutes", bits: [3, 4] },
    ...(showSeconds ? [{ unit: /** @type {Unit} */ ("seconds"), bits: [3, 4] }] : []),
  ];

  const split = (/** @type {number} */ value) => [Math.floor(value / 10), value % 10];

  /** The tens and units digit of each part of a reading. */
  const digits = (/** @type {{ hours: number, minutes: number, seconds: number }} */ reading) => ({
    hours: split(reading.hours),
    minutes: split(reading.minutes),
    seconds: split(reading.seconds),
  });

  /** Which of `bits` dots are lit for `value`, lowest bit first. */
  const dots = (/** @type {number} */ value, /** @type {number} */ bits) =>
    Array.from({ length: bits }, (_, bit) => (value & (1 << bit)) !== 0);

  /** Classes for #app. */
  const appClasses = (/** @type {Config} */ config) => [
    `size-${config.size}`,
    `color-${config.color}`,
    `align-${config.align}`,
    config.vertical ? "layout-vertical" : "layout-horizontal",
    ...(config.showLabels ? [] : ["hide-labels"]),
  ];

  /**
   * One step of shrinking the clock to fit: labels have a minimum font size, so the clock does
   * not scale linearly and the page measures again after each step.
   */
  const nextFit = (
    /** @type {number} */ fit,
    /** @type {number} */ available,
    /** @type {number} */ natural,
  ) => Math.floor(fit * (available / natural) * 1000) / 1000;

  /**
   * The clock's labels, translated with `t(key, fallback)`; the fallback is the label's default.
   * @param {(key: string, fallback: string) => string} t
   */
  const labels = (t) => ({
    hours: t("hours", "H"),
    minutes: t("minutes", "M"),
    seconds: t("seconds", "S"),
    am: t("am", "AM"),
    pm: t("pm", "PM"),
  });

  return { appClasses, digits, dots, groups, labels, nextFit, readConfig };
});
