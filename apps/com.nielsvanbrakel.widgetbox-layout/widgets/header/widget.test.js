import { describe, expect, it } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

const load = (settings) => loadWidget(import.meta.dirname, { settings });
const header = (page) => page.$("#header");

describe("REQ-LAY-001 REQ-PLAT-002 REQ-PLAT-007 REQ-PLAT-008 REQ-PLAT-011 header widget", () => {
  it("shows the text as text, never as markup", () => {
    const page = load({ text: "<b>Living room</b>" });
    expect(header(page).textContent).toBe("<b>Living room</b>");
    expect(header(page).children).toHaveLength(0);
  });

  it("is ready once at the height of the medium size by default", () => {
    const page = load({ text: "Kitchen" });
    expect(page.Homey.ready).toHaveBeenCalledTimes(1);
    expect(page.Homey.ready).toHaveBeenCalledWith({ height: 40 });
    expect(header(page).style.fontSize).toBe("var(--homey-font-size-large, 20px)");
    expect(header(page).style.lineHeight).toBe("var(--homey-line-height-large, 28px)");
    expect(header(page).style.fontWeight).toBe("bold");
    expect(header(page).style.textAlign).toBe("left");
    expect(header(page).style.color).toBe("");
  });

  it("uses the chosen size, weight, alignment and color", () => {
    const page = load({
      text: "Garden",
      size: "xlarge",
      fontWeight: "thin",
      horizontalAlignment: "right",
      color: "green",
    });
    expect(page.Homey.ready).toHaveBeenCalledWith({ height: 56 });
    expect(header(page).style.fontSize).toBe("var(--homey-font-size-xxlarge, 32px)");
    expect(header(page).style.lineHeight).toBe("var(--homey-line-height-xxlarge, 40px)");
    expect(header(page).style.fontWeight).toBe("300");
    expect(header(page).style.textAlign).toBe("right");
    expect(header(page).style.color).toBe("var(--homey-color-green-500, #26c281)");
  });

  it("redraws on a setting change and resizes only when the size's height changes", () => {
    const page = load({ text: "A" });
    page.setSetting("text", "B");
    expect(header(page).textContent).toBe("B");
    expect(page.Homey.setHeight).not.toHaveBeenCalled();
    page.setSetting("size", "xsmall");
    expect(header(page).style.fontSize).toBe("var(--homey-font-size-small, 14px)");
    expect(page.Homey.setHeight).toHaveBeenCalledWith(24);
    page.setSetting("color", "red");
    expect(page.Homey.setHeight).toHaveBeenCalledTimes(1);
  });

  it("falls back to its defaults for values named like object properties", () => {
    const page = load({ size: "constructor", fontWeight: "__proto__", color: "toString" });
    expect(page.Homey.ready).toHaveBeenCalledWith({ height: 40 });
    expect(header(page).style.fontSize).toBe("var(--homey-font-size-large, 20px)");
    expect(header(page).style.fontWeight).toBe("bold");
    expect(header(page).style.color).toBe("");
  });

  it("falls back to its defaults for unknown values", () => {
    const page = load({
      size: "huge",
      fontWeight: "heavy",
      horizontalAlignment: "justify",
      color: "pink",
    });
    expect(page.Homey.ready).toHaveBeenCalledWith({ height: 40 });
    expect(header(page).textContent).toBe("");
    expect(header(page).style.fontSize).toBe("var(--homey-font-size-large, 20px)");
    expect(header(page).style.fontWeight).toBe("bold");
    expect(header(page).style.textAlign).toBe("left");
    expect(header(page).style.color).toBe("");
  });
});
