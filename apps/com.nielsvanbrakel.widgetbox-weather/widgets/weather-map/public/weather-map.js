/**
 * Weather map logic: reading the location settings and building the map's embed URL from
 * allow-listed values (docs/decisions.md D-030). Pure functions. In the widget page this defines
 * the global `WeatherMap`; in Node (tests) it is a CommonJS module.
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
    level: ["surface", "100m", "850h", "500h"],
    metricRain: ["default", "mm", "in"],
    metricTemp: ["default", "°C", "°F"],
  };
  const WIND_UNITS = { default: "default", kmh: "km/h", mph: "mph", ms: "m/s", knots: "kt" };
  const ZOOM = { min: 3, max: 11, fallback: 5 };

  const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";

  /** `value` when it is in `allowed`, else the first allowed value. */
  const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

  /** The widget height for the aspect ratio setting; 16:9 for an unknown one. */
  const height = (aspectRatio) =>
    Object.keys(ASPECT_RATIOS).includes(aspectRatio)
      ? ASPECT_RATIOS[aspectRatio]
      : ASPECT_RATIOS["16:9"];

  /** Parses "52.1" or "52,1". Returns null when invalid or beyond ±`limit`. */
  const parseCoordinate = (value, limit) => {
    if (isBlank(value)) return null;
    const number = Number(String(value).replace(",", ".")); // Number() ignores surrounding space
    return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
  };

  /**
   * A latitude/longitude pair as `{ lat, lon }`, `null` when both are empty, or `"invalid"`.
   * @returns {Location | null | "invalid"}
   */
  const readLocation = (latitude, longitude) => {
    if (isBlank(latitude) && isBlank(longitude)) return null;
    const lat = parseCoordinate(latitude, 90);
    const lon = parseCoordinate(longitude, 180);
    return lat === null || lon === null ? "invalid" : { lat, lon };
  };

  /** The zoom setting rounded into 3..11; 5 when it is not a number. */
  const zoomLevel = (value) => {
    const zoom = Math.round(Number(value));
    if (!Number.isFinite(zoom)) return ZOOM.fallback;
    return Math.min(Math.max(zoom, ZOOM.min), ZOOM.max);
  };

  /**
   * The map's URL for the settings, centred on `location`. Every value is a number, a boolean or
   * one of a fixed list, so a setting cannot add anything else to the URL.
   * @param {Record<string, unknown>} settings
   * @param {Location} location
   */
  const embedUrl = (settings, location) => {
    const detail = readLocation(settings.detailLatitude, settings.detailLongitude);
    const detailLocation = detail && detail !== "invalid" ? detail : location;
    const params = new URLSearchParams({
      type: "map",
      location: "coordinates",
      lat: String(location.lat),
      lon: String(location.lon),
      detailLat: String(detailLocation.lat),
      detailLon: String(detailLocation.lon),
      detail: String(settings.openDetailsByDefault === true),
      zoom: String(zoomLevel(settings.zoom)),
      overlay: pick(settings.overlay, OPTIONS.overlay),
      product: pick(settings.product, OPTIONS.product),
      level: pick(settings.level, OPTIONS.level),
      metricRain: pick(settings.metricRain, OPTIONS.metricRain),
      metricTemp: pick(settings.metricTemp, OPTIONS.metricTemp),
      metricWind: WIND_UNITS[pick(settings.metricWind, Object.keys(WIND_UNITS))],
      pressure: String(settings.pressure === true),
      marker: String(settings.marker !== false),
      message: String(settings.message !== false),
    });
    return `${EMBED_URL}?${params}`;
  };

  /**
   * iPhone, iPad or iPod, also an iPad that reports itself as a Mac (it has a touch screen).
   * @param {{ userAgent: string, platform?: string, maxTouchPoints?: number }} navigator
   */
  const isIOS = ({ userAgent, platform, maxTouchPoints = 0 }) =>
    /iPad|iPhone|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);

  return { embedUrl, height, isIOS, parseCoordinate, readLocation, zoomLevel };
});
