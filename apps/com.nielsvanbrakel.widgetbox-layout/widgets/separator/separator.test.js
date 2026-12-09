import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const Separator = createRequire(import.meta.url)("./public/separator.js");

const GREY = "var(--homey-color-mono-300, #b3b3b3)";

describe("readConfig", () => {
  it("draws a 1 px solid theme grey line with 16 px side margins by default", () => {
    expect(Separator.readConfig({})).toEqual({ border: `1px solid ${GREY}`, margin: "0 16px" });
  });

  it.each([
    ["solid", "solid"],
    ["dashed", "dashed"],
    ["dotted", "dotted"],
    ["double", "solid"],
    ["", "solid"],
    [undefined, "solid"],
  ])("style %j draws a %s line", (style, drawn) => {
    expect(Separator.readConfig({ style }).border).toBe(`1px ${drawn} ${GREY}`);
  });

  it.each([
    ["default", GREY],
    ["blue", "var(--homey-color-blue-500, #0099ff)"],
    ["green", "var(--homey-color-green-500, #26c281)"],
    ["orange", "var(--homey-color-orange-500, #ff9500)"],
    ["red", "var(--homey-color-red-500, #ff3b30)"],
    ["purple", "var(--homey-color-purple-500, #a855f7)"],
    ["pink", GREY],
    [undefined, GREY],
    ["constructor", GREY],
    ["__proto__", GREY],
    ["toString", GREY],
  ])("color %j draws in %s", (color, css) => {
    expect(Separator.readConfig({ color }).border).toBe(`1px solid ${css}`);
  });

  it.each([
    ["1", 1],
    ["2", 2],
    [3, 3],
    ["4", 4],
    ["9", 4],
    ["0", 1],
    ["-2", 1],
    ["2.8", 2],
    ["", 1],
    ["thick", 1],
    [undefined, 1],
  ])("thickness %j is %d px", (thickness, px) => {
    expect(Separator.readConfig({ thickness }).border).toBe(`${px}px solid ${GREY}`);
  });

  it.each([
    [16, "0 16px"],
    [0, "0 0px"],
    ["32", "0 32px"],
    [-5, "0 0px"],
    [200, "0 200px"],
    [500, "0 200px"],
    ["x", "0 16px"],
    [null, "0 16px"],
  ])("margin %j is %s", (margin, css) => {
    expect(Separator.readConfig({ margin }).margin).toBe(css);
  });
});
