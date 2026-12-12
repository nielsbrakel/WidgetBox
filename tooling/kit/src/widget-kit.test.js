// @vitest-environment jsdom
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const WidgetKit = require("./widget-kit.js");

const fakeHomey = (translations = {}) => ({
  ready: vi.fn(),
  setHeight: vi.fn(),
  __: vi.fn((key) => translations[key] ?? key),
});

describe("REQ-PLAT-002 createHeightReporter", () => {
  it("calls ready() with the first height and setHeight() for later changes", () => {
    const Homey = fakeHomey();
    let height = 120.2;
    const report = WidgetKit.createHeightReporter(Homey, () => height);

    report();
    expect(Homey.ready).toHaveBeenCalledExactlyOnceWith({ height: 121 });

    height = 140;
    report();
    expect(Homey.setHeight).toHaveBeenCalledExactlyOnceWith(140);
    expect(Homey.ready).toHaveBeenCalledOnce();
  });

  it("does not report the same height twice (no resize feedback loops)", () => {
    const Homey = fakeHomey();
    const report = WidgetKit.createHeightReporter(Homey, () => 80);
    report();
    report();
    report();
    expect(Homey.ready).toHaveBeenCalledOnce();
    expect(Homey.setHeight).not.toHaveBeenCalled();
  });

  it("measures the page body by default", () => {
    const Homey = fakeHomey();
    vi.spyOn(document.body, "getBoundingClientRect").mockReturnValue({ height: 64.5 });
    WidgetKit.createHeightReporter(Homey)();
    expect(Homey.ready).toHaveBeenCalledWith({ height: 65 });
  });
});

describe("REQ-PLAT-015 createTicker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-03T10:00:00.400Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  });

  // Reads document.visibilityState, as createPoller does.
  const setHidden = (hidden) => {
    const state = hidden ? "hidden" : "visible";
    Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
    document.dispatchEvent(new Event("visibilitychange"));
  };

  it("ticks at once and then just after every interval boundary", () => {
    const tick = vi.fn();
    WidgetKit.createTicker(tick, () => 1000).start();
    expect(tick).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(600 + 19);
    expect(tick).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(tick).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1000);
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it("reads the interval on every tick, so a setting change takes effect", () => {
    const tick = vi.fn();
    let interval = 1000;
    WidgetKit.createTicker(tick, () => interval).start();
    interval = 60000;
    vi.advanceTimersByTime(1000);
    expect(tick).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(5000);
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("stops while the page is hidden and catches up when it is shown again", () => {
    const tick = vi.fn();
    WidgetKit.createTicker(tick, () => 1000).start();
    setHidden(true);
    vi.advanceTimersByTime(10000);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    setHidden(false);
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("restarting does not leave a second timer running", () => {
    const tick = vi.fn();
    const ticker = WidgetKit.createTicker(tick, () => 1000);
    ticker.start();
    ticker.start();
    expect(vi.getTimerCount()).toBe(1);
  });

  it("supports a custom slack after the boundary", () => {
    const tick = vi.fn();
    WidgetKit.createTicker(tick, () => 1000, { slackMs: 50 }).start();
    vi.advanceTimersByTime(600 + 49);
    expect(tick).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(tick).toHaveBeenCalledTimes(2);
  });
});

describe("REQ-PLAT-015 isHidden", () => {
  it.each([
    ["hidden", true],
    ["visible", false],
  ])("is %s → %s from the page's visibilityState", (state, hidden) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
    expect(WidgetKit.isHidden()).toBe(hidden);
  });
});

describe("createTranslator", () => {
  it("reads keys under the widget's namespace", () => {
    const Homey = fakeHomey({ "widgets.timer.start": "Start" });
    const t = WidgetKit.createTranslator(Homey, "widgets.timer");
    expect(t("start", "fallback")).toBe("Start");
  });

  it("falls back when Homey returns the key itself (missing translation)", () => {
    const t = WidgetKit.createTranslator(fakeHomey(), "widgets.timer");
    expect(t("missing", "Fallback")).toBe("Fallback");
  });

  it("falls back when Homey returns only the last key segment or nothing", () => {
    const Homey = fakeHomey();
    Homey.__.mockReturnValueOnce("missing").mockReturnValueOnce(undefined);
    const t = WidgetKit.createTranslator(Homey, "widgets.timer");
    expect(t("missing", "A")).toBe("A");
    expect(t("missing", "B")).toBe("B");
  });

  it("fills {tokens}", () => {
    const Homey = fakeHomey({ "widgets.timer.name": "Timer {number} of {total}" });
    const t = WidgetKit.createTranslator(Homey, "widgets.timer");
    expect(t("name", "", { number: 2, total: 3 })).toBe("Timer 2 of 3");
  });

  it("works without a namespace", () => {
    const t = WidgetKit.createTranslator(fakeHomey({ language: "nl" }));
    expect(t("language", "en")).toBe("nl");
  });

  it("takes the tokens as the second argument when there is no fallback", () => {
    const t = WidgetKit.createTranslator(fakeHomey({ "common.updated": "Updated {time}" }));
    expect(t("common.updated", { time: "10:09" })).toBe("Updated 10:09");
  });

  it("gives the key itself for a missing translation without a fallback, as Homey does", () => {
    const t = WidgetKit.createTranslator(fakeHomey(), "widgets.timer");
    expect(t("missing")).toBe("widgets.timer.missing");
    expect(t("missing", { time: "10:09" })).toBe("widgets.timer.missing");
  });

  it.each([
    ["a missing token", {}, "At  in "],
    ["a null token", { time: null, place: undefined }, "At  in "],
    ["a number", { time: 0, place: 12.5 }, "At 0 in 12.5"],
  ])("fills %s as text, never as a placeholder", (_, tokens, expected) => {
    const t = WidgetKit.createTranslator(fakeHomey({ at: "At {time} in {place}" }));
    expect(t("at", tokens)).toBe(expected);
  });

  it("leaves the placeholders of a text alone when no tokens are given", () => {
    const t = WidgetKit.createTranslator(fakeHomey({ at: "At {time}" }));
    expect(t("at")).toBe("At {time}");
    expect(t("at", "fallback")).toBe("At {time}");
  });

  it.each([
    ["(key)", [], "widgets.timer.at"],
    ["(key, fallback)", ["At {time}"], "At {time}"],
    ['(key, "")', [""], ""],
    ["(key, tokens)", [{ time: "10:09" }], "widgets.timer.at"],
    ["(key, fallback, tokens)", ["At {time}", { time: "10:09" }], "At 10:09"],
    ["(key, undefined, tokens)", [undefined, { time: "10:09" }], "widgets.timer.at"],
    ["(key, null)", [null], ""],
    ["(key, null, tokens)", [null, { time: "10:09" }], ""],
    ["(key, a number)", [0], "0"],
    ["(key, a boolean, tokens)", [false, { time: "1" }], "false"],
  ])("for a missing translation, t%s gives its own text", (_, args, expected) => {
    const t = WidgetKit.createTranslator(fakeHomey(), "widgets.timer");
    expect(t("at", ...args)).toBe(expected);
  });

  it.each([
    ["(key, tokens)", [{ time: "10:09" }]],
    ["(key, fallback, tokens)", ["fallback", { time: "10:09" }]],
    ["(key, undefined, tokens)", [undefined, { time: "10:09" }]],
    ["(key, null, tokens)", [null, { time: "10:09" }]],
    ["(key, a number, tokens)", [0, { time: "10:09" }]],
  ])("fills the tokens of a translation for t%s", (_, args) => {
    const t = WidgetKit.createTranslator(fakeHomey({ at: "At {time}" }));
    expect(t("at", ...args)).toBe("At 10:09");
  });

  it("fills only the tokens' own names, not ones every object has", () => {
    const t = WidgetKit.createTranslator(fakeHomey({ at: "At {time} by {constructor}" }));
    expect(t("at", { time: "1" })).toBe("At 1 by ");
  });
});

describe("readLanguage", () => {
  it.each([
    ["nl", "nl"],
    ["en", "en"],
    ["language", "fr-BE"],
    ["en-GB", "fr-BE"],
    [undefined, "fr-BE"],
  ])("reads Homey's language %j, else the device's", (translated, expected) => {
    const Homey = fakeHomey();
    Homey.__.mockReturnValue(translated);
    expect(WidgetKit.readLanguage(Homey, "fr-BE")).toBe(expected);
    expect(Homey.__).toHaveBeenCalledWith("language");
  });

  it("falls back to the browser's language", () => {
    expect(WidgetKit.readLanguage(fakeHomey())).toBe(navigator.language);
  });
});

describe("formatClock", () => {
  it.each([
    ["2026-10-02T08:05:00Z", "en", "10:05"],
    ["2026-10-02T22:00:00Z", "en", "00:00"],
    ["2026-10-02T11:30:00Z", "nl", "13:30"],
    [Date.parse("2026-01-02T06:07:00Z"), "en", "07:07"],
  ])("shows %j in %s as %j, hours 00-23 in the device's time zone", (time, language, text) => {
    expect(WidgetKit.formatClock(time, language)).toBe(text);
  });
});

describe("REQ-CLK-003 spokenTime", () => {
  it.each([
    ["2026-10-02T08:05:00Z", "en", false, "10:05"],
    ["2026-10-02T08:05:00Z", "en", true, "10:05 AM"],
    ["2026-10-02T22:00:00Z", "en", false, "00:00"],
    ["2026-10-02T22:00:00Z", "nl", true, "12:00 a.m."],
    ["2026-10-02T13:30:00Z", "nl", false, "15:30"],
    ["2026-10-02T13:30:00Z", "en", undefined, "3:30 PM"],
    ["2026-10-02T13:30:00Z", "nl", undefined, "15:30"],
  ])("says %s in %s with hour12 %j as %j", (time, language, hour12, text) => {
    expect(WidgetKit.spokenTime(new Date(time), language, hour12)).toBe(text);
  });
});

describe("contentWidth", () => {
  it("is the element's width without its horizontal padding", () => {
    const element = document.createElement("div");
    element.style.paddingLeft = "8px";
    element.style.paddingRight = "4.5px";
    Object.defineProperty(element, "clientWidth", { value: 200 });
    document.body.append(element);
    expect(WidgetKit.contentWidth(element)).toBe(187.5);
  });
});

describe("REQ-TMR-005 createStateSync", () => {
  const canonical = (items) => items.map(({ id, ms }) => ({ id, ms: Math.round(ms) }));

  const setup = ({ responses = {}, delayMs = 300 } = {}) => {
    let items = [];
    const request = vi.fn(async (method, body) => {
      const response = responses[method];
      if (response instanceof Error) throw response;
      return typeof response === "function" ? response(body) : response;
    });
    const onError = vi.fn();
    const sync = WidgetKit.createStateSync({
      request,
      canonical,
      getItems: () => items,
      setItems: (next) => {
        items = next;
      },
      delayMs,
      onError,
    });
    return {
      sync,
      request,
      onError,
      items: () => items,
      edit: (next) => {
        items = next;
      },
    };
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => vi.useRealTimers());

  it("loads the stored items and reports a change", async () => {
    const { sync, items } = setup({ responses: { GET: { items: [{ id: "a", ms: 5 }] } } });
    expect(await sync.load()).toBe(true);
    expect(items()).toEqual([{ id: "a", ms: 5 }]);
  });

  it("ignores a state with no items, and a load that fails", async () => {
    const failing = setup({ responses: { GET: new Error("offline") } });
    expect(await failing.sync.load()).toBe(false);
    expect(failing.onError).toHaveBeenCalledOnce();
    expect(setup().sync.receive({ items: "nope" })).toBe(false);
  });

  it("ignores an echo of a state it already has", () => {
    const { sync } = setup();
    expect(sync.receive({ items: [{ id: "a", ms: 5.2 }] })).toBe(true);
    expect(sync.receive({ items: [{ id: "a", ms: 5 }] })).toBe(false);
  });

  it("debounces saves and sends the latest canonical items once", async () => {
    const { sync, request, edit } = setup({ responses: { PUT: {} } });
    edit([{ id: "a", ms: 1.4 }]);
    sync.saveSoon();
    vi.advanceTimersByTime(200);
    edit([{ id: "a", ms: 2.6 }]);
    sync.saveSoon();
    expect(sync.isSaving()).toBe(true);
    await vi.advanceTimersByTimeAsync(300);
    expect(request).toHaveBeenCalledExactlyOnceWith("PUT", { items: [{ id: "a", ms: 3 }] });
    expect(sync.isSaving()).toBe(false);
  });

  it("waits the full delay after the last change before it saves", async () => {
    const { sync, request } = setup({ responses: { PUT: {} } });
    sync.saveSoon();
    vi.advanceTimersByTime(200);
    sync.saveSoon();
    await vi.advanceTimersByTimeAsync(299);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledOnce();
  });

  it("cancels the pending save when it flushes, so the next change waits its full delay", async () => {
    const { sync, request } = setup({ responses: { PUT: {} } });
    sync.saveSoon();
    vi.advanceTimersByTime(100);
    await sync.flush();
    vi.advanceTimersByTime(50);
    sync.saveSoon();
    await vi.advanceTimersByTimeAsync(299);
    expect(request).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("takes a Homey without a stored state, or without its clock, as nothing new", async () => {
    const empty = setup({ responses: { GET: null } });
    expect(await empty.sync.load()).toBe(false);
    expect(empty.onError).not.toHaveBeenCalled();
    const clockless = setup({ responses: { GET: { items: [] } } });
    await clockless.sync.load();
    expect(clockless.sync.now()).toBe(1_000_000);
  });

  it("does not take the echo of its own save as a change", async () => {
    const { sync, edit } = setup({ responses: { PUT: {} } });
    edit([{ id: "a", ms: 3 }]);
    sync.saveSoon();
    await sync.flush();
    expect(sync.receive({ items: [{ id: "a", ms: 3 }] })).toBe(false);
  });

  it("ignores remote states while a save is pending or in flight", async () => {
    let finish;
    const { sync, edit, items } = setup({
      responses: { PUT: () => new Promise((resolve) => (finish = resolve)) },
    });
    edit([{ id: "mine", ms: 1 }]);
    sync.saveSoon();
    expect(sync.receive({ items: [{ id: "theirs", ms: 1 }] })).toBe(false);

    const saving = sync.flush();
    expect(sync.isSaving()).toBe(true);
    expect(sync.receive({ items: [{ id: "theirs", ms: 1 }] })).toBe(false);
    expect(await sync.load()).toBe(false);
    finish({});
    await saving;

    expect(sync.isSaving()).toBe(false);
    expect(items()).toEqual([{ id: "mine", ms: 1 }]);
  });

  it("flush does nothing when no save is pending", async () => {
    const { sync, request } = setup();
    await sync.flush();
    expect(request).not.toHaveBeenCalled();
  });

  it("reports a failed save and is idle again afterwards", async () => {
    const { sync, onError } = setup({ responses: { PUT: new Error("offline") } });
    sync.saveSoon();
    await sync.flush();
    expect(onError).toHaveBeenCalledOnce();
    expect(sync.isSaving()).toBe(false);
  });

  it("keeps now() on Homey's clock from serverNow in loads and saves", async () => {
    const { sync } = setup({
      responses: { GET: { serverNow: 1_005_000, items: [] }, PUT: { serverNow: 998_000 } },
    });
    expect(sync.now()).toBe(1_000_000);
    await sync.load();
    expect(sync.now()).toBe(1_005_000);
    sync.saveSoon();
    await sync.flush();
    expect(sync.now()).toBe(998_000);
  });
});

describe("REQ-CLK-001 REQ-CLK-002 readClock", () => {
  // Explicit instants in the Netherlands, where most Homeys are: DST starts on 29 March 2026
  // (02:00 becomes 03:00) and ends on 25 October 2026 (03:00 becomes 02:00 again).
  it("runs in the Netherlands' time zone (vitest.config.js)", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Europe/Amsterdam");
  });

  const at = (iso) => new Date(iso);

  it.each([
    ["midnight", "2026-10-01T22:00:00Z", false, { hours: 0, minutes: 0, seconds: 0 }, "am"],
    ["midnight", "2026-10-01T22:00:00Z", true, { hours: 12, minutes: 0, seconds: 0 }, "am"],
    ["one past midnight", "2026-10-01T23:01:02Z", true, { hours: 1, minutes: 1, seconds: 2 }, "am"],
    [
      "just before noon",
      "2026-10-02T09:59:59Z",
      true,
      { hours: 11, minutes: 59, seconds: 59 },
      "am",
    ],
    ["noon", "2026-10-02T10:00:00Z", false, { hours: 12, minutes: 0, seconds: 0 }, "pm"],
    ["noon", "2026-10-02T10:00:00Z", true, { hours: 12, minutes: 0, seconds: 0 }, "pm"],
    [
      "one in the afternoon",
      "2026-10-02T11:00:00Z",
      true,
      { hours: 1, minutes: 0, seconds: 0 },
      "pm",
    ],
    [
      "one in the afternoon",
      "2026-10-02T11:00:00Z",
      false,
      { hours: 13, minutes: 0, seconds: 0 },
      "pm",
    ],
    [
      "just before midnight",
      "2026-10-02T21:59:59Z",
      true,
      { hours: 11, minutes: 59, seconds: 59 },
      "pm",
    ],
  ])("reads %s (%s) on a 12-hour clock: %s", (_, iso, hour12, time, period) => {
    expect(WidgetKit.readClock(at(iso), hour12)).toMatchObject({ ...time, period });
  });

  it("skips the hour that does not exist when summer time starts", () => {
    expect(WidgetKit.readClock(at("2026-03-29T00:59:59Z"))).toMatchObject({
      hours: 1,
      minutes: 59,
    });
    expect(WidgetKit.readClock(at("2026-03-29T01:00:00Z"))).toMatchObject({ hours: 3, minutes: 0 });
  });

  it("reads the repeated hour twice when summer time ends", () => {
    expect(WidgetKit.readClock(at("2026-10-25T00:30:00Z"))).toMatchObject({
      hours: 2,
      minutes: 30,
    });
    expect(WidgetKit.readClock(at("2026-10-25T01:30:00Z"))).toMatchObject({
      hours: 2,
      minutes: 30,
    });
  });

  it("gives every minute its own key, also the same minute of another hour or day", () => {
    const key = (iso) => WidgetKit.readClock(at(iso)).minuteKey;
    expect(key("2026-10-02T10:15:00Z")).toBe(key("2026-10-02T10:15:59.999Z"));
    expect(key("2026-10-02T10:16:00Z")).toBe(key("2026-10-02T10:15:00Z") + 1);
    expect(key("2026-10-02T11:15:00Z")).not.toBe(key("2026-10-02T10:15:00Z"));
    expect(key("2026-10-03T10:15:00Z")).not.toBe(key("2026-10-02T10:15:00Z"));
    // The repeated hour at the end of summer time reads the same but is a later minute.
    expect(key("2026-10-25T01:30:00Z")).toBe(key("2026-10-25T00:30:00Z") + 60);
  });

  it("uses a 24-hour clock unless asked for 12 hours", () => {
    expect(WidgetKit.readClock(at("2026-10-02T13:00:00Z")).hours).toBe(15);
  });
});

describe("pad", () => {
  it.each([
    [0, "00"],
    [7, "07"],
    [42, "42"],
    [123, "123"],
  ])("writes %i with at least two digits as %s", (value, text) => {
    expect(WidgetKit.pad(value)).toBe(text);
  });
});

describe("REQ-PLAT-015 REQ-WTH-004 createPoller", () => {
  const MINUTE = 60 * 1000;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-02T10:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    setVisibility("visible");
  });

  const setVisibility = (state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
    document.dispatchEvent(new Event("visibilitychange"));
  };

  const setup = ({ load = vi.fn(async () => "data"), interval = 5 * MINUTE } = {}) => {
    let intervalMs = interval;
    const onData = vi.fn();
    const onError = vi.fn();
    const onShow = vi.fn();
    const options = { load, onData, onError, onShow, intervalMs: () => intervalMs };
    const poller = WidgetKit.createPoller(options);
    const setInterval = (ms) => {
      intervalMs = ms;
    };
    return { poller, ...options, setInterval };
  };

  it("loads on refresh and hands the data to onData", async () => {
    const { poller, load, onData, onError } = setup();
    await poller.refresh();
    expect(load).toHaveBeenCalledTimes(1);
    expect(onData).toHaveBeenCalledWith("data");
    expect(onError).not.toHaveBeenCalled();
  });

  it("hands a failed load to onError and still tries again on schedule", async () => {
    const failure = new Error("UPSTREAM");
    const load = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue("data");
    const { poller, onData, onError } = setup({ load });
    await poller.refresh();
    expect(onError).toHaveBeenCalledWith(failure);
    expect(onData).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(onData).toHaveBeenCalledWith("data");
  });

  it("treats an error thrown while showing the data as a failed load", async () => {
    const { poller, onData, onError } = setup();
    const failure = new Error("render");
    onData.mockImplementation(() => {
      throw failure;
    });
    await poller.refresh();
    expect(onError).toHaveBeenCalledWith(failure);
  });

  it("loads again one interval after the last load", async () => {
    const { poller, load } = setup();
    await poller.refresh();
    await vi.advanceTimersByTimeAsync(5 * MINUTE - 1);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("reads the interval again when rescheduled, counting from the last load", async () => {
    const { poller, load, setInterval } = setup();
    await poller.refresh();
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    setInterval(15 * MINUTE);
    poller.schedule();
    await vi.advanceTimersByTimeAsync(13 * MINUTE - 1);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("loads at once when rescheduled past the interval", async () => {
    const { poller, load, setInterval } = setup({ interval: 15 * MINUTE });
    await poller.refresh();
    await vi.advanceTimersByTimeAsync(10 * MINUTE);
    setInterval(5 * MINUTE);
    poller.schedule();
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("a refresh replaces the pending one instead of adding a timer", async () => {
    const { poller, load } = setup();
    await poller.refresh();
    await poller.refresh();
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("cancels the scheduled load while a refresh is still loading", async () => {
    let finish = () => {};
    const load = vi.fn(async () => "data");
    const { poller } = setup({ load });
    await poller.refresh();
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve("data");
        }),
    );
    poller.refresh();
    await vi.advanceTimersByTimeAsync(2 * MINUTE);
    expect(load).toHaveBeenCalledTimes(2);
    finish();
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("waits while the page is hidden", async () => {
    const { poller, load } = setup();
    await poller.refresh();
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not schedule a load that finishes while the page is hidden", async () => {
    const { poller, load } = setup();
    setVisibility("hidden");
    await poller.refresh();
    await vi.advanceTimersByTimeAsync(60 * MINUTE);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("loads at once when shown after the interval", async () => {
    const { poller, load, onShow } = setup();
    await poller.refresh();
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    setVisibility("visible");
    expect(load).toHaveBeenCalledTimes(2);
    expect(onShow).not.toHaveBeenCalled();
  });

  it("calls onShow and waits for the rest of the interval when shown early", async () => {
    const { poller, load, onShow } = setup();
    await poller.refresh();
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(4 * MINUTE);
    setVisibility("visible");
    expect(load).toHaveBeenCalledTimes(1);
    expect(onShow).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MINUTE - 1);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("drops an older load that answers after a newer one", async () => {
    const answers = [];
    const load = vi.fn(
      () =>
        new Promise((resolve, reject) => {
          answers.push({ resolve, reject });
        }),
    );
    const { poller, onData, onError } = setup({ load });
    const first = poller.refresh();
    const second = poller.refresh();
    answers[1].resolve("new");
    await second;
    answers[0].resolve("old");
    await first;
    expect(onData).toHaveBeenCalledExactlyOnceWith("new");

    const third = poller.refresh();
    const fourth = poller.refresh();
    answers[3].resolve("newest");
    await fourth;
    answers[2].reject(new Error("UPSTREAM"));
    await third;
    expect(onData).toHaveBeenLastCalledWith("newest");
    expect(onError).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
  });

  it("works without onShow", async () => {
    const load = vi.fn(async () => "data");
    const poller = WidgetKit.createPoller({
      load,
      onData() {},
      onError() {},
      intervalMs: () => 5 * MINUTE,
    });
    await poller.refresh();
    setVisibility("hidden");
    expect(() => setVisibility("visible")).not.toThrow();
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe("REQ-WTH-003 failureView", () => {
  const KEYS = { OUT_OF_RANGE: "widgets.rain-graph.outOfRange" };

  it.each([
    ["with data, whatever failed", new Error("OUT_OF_RANGE"), true, { kind: "stale" }],
    [
      "without data, a known code",
      new Error("OUT_OF_RANGE"),
      false,
      { kind: "error", key: KEYS.OUT_OF_RANGE },
    ],
    [
      "without data, anything else",
      new Error("UNKNOWN"),
      false,
      { kind: "error", key: "common.error" },
    ],
    ["without data, no error", null, false, { kind: "error", key: "common.error" }],
  ])("%s", (_, error, hasData, view) => {
    expect(WidgetKit.failureView(error, hasData, KEYS, "common.error")).toEqual(view);
  });
});

describe("errorKey", () => {
  const KEYS = {
    LOCATION_REQUIRED: "common.locationRequired",
    OUT_OF_RANGE: "widgets.rain-graph.outOfRange",
  };

  it.each([
    ["LOCATION_REQUIRED", "common.locationRequired"],
    ["OUT_OF_RANGE", "widgets.rain-graph.outOfRange"],
    ["Error: OUT_OF_RANGE", "widgets.rain-graph.outOfRange"],
    ["UPSTREAM_UNAVAILABLE", null],
    ["", null],
  ])("maps the error %j to %j", (message, key) => {
    expect(WidgetKit.errorKey(new Error(message), KEYS)).toBe(key);
  });

  it("reads errors without a message", () => {
    expect(WidgetKit.errorKey(undefined, KEYS)).toBeNull();
    expect(WidgetKit.errorKey("LOCATION_REQUIRED", KEYS)).toBeNull();
    expect(WidgetKit.errorKey({ message: "OUT_OF_RANGE" }, KEYS)).toBe(
      "widgets.rain-graph.outOfRange",
    );
  });
});

describe("REQ-PLAT-008 clampInt", () => {
  it.each([
    [5, 5],
    ["7", 7],
    [" 3 ", 3],
    [1.6, 2],
    [-4, 0],
    [99, 10],
    ["", 4],
    [" ", 4],
    [null, 4],
    [undefined, 4],
    [true, 4],
    [{}, 4],
    ["x", 4],
    ["1e999", 4],
    [Number.NaN, 4],
  ])("reads %j as %j in 0..10 (4 otherwise)", (value, expected) => {
    expect(WidgetKit.clampInt(value, 0, 10, 4)).toBe(expected);
  });

  it("clamps the fallback too", () => {
    expect(WidgetKit.clampInt(undefined, 1, 10, 20)).toBe(10);
  });
});

describe("REQ-TMR-006 readItemCounts", () => {
  it.each([
    [undefined, undefined, { initialCount: 1, maxCount: 3, allowAdding: true }],
    [2, 5, { initialCount: 2, maxCount: 5, allowAdding: true }],
    [2, 2, { initialCount: 2, maxCount: 2, allowAdding: false }],
    [4, 1, { initialCount: 4, maxCount: 4, allowAdding: false }],
    [0, 50, { initialCount: 1, maxCount: 10, allowAdding: true }],
  ])("starts with %j and grows up to %j: %j", (initial, max, counts) => {
    expect(WidgetKit.readItemCounts(initial, max)).toEqual(counts);
  });
});

describe("fitScale", () => {
  it.each([
    [400, 300, 0.75],
    [300, 300, 1],
    [100, 300, 1],
  ])("scales %d px into %d px by %d", (natural, available, scale) => {
    expect(WidgetKit.fitScale(natural, available)).toBe(scale);
  });
});
