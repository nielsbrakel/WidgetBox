import { loadWidget } from "@homey-widgets/test/load-widget";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("REQ-CLK-009 REQ-PLAT-007 countdown widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Saturday 12 December 2026, 11:30:00 in Amsterdam (the test time zone).
    vi.setSystemTime(new Date(2026, 11, 12, 11, 30, 0));
  });
  afterEach(() => vi.useRealTimers());

  const load = (options) => loadWidget(import.meta.dirname, options);
  const text = (widget, id) => widget.$(`#${id}`).textContent;
  const shown = (widget, id) => !widget.$(`#${id}`).hidden;

  it("asks for a date until one is set", () => {
    const widget = load();
    expect(shown(widget, "value")).toBe(false);
    expect(shown(widget, "title")).toBe(false);
    expect(text(widget, "caption")).toBe("Choose a date in the widget settings");
    expect([...widget.$("#app").classList]).toEqual([
      "size-medium",
      "color-default",
      "align-center",
    ]);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();
  });

  it("counts the days to the date, with its title, and reads them as one sentence", () => {
    const widget = load({ settings: { title: "Christmas", date: "2026-12-24" } });
    expect(text(widget, "title")).toBe("Christmas");
    expect(text(widget, "value")).toBe("12");
    expect(text(widget, "caption")).toBe("days to go");
    expect(widget.$("#app").getAttribute("aria-label")).toBe("Christmas: 12 days to go");
  });

  it("turns over at midnight", () => {
    const widget = load({ settings: { date: "2026-12-13" } });
    expect(text(widget, "caption")).toBe("day to go");
    vi.setSystemTime(new Date(2026, 11, 12, 23, 59, 30));
    widget.document.dispatchEvent(new widget.window.Event("visibilitychange"));
    vi.advanceTimersByTime(60000);
    expect(text(widget, "value")).toBe("Today");
    expect(shown(widget, "caption")).toBe(false);
  });

  it("counts days, hours and minutes every minute", () => {
    const widget = load({ settings: { date: "2026-12-12", time: "13:00", display: "detailed" } });
    expect(text(widget, "value")).toBe("1h 30m");
    expect(text(widget, "caption")).toBe("to go");
    vi.advanceTimersByTime(60020);
    expect(text(widget, "value")).toBe("1h 29m");
  });

  it("writes the texts in Dutch", () => {
    const widget = load({ language: "nl", settings: { date: "2026-12-24" } });
    expect(text(widget, "caption")).toBe("dagen te gaan");
    expect(widget.document.documentElement.lang).toBe("nl");
  });

  it("follows a changed setting", () => {
    const widget = load({ settings: { date: "2026-12-01" } });
    expect(text(widget, "value")).toBe("It's here");
    widget.setSetting("countUp", true);
    expect(text(widget, "value")).toBe("11");
    expect(text(widget, "caption")).toBe("days ago");
    widget.setSetting("size", "large");
    expect(widget.$("#app").classList.contains("size-large")).toBe(true);
    widget.setSetting("title", "Moved in");
    expect(text(widget, "title")).toBe("Moved in");
  });
});
