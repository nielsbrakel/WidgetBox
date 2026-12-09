import { readFileSync } from "node:fs";
import path from "node:path";
import { scenarioProblems } from "@homey-widgets/sandbox/scenarios";
import { describe, expect, it } from "vitest";
import plugin from "./index.js";

describe("REQ-SBX-004 the video widget's debug scenarios", () => {
  it("are complete and for the video widget", () => {
    expect(scenarioProblems(plugin.scenarios, ["video"])).toEqual([]);
  });

  it("simulate iOS through the flag the page reads", () => {
    const page = path.resolve(import.meta.dirname, "../widgets/video/public/index.html");
    expect(readFileSync(page, "utf8")).toContain("__SIMULATE_IOS__");
    expect(plugin.scenarios.video.ios.globals).toEqual({ __SIMULATE_IOS__: true });
  });
});
