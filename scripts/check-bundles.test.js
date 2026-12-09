import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { checkBuild, main } from "./check-bundles.mjs";

let root;
const write = (file, bytes = 10) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), "x".repeat(bytes));
};
const CLOCKS = "apps/com.nielsvanbrakel.widgetbox-clocks";
const LAYOUT = "apps/com.nielsvanbrakel.widgetbox-layout";

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "check-bundles-"));
  write(`${CLOCKS}/app.json`);
  write(`${LAYOUT}/app.json`);
  write("apps/sandbox/package.json");
  mkdirSync(path.join(root, "scripts"));
  writeFileSync(
    path.join(root, "scripts/bundle-budgets.json"),
    JSON.stringify({ appKb: { default: 4, "com.nielsvanbrakel.widgetbox-layout": 1 } }),
  );
});

/** A stand-in for `homey app build`: copies a fixed list of files into the app's .homeybuild. */
const buildWith = (files) => (/** @type {string} */ appDir) => {
  for (const [file, bytes] of files)
    write(path.relative(root, path.join(appDir, ".homeybuild", file)), bytes);
};

describe("REQ-REL-004 checkBuild", () => {
  it("passes a clean build within its budget", () => {
    write(".homeybuild/app.js", 1024);
    write(".homeybuild/node_modules/homey/index.js");
    write(".homeybuild/widgets/clock/public/index.html", 1024);
    expect(checkBuild(path.join(root, ".homeybuild"), 2)).toEqual({
      files: 3,
      kb: 2,
      problems: [],
    });
  });

  it.each([
    "lib/timer.test.js",
    "README.md",
    "test/helper.js",
    "widgets/clock/docs/notes.txt",
    "sandbox/mock.js",
    "node_modules/left-pad/index.js",
  ])("fails a build that ships the development file %s", (file) => {
    write(`.homeybuild/${file}`);
    expect(checkBuild(path.join(root, ".homeybuild"), 100).problems).toEqual([
      `ships a development file: ${file}`,
    ]);
  });

  it("fails a build over its budget, and not one at it", () => {
    write(".homeybuild/big.jpg", 3 * 1024);
    expect(checkBuild(path.join(root, ".homeybuild"), 3).problems).toEqual([]);
    expect(checkBuild(path.join(root, ".homeybuild"), 2).problems).toEqual([
      "bundle is 3 KB, budget 2 KB",
    ]);
  });
});

describe("REQ-REL-004 check-bundles command", () => {
  const run = (args, files) => {
    const lines = [];
    const code = main(root, args, (line) => lines.push(line), buildWith(files));
    return { code, lines };
  };

  it("builds every Homey app, not the sandbox, each against its own budget or the default", () => {
    expect(run([], [["app.js", 2 * 1024]])).toEqual({
      code: 1,
      lines: [
        "✓ com.nielsvanbrakel.widgetbox-clocks: 1 files, 2 KB",
        "✗ com.nielsvanbrakel.widgetbox-layout: 1 files, 2 KB",
        "    bundle is 2 KB, budget 1 KB",
      ],
    });
  });

  it("exits 0 when every chosen app passes, and takes a short name or an id", () => {
    expect(run(["clocks"], [["app.js", 10]])).toEqual({
      code: 0,
      lines: ["✓ com.nielsvanbrakel.widgetbox-clocks: 1 files, 0 KB"],
    });
    expect(run(["com.nielsvanbrakel.widgetbox-clocks"], [["app.js", 10]]).code).toBe(0);
  });

  it("builds each app named, and only those", () => {
    const built = [];
    const files = buildWith([["app.js", 10]]);
    const code = main(
      root,
      ["layout", "clocks"],
      () => {},
      (dir) => {
        built.push(path.relative(root, dir));
        files(dir);
      },
    );
    expect(code).toBe(0);
    expect(built).toEqual([CLOCKS, LAYOUT]);
  });

  it("fails on a development file in the build", () => {
    expect(run(["clocks"], [["README.md", 10]])).toEqual({
      code: 1,
      lines: [
        "✗ com.nielsvanbrakel.widgetbox-clocks: 1 files, 0 KB",
        "    ships a development file: README.md",
      ],
    });
  });

  it("refuses an app it does not know before building anything", () => {
    const built = [];
    expect(() =>
      main(
        root,
        ["clocks", "toaster", "kettle"],
        () => {},
        (dir) => built.push(dir),
      ),
    ).toThrow("Unknown app: toaster, kettle");
    expect(built).toEqual([]);
  });
});
