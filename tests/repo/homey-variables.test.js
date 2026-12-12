// Widgets style themselves with Homey's CSS variables. A name Homey does not define (a typo, a
// palette step that does not exist, a colour Homey has no family for) silently falls back, so it
// looks right in the sandbox and wrong on a real dashboard. The sandbox defines exactly the
// variables Athom documents, so a widget may use only those.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allWidgets, ROOT } from "./workspace.js";

const VARIABLE = /--homey-[a-z0-9-]*[a-z0-9]/g;

/** The variables the sandbox's Homey styles define (`--homey-x:`), the documented set. */
const defined = new Set(
  [
    ...readFileSync(path.join(ROOT, "tooling/sandbox/src/lib/homeyStyles.js"), "utf8").matchAll(
      /(--homey-[a-z0-9-]+):/g,
    ),
  ].map((match) => match[1]),
);

// Documented by Athom (apps.developer.homey.app/the-basics/widgets/styling), checked 2026-12-12.
const DOCUMENTED_SCALES = [
  ...["blue", "green", "red"].flatMap((hue) =>
    ["050", "100", "200", "300", "400", "500", "600", "700", "800", "900"].map(
      (step) => `--homey-color-${hue}-${step}`,
    ),
  ),
  "--homey-color-orange-500",
  ...[
    "000",
    "010",
    "025",
    "050",
    "100",
    "200",
    "300",
    "400",
    "500",
    "600",
    "700",
    "800",
    "900",
    "1000",
  ].map((step) => `--homey-color-mono-${step}`),
];

const used = (dir) =>
  readdirSync(path.join(dir, "public"))
    .filter((file) => /\.(html|css|js)$/.test(file))
    .flatMap(
      (file) =>
        readFileSync(path.join(dir, "public", file), "utf8")
          // A name built in a template (`--homey-font-size-${size}`) is checked by the widget's tests.
          .replace(/--homey-[a-z0-9-]*\$\{/g, "")
          .match(VARIABLE) ?? [],
    );

const widgets = allWidgets().map((widget) => ({
  widget: `${widget.app.short}/${widget.id}`,
  variables: [...new Set(used(widget.dir))].sort(),
}));

describe("REQ-PLAT-018 Homey variables", () => {
  it("the sandbox defines Homey's documented palette and grey scale", () => {
    expect(DOCUMENTED_SCALES.filter((name) => !defined.has(name))).toEqual([]);
  });

  it.each(widgets)("$widget uses only variables Homey defines", ({ variables }) => {
    expect(variables.filter((name) => !defined.has(name))).toEqual([]);
  });
});
