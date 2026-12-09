import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_SCENARIO, SCENARIOS } from "./scenarios.js";

const APPS = path.resolve(import.meta.dirname, "../../..");
const widgetIds = globSync("com.*/widgets/*/widget.compose.json", { cwd: APPS }).map(
  (file) => file.split(path.sep)[2],
);
// The weather mocks answer these with live Buienradar data (mocks/weatherMocks.js).
const LIVE = ["rain-graph", "station", "daily-forecast"];

describe("REQ-SBX-004 debug scenarios", () => {
  it("are listed for widgets that exist", () => {
    expect(widgetIds.length).toBeGreaterThan(10);
    for (const id of Object.keys(SCENARIOS)) expect(widgetIds).toContain(id);
  });

  it.each(Object.entries(SCENARIOS))("%s starts in the default scenario", (_, scenarios) => {
    expect(Object.keys(scenarios)[0]).toBe(DEFAULT_SCENARIO);
    expect(scenarios[DEFAULT_SCENARIO].type).toBe("mock");
  });

  it.each(Object.entries(SCENARIOS))(
    "%s has a label and a known type for each",
    (id, scenarios) => {
      for (const scenario of Object.values(scenarios)) {
        expect(scenario.label).toMatch(/\S/);
        expect(["mock", "error", "real"]).toContain(scenario.type);
        if (scenario.type === "real") expect(LIVE).toContain(id);
      }
    },
  );

  it("offer to simulate iOS only for the widgets that read the flag", () => {
    const readsFlag = (id) =>
      globSync(`com.*/widgets/${id}/public/index.html`, { cwd: APPS }).some((file) =>
        readFileSync(path.join(APPS, file), "utf8").includes("__SIMULATE_IOS__"),
      );
    const ios = Object.keys(SCENARIOS).filter((id) => Object.hasOwn(SCENARIOS[id], "ios"));
    expect(widgetIds.filter(readsFlag).sort()).toEqual([...ios].sort());
  });
});
