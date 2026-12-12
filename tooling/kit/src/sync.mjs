// Copies the widget kit into every widget that loads it.
// Homey serves only `widgets/<id>/public/`, so shared widget code has to be a real file there.
//   widget-kit sync    write missing or stale copies, remove unused ones
//   widget-kit check   report them and fail (CI, pre-commit)
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appFolders } from "@homey-widgets/workspace";

export const HEADER =
  "/* GENERATED from @homey-widgets/kit by `widget-kit sync`. Do not edit. */\n";
/** The kit itself: the script a widget gets a copy of when its page loads it. */
export const KIT_FILE = fileURLToPath(new URL("./widget-kit.js", import.meta.url));
/** The kit's stylesheet: copied into a widget when its page links it. */
export const KIT_STYLE_FILE = fileURLToPath(new URL("./widget-kit.css", import.meta.url));
const LOADS_KIT = /<script\s+src=["']vendor\/widget-kit\.js["']/;
const LINKS_STYLE = /<link\s[^>]*href=["']vendor\/widget-kit\.css["']/;

/** The `public/` folder of every widget page in `<root>/<appsDir>`, relative to `root`. */
const widgetPublicDirs = (root, appsDir) =>
  appFolders(path.join(root, appsDir))
    .filter((app) => existsSync(path.join(root, appsDir, app, "widgets")))
    .flatMap((app) =>
      readdirSync(path.join(root, appsDir, app, "widgets"))
        .sort()
        .map((widget) => path.join(appsDir, app, "widgets", widget, "public")),
    )
    .filter((dir) => existsSync(path.join(root, dir, "index.html")));

/** @typedef {{ file: string, status: "ok" | "written" | "removed" | "missing" | "stale" | "unused" }} KitResult */

/**
 * Syncs the copies under `<root>/<appsDir>`. `source` and `styleSource` are the kit script and
 * stylesheet to copy (the package's own by default).
 * @returns {KitResult[]}
 */
export const syncKit = (
  root,
  { check = false, appsDir = "apps", source = KIT_FILE, styleSource = KIT_STYLE_FILE } = {},
) => {
  const files = [
    { name: "widget-kit.js", loads: LOADS_KIT, expected: HEADER + readFileSync(source, "utf8") },
    {
      name: "widget-kit.css",
      loads: LINKS_STYLE,
      expected: HEADER + readFileSync(styleSource, "utf8"),
    },
  ];
  /** @type {(dir: string, kitFile: typeof files[number]) => KitResult[]} */
  const syncFile = (dir, { name, loads, expected }) => {
    const file = path.join(dir, "vendor", name);
    const full = path.join(root, file);
    const usesKit = loads.test(readFileSync(path.join(root, dir, "index.html"), "utf8"));
    const exists = existsSync(full);

    if (!usesKit) {
      if (!exists) return [];
      if (!check) rmSync(full);
      return [{ file, status: check ? "unused" : "removed" }];
    }
    if (exists && readFileSync(full, "utf8") === expected) return [{ file, status: "ok" }];
    if (check) return [{ file, status: exists ? "stale" : "missing" }];
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, expected);
    return [{ file, status: "written" }];
  };
  return widgetPublicDirs(root, appsDir).flatMap((dir) =>
    files.flatMap((kitFile) => syncFile(dir, kitFile)),
  );
};

/**
 * The command line: syncs (or with `--check` only reports) and prints every copy that was not
 * up to date. Returns the exit code: 1 when a check found something to sync.
 * @param {string} root
 * @param {string[]} args
 * @param {(line: string) => void} log
 */
export const main = (root, args, log, { source = KIT_FILE, styleSource = KIT_STYLE_FILE } = {}) => {
  const [command = "sync", ...rest] = args;
  if (command !== "sync" && command !== "check") {
    log("Usage: widget-kit <sync|check> [--apps <folder>]");
    return 2;
  }
  const check = command === "check";
  const appsFlag = rest.indexOf("--apps");
  const appsDir = appsFlag >= 0 && rest[appsFlag + 1] ? rest[appsFlag + 1] : "apps";
  const problems = syncKit(root, { check, appsDir, source, styleSource }).filter(
    (result) => result.status !== "ok",
  );
  for (const { file, status } of problems) log(`${status.padEnd(8)} ${file}`);
  if (!check || problems.length === 0) return 0;
  log("\nRun `widget-kit sync` and commit the result.");
  return 1;
};
