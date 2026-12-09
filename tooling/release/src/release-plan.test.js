import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { main, planRelease } from "./release-plan.js";

const family = { stripPrefixes: ["widgets-"] };
const apps = [
  { id: "com.example.widgets-clocks", version: "0.2.0" },
  { id: "com.example.widgets-weather", version: "0.1.0" },
  { id: "com.example.widgets-layout", version: "0.1.1" },
];

describe("REQ-REL-002 planRelease after a push to main", () => {
  it("publishes every app whose version has no release tag yet", () => {
    const tags = [
      "com.example.widgets-clocks@0.1.0",
      "com.example.widgets-weather@0.1.0",
      "com.example.widgets-layout@0.1.0",
    ];
    expect(planRelease({ ...family, apps, tags })).toEqual([
      { id: "com.example.widgets-clocks", short: "clocks", version: "0.2.0" },
      { id: "com.example.widgets-layout", short: "layout", version: "0.1.1" },
    ]);
  });

  it("skips apps on hold, by short name, case and spaces ignored", () => {
    expect(planRelease({ ...family, apps, tags: [], hold: " Weather , Layout" })).toEqual([
      { id: "com.example.widgets-clocks", short: "clocks", version: "0.2.0" },
    ]);
  });

  it("holds nothing by default, and uses the bare id without prefixes", () => {
    expect(planRelease({ apps: apps.slice(0, 1) })).toEqual([
      { id: "com.example.widgets-clocks", short: "widgets-clocks", version: "0.2.0" },
    ]);
  });

  it("ignores tags of packages that are not Homey apps", () => {
    const tags = ["@example/kit@0.0.0", "com.example.widgets-clocks@0.2.0"];
    expect(planRelease({ ...family, apps: apps.slice(0, 1), tags })).toEqual([]);
  });

  it("publishes nothing when every version is tagged", () => {
    const tags = apps.map((app) => `${app.id}@${app.version}`);
    expect(planRelease({ ...family, apps, tags })).toEqual([]);
  });
});

describe("REQ-REL-002 planRelease for a manual run", () => {
  it("publishes the chosen app at its checked-in version, even when on hold or tagged", () => {
    const tags = ["com.example.widgets-weather@0.1.0"];
    expect(planRelease({ ...family, apps, tags, dispatchApp: "weather", hold: "weather" })).toEqual(
      [{ id: "com.example.widgets-weather", short: "weather", version: "0.1.0" }],
    );
  });

  it("uses the bare name for apps outside the widget family", () => {
    const withPond = [...apps, { id: "com.example.pond", version: "2.0.0" }];
    expect(planRelease({ ...family, apps: withPond, dispatchApp: "pond" })).toEqual([
      { id: "com.example.pond", short: "pond", version: "2.0.0" },
    ]);
  });

  it("fails for an unknown app", () => {
    expect(() => planRelease({ ...family, apps, dispatchApp: "toaster" })).toThrow(/toaster/);
  });
});

describe("REQ-REL-002 release-plan main", () => {
  const root = mkdtempSync(path.join(tmpdir(), "release-plan-"));
  const write = (file, value) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), JSON.stringify(value));
  };
  write("homey-widgets.config.json", { stripPrefixes: ["widgets-"], releaseHold: ["pond"] });
  for (const [id, version] of [
    ["com.example.widgets-layout", "0.1.1"],
    ["com.example.pond", "2.0.0"],
  ]) {
    write(`apps/${id}/app.json`, { id });
    write(`apps/${id}/package.json`, { name: id, version });
  }
  write("apps/preview/package.json", { name: "preview", version: "0.0.0" });
  write("apps/com.example.draft/app.json", { id: "com.example.draft" });
  const planned = (env) => JSON.parse(main(root, env).replace(/^apps=/, "")).map((a) => a.short);

  it("reads the repository's apps and prints the plan as a GitHub output line", () => {
    expect(main(root, { APP: "layout", TAGS: "", HOLD: "" })).toBe(
      'apps=[{"id":"com.example.widgets-layout","short":"layout","version":"0.1.1"}]',
    );
  });

  it("holds the configured apps while the hold variable is unset or empty", () => {
    expect(planned({ TAGS: "" })).toEqual(["layout"]);
    expect(planned({ HOLD: "" })).toEqual(["layout"]);
  });

  it("holds only what the variable names once it is set", () => {
    expect(planned({ TAGS: "", HOLD: "none" })).toEqual(["pond", "layout"]);
    expect(planned({ HOLD: "layout" })).toEqual(["pond"]);
  });

  it("reads the tags one per line and plans nothing when every version is tagged", () => {
    const tags = " com.example.widgets-layout@0.1.1\ncom.example.pond@2.0.0\n";
    expect(main(root, { TAGS: tags, HOLD: "none" })).toBe("apps=[]");
  });
});
