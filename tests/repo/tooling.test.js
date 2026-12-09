// The developer tools in tooling/ are meant to be published for other Homey developers, so they
// must not know this repository: no app ids or brands, no imports from outside their own package,
// and each package complete enough to publish (docs/decisions.md D-036).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CONFIG, homeyApps, ROOT, readJson } from "./workspace.js";

const TOOLING = path.join(ROOT, "tooling");
const packages = readdirSync(TOOLING)
  .filter((name) => existsSync(path.join(TOOLING, name, "package.json")))
  .sort()
  .map((name) => {
    const dir = path.join(TOOLING, name);
    return { name, dir, pkg: readJson(path.join(dir, "package.json")) };
  });

/** Source files of a package, relative to it, without node_modules or build output. */
const sources = (dir, base = dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return ["node_modules", "dist"].includes(entry.name) ? [] : sources(full, base);
    }
    return /\.(m?js|jsx|ts|css|html|json|md)$/.test(entry.name) ? [path.relative(base, full)] : [];
  });

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// What would tie a tool to this repository: its app ids, their publisher and family prefix, the
// family name and the third-party services some widgets use.
const publishers = [...new Set(homeyApps().map((app) => app.id.split(".").slice(0, -1).join(".")))];
const FORBIDDEN = new RegExp(
  [
    ...homeyApps().map((app) => escapeRegex(app.id)),
    ...publishers.map(escapeRegex),
    ...CONFIG.stripPrefixes.map(escapeRegex),
    "widgetbox",
    "aquarium",
    "buienradar",
    "windy",
    "youtube",
  ].join("|"),
  "i",
);

describe("tooling packages", () => {
  it("are found", () => {
    expect(packages.map((p) => p.name)).toEqual(["kit", "release", "sandbox", "test", "workspace"]);
  });

  it.each(packages)("$name is ready to publish under @homey-widgets", ({ name, dir, pkg }) => {
    expect(pkg.name).toBe(`@homey-widgets/${name}`);
    expect(pkg.description?.length).toBeGreaterThan(40);
    expect(pkg.license).toBe("MIT");
    expect(pkg.engines?.node).toBeTruthy();
    expect(pkg.files?.length).toBeGreaterThan(0);
    expect(pkg.exports ?? pkg.bin).toBeTruthy();
    expect(existsSync(path.join(dir, "README.md")), `${name}/README.md`).toBe(true);
    // Each other @homey-widgets package it uses is a declared dependency.
    for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
      if (dep.startsWith("@homey-widgets/")) expect(pkg.dependencies[dep]).toBe("workspace:*");
    }
  });

  it.each(packages)("$name never names this repository's apps or brands", ({ dir }) => {
    const found = sources(dir).filter((file) =>
      FORBIDDEN.test(readFileSync(path.join(dir, file), "utf8")),
    );
    expect(found).toEqual([]);
  });

  it.each(packages)("$name imports nothing from outside its own folder", ({ name, dir, pkg }) => {
    const used = new Set();
    for (const file of sources(dir).filter((f) => /\.(m?js|jsx)$/.test(f))) {
      const text = readFileSync(path.join(dir, file), "utf8");
      const specs = [
        ...text.matchAll(/^import\s+(?:[^"';]*?\sfrom\s*)?["']([^"']+)["']/gm),
        ...text.matchAll(/^export\s+(?:\*|\{[^}]*\})\s*from\s*["']([^"']+)["']/gm),
        ...text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
      ].map((match) => match[1]);
      for (const spec of specs) {
        if (spec.startsWith(".")) {
          const target = path.resolve(dir, path.dirname(file), spec);
          expect(target.startsWith(dir + path.sep), `${name}/${file}: ${spec}`).toBe(true);
        } else if (spec.startsWith("/")) {
          throw new Error(`${name}/${file} imports the absolute path ${spec}`);
        } else if (!spec.startsWith("node:") && !spec.startsWith("virtual:")) {
          used.add(
            spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0],
          );
        }
      }
    }
    const declared = Object.keys({
      ...pkg.dependencies,
      ...pkg.peerDependencies,
      ...pkg.devDependencies,
    });
    // vitest is what every test file imports; the root provides it.
    const missing = [...used].filter((dep) => !declared.includes(dep) && dep !== "vitest");
    expect(missing, name).toEqual([]);
  });
});
