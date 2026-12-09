import { describe, expect, it } from "vitest";
import { DEFAULT_SCENARIO, scenarioProblems } from "./scenarios.js";

const ok = { default: { label: "Normal", type: "mock" }, broken: { label: "Down", type: "error" } };

describe("REQ-SBX-004 scenarioProblems", () => {
  it("accepts scenarios that start with the default mock and have labels and known types", () => {
    expect(DEFAULT_SCENARIO).toBe("default");
    expect(scenarioProblems({ clock: ok }, ["clock"])).toEqual([]);
    expect(scenarioProblems({}, [])).toEqual([]);
  });

  it("names a widget that does not exist", () => {
    expect(scenarioProblems({ toaster: ok }, ["clock"])).toEqual(["toaster: no such widget"]);
  });

  it.each([
    [{ broken: ok.broken, default: ok.default }],
    [{ default: { label: "Down", type: "error" } }],
  ])("wants the default mock first: %j", (byId) => {
    expect(scenarioProblems({ clock: byId }, ["clock"])).toContain(
      'clock: the first scenario must be "default", of type mock',
    );
  });

  it("wants a label and a known type for each scenario", () => {
    const byId = {
      ...ok,
      blank: { label: " ", type: "mock" },
      odd: { label: "Odd", type: "live" },
    };
    expect(scenarioProblems({ clock: byId }, ["clock"])).toEqual([
      "clock.blank: no label",
      "clock.odd: unknown type",
    ]);
    expect(scenarioProblems({ clock: { ...ok, none: {} } }, ["clock"])).toEqual([
      "clock.none: no label",
      "clock.none: unknown type",
    ]);
  });
});
