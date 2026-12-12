/**
 * Weather map logic: reading the settings, which location to show (or which notice) and the
 * map's embed URL from allow-listed values (docs/decisions.md D-030). Pure functions. In the
 * widget page this defines the global `WeatherMap`; in Node (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WeatherMap = api;
})(globalThis, () => {
  /** @typedef {{ lat: number, lon: number }} Location */

  const EMBED_URL = "https://embed.windy.com/embed.html";
  const ASPECT_RATIOS = {
    "1:1": "100%",
    "4:3": "75%",
    "16:9": "56.25%",
    "21:9": "42.86%",
    "3:1": "33.33%",
  };
  const OPTIONS = {
    overlay: ["wind", "temp", "rain", "clouds", "pressure"],
    product: ["ecmwf", "gfs", "nam"],
    metricRain: ["default", "mm", "in"],
    metricTemp: ["default", "°C", "°F"],
  };
  const WIND_UNITS = { default: "default", kmh: "km/h", mph: "mph", ms: "m/s", knots: "kt" };
  const ZOOM = { min: 3, max: 11, fallback: 5 };

  const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";

  /** `map[key]` for one of the map's own keys, else `fallback` (also for "__proto__" and the like). */
  const lookup = (map, key, fallback) => (Object.hasOwn(map, key) ? map[key] : fallback);

  /** `value` when it is in `allowed`, else the first allowed value. */
  const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

  /** Parses "52.1" or "52,1". Returns null when invalid or beyond ±`limit`. */
  const parseCoordinate = (value, limit) => {
    if (isBlank(value)) return null;
    const number = Number(String(value).replace(",", ".")); // Number() ignores surrounding space
    return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
  };

  /**
   * A latitude and a longitude as `{ lat, lon }`, or `"invalid"`.
   * @returns {Location | "invalid"}
   */
  const readPair = (latitude, longitude) => {
    const lat = parseCoordinate(latitude, 90);
    const lon = parseCoordinate(longitude, 180);
    return lat === null || lon === null ? "invalid" : { lat, lon };
  };

  /** "latitude, longitude" as pasted from a map, like the app reads it (lib/location.js). */
  const LOCATION_PATTERN = /^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/;

  /**
   * A location setting ("52.09, 5.12") as `{ lat, lon }`, `null` when empty, or `"invalid"`.
   * @returns {Location | null | "invalid"}
   */
  const readLocation = (text) => {
    if (isBlank(text)) return null;
    const match = typeof text === "string" ? LOCATION_PATTERN.exec(text.trim()) : null;
    return match ? readPair(match[1], match[2]) : "invalid";
  };

  /** The zoom setting rounded into 3..11; 5 when it is not a number. */
  const zoomLevel = (value) => {
    const zoom = Math.round(Number(value));
    if (!Number.isFinite(zoom)) return ZOOM.fallback;
    return Math.min(Math.max(zoom, ZOOM.min), ZOOM.max);
  };

  /**
   * The settings as the page uses them: the widget height for the aspect ratio (16:9 for an
   * unknown one), the configured location (`null` when empty: the Homey's is used, or
   * `"invalid"`), and the map's options, each a number, a boolean or one of a fixed list.
   * @param {Record<string, unknown>} settings
   */
  const readConfig = (settings) => {
    const location = readLocation(settings.location);
    const detail = readLocation(settings.detailLocation);
    return {
      height: lookup(ASPECT_RATIOS, settings.aspectRatio, ASPECT_RATIOS["16:9"]),
      location,
      usesHomeyLocation: location === null,
      /** @type {Location | null} */
      detail: detail === "invalid" ? null : detail,
      detailOpen: settings.openDetailsByDefault === true,
      zoom: zoomLevel(settings.zoom),
      overlay: pick(settings.overlay, OPTIONS.overlay),
      product: pick(settings.product, OPTIONS.product),
      metricRain: pick(settings.metricRain, OPTIONS.metricRain),
      metricTemp: pick(settings.metricTemp, OPTIONS.metricTemp),
      metricWind: lookup(WIND_UNITS, settings.metricWind, WIND_UNITS.default),
      pressure: settings.pressure === true,
      marker: settings.marker !== false,
      message: settings.message !== false,
    };
  };

  /**
   * The location the app reports for the Homey (`{ latitude, longitude }` or null), or null when
   * it has none or an invalid one.
   * @returns {Location | null}
   */
  const homeyLocation = (answer) => {
    const location = answer ? readPair(answer.latitude, answer.longitude) : null;
    return location === "invalid" ? null : location;
  };

  /**
   * What a changed setting needs besides a new map: a new height (`layout`).
   * @param {string} key
   * @returns {"layout" | "redraw"}
   */
  const settingEffect = (key) => (key === "aspectRatio" ? "layout" : "redraw");

  /**
   * The map's URL, centred on `location`. Every value is a number, a boolean or one of a fixed
   * list, so a setting cannot add anything else to the URL.
   * @param {ReturnType<typeof readConfig>} config
   * @param {Location} location
   */
  const embedUrl = (config, location) => {
    const detail = config.detail ?? location;
    const params = new URLSearchParams({
      type: "map",
      location: "coordinates",
      lat: String(location.lat),
      lon: String(location.lon),
      detailLat: String(detail.lat),
      detailLon: String(detail.lon),
      detail: String(config.detailOpen),
      zoom: String(config.zoom),
      overlay: config.overlay,
      product: config.product,
      level: "surface",
      metricRain: config.metricRain,
      metricTemp: config.metricTemp,
      metricWind: config.metricWind,
      pressure: String(config.pressure),
      marker: String(config.marker),
      message: String(config.message),
    });
    return `${EMBED_URL}?${params}`;
  };

  /**
   * What the widget shows: the map at the configured location, else at the Homey's
   * (`homey`, from homeyLocation), or a notice (translation key) when neither is usable.
   * @param {ReturnType<typeof readConfig>} config
   * @param {Location | null} homey
   * @returns {{ notice: string } | { url: string }}
   */
  const view = (config, homey) => {
    const location = config.location ?? homey;
    if (location === "invalid") return { notice: "common.invalidLocation" };
    if (!location) return { notice: "common.locationRequired" };
    return { url: embedUrl(config, location) };
  };

  /**
   * iPhone, iPad or iPod, also an iPad that reports itself as a Mac (it has a touch screen).
   * @param {{ userAgent: string, platform?: string, maxTouchPoints?: number }} navigator
   */
  const isIOS = ({ userAgent, platform, maxTouchPoints = 0 }) =>
    /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);

  return { homeyLocation, isIOS, readConfig, settingEffect, view };
});
