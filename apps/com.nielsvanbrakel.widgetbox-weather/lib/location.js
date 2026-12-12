const STATION_ID_PATTERN = /^\d{4,6}$/;

/** Parses a coordinate typed by a user ("52.1", "52,1", " 5 "). Returns null when invalid. */
function parseCoordinate(value, limit) {
  if (typeof value === "number")
    return Number.isFinite(value) && Math.abs(value) <= limit ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim().replace(",", ".");
  if (text === "") return null;
  const number = Number(text);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === "";
}

/**
 * "latitude, longitude" as people paste it from a map: the two numbers separated by a comma, a
 * semicolon or spaces, each with a decimal point or comma ("52.09, 5.12", "52,09; 5,12").
 */
const LOCATION_PATTERN = /^(-?\d+(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d+(?:[.,]\d+)?)$/;

/**
 * Reads a location setting ("52.09, 5.12").
 * Returns `{ lat, lon }`, `null` when it is empty, or throws INVALID_LOCATION.
 * @param {unknown} text
 */
function parseLocation(text) {
  if (isBlank(text)) return null;
  const match = typeof text === "string" ? LOCATION_PATTERN.exec(text.trim()) : null;
  const lat = match ? parseCoordinate(match[1], 90) : null;
  const lon = match ? parseCoordinate(match[2], 180) : null;
  if (lat === null || lon === null) {
    throw Object.assign(new Error("INVALID_LOCATION"), { code: "INVALID_LOCATION" });
  }
  return { lat, lon };
}

/**
 * The location the Homey reports, or null when it has none: an unset location reads as 0, 0.
 * @returns {{ lat: number, lon: number } | null}
 */
function homeyLocation(latitude, longitude) {
  const lat = parseCoordinate(latitude, 90);
  const lon = parseCoordinate(longitude, 180);
  if (lat === null || lon === null || (lat === 0 && lon === 0)) return null;
  return { lat, lon };
}

/** Rounds to 2 decimals (about 1 km), which matches the resolution of the Buienradar data. */
function roundCoordinate(value) {
  return Math.round(value * 100) / 100;
}

function roundLocation({ lat, lon }) {
  return { lat: roundCoordinate(lat), lon: roundCoordinate(lon) };
}

/** Great-circle distance in kilometres. */
function distanceKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function isValidStationId(value) {
  return typeof value === "string" && STATION_ID_PATTERN.test(value);
}

module.exports = {
  distanceKm,
  homeyLocation,
  isBlank,
  isValidStationId,
  parseCoordinate,
  parseLocation,
  roundLocation,
};
