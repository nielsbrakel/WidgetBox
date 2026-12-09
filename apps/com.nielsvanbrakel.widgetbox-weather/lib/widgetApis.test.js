import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);

// Required at collection time so Stryker sees the module bodies as static and the handlers as
// covered by the test that calls them.
const api = (widget) => require(`../widgets/${widget}/api.js`);
const handlers = [
  ["daily-forecast", api("daily-forecast"), "getData", "getForecast"],
  ["rain-graph", api("rain-graph"), "getData", "getRainForecast"],
  ["station", api("station"), "getData", "getStation"],
  ["weather-map", api("weather-map"), "getLocation", "getLocation"],
];

describe("REQ-WTH-002 widget APIs ask the app's one weather service", () => {
  it.each(handlers)(
    "%s hands the query to the app and returns its answer",
    async (_widget, module, handler, method) => {
      const answer = { from: method };
      const query = { lat: "52.1", lon: "5.1" };
      const app = { [method]: vi.fn().mockResolvedValue(answer) };
      await expect(module[handler]({ homey: { app }, query })).resolves.toBe(answer);
      expect(app[method]).toHaveBeenCalledTimes(1);
      if (handler === "getData") expect(app[method]).toHaveBeenCalledWith(query);
    },
  );
});
