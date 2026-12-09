/**
 * Weather station logic: the settings, what each measurement reads and what the status and a
 * failed load show (docs/decisions.md D-030). Pure functions. Loaded by index.html after
 * vendor/widget-kit.js (global `Station`) and by the unit tests with require().
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.Station = factory(root.WidgetKit);
})(globalThis, (/** @type {typeof import("./vendor/widget-kit.js")} */ kit) => {
  /**
   * @typedef {object} StationData What the widget API returns (lib/buienradar.js normalizeStation).
   * @property {string} name
   * @property {string | null} [observedAt]
   * @property {number | null} [temperature]
   * @property {number | null} [feelTemperature]
   * @property {number | null} [humidity]
   * @property {number | null} [windBft]
   * @property {number | null} [windDirectionDegrees]
   * @property {number | null} [rainLastHour]
   * @property {unknown} [iconUrl]
   * @property {number | null} [distanceKm]
   */

  /** @typedef {{ key: string, tokens?: Record<string, string> } | { text: string }} Label */

  const ALIGNMENTS = ["left", "center", "right"];
  const DATA_SETTINGS = ["latitude", "longitude", "stationId"];
  // Same rule as lib/buienradar.js and the daily forecast: keep the three in step.
  const ICON_HOST = "https://cdn.buienradar.nl/";
  const ERROR_KEYS = {
    LOCATION_REQUIRED: "common.locationRequired",
    INVALID_LOCATION: "common.invalidLocation",
    INVALID_STATION: "widgets.station.invalidStation",
  };

  /** The station id setting as trimmed text; a number is read as its digits, anything else as none. */
  const stationIdOf = (/** @type {unknown} */ id) =>
    typeof id === "string" || typeof id === "number" ? String(id).trim() : "";

  /**
   * The settings as the page uses them: the widget's classes for the alignment and style (left
   * and default otherwise) and the API query for the station.
   */
  const readConfig = (settings) => {
    const { horizontalAlignment, style } = settings;
    const align = ALIGNMENTS.includes(horizontalAlignment) ? horizontalAlignment : "left";
    const query = new URLSearchParams({
      latitude: settings.latitude ?? "",
      longitude: settings.longitude ?? "",
      stationId: stationIdOf(settings.stationId),
    });
    return {
      layoutClass: `widget align-${align} style-${style === "compact" ? "compact" : "default"}`,
      query: String(query),
    };
  };

  /**
   * What a changed setting needs: another station (`refetch`) or only another layout.
   * @param {string} key
   * @returns {"refetch" | "layout"}
   */
  const settingEffect = (key) => (DATA_SETTINGS.includes(key) ? "refetch" : "layout");

  /**
   * The compass point (one of eight, from the translated `points`) for a wind direction.
   * @param {number | null | undefined} degrees
   * @param {string[]} points N, NE, E, SE, S, SW, W, NW
   */
  const compass = (degrees, points) => {
    if (!Number.isFinite(degrees)) return "";
    return points[Math.round((((Number(degrees) % 360) + 360) % 360) / 45) % 8] ?? "";
  };

  const format = (value, formatter, suffix) =>
    Number.isFinite(value) ? `${formatter.format(value)}${suffix}` : "—";

  /**
   * The texts the station shows, a dash for each missing measurement. `feels` is the "Feels like"
   * text, or null; `iconUrl` is null unless it is on Buienradar's CDN.
   * @param {StationData} station
   * @param {string} language
   * @param {string} compassPoints the translated points, "N,NE,E,SE,S,SW,W,NW"
   */
  const readings = (station, language, compassPoints) => {
    const decimal = new Intl.NumberFormat(language, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    const integer = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
    const { distanceKm } = station;
    const distance =
      Number.isFinite(distanceKm) && Number(distanceKm) > 0
        ? ` · ${integer.format(Number(distanceKm))} km`
        : "";
    const { iconUrl } = station;
    return {
      name: `${station.name}${distance}`,
      temperature: format(station.temperature, decimal, "°"),
      /** @type {Label | null} */
      feels: Number.isFinite(station.feelTemperature)
        ? {
            key: "widgets.station.feelsLike",
            tokens: { value: integer.format(Number(station.feelTemperature)) },
          }
        : null,
      wind: Number.isFinite(station.windBft)
        ? `${station.windBft} Bft ${compass(station.windDirectionDegrees, compassPoints.split(","))}`.trim()
        : "—",
      rain: format(station.rainLastHour, decimal, " mm"),
      humidity: format(station.humidity, integer, "%"),
      iconUrl: typeof iconUrl === "string" && iconUrl.startsWith(ICON_HOST) ? iconUrl : null,
    };
  };

  /**
   * The footer: the measurement time ("HH:MM", Buienradar's local time), marked offline when the
   * latest load failed, and as `title` the same time in words. Empty without a time.
   * @param {StationData | undefined} station
   * @param {boolean} failed
   * @returns {{ text: Label, title: Label | null }}
   */
  const status = (station, failed) => {
    const observedAt = station?.observedAt;
    const time = typeof observedAt === "string" ? observedAt.slice(11, 16) : "";
    if (time === "") return { text: { text: "" }, title: null };
    return {
      text: failed ? { key: "widgets.station.offline", tokens: { time } } : { text: time },
      title: { key: "widgets.station.observedAt", tokens: { time } },
    };
  };

  /**
   * What a failed load shows: the last station marked offline, or the error.
   * @param {unknown} error
   * @param {unknown} data the last good answer, or null
   */
  const failure = (error, data) =>
    kit.failureView(error, Boolean(data), ERROR_KEYS, "common.error");

  return { failure, readConfig, readings, settingEffect, status };
});
