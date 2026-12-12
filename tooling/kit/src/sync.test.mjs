import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { HEADER, KIT_FILE, KIT_STYLE_FILE, main, syncKit } from "./sync.mjs";

let root;
let opts;
const SOURCE = "/* kit */\nconst x = 1;\n";
const write = (file, text) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};
const read = (file) => readFileSync(path.join(root, file), "utf8");
const USES_KIT = '<script src="vendor/widget-kit.js"></script>';
const STYLE = "body { color: red; }\n";
const USES_STYLE = '<link rel="stylesheet" href="vendor/widget-kit.css">';

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "sync-kit-"));
  opts = { source: path.join(root, "kit.js"), styleSource: path.join(root, "kit.css") };
  write("kit.js", SOURCE);
  write("kit.css", STYLE);
  write("apps/com.a/app.json", "{}");
  write("apps/com.b/app.json", "{}");
  write("apps/com.a/widgets/clock/public/index.html", `<body>${USES_KIT}</body>`);
  write("apps/com.a/widgets/plain/public/index.html", "<body></body>");
  write("apps/com.b/widgets/timer/public/index.html", `<body>${USES_KIT}</body>`);
});

describe("REQ-PLAT-014 syncKit", () => {
  it("copies the kit, with a generated-file header, into every widget that loads it", () => {
    const result = syncKit(root, opts);
    expect(result.map((r) => [r.file, r.status])).toEqual([
      ["apps/com.a/widgets/clock/public/vendor/widget-kit.js", "written"],
      ["apps/com.b/widgets/timer/public/vendor/widget-kit.js", "written"],
    ]);
    expect(read("apps/com.a/widgets/clock/public/vendor/widget-kit.js")).toBe(HEADER + SOURCE);
    expect(existsSync(path.join(root, "apps/com.a/widgets/plain/public/vendor"))).toBe(false);
  });

  it("leaves copies that are up to date alone", () => {
    syncKit(root, opts);
    expect(syncKit(root, opts).map((r) => r.status)).toEqual(["ok", "ok"]);
  });

  it("only looks at the widgets of Homey apps, and only at widget pages", () => {
    // The sandbox is no Homey app, an app may have no widgets, a folder may hold no page.
    write("apps/sandbox/widgets/preview/public/index.html", `<body>${USES_KIT}</body>`);
    write("apps/com.c/app.json", "{}");
    write("apps/com.a/widgets/draft/public/notes.txt", "no page yet");
    expect(syncKit(root, opts).map((r) => r.file)).toEqual([
      "apps/com.a/widgets/clock/public/vendor/widget-kit.js",
      "apps/com.b/widgets/timer/public/vendor/widget-kit.js",
    ]);
  });

  it("in check mode reports stale and missing copies without writing", () => {
    syncKit(root, opts);
    write("apps/com.a/widgets/clock/public/vendor/widget-kit.js", "edited by hand");
    write("apps/com.a/widgets/plain/public/index.html", `<body>${USES_KIT}</body>`);
    const result = syncKit(root, { ...opts, check: true });
    expect(result.filter((r) => r.status !== "ok").map((r) => [r.file, r.status])).toEqual([
      ["apps/com.a/widgets/clock/public/vendor/widget-kit.js", "stale"],
      ["apps/com.a/widgets/plain/public/vendor/widget-kit.js", "missing"],
    ]);
    expect(read("apps/com.a/widgets/clock/public/vendor/widget-kit.js")).toBe("edited by hand");
  });

  it("flags a copy in a widget that no longer loads it", () => {
    syncKit(root, opts);
    write("apps/com.b/widgets/timer/public/index.html", "<body></body>");
    expect(syncKit(root, { ...opts, check: true })).toContainEqual({
      file: "apps/com.b/widgets/timer/public/vendor/widget-kit.js",
      status: "unused",
    });
    expect(
      existsSync(path.join(root, "apps/com.b/widgets/timer/public/vendor/widget-kit.js")),
    ).toBe(true);
  });

  it("removes such an unused copy when not checking", () => {
    syncKit(root, opts);
    write("apps/com.b/widgets/timer/public/index.html", "<body></body>");
    expect(syncKit(root, opts)).toContainEqual({
      file: "apps/com.b/widgets/timer/public/vendor/widget-kit.js",
      status: "removed",
    });
    expect(
      existsSync(path.join(root, "apps/com.b/widgets/timer/public/vendor/widget-kit.js")),
    ).toBe(false);
  });

  it("rewrites a stale copy when not checking", () => {
    syncKit(root, opts);
    write("apps/com.a/widgets/clock/public/vendor/widget-kit.js", "edited by hand");
    expect(syncKit(root, opts)).toContainEqual({
      file: "apps/com.a/widgets/clock/public/vendor/widget-kit.js",
      status: "written",
    });
    expect(read("apps/com.a/widgets/clock/public/vendor/widget-kit.js")).toBe(HEADER + SOURCE);
  });
});

describe("REQ-PLAT-014 syncKit for the kit stylesheet", () => {
  it("copies the stylesheet into every widget that links it, next to the script", () => {
    write("apps/com.a/widgets/clock/public/index.html", `<head>${USES_STYLE}</head>${USES_KIT}`);
    write("apps/com.a/widgets/plain/public/index.html", `<head>${USES_STYLE}</head>`);
    expect(syncKit(root, opts).map((r) => [r.file, r.status])).toEqual([
      ["apps/com.a/widgets/clock/public/vendor/widget-kit.js", "written"],
      ["apps/com.a/widgets/clock/public/vendor/widget-kit.css", "written"],
      ["apps/com.a/widgets/plain/public/vendor/widget-kit.css", "written"],
      ["apps/com.b/widgets/timer/public/vendor/widget-kit.js", "written"],
    ]);
    expect(read("apps/com.a/widgets/plain/public/vendor/widget-kit.css")).toBe(HEADER + STYLE);
  });

  it("reports a stale stylesheet in check mode and removes one no page links", () => {
    write("apps/com.a/widgets/plain/public/index.html", `<head>${USES_STYLE}</head>`);
    syncKit(root, opts);
    write("apps/com.a/widgets/plain/public/vendor/widget-kit.css", "edited by hand");
    expect(syncKit(root, { ...opts, check: true })).toContainEqual({
      file: "apps/com.a/widgets/plain/public/vendor/widget-kit.css",
      status: "stale",
    });
    write("apps/com.a/widgets/plain/public/index.html", "<body></body>");
    expect(syncKit(root, opts)).toContainEqual({
      file: "apps/com.a/widgets/plain/public/vendor/widget-kit.css",
      status: "removed",
    });
  });

  it("copies the package's own stylesheet by default", () => {
    expect(KIT_STYLE_FILE.endsWith(path.join("kit", "src", "widget-kit.css"))).toBe(true);
  });
});

describe("REQ-PLAT-014 the widget-kit sync and check commands", () => {
  const run = (args) => {
    const lines = [];
    const code = main(root, args, (line) => lines.push(line), opts);
    return { code, lines };
  };

  it("syncs and lists what it wrote, and succeeds", () => {
    expect(run(["sync"])).toEqual({
      code: 0,
      lines: [
        "written  apps/com.a/widgets/clock/public/vendor/widget-kit.js",
        "written  apps/com.b/widgets/timer/public/vendor/widget-kit.js",
      ],
    });
    expect(run(["check"])).toEqual({ code: 0, lines: [] });
    expect(run([])).toEqual({ code: 0, lines: [] });
  });

  it("fails a check that finds a copy to sync, and says how to fix it", () => {
    syncKit(root, opts);
    write("apps/com.a/widgets/clock/public/vendor/widget-kit.js", "edited by hand");
    expect(run(["check"])).toEqual({
      code: 1,
      lines: [
        "stale    apps/com.a/widgets/clock/public/vendor/widget-kit.js",
        "\nRun `widget-kit sync` and commit the result.",
      ],
    });
  });

  it("reads the apps from another folder with --apps", () => {
    write("homey/com.d/app.json", "{}");
    write("homey/com.d/widgets/w/public/index.html", `<body>${USES_KIT}</body>`);
    expect(run(["sync", "--apps", "homey"]).lines).toEqual([
      "written  homey/com.d/widgets/w/public/vendor/widget-kit.js",
    ]);
  });

  it("keeps the apps folder when --apps has no value, or another argument follows the command", () => {
    expect(run(["sync", "--apps"]).lines).toHaveLength(2);
    expect(run(["check", "homey"])).toEqual({ code: 0, lines: [] });
  });

  it("explains its usage for an unknown command", () => {
    expect(run(["copy"])).toEqual({
      code: 2,
      lines: ["Usage: widget-kit <sync|check> [--apps <folder>]"],
    });
  });

  it("copies the package's own kit file by default", () => {
    expect(KIT_FILE.endsWith(path.join("kit", "src", "widget-kit.js"))).toBe(true);
    expect(syncKit(root, { check: true }).map((r) => r.status)).toEqual(["missing", "missing"]);
  });
});
