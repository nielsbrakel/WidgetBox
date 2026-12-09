import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_HOLD, main, planRelease, shortName } from "./release-plan.mjs";

const apps = [
  { id: "com.nielsvanbrakel.widgetbox-clocks", version: "0.2.0" },
  { id: "com.nielsvanbrakel.widgetbox-weather", version: "0.1.0" },
  { id: "com.nielsvanbrakel.widgetbox-layout", version: "0.1.1" },
];

describe("REQ-REL-002 planRelease after a push to main", () => {
  it("publishes every app whose version has no release tag yet", () => {
    const tags = [
      "com.nielsvanbrakel.widgetbox-clocks@0.1.0",
      "com.nielsvanbrakel.widgetbox-weather@0.1.0",
      "com.nielsvanbrakel.widgetbox-layout@0.1.0",
    ];
    expect(planRelease({ apps, tags })).toEqual([
      { id: "com.nielsvanbrakel.widgetbox-clocks", short: "clocks", version: "0.2.0" },
      { id: "com.nielsvanbrakel.widgetbox-layout", short: "layout", version: "0.1.1" },
    ]);
  });

  it("skips apps on hold, by short name, case and spaces ignored", () => {
    expect(planRelease({ apps, tags: [], hold: " Weather , Layout" })).toEqual([
      { id: "com.nielsvanbrakel.widgetbox-clocks", short: "clocks", version: "0.2.0" },
    ]);
  });

  it("holds weather and the aquarium unless told otherwise", () => {
    const withAquarium = [...apps, { id: "com.nielsvanbrakel.aquarium", version: "0.1.0" }];
    expect(planRelease({ apps: withAquarium, tags: [] }).map((app) => app.short)).toEqual([
      "clocks",
      "layout",
    ]);
  });

  it("ignores tags of packages that are not Homey apps", () => {
    const tags = ["@widgetbox/widget-kit@0.0.0", "com.nielsvanbrakel.widgetbox-clocks@0.2.0"];
    expect(planRelease({ apps: apps.slice(0, 1), tags })).toEqual([]);
  });

  it("publishes nothing when every version is tagged", () => {
    const tags = apps.map((app) => `${app.id}@${app.version}`);
    expect(planRelease({ apps, tags })).toEqual([]);
  });
});

describe("REQ-REL-002 planRelease for a manual run", () => {
  it("publishes the chosen app at its checked-in version, even when on hold or tagged", () => {
    const tags = ["com.nielsvanbrakel.widgetbox-weather@0.1.0"];
    expect(planRelease({ apps, tags, dispatchApp: "weather", hold: "weather" })).toEqual([
      { id: "com.nielsvanbrakel.widgetbox-weather", short: "weather", version: "0.1.0" },
    ]);
  });

  it("uses the bare name for apps outside the widget family", () => {
    const withAquarium = [...apps, { id: "com.nielsvanbrakel.aquarium", version: "2.0.0" }];
    expect(planRelease({ apps: withAquarium, dispatchApp: "aquarium" })).toEqual([
      { id: "com.nielsvanbrakel.aquarium", short: "aquarium", version: "2.0.0" },
    ]);
  });

  it("fails for an unknown app", () => {
    expect(() => planRelease({ apps, dispatchApp: "toaster" })).toThrow(/toaster/);
  });
});

describe("REQ-REL-002 release-plan main", () => {
  const planned = (env) => JSON.parse(main(env).replace(/^apps=/, "")).map((app) => app.short);

  it("reads this repository's apps and prints the plan as a GitHub output line", () => {
    const line = main({ APP: "layout", TAGS: "", HOLD: "" });
    expect(line).toMatch(/^apps=\[\{"id":"com\.nielsvanbrakel\.widgetbox-layout","short":"layout"/);
  });

  it("holds weather and the aquarium when the hold variable is not set", () => {
    expect(DEFAULT_HOLD).toBe("weather,aquarium");
    expect(planned({ TAGS: "" }).sort()).toEqual(["clocks", "layout", "video"]);
    expect(planned({ TAGS: "", HOLD: "" }).sort()).toEqual(["clocks", "layout", "video"]);
    expect(planned({ HOLD: "" }).sort()).toEqual(["clocks", "layout", "video"]);
  });

  it("holds only what the variable names once it is set", () => {
    expect(planned({ TAGS: "", HOLD: "none" }).sort()).toEqual([
      "aquarium",
      "clocks",
      "layout",
      "video",
      "weather",
    ]);
  });

  it("reads the tags one per line and plans nothing when every version is tagged", () => {
    const appsDir = path.resolve(import.meta.dirname, "../apps");
    const tags = readdirSync(appsDir)
      .filter((name) => name.startsWith("com.nielsvanbrakel."))
      .map((name) => JSON.parse(readFileSync(path.join(appsDir, name, "package.json"), "utf8")))
      .map((pkg) => `${pkg.name}@${pkg.version}`);
    expect(tags).toHaveLength(5);
    expect(main({ TAGS: ` ${tags.join("\n")}\n`, HOLD: "none" })).toBe("apps=[]");
  });
});

describe("shortName", () => {
  it.each([
    ["com.nielsvanbrakel.widgetbox-clocks", "clocks"],
    ["com.nielsvanbrakel.widgetbox-weather", "weather"],
    ["com.nielsvanbrakel.aquarium", "aquarium"],
    // The family prefix only counts at the start.
    ["com.nielsvanbrakel.tank-widgetbox-x", "tank-widgetbox-x"],
  ])("%s is %s", (id, short) => {
    expect(shortName(id)).toBe(short);
  });
});
