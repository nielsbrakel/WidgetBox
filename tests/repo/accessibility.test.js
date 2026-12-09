// Accessibility rules that hold in source. The axe sweep in tests/e2e/accessibility.spec.ts
// checks the rendered widgets; this keeps motion opt-out from regressing in any widget.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allWidgets } from "./workspace.js";

const MOTION = /animation:|transition:|@keyframes|\.animate\(|scroll-behavior:\s*smooth/;

// A widget page with the stylesheets and scripts next to it (not the vendored kit).
const pageSource = (dir) =>
  readdirSync(path.join(dir, "public"))
    .filter((file) => /\.(html|css|js)$/.test(file))
    .sort()
    .map((file) => readFileSync(path.join(dir, "public", file), "utf8"))
    .join("\n");

const pages = allWidgets().map((widget) => ({
  widget: `${widget.app.short}/${widget.id}`,
  source: pageSource(widget.dir),
}));

describe("REQ-PLAT-009 Accessibility: motion", () => {
  it.each(pages.filter((page) => MOTION.test(page.source)))(
    "$widget turns animation off for prefers-reduced-motion",
    ({ source }) => {
      // In CSS (@media) or in script (matchMedia), as the flip clock does.
      expect(source).toMatch(/\(prefers-reduced-motion: reduce\)/);
    },
  );
});

describe("REQ-PLAT-003 Theme", () => {
  it.each(pages)("$widget follows Homey's theme, not the system's", ({ source }) => {
    // Homey sets the homey-dark-mode class and its CSS variables; the system setting can differ.
    expect(source).not.toMatch(/prefers-color-scheme/);
  });
});
