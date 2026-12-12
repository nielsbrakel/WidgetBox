import { loadWidget } from "@homey-widgets/test/load-widget";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const NOW = Date.UTC(2026, 9, 2, 10, 0, 0);

/** A widget API that keeps the state like api.js does, on a Homey clock `offsetMs` ahead. */
const homeyApi = ({ items = null, offsetMs = 0 } = {}) => {
  let state = items && { items };
  return vi.fn(async (method, _path, body) => {
    if (method === "PUT") state = { items: body.items };
    return state && { ...state, serverNow: Date.now() + offsetMs };
  });
};

describe("REQ-TMR-001 REQ-TMR-005 REQ-TMR-006 REQ-PLAT-015 stopwatch widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  async function load(options = {}) {
    const widget = loadWidget(import.meta.dirname, { api: homeyApi(), ...options });
    await widget.ready;
    return widget;
  }

  const click = (widget, selector) => {
    widget.$(selector).dispatchEvent(new widget.window.MouseEvent("click", { bubbles: true }));
  };
  const time = (widget) => widget.$(".time").textContent;

  it("starts with one stopwatch at zero and saves it", async () => {
    const widget = await load();
    expect(widget.$$("section.item")).toHaveLength(1);
    expect(time(widget)).toBe("00:00.00");
    expect(widget.$('[data-action="reset"]').disabled).toBe(true);
    expect(widget.Homey.ready).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(300);
    const [method, path, body] = widget.Homey.api.mock.calls.at(-1);
    expect([method, path]).toEqual(["PUT", "/state?widgetId=instance-1"]);
    expect(body.items).toEqual([expect.objectContaining({ elapsedMs: 0, startedAt: null })]);
  });

  it("runs, shows hundredths at 20 Hz and stops", async () => {
    const widget = await load();
    click(widget, '[data-action="toggle"]');
    await vi.advanceTimersByTimeAsync(1230);
    expect(time(widget)).toMatch(/^00:01\.2\d$/);
    expect(widget.$(".item").classList.contains("running")).toBe(true);

    click(widget, '[data-action="toggle"]');
    const stoppedAt = time(widget);
    await vi.advanceTimersByTimeAsync(5000);
    expect(time(widget)).toBe(stoppedAt);
    expect(widget.$('[data-action="toggle"]').getAttribute("aria-label")).toBe("Start");
  });

  it("shows whole seconds when hundredths are off", async () => {
    const widget = await load({ settings: { showMilliseconds: false } });
    click(widget, '[data-action="toggle"]');
    await vi.advanceTimersByTimeAsync(2010);
    expect(time(widget)).toBe("00:02");
  });

  it("shows a stopwatch restored from the Homey with the Homey's clock", async () => {
    const items = [{ id: "a", elapsedMs: 1000, startedAt: NOW, laps: [] }];
    const widget = await load({ api: homeyApi({ items, offsetMs: 60000 }) });
    expect(time(widget)).toBe("01:01.00");
  });

  it("records laps and marks the fastest and slowest", async () => {
    const widget = await load({ settings: { showLaps: true } });
    click(widget, '[data-action="toggle"]');
    for (const ms of [1000, 3000, 2000]) {
      await vi.advanceTimersByTimeAsync(ms);
      click(widget, '[data-action="lap"]');
    }
    const rows = widget.$$(".lap").map((row) => [row.className, row.textContent.trim()]);
    expect(rows.map(([className]) => className)).toEqual(["lap", "lap slowest", "lap fastest"]);
    expect(widget.$(".lap-number").textContent).toBe("Lap 3");
    expect(widget.$(".lap-split").textContent).toBe("00:02.00");
    expect(widget.$(".lap-total").textContent).toBe("00:06.00");
  });

  it("stops ticking and saves at once while hidden, and catches up when shown", async () => {
    const widget = await load();
    let hidden = false;
    Object.defineProperty(widget.document, "hidden", { configurable: true, get: () => hidden });
    Object.defineProperty(widget.document, "visibilityState", {
      configurable: true,
      get: () => (hidden ? "hidden" : "visible"),
    });
    const visibility = (value) => {
      hidden = value;
      widget.document.dispatchEvent(new widget.window.Event("visibilitychange"));
    };
    await vi.advanceTimersByTimeAsync(300);
    click(widget, '[data-action="toggle"]');
    const saves = () => widget.Homey.api.mock.calls.filter(([method]) => method === "PUT").length;
    const savesBefore = saves();

    visibility(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(saves()).toBe(savesBefore + 1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(time(widget)).toBe("00:00.00");

    visibility(false);
    expect(time(widget)).toBe("00:05.00");
    await vi.advanceTimersByTimeAsync(100);
    expect(time(widget)).toBe("00:05.10");
  });

  it("adds and removes stopwatches up to the maximum", async () => {
    const widget = await load({ settings: { maxStopwatches: 2 } });
    click(widget, ".add");
    expect(widget.$$("section.item").map((el) => el.getAttribute("aria-label"))).toEqual([
      "Stopwatch 1",
      "Stopwatch 2",
    ]);
    expect(widget.$(".add")).toBeNull();
    click(widget, '[data-action="remove"]');
    expect(widget.$$("section.item")).toHaveLength(1);
  });

  it("applies state that another device saved, once its own save is done", async () => {
    const widget = await load();
    await vi.advanceTimersByTimeAsync(300);
    widget.emit("stopwatch:state", {
      widgetId: "instance-1",
      state: { items: [{ id: "x", elapsedMs: 5000, startedAt: null, laps: [] }], serverNow: NOW },
    });
    expect(time(widget)).toBe("00:05.00");

    widget.emit("stopwatch:state", { widgetId: "other", state: { items: [] } });
    expect(widget.$$("section.item")).toHaveLength(1);
  });

  it("fixes the count when the maximum drops to the number of stopwatches, and saves it", async () => {
    const widget = await load({ settings: { maxStopwatches: 3 } });
    click(widget, ".add");
    await vi.advanceTimersByTimeAsync(300);
    widget.setSetting("maxStopwatches", 1);
    expect(widget.$$("section.item")).toHaveLength(1);
    expect(widget.$(".add")).toBeNull();
    await vi.advanceTimersByTimeAsync(300);
    const [method, , body] = widget.Homey.api.mock.calls.at(-1);
    expect(method).toBe("PUT");
    expect(body.items).toHaveLength(1);
  });

  it("does nothing for a disabled button", async () => {
    const widget = await load();
    expect(widget.$('[data-action="reset"]').disabled).toBe(true);
    click(widget, '[data-action="reset"]');
    expect(widget.Homey.hapticFeedback).not.toHaveBeenCalled();
    click(widget, '[data-action="toggle"]');
    expect(widget.Homey.hapticFeedback).toHaveBeenCalledOnce();
  });

  it("switches to the stacked layout below 340 pixels", async () => {
    const widthOf = (px) => (window) => {
      Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { get: () => px });
    };
    const narrow = await load({ beforeReady: widthOf(339) });
    expect(narrow.document.body.classList.contains("narrow")).toBe(true);
    const wide = await load({ beforeReady: widthOf(340) });
    expect(wide.document.body.classList.contains("narrow")).toBe(false);
  });
});
