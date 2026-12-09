import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { HEADER, main, syncKit } from "./sync-kit.mjs";

let root;
const SOURCE = "/* kit */\nconst x = 1;\n";
const write = (file, text) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};
const read = (file) => readFileSync(path.join(root, file), "utf8");
const USES_KIT = '<script src="vendor/widget-kit.js"></script>';

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "sync-kit-"));
  write("packages/widget-kit/src/widget-kit.js", SOURCE);
  write("apps/com.a/widgets/clock/public/index.html", `<body>${USES_KIT}</body>`);
  write("apps/com.a/widgets/plain/public/index.html", "<body></body>");
  write("apps/com.b/widgets/timer/public/index.html", `<body>${USES_KIT}</body>`);
});

describe("REQ-PLAT-014 syncKit", () => {
  it("copies the kit, with a generated-file header, into every widget that loads it", () => {
    const result = syncKit(root);
    expect(result.map((r) => [r.file, r.status])).toEqual([
      ["apps/com.a/widgets/clock/public/vendor/widget-kit.js", "written"],
      ["apps/com.b/widgets/timer/public/vendor/widget-kit.js", "written"],
    ]);
    expect(read("apps/com.a/widgets/clock/public/vendor/widget-kit.js")).toBe(HEADER + SOURCE);
    expect(existsSync(path.join(root, "apps/com.a/widgets/plain/public/vendor"))).toBe(false);
  });

  it("leaves copies that are up to date alone", () => {
    syncKit(root);
    expect(syncKit(root).map((r) => r.status)).toEqual(["ok", "ok"]);
  });

  it("only looks at the widgets of Homey apps, and only at widget pages", () => {
    // The sandbox is no Homey app, an app may have no widgets, a folder may hold no page.
    write("apps/sandbox/widgets/preview/public/index.html", `<body>${USES_KIT}</body>`);
    mkdirSync(path.join(root, "apps/com.c"), { recursive: true });
    write("apps/com.a/widgets/draft/public/notes.txt", "no page yet");
    expect(syncKit(root).map((r) => r.file)).toEqual([
      "apps/com.a/widgets/clock/public/vendor/widget-kit.js",
      "apps/com.b/widgets/timer/public/vendor/widget-kit.js",
    ]);
  });

  it("in check mode reports stale and missing copies without writing", () => {
    syncKit(root);
    write("apps/com.a/widgets/clock/public/vendor/widget-kit.js", "edited by hand");
    write("apps/com.a/widgets/plain/public/index.html", `<body>${USES_KIT}</body>`);
    const result = syncKit(root, { check: true });
    expect(result.filter((r) => r.status !== "ok").map((r) => [r.file, r.status])).toEqual([
      ["apps/com.a/widgets/clock/public/vendor/widget-kit.js", "stale"],
      ["apps/com.a/widgets/plain/public/vendor/widget-kit.js", "missing"],
    ]);
    expect(read("apps/com.a/widgets/clock/public/vendor/widget-kit.js")).toBe("edited by hand");
  });

  it("flags a copy in a widget that no longer loads it", () => {
    syncKit(root);
    write("apps/com.b/widgets/timer/public/index.html", "<body></body>");
    expect(syncKit(root, { check: true })).toContainEqual({
      file: "apps/com.b/widgets/timer/public/vendor/widget-kit.js",
      status: "unused",
    });
    expect(
      existsSync(path.join(root, "apps/com.b/widgets/timer/public/vendor/widget-kit.js")),
    ).toBe(true);
  });

  it("removes such an unused copy when not checking", () => {
    syncKit(root);
    write("apps/com.b/widgets/timer/public/index.html", "<body></body>");
    expect(syncKit(root)).toContainEqual({
      file: "apps/com.b/widgets/timer/public/vendor/widget-kit.js",
      status: "removed",
    });
    expect(
      existsSync(path.join(root, "apps/com.b/widgets/timer/public/vendor/widget-kit.js")),
    ).toBe(false);
  });

  it("rewrites a stale copy when not checking", () => {
    syncKit(root);
    write("apps/com.a/widgets/clock/public/vendor/widget-kit.js", "edited by hand");
    expect(syncKit(root)).toContainEqual({
      file: "apps/com.a/widgets/clock/public/vendor/widget-kit.js",
      status: "written",
    });
    expect(read("apps/com.a/widgets/clock/public/vendor/widget-kit.js")).toBe(HEADER + SOURCE);
  });
});

describe("REQ-PLAT-014 the kit:sync and kit:check commands", () => {
  const run = (args) => {
    const lines = [];
    const code = main(root, args, (line) => lines.push(line));
    return { code, lines };
  };

  it("syncs and lists what it wrote, and succeeds", () => {
    expect(run([])).toEqual({
      code: 0,
      lines: [
        "written  apps/com.a/widgets/clock/public/vendor/widget-kit.js",
        "written  apps/com.b/widgets/timer/public/vendor/widget-kit.js",
      ],
    });
    expect(run(["--check"])).toEqual({ code: 0, lines: [] });
  });

  it("fails a check that finds a copy to sync, and says how to fix it", () => {
    syncKit(root);
    write("apps/com.a/widgets/clock/public/vendor/widget-kit.js", "edited by hand");
    expect(run(["--check"])).toEqual({
      code: 1,
      lines: [
        "stale    apps/com.a/widgets/clock/public/vendor/widget-kit.js",
        "\nRun `pnpm kit:sync` and commit the result.",
      ],
    });
  });
});
