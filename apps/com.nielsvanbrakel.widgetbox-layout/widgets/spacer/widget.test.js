import { describe, expect, it } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

const load = (settings) => loadWidget(import.meta.dirname, { settings });

describe("REQ-LAY-003 REQ-PLAT-002 REQ-PLAT-007 spacer widget", () => {
  it("is ready once at the height setting", () => {
    const { Homey } = load({ height: 48 });
    expect(Homey.ready).toHaveBeenCalledTimes(1);
    expect(Homey.ready).toHaveBeenCalledWith({ height: 48 });
  });

  it("starts at 32 pixels without a height and keeps 8 to 200 pixels", () => {
    expect(load({}).Homey.ready).toHaveBeenCalledWith({ height: 32 });
    expect(load({ height: 0 }).Homey.ready).toHaveBeenCalledWith({ height: 8 });
    expect(load({ height: 5000 }).Homey.ready).toHaveBeenCalledWith({ height: 200 });
  });

  it("changes its height when the setting changes, and only then", () => {
    const { Homey, setSetting } = load({ height: 32 });
    setSetting("height", 64);
    expect(Homey.setHeight).toHaveBeenCalledWith(64);
    setSetting("height", "64");
    setSetting("height", 64.4);
    expect(Homey.setHeight).toHaveBeenCalledTimes(1);
    setSetting("height", "abc");
    expect(Homey.setHeight).toHaveBeenLastCalledWith(32);
  });

  it("shows nothing a screen reader would read", () => {
    const { $ } = load({});
    expect($("#spacer").getAttribute("aria-hidden")).toBe("true");
    expect($("#spacer").textContent).toBe("");
  });
});
