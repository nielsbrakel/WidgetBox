/**
 * Digital clock logic: the settings and the time and date texts. No DOM, no clock: callers pass a
 * reading from WidgetKit.readClock() or a Date.
 * Loaded by index.html as a plain script after vendor/widget-kit.js (global `DigitalClock`) and by
 * the unit tests with require().
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.DigitalClock = factory(root.WidgetKit);
})(globalThis, (/** @type {typeof import("./vendor/widget-kit.js")} */ { pad }) => {
  /** @type {Record<string, Intl.DateTimeFormatOptions>} */
  const DATE_FORMATS = {
    long: { day: "numeric", month: "long", year: "numeric" },
    short: { day: "numeric", month: "short", year: "numeric" },
    "weekday-long": { weekday: "long", day: "numeric", month: "long" },
    "weekday-short": { weekday: "short", day: "numeric", month: "short" },
    "weekday-only": { weekday: "long" },
    "day-month": { day: "numeric", month: "long" },
  };
  const DEFAULT_DATE_FORMAT = "weekday-short";

  /** @typedef {ReturnType<typeof readConfig>} Config */

  /** Normalises the widget settings; anything missing falls back to the default. */
  const readConfig = (settings) => {
    const showSeconds = Boolean(settings.showSeconds);
    return {
      hour12: settings.clockFormat === "12",
      showSeconds,
      showDate: Boolean(settings.showDate),
      dateFormat: settings.dateFormat || DEFAULT_DATE_FORMAT,
      size: settings.size || "medium",
      fontWeight: settings.fontWeight || "normal",
      color: settings.color || "default",
      align: settings.horizontalAlignment || "center",
      tickMs: showSeconds ? 1000 : 60000,
    };
  };

  /**
   * The three parts of the time: `9:30` on a 12-hour clock or `09:30` on a 24-hour clock,
   * `:ss` when seconds are shown, and the period label on a 12-hour clock.
   * @param {{ hours: number, minutes: number, seconds: number, period: "am" | "pm" }} reading
   * @param {Config} config
   * @param {{ am: string, pm: string }} labels
   */
  const timeText = (reading, { hour12, showSeconds }, labels) => ({
    hoursMinutes: `${hour12 ? String(reading.hours) : pad(reading.hours)}:${pad(reading.minutes)}`,
    seconds: showSeconds ? `:${pad(reading.seconds)}` : "",
    period: hour12 ? labels[reading.period] : "",
  });

  /**
   * The date in the chosen format: fixed numeric orders, or the locale's own words with a
   * capital first letter (Dutch weekdays are lower case).
   * @param {Date} date
   * @param {string} format
   * @param {string} locale
   */
  const formatDate = (date, format, locale) => {
    const day = pad(date.getDate());
    const month = pad(date.getMonth() + 1);
    const year = date.getFullYear();
    if (format === "dmy") return `${day}/${month}/${year}`;
    if (format === "mdy") return `${month}/${day}/${year}`;
    if (format === "ymd") return `${year}-${month}-${day}`;
    const text = date.toLocaleDateString(
      locale,
      DATE_FORMATS[format] ?? DATE_FORMATS[DEFAULT_DATE_FORMAT],
    );
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  };

  /** Changes when the date text may change: at local midnight or with another format. */
  const dateKey = (/** @type {Date} */ date, /** @type {string} */ format) =>
    `${date.toDateString()}:${format}`;

  /** Classes for #app. */
  const appClasses = (/** @type {Config} */ config) => [
    `size-${config.size}`,
    `weight-${config.fontWeight}`,
    `color-${config.color}`,
    `align-${config.align}`,
  ];

  /** Scale that shrinks the time to the available width; never grows it. */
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

  return { appClasses, dateKey, fitScale, formatDate, labels, readConfig, timeText };
});
