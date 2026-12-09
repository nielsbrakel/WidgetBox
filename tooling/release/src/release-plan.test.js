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

describe("REQ-REL-002 planRelease after a version merge", () => {
  it("publishes every app changesets tagged", () => {
    const published = [
      { name: "com.example.widgets-clocks", version: "0.2.0" },
      { name: "com.example.widgets-layout", version: "0.1.1" },
    ];
    expect(planRelease({ ...family, apps, published })).toEqual([
      { id: "com.example.widgets-clocks", short: "clocks", version: "0.2.0" },
      { id: "com.example.widgets-layout", short: "layout", version: "0.1.1" },
    ]);
  });

  it("skips apps on hold, by short name, case and spaces ignored", () => {
    const published = [
      { name: "com.example.widgets-clocks", version: "0.2.0" },
      { name: "com.example.widgets-weather", version: "0.1.0" },
    ];
    expect(planRelease({ ...family, apps, published, hold: " Weather , pond" })).toEqual([
      { id: "com.example.widgets-clocks", short: "clocks", version: "0.2.0" },
    ]);
  });

  it("ignores tagged packages that are not Homey apps", () => {
    expect(
      planRelease({ ...family, apps, published: [{ name: "sandbox", version: "1.0.0" }] }),
    ).toEqual([]);
  });

  it("publishes nothing when nothing was tagged", () => {
    expect(planRelease({ ...family, apps, published: [] })).toEqual([]);
  });
});

describe("REQ-REL-002 planRelease for a manual run", () => {
  it("publishes the chosen app at its checked-in version, even when on hold", () => {
    expect(planRelease({ ...family, apps, dispatchApp: "weather", hold: "weather" })).toEqual([
      { id: "com.example.widgets-weather", short: "weather", version: "0.1.0" },
    ]);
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

describe("release-plan main", () => {
  const root = mkdtempSync(path.join(tmpdir(), "release-plan-"));
  const write = (file, value) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), JSON.stringify(value));
  };
  write("homey-widgets.config.json", { stripPrefixes: ["widgets-"] });
  for (const [id, version] of [
    ["com.example.widgets-layout", "0.1.1"],
    ["com.example.pond", "2.0.0"],
  ]) {
    write(`apps/${id}/app.json`, { id });
    write(`apps/${id}/package.json`, { name: id, version });
  }
  write("apps/preview/package.json", { name: "preview", version: "0.0.0" });
  write("apps/com.example.draft/app.json", { id: "com.example.draft" });

  it("reads the repository's apps and prints the plan as a GitHub output line", () => {
    expect(main(root, { APP: "layout", PUBLISHED: "", HOLD: "" })).toBe(
      'apps=[{"id":"com.example.widgets-layout","short":"layout","version":"0.1.1"}]',
    );
  });

  it("holds back the apps HOLD names", () => {
    const published = JSON.stringify([{ name: "com.example.pond", version: "2.0.0" }]);
    expect(main(root, { PUBLISHED: published, HOLD: "pond" })).toBe("apps=[]");
  });

  it("plans the tagged apps after a version merge", () => {
    const published = JSON.stringify([{ name: "com.example.pond", version: "2.0.0" }]);
    expect(main(root, { PUBLISHED: published })).toBe(
      'apps=[{"id":"com.example.pond","short":"pond","version":"2.0.0"}]',
    );
  });

  it("plans nothing for a push without tags", () => {
    expect(main(root, { PUBLISHED: "[]" })).toBe("apps=[]");
    expect(main(root, {})).toBe("apps=[]");
  });
});
