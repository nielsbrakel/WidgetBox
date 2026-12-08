/**
 * Weather station logic: layout settings and what each measurement reads
 * (docs/decisions.md D-030). Pure functions. In the widget page this defines the global
 * `Station`; in Node (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Station = api;
})(globalThis, () => {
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

  const ALIGNMENTS = ["left", "center", "right"];
  const DATA_SETTINGS = ["latitude", "longitude", "stationId"];
  const ICON_HOST = "https://cdn.buienradar.nl/";

  /** The widget's classes for the alignment and style settings; left and default otherwise. */
  const layoutClass = ({ horizontalAlignment, style }) => {
    const align = ALIGNMENTS.includes(horizontalAlignment) ? horizontalAlignment : "left";
    return `widget align-${align} style-${style === "compact" ? "compact" : "default"}`;
  };

  /** Settings that pick another station; the others only change the layout. */
  const isDataSetting = (key) => DATA_SETTINGS.includes(key);

  /**
   * The compass point (one of eight, from the translated `points`) for a wind direction.
   * @param {number | null | undefined} degrees
   * @param {string[]} points N, NE, E, SE, S, SW, W, NW
   */
  const compass = (degrees, points) => {
    if (!Number.isFinite(degrees)) return "";
    return points[Math.round((((Number(degrees) % 360) + 360) % 360) / 45) % 8] ?? "";
  };

  const format = (value, formatter, suffix = "") =>
    Number.isFinite(value) ? `${formatter.format(value)}${suffix}` : "—";

  /**
   * The texts the station shows, a dash for each missing measurement. `feels` is the number for
   * the "Feels like" text, or null; `iconUrl` is null unless it is on Buienradar's CDN.
   * @param {StationData} station
   * @param {string} language
   * @param {string[]} compassPoints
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
      feels: Number.isFinite(station.feelTemperature)
        ? integer.format(Number(station.feelTemperature))
        : null,
      wind: Number.isFinite(station.windBft)
        ? `${station.windBft} Bft ${compass(station.windDirectionDegrees, compassPoints)}`.trim()
        : "—",
      rain: format(station.rainLastHour, decimal, " mm"),
      humidity: format(station.humidity, integer, "%"),
      iconUrl: typeof iconUrl === "string" && iconUrl.startsWith(ICON_HOST) ? iconUrl : null,
    };
  };

  /** "HH:MM" of the measurement (Buienradar's local time), or "" when unknown. */
  const statusTime = (observedAt) =>
    typeof observedAt === "string" ? observedAt.slice(11, 16) : "";

  return { compass, isDataSetting, layoutClass, readings, statusTime };
});
