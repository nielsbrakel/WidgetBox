const { WeatherError } = require("./WeatherService");
const { isBlank, parseLocation } = require("./location");

/**
 * The location a widget asks for: its latitude/longitude settings, else the Homey's location
 * (`homeyLocation()` is only called without settings). Throws INVALID_LOCATION for invalid
 * settings and LOCATION_REQUIRED when there is neither.
 * @param {{ latitude?: unknown, longitude?: unknown } | undefined} query
 * @param {() => { lat: number, lon: number } | null} homeyLocation
 */
function requestLocation(query = {}, homeyLocation) {
  const location = parseLocation(query.latitude, query.longitude) ?? homeyLocation();
  if (!location) throw new WeatherError("LOCATION_REQUIRED");
  return location;
}

/**
 * Which station the station widget asks for: a station id (trimmed) wins; without one, the
 * station nearest to the widget's location, which `location()` is then asked for.
 * @param {{ stationId?: unknown }} query
 * @param {() => { lat: number, lon: number }} location
 */
function stationQuery(query, location) {
  const stationId = isBlank(query.stationId) ? null : String(query.stationId).trim();
  return { location: stationId ? null : location(), stationId };
}

/**
 * The number of days the daily forecast asks for; WeatherService.getForecast clamps it.
 * @param {{ days?: unknown }} query
 */
function forecastDays(query) {
  return Number(query.days);
}

/**
 * The Homey's location as the weather map reads it, or null.
 * @param {{ lat: number, lon: number } | null} location
 */
function widgetLocation(location) {
  return location ? { latitude: location.lat, longitude: location.lon } : null;
}

/**
 * What a widget is told about a failure (D-006): the short code of a weather error or an
 * invalid location setting, `UNKNOWN` for anything else, so no upstream or internal message
 * reaches a widget. `log` is the line for the app's log, or null for an expected failure.
 * @returns {{ code: string, log: string | null }}
 */
function widgetError(error) {
  if (error instanceof WeatherError || error?.code === "INVALID_LOCATION") {
    const log = error.code === "UPSTREAM_UNAVAILABLE" ? "Buienradar request failed" : null;
    return { code: error.code, log };
  }
  return { code: "UNKNOWN", log: "Unexpected weather error" };
}

/**
 * Runs a widget API request: resolves to the task's result, or rejects with the short code of
 * widgetError, after `logError(line, error)` for a failure worth logging.
 * @template T
 * @param {() => T | Promise<T>} task
 * @param {(line: string, error: unknown) => void} logError
 * @returns {Promise<T>}
 */
async function answerWidget(task, logError) {
  try {
    return await task();
  } catch (error) {
    const { code, log } = widgetError(error);
    if (log) logError(log, error);
    throw new Error(code);
  }
}

module.exports = {
  answerWidget,
  forecastDays,
  requestLocation,
  stationQuery,
  widgetError,
  widgetLocation,
};
