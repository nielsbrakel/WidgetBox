/**
 * Digital clock logic: the time and date texts and how the settings style the clock. No DOM, no
 * clock: callers pass a reading from WidgetKit.readClock() or a Date.
 * Loaded by index.html as a plain script (global `DigitalClock`) and by the unit tests with
 * require().
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DigitalClock = api;
})(globalThis, () => {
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

  const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");

  /**
   * The three parts of the time: `9:30` on a 12-hour clock or `09:30` on a 24-hour clock,
   * `:ss` when seconds are shown, and the period label on a 12-hour clock.
   * @param {{ hours: number, minutes: number, seconds: number, period: "am" | "pm" }} reading
   * @param {boolean} hour12
   * @param {boolean} showSeconds
   * @param {{ am: string, pm: string }} labels
   */
  const timeText = (reading, hour12, showSeconds, labels) => ({
    hoursMinutes: `${hour12 ? String(reading.hours) : pad(reading.hours)}:${pad(reading.minutes)}`,
    seconds: showSeconds ? `:${pad(reading.seconds)}` : "",
    period: hour12 ? labels[reading.period] : "",
  });

  /**
   * The date in the chosen format: fixed numeric orders, or the locale's own words with a
   * capital first letter (Dutch weekdays are lower case).
   * @param {Date} date
   * @param {string | undefined} format
   * @param {string} locale
   */
  const formatDate = (date, format = DEFAULT_DATE_FORMAT, locale) => {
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
  const dateKey = (/** @type {Date} */ date, /** @type {string | undefined} */ format) =>
    `${date.toDateString()}:${format}`;

  /** Classes for #app from the settings, with their defaults. */
  const appClasses = (settings) =>
    [
      `size-${settings.size || "medium"}`,
      `weight-${settings.fontWeight || "normal"}`,
      `color-${settings.color || "default"}`,
      `align-${settings.horizontalAlignment || "center"}`,
    ].join(" ");

  /** Scale that shrinks the time to the available width; never grows it. */
  const fitScale = (/** @type {number} */ natural, /** @type {number} */ available) =>
    natural > available ? available / natural : 1;

  return { appClasses, dateKey, fitScale, formatDate, timeText };
});
