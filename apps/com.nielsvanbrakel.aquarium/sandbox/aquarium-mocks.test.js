import { scenarioProblems } from "@homey-widgets/sandbox/scenarios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAquariumApi } from "./aquarium-mocks.js";
import plugin from "./index.js";

// The game modules are page scripts. Load them as CommonJS, as the Homey and the aquarium's own
// tests do: a second, Vite-transformed copy would split their unit coverage in two.
vi.mock("../widgets/aquarium/public/catalog.js", () => ({}));
vi.mock("../widgets/aquarium/public/engine.js", async () => ({
  default: (await import("node:module")).createRequire(import.meta.url)(
    "../widgets/aquarium/public/engine.js",
  ),
}));
vi.mock("../widgets/aquarium/public/server.js", async () => ({
  default: (await import("node:module")).createRequire(import.meta.url)(
    "../widgets/aquarium/public/server.js",
  ),
}));

const memoryStorage = () => {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
};

beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 9, 2, 8, 0) });
  vi.stubGlobal("localStorage", memoryStorage());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const load = (scenario) => handleAquariumApi("GET", undefined, scenario).save;
const fishIn = (save) => Object.values(save.tanks).flatMap((tank) => tank.fish);
const scenarioIds = Object.keys(plugin.scenarios.aquarium);

describe("REQ-SBX-004 aquarium scenarios", () => {
  it("are complete and for the aquarium widget", () => {
    expect(scenarioProblems(plugin.scenarios, ["aquarium"])).toEqual([]);
  });

  it("are answered by the plugin for the aquarium only", () => {
    expect(
      plugin.api({ widgetId: "aquarium", method: "GET", scenarioId: "rich" }).save.tanks.abyss
        .unlocked,
    ).toBe(true);
    expect(plugin.api({ widgetId: "other", method: "GET", scenarioId: "rich" })).toBeUndefined();
  });

  it("starts the default scenario as a brand-new widget, in the tutorial", () => {
    const state = handleAquariumApi("GET", undefined, "default");
    expect(state.created).toBe(true);
    expect(state.save.tut).toBe(0);
  });

  it.each(scenarioIds.filter((id) => id !== "default"))(
    "%s is a save of its own that the game loads as it was built",
    (id) => {
      const save = load(id);
      const fresh = load("default");
      expect(save).not.toEqual(fresh);
      // The scenarios skip the tutorial.
      expect(save.tut).toBeGreaterThan(0);
      expect(fishIn(save).length).toBeGreaterThan(0);
    },
  );

  it("keeps the progress of the scenario that is already loaded", () => {
    expect(load("amazon").tanks.amazon.unlocked).toBe(true);
    // A game reset is progress too: the scenario's save is not built again on the next call.
    handleAquariumApi("POST", { reset: true }, "amazon");
    expect(load("amazon").tanks.amazon.unlocked).toBe(false);
  });

  it("builds the scenario's save again after another scenario", () => {
    handleAquariumApi("POST", { reset: true }, "amazon");
    expect(load("default").tanks.amazon.unlocked).toBe(false);
    expect(load("amazon").tanks.amazon.unlocked).toBe(true);
  });

  it.each(["no-such-scenario", "constructor", "__proto__"])(
    "starts the unknown scenario %j as a new widget",
    (id) => {
      expect(load(id).tut).toBe(0);
    },
  );

  it("starts over without a returning player's gift when the stored save is unreadable", () => {
    const fresh = load("default");
    localStorage.setItem(
      "aquarium2_sandbox",
      JSON.stringify({ scenario: "default", save: { v: fresh.v, tanks: [] } }),
    );
    const state = handleAquariumApi("GET", undefined, "default");
    expect(state.created).toBe(true);
    expect(state.save.coins).toBe(fresh.coins);
  });

  it("recovers from a stored value that is not JSON", () => {
    localStorage.setItem("aquarium2_sandbox", "{broken");
    expect(load("reef").tanks.reef.unlocked).toBe(true);
  });
});
