/**
 * Daily forecast logic: the settings, which days to show with their names, icons and temperature
 * ranges, and what the status and a failed load show (docs/decisions.md D-030). Buienradar's
 * dates are "YYYY-MM-DD" in Europe/Amsterdam. Pure functions; the current time is passed in.
 * Loaded by index.html after vendor/widget-kit.js (global `DailyForecast`) and by the unit tests
 * with require().
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.DailyForecast = factory(root.WidgetKit);
})(globalThis, (/** @type {typeof import("./vendor/widget-kit.js")} */ kit) => {
  /** @typedef {{ date: string | null, min: number | null, max: number | null, rainChance?: number | null, iconUrl?: string | null }} Day */
  /**
   * @typedef {object} Row One day as the widget shows it.
   * @property {string} long
   * @property {string} short
   * @property {string | null} iconUrl
   * @property {string} rain the chance of rain, "" when there is none
   * @property {string | null} rainTitle
   * @property {string} min
   * @property {string} max
   * @property {{ left: number, right: number } | null} fill
   */

  const DAY_OPTIONS = [3, 5, 7];
  const DEFAULT_DAYS = 5;
  const DAY_MS = 86400000;
  // Same rule as lib/buienradar.js and the station: keep the three in step.
  const ICON_HOST = "https://cdn.buienradar.nl/";
  const ERROR_KEYS = {
    LOCATION_REQUIRED: "common.locationRequired",
    INVALID_LOCATION: "common.invalidLocation",
  };

  const AMSTERDAM_DATE = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  /**
   * The settings as the page uses them: the number of days (3, 5 or 7; 5 for anything else) and
   * the API query for them.
   */
  const readConfig = (settings) => {
    const count = Number(settings.days);
    const days = DAY_OPTIONS.includes(count) ? count : DEFAULT_DAYS;
    const query = new URLSearchParams({
      latitude: settings.latitude ?? "",
      longitude: settings.longitude ?? "",
      days: String(days),
    });
    return { days, query: String(query) };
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

  /** @type {Row} */
  const PLACEHOLDER = {
    long: "—",
    short: "—",
    iconUrl: null,
    rain: "",
    rainTitle: null,
    min: "—",
    max: "—",
    fill: null,
  };

  /**
   * The rows shown before the first answer: one placeholder per day the setting asks for.
   * @param {{ days: number }} config
   * @returns {Row[]}
   */
  const skeleton = (config) => Array.from({ length: config.days }, () => ({ ...PLACEHOLDER }));

  /**
   * The days of `data` from today (in Amsterdam, at `now`) on, as rows: names (the translated
   * `labels` for today and tomorrow), icon, chance of rain and temperatures with their range on
   * the scale of all days shown.
   * @param {{ days?: Day[] } | null} data
   * @param {Date} now
   * @param {{ days: number }} config
   * @param {string} language
   * @param {{ today: string, tomorrow: string }} labels
   * @returns {Row[]}
   */
  const view = (data, now, config, language, labels) => {
    const today = amsterdamDate(now);
    const days = visibleDays(data?.days, today, config.days);
    const bounds = temperatureBounds(days);
    return days.map((day) => {
      const [long, short] = dayNames(/** @type {string} */ (day.date), today, language, labels);
      const rain = rainChance(day.rainChance, language);
      return {
        long,
        short,
        iconUrl: isIconUrl(day.iconUrl) ? /** @type {string} */ (day.iconUrl) : null,
        rain: rain ?? "",
        rainTitle: rain ? "widgets.daily-forecast.rainChance" : null,
        min: temperature(day.min, language),
        max: temperature(day.max, language),
        fill: rangeFill(day, bounds),
      };
    });
  };

  /**
   * The footer: the place and time of the forecast, or offline since then when the latest load
   * failed. Null before the first answer.
   * @param {{ place?: string, updatedAt: string } | null} data
   * @param {boolean} failed
   * @param {string} language
   */
  const status = (data, failed, language) => {
    if (!data) return null;
    const time = kit.formatClock(data.updatedAt, language);
    if (failed) return { key: "common.offline", tokens: { time } };
    return { text: data.place ? `${data.place} · ${time}` : time };
  };

  /**
   * What a failed load shows: the last forecast marked offline, or the error.
   * @param {unknown} error
   * @param {unknown} data the last good answer, or null
   */
  const failure = (error, data) =>
    kit.failureView(error, Boolean(data), ERROR_KEYS, "common.error");

  return { failure, readConfig, skeleton, status, view };
});
