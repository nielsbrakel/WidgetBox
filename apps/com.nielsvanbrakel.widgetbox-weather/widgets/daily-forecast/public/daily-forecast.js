/**
 * Daily forecast logic: which days to show, their names and the temperature ranges
 * (docs/decisions.md D-030). Buienradar's dates are "YYYY-MM-DD" in Europe/Amsterdam. Pure
 * functions; the current time is passed in. In the widget page this defines the global
 * `DailyForecast`; in Node (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DailyForecast = api;
})(globalThis, () => {
  /** @typedef {{ date: string | null, min: number | null, max: number | null, rainChance?: number | null, iconUrl?: string | null }} Day */

  const DAY_OPTIONS = [3, 5, 7];
  const DEFAULT_DAYS = 5;
  const DAY_MS = 86400000;
  const ICON_HOST = "https://cdn.buienradar.nl/";

  const AMSTERDAM_DATE = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  /** The days setting as 3, 5 or 7; 5 for anything else. */
  const dayCount = (setting) => {
    const count = Number(setting);
    return DAY_OPTIONS.includes(count) ? count : DEFAULT_DAYS;
  };

  /**
   * "YYYY-MM-DD" of `date` in Europe/Amsterdam, the time zone of Buienradar's dates.
   * @param {Date} date
   */
  const amsterdamDate = (date) => AMSTERDAM_DATE.format(date);

  /**
   * The days from `today` ("YYYY-MM-DD") on, at most `count`. Cached data fetched before
   * midnight then never starts with yesterday.
   * @param {Day[] | undefined} days
   * @param {string} today
   * @param {number} count
   */
  const visibleDays = (days, today, count) =>
    (days ?? []).filter((day) => typeof day.date === "string" && day.date >= today).slice(0, count);

  /**
   * The lowest minimum and highest maximum of the days, or null without temperatures.
   * @param {Day[]} days
   */
  const temperatureBounds = (days) => {
    const temperatures = /** @type {number[]} */ (
      days.flatMap((day) => [day.min, day.max]).filter(Number.isFinite)
    );
    if (!temperatures.length) return null;
    return { min: Math.min(...temperatures), max: Math.max(...temperatures) };
  };

  /**
   * Where a day's range bar sits on the scale of all days shown, as `left` and `right` insets in
   * %, on a scale of at least 1 degree. Null when the day lacks a temperature.
   * @param {Day} day
   * @param {{ min: number, max: number } | null} bounds
   */
  const rangeFill = (day, bounds) => {
    if (!bounds || !Number.isFinite(day.min) || !Number.isFinite(day.max)) return null;
    const span = Math.max(bounds.max - bounds.min, 1);
    return {
      left: ((Number(day.min) - bounds.min) / span) * 100,
      right: ((bounds.max - Number(day.max)) / span) * 100,
    };
  };

  /** "YYYY-MM-DD" as a local date, so the weekday does not shift with the time zone. */
  const parseDate = (text) => {
    const [year, month, day] = text.split("-").map(Number);
    return new Date(year, month - 1, day);
  };

  const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

  /**
   * Long and short names for `date` seen from `today` (both "YYYY-MM-DD"): the translated
   * `labels.today` and `labels.tomorrow`, or the weekday, e.g. ["Sunday", "Sun"].
   * @param {string} date
   * @param {string} today
   * @param {string} language
   * @param {{ today: string, tomorrow: string }} labels
   */
  const dayNames = (date, today, language, labels) => {
    const day = parseDate(date);
    const offset = Math.round((day.getTime() - parseDate(today).getTime()) / DAY_MS);
    const short = capitalize(
      new Intl.DateTimeFormat(language, { weekday: "short" }).format(day).replace(".", ""),
    );
    if (offset === 0) return [labels.today, labels.today];
    if (offset === 1) return [labels.tomorrow, short];
    return [capitalize(new Intl.DateTimeFormat(language, { weekday: "long" }).format(day)), short];
  };

  /** A whole-degree temperature ("12°"), or a dash when unknown. */
  const temperature = (value, language) =>
    Number.isFinite(value)
      ? `${new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(value)}°`
      : "—";

  /** The chance of rain as "40%", or null when there is none. */
  const rainChance = (value, language) =>
    value > 0
      ? `${new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(value)}%`
      : null;

  /** Icons only load from Buienradar's CDN. */
  const isIconUrl = (url) => typeof url === "string" && url.startsWith(ICON_HOST);

  return {
    amsterdamDate,
    dayCount,
    dayNames,
    isIconUrl,
    rainChance,
    rangeFill,
    temperature,
    temperatureBounds,
    visibleDays,
  };
});
