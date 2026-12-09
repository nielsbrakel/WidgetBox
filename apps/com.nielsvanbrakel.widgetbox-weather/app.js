const Homey = require("homey");
const { WeatherService } = require("./lib/WeatherService");
const { homeyLocation } = require("./lib/location");
const {
  answerWidget,
  forecastDays,
  requestLocation,
  stationQuery,
  widgetLocation,
} = require("./lib/widgetRequest");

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

  resolveLocation(query) {
    return requestLocation(query, () => this.getHomeyLocation());
  }

  async getRainForecast(query) {
    return this.handle(() => this.weather.getRainForecast(this.resolveLocation(query)));
  }

  async getStation(query = {}) {
    return this.handle(() =>
      this.weather.getStation(stationQuery(query, () => this.resolveLocation(query))),
    );
  }

  async getForecast(query = {}) {
    return this.handle(() =>
      this.weather.getForecast(this.resolveLocation(query), forecastDays(query)),
    );
  }

  /** Lets widgets that run in the browser (the weather map) use the Homey location. */
  async getLocation() {
    return widgetLocation(this.getHomeyLocation());
  }

  handle(task) {
    return answerWidget(task, (line, error) => this.error(line, error));
  }
}

module.exports = WidgetBoxWeather;
