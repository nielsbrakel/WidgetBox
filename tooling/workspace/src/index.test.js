import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  appFolders,
  CONFIG_FILE,
  DEFAULT_CONFIG,
  flatten,
  homeyApps,
  imageSize,
  isHomeyApp,
  loadConfig,
  shortName,
  widgetsOf,
} from "./index.js";

let root;
const write = (file, text = "{}") => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "workspace-"));
  write("apps/com.b/app.json", JSON.stringify({ id: "com.b" }));
  write("apps/com.b/package.json", JSON.stringify({ name: "com.b", version: "1.0.0" }));
  write("apps/com.a/.homeycompose/app.json", JSON.stringify({ id: "com.a" }));
  write("apps/com.a/widgets/clock/widget.compose.json", JSON.stringify({ name: { en: "Clock" } }));
  write("apps/com.a/widgets/draft/notes.txt", "no compose file yet");
  write("apps/preview/package.json");
  write("apps/readme.txt", "a file");
});

describe("finding apps", () => {
  it("knows a Homey app by its app.json or compose app.json", () => {
    expect(isHomeyApp(path.join(root, "apps/com.a"))).toBe(true);
    expect(isHomeyApp(path.join(root, "apps/com.b"))).toBe(true);
    expect(isHomeyApp(path.join(root, "apps/preview"))).toBe(false);
  });

  it("lists only app folders, sorted", () => {
    expect(appFolders(path.join(root, "apps"))).toEqual(["com.a", "com.b"]);
  });

  it("reads each app's manifests and takes its id from app.json, package.json or the folder", () => {
    write("apps/com.c/app.json", "{}");
    const apps = homeyApps(path.join(root, "apps"));
    expect(apps.map((app) => app.id)).toEqual(["com.a", "com.b", "com.c"]);
    expect(apps[0].compose).toEqual({ id: "com.a" });
    expect(apps[0].manifest).toBeUndefined();
    expect(apps[1].pkg).toEqual({ name: "com.b", version: "1.0.0" });
    expect(apps[1].dir).toBe(path.join(root, "apps/com.b"));
  });

  it("prefers the id in app.json over the package name", () => {
    write("apps/com.b/package.json", JSON.stringify({ name: "b-package" }));
    expect(homeyApps(path.join(root, "apps"))[1].id).toBe("com.b");
    write("apps/com.b/app.json", "{}");
    expect(homeyApps(path.join(root, "apps"))[1].id).toBe("b-package");
  });

  it("lists an app's widgets that have a compose file", () => {
    const [a, b] = homeyApps(path.join(root, "apps"));
    expect(widgetsOf(a).map((w) => [w.id, w.compose.name.en])).toEqual([["clock", "Clock"]]);
    expect(widgetsOf(b)).toEqual([]);
  });
});

describe("imageSize", () => {
  it("reads a PNG's size from its header", () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(500, 16);
    png.writeUInt32BE(350, 20);
    write("a.png", png);
    expect(imageSize(path.join(root, "a.png"))).toEqual({ type: "png", width: 500, height: 350 });
  });

  it("reads a JPEG's size from its frame header, past other segments", () => {
    // SOI, an APP0 segment of 4 bytes, a DHT (C4) segment that must be skipped, then SOF0.
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc4, 0x00, 0x02, 0xff, 0xc0, 0x00,
      0x08, 0x08, 0x01, 0x2c, 0x01, 0xf4,
    ]);
    write("a.jpg", jpeg);
    expect(imageSize(path.join(root, "a.jpg"))).toEqual({ type: "jpeg", width: 500, height: 300 });
  });

  it("reads the last frame type, SOF15", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xcf, 0x00, 0x08, 0x08, 0x00, 0x10, 0x00, 0x20]);
    write("b.jpg", jpeg);
    expect(imageSize(path.join(root, "b.jpg"))).toEqual({ type: "jpeg", width: 32, height: 16 });
  });

  it("refuses a JPEG without a frame header, and a file that only starts like one", () => {
    write("c.jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x02]));
    expect(() => imageSize(path.join(root, "c.jpg"))).toThrow("Not a PNG or JPEG");
    write("d.bin", Buffer.from([0xff, 0x00, 0xff, 0xc0, 0x00, 0x08, 0x08, 0x00, 0x10, 0x00, 0x20]));
    expect(() => imageSize(path.join(root, "d.bin"))).toThrow("Not a PNG or JPEG");
    write("e.bin", Buffer.from([0x00, 0xd8, 0xff, 0xc0, 0x00, 0x08, 0x08, 0x00, 0x10, 0x00, 0x20]));
    expect(() => imageSize(path.join(root, "e.bin"))).toThrow("Not a PNG or JPEG");
  });

  it("refuses anything else", () => {
    write("a.gif", Buffer.from("GIF89a-------------------"));
    expect(() => imageSize(path.join(root, "a.gif"))).toThrow("Not a PNG or JPEG");
  });
});

describe("flatten", () => {
  it("turns nested locale objects into dotted keys", () => {
    expect(flatten({ a: { b: "x", c: { d: "y" } }, e: "z" })).toEqual([
      ["a.b", "x"],
      ["a.c.d", "y"],
      ["e", "z"],
    ]);
  });
});

describe("loadConfig", () => {
  it("gives the defaults without a config file", () => {
    expect(loadConfig(root)).toEqual(DEFAULT_CONFIG);
  });

  it("lays the repository's config file over the defaults, without its comments", () => {
    write(
      CONFIG_FILE,
      JSON.stringify({ $schema: "x", $comment: "y", languages: ["en", "nl"], appsDir: "homey" }),
    );
    expect(loadConfig(root)).toEqual({
      ...DEFAULT_CONFIG,
      languages: ["en", "nl"],
      appsDir: "homey",
    });
  });
});

describe("shortName", () => {
  it.each([
    ["com.example.pond", [], "pond"],
    ["com.example.widgets-clocks", ["widgets-"], "clocks"],
    ["com.example.widgets-clocks", [], "widgets-clocks"],
    ["com.example.other-clocks", ["widgets-", "other-"], "clocks"],
    ["plain", [], "plain"],
  ])("%s with %j is %s", (id, prefixes, short) => {
    expect(shortName(id, prefixes)).toBe(short);
  });
});
