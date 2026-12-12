import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appCopies, generateApps } from "./apps.js";

describe("REQ-SBX-001 generateApps of a made-up repo", () => {
  let apps;
  const write = (file, text = "{}") => {
    mkdirSync(path.dirname(path.join(apps, file)), { recursive: true });
    writeFileSync(path.join(apps, file), text);
  };

  beforeAll(() => {
    apps = mkdtempSync(path.join(os.tmpdir(), "apps-"));
    write(
      "com.example/app.json",
      JSON.stringify({
        id: "com.example",
        name: { en: "Example" },
        description: { en: "Does things" },
        brandColor: "#123456",
      }),
    );
    write("com.example/assets/icon.svg", "<svg/>");
    write(
      "com.example/sandbox/categories.json",
      JSON.stringify([{ id: "time", label: "Time", widgets: ["clock"] }]),
    );
    write("com.example/widgets/clock/widget.compose.json");
    write("com.example/widgets/bell/widget.compose.json");
    write("com.compose/.homeycompose/app.json", JSON.stringify({ name: { en: "Composed" } }));
    write("com.compose/widgets/dot/widget.compose.json");
    write("com.empty/app.json");
  });
  afterAll(() => rmSync(apps, { recursive: true }));

  it("lists each app with widgets, with its store name, colour, icon and categories", () => {
    expect(generateApps(apps)).toEqual([
      {
        app: "com.compose",
        name: { en: "Composed" },
        description: {},
        brandColor: null,
        icon: null,
        categories: [],
      },
      {
        app: "com.example",
        name: { en: "Example" },
        description: { en: "Does things" },
        brandColor: "#123456",
        icon: `/@fs${path.join(apps, "com.example/assets/icon.svg")}`,
        categories: [{ id: "time", label: "Time", widgets: ["clock"] }],
      },
    ]);
  });

  it("points a static build at the icon copies", () => {
    expect(generateApps(apps, { isStatic: true })[1].icon).toBe("apps/com.example/icon.svg");
  });

  it("falls back to the folder name", () => {
    write("com.bare/widgets/x/widget.compose.json");
    write("com.bare/.homeycompose/app.json");
    expect(generateApps(apps)[0]).toMatchObject({ app: "com.bare", name: { en: "com.bare" } });
    rmSync(path.join(apps, "com.bare"), { recursive: true });
  });
});

describe("REQ-SBX-008 appCopies", () => {
  it("copies each app icon into dist", () => {
    const list = [
      { app: "com.a", icon: "apps/com.a/icon.svg" },
      { app: "com.b", icon: null },
    ];
    expect(appCopies(list, "/apps", "/dist")).toEqual([
      { from: "/apps/com.a/assets/icon.svg", to: "/dist/apps/com.a/icon.svg" },
    ]);
  });
});
