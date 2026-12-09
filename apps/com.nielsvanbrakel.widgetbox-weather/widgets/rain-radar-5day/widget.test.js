import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

describe("REQ-WTH-003 REQ-WTH-009 rain-radar-5day widget", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function load(width = 300) {
    return loadWidget(import.meta.dirname, {
      beforeReady(window) {
        Object.defineProperty(window.document.body, "clientWidth", { value: width });
      },
    });
  }

  it("scales the gadget to the width and calls ready with the height", () => {
    const { $, Homey } = load(256);
    expect(Homey.ready).toHaveBeenCalledWith({ height: 406 + 22 });
    expect($("iframe").style.transform).toBe("scale(1)");
  });

  it("caps the width so the gadget does not get blurry", () => {
    const { $, Homey } = load(720);
    expect($("#app").style.width).toBe("360px");
    expect(Homey.ready).toHaveBeenCalledWith({ height: Math.round(406 * (360 / 256)) + 22 });
  });

  it("sandboxes the iframe and reloads it periodically", async () => {
    const { $, document } = load();
    const first = $("iframe");
    expect(first.getAttribute("sandbox")).toBe("");
    expect(first.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
    first.dispatchEvent(new first.ownerDocument.defaultView.Event("load"));
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    const frames = document.querySelectorAll("iframe");
    expect(frames).toHaveLength(2);
    frames[1].dispatchEvent(new first.ownerDocument.defaultView.Event("load"));
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
  });

  const loaded = (iframe) =>
    iframe.dispatchEvent(new iframe.ownerDocument.defaultView.Event("load"));

  it("loads the gadget with a period stamp and names it", () => {
    const { $ } = load();
    const url = new URL($("iframe").src);
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://gadgets.buienradar.nl/gadget/radarfivedays",
    );
    expect(url.searchParams.get("t")).toBe(String(Math.floor(Date.now() / (15 * 60 * 1000))));
    expect($("iframe").title).toBe("5-day rain radar");
    expect($("#frame").getAttribute("aria-label")).toBe("5-day rain radar");
    expect($("#message").textContent).toBe("Loading…");
  });

  it("shows when it was updated, and an error when the first load hangs", async () => {
    const first = load();
    expect(first.$("iframe").classList.contains("is-loading")).toBe(true);
    loaded(first.$("iframe"));
    expect(first.$("iframe").classList.contains("is-loading")).toBe(false);
    expect(first.$("#status").textContent).toMatch(/^Updated \d\d:\d\d$/);
    expect(first.$("#message").hidden).toBe(true);

    const hanging = load();
    await vi.advanceTimersByTimeAsync(20 * 1000);
    expect(hanging.$("iframe")).toBeNull();
    expect(hanging.$("#message").textContent).toBe(
      "Could not load weather data. Retrying automatically.",
    );
    // Never loaded: it tries again 5 minutes later instead of after the full 15.
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 - 1);
    expect(hanging.$("iframe")).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(hanging.$("iframe")).not.toBeNull();
  });

  it("keeps the last gadget and marks it offline when a reload hangs", async () => {
    const { $, $$ } = load();
    loaded($("iframe"));
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    expect($$("iframe")).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(20 * 1000);
    expect($$("iframe")).toHaveLength(1);
    expect($("#status").textContent).toMatch(/^Offline · updated \d\d:\d\d$/);
  });

  it("waits while hidden and reloads when shown after the interval", async () => {
    const { $$, document, window } = load();
    const setVisibility = (state) => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
      document.dispatchEvent(new window.Event("visibilitychange"));
    };
    // The gadget finishes loading after the dashboard was hidden: nothing is scheduled.
    setVisibility("hidden");
    loaded($$("iframe")[0]);
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect($$("iframe")).toHaveLength(1);
    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(0);
    expect($$("iframe")).toHaveLength(2);
  });

  it("rescales the gadget and reports the new height when the width changes", () => {
    const observers = [];
    const { $, Homey, window } = loadWidget(import.meta.dirname, {
      beforeReady(window) {
        Object.defineProperty(window.document.body, "clientWidth", {
          configurable: true,
          value: 256,
        });
        window.ResizeObserver = class {
          constructor(callback) {
            observers.push(callback);
          }
          observe() {}
        };
      },
    });
    Object.defineProperty(window.document.body, "clientWidth", { configurable: true, value: 128 });
    observers[0]();
    expect($("#app").style.width).toBe("128px");
    expect($("#frame").style.height).toBe("203px");
    expect($("iframe").style.transform).toBe("scale(0.5)");
    expect(Homey.setHeight).toHaveBeenCalledWith(203 + 22);
    observers[0]();
    expect(Homey.setHeight).toHaveBeenCalledTimes(1);
  });

  it("waits for a width before it reports a height", () => {
    const { Homey } = load(0);
    expect(Homey.ready).not.toHaveBeenCalled();
  });

  it("opens Buienradar in a popup when tapped", () => {
    const { $, Homey } = load();
    $("#frame").click();
    expect(Homey.popup).toHaveBeenCalledWith("https://www.buienradar.nl");
  });
});
