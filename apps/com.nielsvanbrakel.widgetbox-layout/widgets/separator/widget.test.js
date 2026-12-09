import { describe, expect, it } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

const load = (settings) => loadWidget(import.meta.dirname, { settings });
const line = (page) => page.$("#line");

describe("REQ-LAY-002 REQ-PLAT-007 REQ-PLAT-008 separator widget", () => {
  it("draws a 1 px solid line in the theme grey with 16 px side margins by default", () => {
    const page = load({});
    expect(page.Homey.ready).toHaveBeenCalledTimes(1);
    expect(line(page).style.borderTop).toBe("1px solid var(--homey-color-mono-300, #b3b3b3)");
    expect(line(page).style.margin).toBe("0px 16px");
  });

  it("draws the chosen style, thickness, color and margin", () => {
    const page = load({ style: "dotted", thickness: "3", color: "red", margin: 40 });
    expect(line(page).style.borderTop).toBe("3px dotted var(--homey-color-red-500, #ff3b30)");
    expect(line(page).style.margin).toBe("0px 40px");
  });

  it("redraws when a setting changes", () => {
    const page = load({});
    page.setSetting("color", "purple");
    page.setSetting("style", "dashed");
    expect(line(page).style.borderTop).toBe("1px dashed var(--homey-color-purple-500, #a855f7)");
    page.setSetting("margin", 0);
    expect(line(page).style.margin).toBe("0px");
  });

  it("falls back to its defaults for unknown values and clamps the numbers", () => {
    const page = load({ style: "wavy", thickness: "9", color: "pink", margin: "x" });
    expect(line(page).style.borderTop).toBe("4px solid var(--homey-color-mono-300, #b3b3b3)");
    expect(line(page).style.margin).toBe("0px 16px");
    page.setSetting("margin", 500);
    expect(line(page).style.margin).toBe("0px 200px");
  });

  it("draws the theme grey for a color named like an object property", () => {
    const page = load({ color: "constructor" });
    expect(line(page).style.borderTop).toBe("1px solid var(--homey-color-mono-300, #b3b3b3)");
    page.setSetting("color", "__proto__");
    expect(line(page).style.borderTop).toBe("1px solid var(--homey-color-mono-300, #b3b3b3)");
  });

  it("keeps its fixed height", () => {
    const page = load({});
    page.setSetting("thickness", "4");
    expect(page.Homey.ready).toHaveBeenCalledWith();
    expect(page.Homey.setHeight).not.toHaveBeenCalled();
  });
});
