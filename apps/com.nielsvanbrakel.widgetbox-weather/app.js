const Homey = require("homey");
const { WeatherError, WeatherService, widgetError } = require("./lib/WeatherService");
const { homeyLocation, isBlank, parseLocation } = require("./lib/location");

class WidgetBoxWeather extends Homey.App {
  async onInit() {
    /** @type {InstanceType<typeof WeatherService>} */
    this.weather = new WeatherService();
    this.log("WidgetBox Weather has been initialized");
  }

  /** The location configured on the Homey itself, or null when it is unknown. */
  getHomeyLocation() {
    try {
      const { geolocation } = this.homey;
      return homeyLocation(geolocation.getLatitude(), geolocation.getLongitude());
    } catch (error) {
      this.error("Could not read the Homey location", error);
      return null;
    }
  }

  /** Uses the widget's latitude/longitude settings, falling back to the Homey location. */
  resolveLocation(query = {}) {
    const location = parseLocation(query.latitude, query.longitude) ?? this.getHomeyLocation();
    if (!location) throw new WeatherError("LOCATION_REQUIRED");
    return location;
  }

  async getRainForecast(query) {
    return this.handle(() => this.weather.getRainForecast(this.resolveLocation(query)));
  }

  async getStation(query = {}) {
    return this.handle(() => {
      const stationId = isBlank(query.stationId) ? null : String(query.stationId).trim();
      const location = stationId ? null : this.resolveLocation(query);
      return this.weather.getStation({ location, stationId });
    });
  }

  async getForecast(query = {}) {
    return this.handle(() =>
      this.weather.getForecast(this.resolveLocation(query), Number(query.days)),
    );
  }

  /** Lets widgets that run in the browser (the weather map) use the Homey location. */
  async getLocation() {
    const location = this.getHomeyLocation();
    return location ? { latitude: location.lat, longitude: location.lon } : null;
  }

  /** Logs unexpected failures and passes a short error code on to the widget. */
  async handle(task) {
    try {
      return await task();
    } catch (error) {
      const { code, log } = widgetError(error);
      if (log) {
        this.error(
          code === "UNKNOWN" ? "Unexpected weather error" : "Buienradar request failed",
          error,
        );
      }
      throw new Error(code);
    }
  }
}

module.exports = WidgetBoxWeather;
