// The weather widgets in the sandbox (@homey-widgets/sandbox): their debug scenarios and mock
// API. Development only: .homeyignore keeps sandbox/ out of the app.
import { handleWeatherApi, WEATHER_WIDGETS } from "./weather-mocks.js";

export default {
  scenarios: {
    "rain-graph": {
      default: { label: "Dynamic Rain (Default)", type: "mock" },
      real: { label: "Real Data (Live)", type: "real" },
      "no-rain": { label: "No Rain", type: "mock" },
      "light-rain": { label: "Light Rain", type: "mock" },
      "heavy-rain": { label: "Heavy Rain", type: "mock" },
      "out-of-range": { label: "Outside NL/BE", type: "mock" },
      "no-location": { label: "No Location", type: "mock" },
      error: { label: "API Error", type: "error" },
    },
    station: {
      default: { label: "Station Data (Default)", type: "mock" },
      real: { label: "Real Data (Live)", type: "real" },
      "no-location": { label: "No Location", type: "mock" },
      error: { label: "API Error", type: "error" },
    },
    "daily-forecast": {
      default: { label: "Forecast (Default)", type: "mock" },
      real: { label: "Real Data (Live)", type: "real" },
      "no-location": { label: "No Location", type: "mock" },
      error: { label: "API Error", type: "error" },
    },
    "weather-map": {
      default: { label: "Normal (Default)", type: "mock" },
      "no-location": { label: "No Homey Location", type: "mock" },
      ios: { label: "Simulate iOS", type: "mock", globals: { __SIMULATE_IOS__: true } },
    },
  },

  /** @param {{ widgetId: string, endpoint: string, scenarioId: string, scenario: { type: string } }} call */
  api({ widgetId, endpoint, scenarioId, scenario }) {
    if (!WEATHER_WIDGETS.includes(widgetId)) return undefined;
    return handleWeatherApi(widgetId, { ...scenario, id: scenarioId }, endpoint);
  },
};
