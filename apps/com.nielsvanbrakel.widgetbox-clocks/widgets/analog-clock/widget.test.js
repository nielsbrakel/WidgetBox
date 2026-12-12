import { loadWidget } from "@homey-widgets/test/load-widget";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("REQ-CLK-001 REQ-CLK-003 REQ-CLK-004 REQ-PLAT-007 analog clock widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 22, 15, 10));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  const rotation = (widget, id) => widget.$(`#${id}`).getAttribute("transform");

  it("turns the hands to the time and names it", () => {
    const widget = load();
    expect(rotation(widget, "hour-hand")).toBe("rotate(307.5 50 50)");
    expect(rotation(widget, "minute-hand")).toBe("rotate(90 50 50)");
    // The name follows the language's own clock: 12 hours in English.
    expect(widget.$("#clock-title").textContent).toBe("10:15 PM");
    expect(widget.$$("#markers line")).toHaveLength(12);
    expect(widget.$("#date-group").hasAttribute("hidden")).toBe(true);
    expect([...widget.$("#app").classList]).toEqual([
      "style-modern",
      "size-medium",
      "color-red",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("moves the second hand every second when shown", () => {
    const widget = load({ settings: { showSeconds: true } });
    expect(rotation(widget, "second-hand")).toBe("rotate(60 50 50)");
    vi.advanceTimersByTime(1020);
    expect(rotation(widget, "second-hand")).toBe("rotate(66 50 50)");
    expect(widget.$("#second-hand").hasAttribute("hidden")).toBe(false);
  });

  it("shows the date above 6 o'clock and keeps the 3", () => {
    const widget = load({ settings: { showDate: true, style: "classic" } });
    expect(widget.$("#date-group").hasAttribute("hidden")).toBe(false);
    expect(widget.$("#date-text").textContent).toBe("2");
    expect(widget.$$("#markers text").map((text) => text.textContent)).toContain("3");
    expect(widget.$("#date-group rect").getAttribute("y")).toBe("62");
  });

  it("redraws the hands when the page wakes in the same minute of another hour", () => {
    const widget = load();
    vi.setSystemTime(new Date(2026, 9, 3, 23, 15, 10));
    widget.document.dispatchEvent(new widget.window.Event("visibilitychange"));
    expect(rotation(widget, "hour-hand")).toBe("rotate(337.5 50 50)");
    expect(widget.$("#clock-title").textContent).toBe("11:15 PM");
  });

  it("follows a changed style", () => {
    const widget = load();
    widget.setSetting("style", "swiss");
    expect(widget.$("#second-tip").hasAttribute("hidden")).toBe(false);
    expect(widget.$$("#markers line")).toHaveLength(60);
  });
});
