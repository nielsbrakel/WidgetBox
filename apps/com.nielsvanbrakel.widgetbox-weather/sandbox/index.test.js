import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { scenarioProblems } from "@homey-widgets/sandbox/scenarios";
import { describe, expect, it } from "vitest";
import plugin from "./index.js";

const WIDGETS = path.resolve(import.meta.dirname, "../widgets");
const widgetIds = readdirSync(WIDGETS).sort();
// The weather mocks answer these with live Buienradar data (weather-mocks.js).
const LIVE = ["rain-graph", "station", "daily-forecast"];

describe("REQ-SBX-004 the weather widgets' debug scenarios", () => {
  it("are complete and for widgets of this app", () => {
    expect(scenarioProblems(plugin.scenarios, widgetIds)).toEqual([]);
  });

  it("fetch real data only for the widgets with a live handler", () => {
    for (const [id, scenarios] of Object.entries(plugin.scenarios)) {
      for (const scenario of Object.values(scenarios)) {
        if (scenario.type === "real") expect(LIVE).toContain(id);
      }
    }
  });

  it("simulate iOS only for the widgets that read the flag", () => {
    const readsFlag = (id) =>
      readFileSync(path.join(WIDGETS, id, "public/index.html"), "utf8").includes(
        "__SIMULATE_IOS__",
      );
    const ios = Object.keys(plugin.scenarios).filter(
      (id) => plugin.scenarios[id].ios?.globals?.__SIMULATE_IOS__,
    );
    expect(widgetIds.filter(readsFlag)).toEqual(ios.sort());
  });

  it("answer the weather widgets' calls with the scenario, and leave the others alone", async () => {
    const call = { endpoint: "/location", scenarioId: "no-location", scenario: { type: "mock" } };
    expect(await plugin.api({ ...call, widgetId: "station" })).toBeNull();
    expect(await plugin.api({ ...call, widgetId: "rain-radar" })).toBeUndefined();
  });
});
