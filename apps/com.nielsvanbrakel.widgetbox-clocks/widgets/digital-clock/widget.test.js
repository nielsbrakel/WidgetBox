import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-CLK-002 REQ-CLK-005 REQ-PLAT-007 digital clock widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 2, 21, 59, 58));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  const text = (widget, id) => widget.$(`#${id}`).textContent;

  it("shows the time on a 24-hour clock without seconds or date", () => {
    const widget = load();
    expect(text(widget, "hours-minutes")).toBe("21:59");
    expect(text(widget, "seconds")).toBe("");
    expect(text(widget, "period")).toBe("");
    expect(widget.$("#date").hidden).toBe(true);
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "weight-normal",
      "color-default",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("shows seconds, the period and the date when asked", () => {
    const widget = load({
      settings: { showSeconds: true, clockFormat: "12", showDate: true, dateFormat: "long" },
    });
    expect(text(widget, "hours-minutes")).toBe("9:59");
    expect(text(widget, "seconds")).toBe(":58");
    expect(text(widget, "period")).toBe("PM");
    expect(text(widget, "date")).toBe("October 2, 2026");

    vi.advanceTimersByTime(2020);
    expect(text(widget, "hours-minutes")).toBe("10:00");
    expect(text(widget, "seconds")).toBe(":00");
  });

  it("turns the date over at midnight", () => {
    const widget = load({ settings: { showDate: true, dateFormat: "ymd" } });
    vi.setSystemTime(new Date(2026, 9, 2, 23, 59, 58));
    widget.document.dispatchEvent(new widget.window.Event("visibilitychange"));
    expect(text(widget, "date")).toBe("2026-10-02");
    vi.advanceTimersByTime(60000);
    expect(text(widget, "date")).toBe("2026-10-03");
  });

  it("writes the date in Dutch", () => {
    const widget = load({
      language: "nl",
      settings: { showDate: true, dateFormat: "weekday-long" },
    });
    expect(text(widget, "date")).toBe("Vrijdag 2 oktober");
    expect(widget.document.documentElement.lang).toBe("nl");
  });

  it("follows a changed setting", () => {
    const widget = load();
    widget.setSetting("fontWeight", "bold");
    expect(widget.$("#app").classList.contains("weight-bold")).toBe(true);
    widget.setSetting("showSeconds", true);
    expect(text(widget, "seconds")).toBe(":58");
  });

  it("fits the time again when a setting makes it wider", () => {
    // jsdom does no layout: the time is 100 px wide, 200 px with seconds, and scales with --fit.
    const widget = load({
      beforeReady: (window) => {
        const app = window.document.getElementById("app");
        app.style.padding = "0px";
        Object.defineProperty(app, "clientWidth", { get: () => 150 });
        Object.defineProperty(window.document.getElementById("time"), "scrollWidth", {
          get: () =>
            (window.document.getElementById("seconds").textContent ? 200 : 100) *
            Number(app.style.getPropertyValue("--fit")),
        });
      },
    });
    const fit = () => widget.$("#app").style.getPropertyValue("--fit");
    expect(fit()).toBe("1.000");
    widget.setSetting("showSeconds", true);
    expect(fit()).toBe("0.750");
  });

  it("shows, rewrites and hides the date as its settings change", () => {
    const widget = load({ settings: { showDate: true, dateFormat: "ymd" } });
    expect(widget.$("#date").hidden).toBe(false);
    expect(text(widget, "date")).toBe("2026-10-02");
    widget.setSetting("dateFormat", "long");
    expect(text(widget, "date")).toBe("October 2, 2026");
    widget.setSetting("showDate", false);
    expect(widget.$("#date").hidden).toBe(true);
  });
});
