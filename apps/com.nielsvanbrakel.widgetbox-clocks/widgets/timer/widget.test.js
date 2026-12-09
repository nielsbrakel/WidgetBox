import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

const NOW = Date.UTC(2026, 9, 2, 10, 0, 0);

/** A widget API that keeps the state like api.js does, on a Homey clock `offsetMs` ahead. */
const homeyApi = ({ items = null, offsetMs = 0 } = {}) => {
  let state = items && { items };
  return vi.fn(async (method, _path, body) => {
    if (method === "PUT") state = { items: body.items };
    return state && { ...state, serverNow: Date.now() + offsetMs };
  });
};

describe("REQ-TMR-002 REQ-TMR-003 REQ-TMR-004 REQ-TMR-005 REQ-TMR-006 REQ-TMR-007 REQ-TMR-009 REQ-PLAT-015 timer widget", () => {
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

  it("starts with one idle timer at the default duration and saves it", async () => {
    const widget = await load();
    expect(widget.$$("section.item")).toHaveLength(1);
    expect(widget.$$(".unit-value").map((el) => el.textContent)).toEqual(["00", "05", "00"]);
    expect(widget.$('[data-action="toggle"]').getAttribute("aria-label")).toBe("Start");
    expect(widget.$(".add").textContent).toBe("Add timer");
    expect(widget.Homey.ready).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(400);
    const [, path, body] = widget.Homey.api.mock.calls.at(-1);
    expect(path).toBe("/state?widgetId=instance-1");
    expect(body.items).toEqual([
      expect.objectContaining({ status: "idle", durationMs: 300000, startedAt: null }),
    ]);
  });

  it("counts down on Homey's clock after start, and pauses", async () => {
    const widget = await load({ api: homeyApi({ offsetMs: 0 }) });
    click(widget, '[data-action="toggle"]');
    expect(widget.$(".countdown").textContent).toBe("05:00");
    expect(widget.$(".countdown").getAttribute("role")).toBe("timer");

    // Ticks land just after the second changes.
    await vi.advanceTimersByTimeAsync(61000);
    expect(widget.$(".countdown").textContent).toBe("04:00");
    await vi.advanceTimersByTimeAsync(10);
    expect(widget.$(".countdown").textContent).toBe("03:59");

    click(widget, '[data-action="toggle"]');
    await vi.advanceTimersByTimeAsync(10000);
    expect(widget.$(".countdown").textContent).toBe("03:59");
    expect(widget.$('[data-action="toggle"]').getAttribute("aria-label")).toBe("Start");
  });

  it("shows a timer restored from the Homey with the Homey's clock, not the device's", async () => {
    const items = [
      { id: "a", status: "running", durationMs: 60000, remainingMs: 60000, startedAt: NOW },
    ];
    // The device is 20 s behind the Homey.
    const widget = await load({ api: homeyApi({ items, offsetMs: 20000 }) });
    expect(widget.$(".countdown").textContent).toBe("00:40");
  });

  it("alerts once when time is up and offers restart and done", async () => {
    const vibrate = vi.fn();
    const widget = await load({
      beforeReady(window) {
        window.navigator.vibrate = vibrate;
      },
    });
    click(widget, '[data-action="toggle"]');
    await vi.advanceTimersByTimeAsync(300010);
    expect(widget.$(".item").classList.contains("finished")).toBe(true);
    expect(widget.$(".status").textContent).toBe("Time's up");
    expect(vibrate).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(10000);
    expect(widget.$(".countdown").textContent).toBe("−00:10");
    expect(vibrate).toHaveBeenCalledOnce();

    click(widget, '[data-action="done"]');
    expect(widget.$(".unit-value").textContent).toBe("00");
    expect(widget.$(".item").classList.contains("finished")).toBe(false);
  });

  it("beeps three times three when time is up, unless sound is off", async () => {
    /** Audio that starts on the first tap, recording when each tone starts. */
    const withAudio = (starts) => (window) => {
      window.AudioContext = class {
        state = "suspended";
        currentTime = 0;
        destination = {};
        resume() {
          this.state = "running";
        }
        createOscillator() {
          return {
            frequency: {},
            connect: (node) => node,
            start: (at) => starts.push(at),
            stop() {},
          };
        }
        createGain() {
          const ramp = () => {};
          return {
            gain: { setValueAtTime: ramp, exponentialRampToValueAtTime: ramp },
            connect: (node) => node,
          };
        }
      };
    };
    const beeps = [];
    const widget = await load({ beforeReady: withAudio(beeps) });
    click(widget, '[data-action="toggle"]');
    await vi.advanceTimersByTimeAsync(300010);
    expect(beeps.map((at) => Math.round(at * 100) / 100)).toEqual([
      0.05, 0.25, 0.45, 1.05, 1.25, 1.45, 2.05, 2.25, 2.45,
    ]);

    // Sound turned off after the tap that started the audio.
    const silent = [];
    const quiet = await load({ beforeReady: withAudio(silent) });
    click(quiet, '[data-action="toggle"]');
    quiet.setSetting("playSound", false);
    await vi.advanceTimersByTimeAsync(300010);
    expect(quiet.$(".item").classList.contains("finished")).toBe(true);
    expect(silent).toEqual([]);
  });

  it("shrinks the progress bar as time runs out", async () => {
    const widget = await load();
    click(widget, '[data-action="toggle"]');
    expect(widget.$(".progress").style.transform).toBe("scaleX(1)");
    await vi.advanceTimersByTimeAsync(150010);
    expect(widget.$(".progress").style.transform).toBe("scaleX(0.5)");
  });

  it("does not offer start for a duration of zero", async () => {
    const widget = await load({ settings: { defaultMinutes: 1 } });
    const down = widget.$('[data-action="step"][data-field="minutes"][data-delta="-1"]');
    expect(widget.$('[data-action="toggle"]').disabled).toBe(false);
    down.dispatchEvent(new widget.window.MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(widget.$('.unit-value[data-field="minutes"]').textContent).toBe("00");
    expect(widget.$('[data-action="toggle"]').disabled).toBe(true);
  });

  it("does not alert for a timer that finished while nobody was watching", async () => {
    const vibrate = vi.fn();
    const items = [
      { id: "a", status: "running", durationMs: 1000, remainingMs: 1000, startedAt: NOW - 2000 },
    ];
    const widget = await load({
      api: homeyApi({ items }),
      beforeReady(window) {
        window.navigator.vibrate = vibrate;
      },
    });
    await vi.advanceTimersByTimeAsync(2000);
    expect(widget.$(".item").classList.contains("finished")).toBe(true);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("steps the duration with the keyboard", async () => {
    const widget = await load();
    const up = widget.$('[data-action="step"][data-field="minutes"][data-delta="1"]');
    up.dispatchEvent(new widget.window.MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(widget.$('.unit-value[data-field="minutes"]').textContent).toBe("06");
    expect(up.getAttribute("aria-label")).toBe("More minutes");
  });

  it("repeats a held stepper button until it is let go", async () => {
    const widget = await load();
    const up = widget.$('[data-action="step"][data-field="minutes"][data-delta="1"]');
    const minutes = () => widget.$('.unit-value[data-field="minutes"]').textContent;
    up.dispatchEvent(new widget.window.MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    expect(minutes()).toBe("06");
    await vi.advanceTimersByTimeAsync(399);
    expect(minutes()).toBe("06");
    await vi.advanceTimersByTimeAsync(1 + 2 * 110);
    expect(minutes()).toBe("08");

    widget.window.dispatchEvent(new widget.window.Event("pointerup"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(minutes()).toBe("08");
    await vi.advanceTimersByTimeAsync(400);
    expect(widget.Homey.api.mock.calls.at(-1)[2].items[0].durationMs).toBe(8 * 60000);
  });

  it("steps only for the main button, and stops a held stepper when the page hides", async () => {
    const widget = await load();
    const up = widget.$('[data-action="step"][data-field="minutes"][data-delta="1"]');
    const minutes = () => widget.$('.unit-value[data-field="minutes"]').textContent;
    up.dispatchEvent(new widget.window.MouseEvent("pointerdown", { bubbles: true, button: 2 }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(minutes()).toBe("05");

    up.dispatchEvent(new widget.window.MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    expect(minutes()).toBe("06");
    Object.defineProperty(widget.document, "hidden", { configurable: true, get: () => true });
    Object.defineProperty(widget.document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    widget.document.dispatchEvent(new widget.window.Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(minutes()).toBe("06");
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
    await vi.advanceTimersByTimeAsync(400);
    click(widget, '[data-action="toggle"]');
    const saves = () => widget.Homey.api.mock.calls.filter(([method]) => method === "PUT").length;
    const savesBefore = saves();

    visibility(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(saves()).toBe(savesBefore + 1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(widget.$(".countdown").textContent).toBe("05:00");

    visibility(false);
    expect(widget.$(".countdown").textContent).toBe("04:55");
    await vi.advanceTimersByTimeAsync(1010);
    expect(widget.$(".countdown").textContent).toBe("04:54");
  });

  it("adds and removes timers up to the maximum", async () => {
    const widget = await load({ settings: { maxTimers: 2 } });
    click(widget, ".add");
    expect(widget.$$("section.item")).toHaveLength(2);
    expect(widget.$(".add")).toBeNull();
    expect(widget.$$("section.item").map((el) => el.getAttribute("aria-label"))).toEqual([
      "Timer 1",
      "Timer 2",
    ]);

    click(widget, '[data-action="remove"]');
    expect(widget.$$("section.item")).toHaveLength(1);
  });

  it("applies state that another device saved", async () => {
    const widget = await load();
    // While its own first save is pending, a broadcast is ignored; afterwards it applies.
    await vi.advanceTimersByTimeAsync(400);
    widget.emit("timer:state", {
      widgetId: "instance-1",
      state: {
        items: [
          { id: "x", status: "paused", durationMs: 60000, remainingMs: 30000, startedAt: null },
        ],
        serverNow: Date.now(),
      },
    });
    expect(widget.$(".countdown").textContent).toBe("00:30");

    widget.emit("timer:state", { widgetId: "other", state: { items: [] } });
    expect(widget.$$("section.item")).toHaveLength(1);
  });

  it("moves an idle timer to a new default duration", async () => {
    const widget = await load();
    widget.setSetting("defaultMinutes", 10);
    expect(widget.$('.unit-value[data-field="minutes"]').textContent).toBe("10");
  });

  it("switches to the stacked layout below 360 pixels", async () => {
    const widthOf = (px) => (window) => {
      Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { get: () => px });
    };
    const narrow = await load({ beforeReady: widthOf(359) });
    expect(narrow.document.body.classList.contains("narrow")).toBe(true);
    const wide = await load({ beforeReady: widthOf(360) });
    expect(wide.document.body.classList.contains("narrow")).toBe(false);
  });
});
