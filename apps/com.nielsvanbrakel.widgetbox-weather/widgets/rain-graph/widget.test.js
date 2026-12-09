import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

function forecast(values, start = "10:00") {
  const [h, m] = start.split(":").map(Number);
  return {
    points: values.map((mmPerHour, i) => {
      const minutes = h * 60 + m + i * 5;
      const time = `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      return { time, mmPerHour };
    }),
    updatedAt: "2026-10-02T08:00:00.000Z",
  };
}

const RAIN = forecast([
  0, 0, 0.5, 1.2, 3, 6, 2, 0.4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
]);
const DRY = forecast(Array(24).fill(0));

describe("REQ-WTH-001 REQ-WTH-003 REQ-WTH-004 REQ-WTH-005 REQ-WTH-011 REQ-PLAT-002 rain-graph widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 10:12 in Amsterdam (CEST), whatever the time zone of the test machine.
    vi.setSystemTime(new Date("2026-10-02T08:12:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function load(options = {}) {
    const widget = loadWidget(import.meta.dirname, {
      api: vi.fn().mockResolvedValue(RAIN),
      ...options,
    });
    await vi.advanceTimersByTimeAsync(0);
    return widget;
  }

  it("calls ready once with the aspect ratio height and requests the configured location", async () => {
    const { Homey } = await load({ settings: { latitude: "52,1", longitude: "5.1" } });
    expect(Homey.ready).toHaveBeenCalledTimes(1);
    expect(Homey.ready).toHaveBeenCalledWith({ height: "56.25%" });
    expect(Homey.api).toHaveBeenCalledWith("GET", "/?latitude=52%2C1&longitude=5.1");
  });

  it("sends empty coordinates so the backend can use the Homey location", async () => {
    const { Homey } = await load();
    expect(Homey.api).toHaveBeenCalledWith("GET", "/?latitude=&longitude=");
  });

  it("renders one bar per point and the level lines", async () => {
    const { document } = await load();
    expect(document.querySelectorAll("#plot rect")).toHaveLength(24);
    expect([...document.querySelectorAll(".level span")].map((l) => l.textContent)).toEqual([
      "Light",
      "Moderate",
      "Heavy",
    ]);
  });

  it("does not grow the DOM on repeated refreshes", async () => {
    const { document } = await load();
    const count = document.querySelectorAll("*").length;
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(document.querySelectorAll("*").length).toBe(count);
  });

  it("honors the refresh interval setting", async () => {
    const { Homey } = await load({ settings: { refreshInterval: "900" } });
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(Homey.api).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(Homey.api).toHaveBeenCalledTimes(2);
  });

  it("draws a curved path for the smooth style and a straight one for line", async () => {
    const { document, setSetting } = await load({ settings: { graphStyle: "smooth" } });
    expect(document.querySelector(".stroke").getAttribute("d")).toContain("C");
    setSetting("graphStyle", "line");
    await vi.advanceTimersByTimeAsync(0);
    const d = document.querySelector(".stroke").getAttribute("d");
    expect(d).toContain("L");
    expect(d).not.toContain("C");
  });

  it("places the now line at the current time", async () => {
    const { document } = await load();
    const now = document.querySelector("#now");
    expect(now.hidden).toBe(false);
    expect(Number.parseFloat(now.style.left)).toBeCloseTo((2.4 / 23) * 100, 1);
  });

  it("moves the now line every minute between data refreshes", async () => {
    const { document, Homey } = await load({ settings: { refreshInterval: "1800" } });
    const now = document.querySelector("#now");
    const before = Number.parseFloat(now.style.left);
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(Homey.api).toHaveBeenCalledTimes(1);
    expect(Number.parseFloat(now.style.left)).toBeCloseTo((4.4 / 23) * 100, 1);
    expect(Number.parseFloat(now.style.left)).toBeGreaterThan(before);
  });

  it("stops moving the now line while hidden", async () => {
    const { document, window } = await load({ settings: { refreshInterval: "1800" } });
    const now = document.querySelector("#now");
    const before = now.style.left;
    Object.defineProperty(window.document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new window.Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(now.style.left).toBe(before);
  });

  it("does not move the now line when it starts on a hidden page", async () => {
    const { document } = await load({
      settings: { refreshInterval: "1800" },
      beforeReady: (window) => {
        Object.defineProperty(window.document, "visibilityState", { get: () => "hidden" });
      },
    });
    const before = document.querySelector("#now").style.left;
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(document.querySelector("#now").style.left).toBe(before);
  });

  it("uses Amsterdam time for the now line, whatever the viewer's time zone", async () => {
    // Raintext times are Amsterdam wall-clock; 09:12 UTC is 11:12 CEST.
    vi.setSystemTime(new Date("2026-10-02T09:12:00Z"));
    const { document } = await load();
    expect(Number.parseFloat(document.querySelector("#now").style.left)).toBeCloseTo(
      (14.4 / 23) * 100,
      1,
    );
  });

  it("shows a tooltip on tap", async () => {
    const { document, window } = await load();
    const chart = document.querySelector("#chart");
    chart.getBoundingClientRect = () => ({ left: 0, width: 240, top: 0, height: 100 });
    chart.dispatchEvent(new window.MouseEvent("click", { bubbles: true, clientX: 51 }));
    const tooltip = document.querySelector("#tooltip");
    expect(tooltip.hidden).toBe(false);
    expect(tooltip.textContent).toBe("10:25 · 6 mm/h");
    await vi.advanceTimersByTimeAsync(5000);
    expect(tooltip.hidden).toBe(true);
  });

  it("shows a message when no rain is expected", async () => {
    const { document } = await load({ api: vi.fn().mockResolvedValue(DRY) });
    expect(document.querySelector("#message").textContent).toBe(
      "No rain expected in the next 2 hours",
    );
  });

  it("explains out of range and missing locations", async () => {
    const outOfRange = await load({ api: vi.fn().mockRejectedValue(new Error("OUT_OF_RANGE")) });
    expect(outOfRange.$("#message").textContent).toContain("Netherlands and Belgium");
    const missing = await load({ api: vi.fn().mockRejectedValue(new Error("LOCATION_REQUIRED")) });
    expect(missing.$("#message").textContent).toBe("Set a location in the widget settings");
  });

  it("keeps the last data and marks it offline when a refresh fails", async () => {
    const api = vi.fn().mockResolvedValueOnce(RAIN).mockRejectedValue(new Error("UPSTREAM"));
    const { document } = await load({ api });
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(document.querySelectorAll("#plot rect")).toHaveLength(24);
    expect(document.querySelector("#status").textContent).toMatch(/^Offline · updated/);
  });

  // A chart for the old place would read as the new place's rain, offline or not.
  it("shows the error for a new location instead of the old chart", async () => {
    const api = vi.fn().mockResolvedValueOnce(RAIN).mockRejectedValue(new Error("UPSTREAM"));
    const { $, $$, setSetting } = await load({ api });
    setSetting("latitude", "60");
    await vi.advanceTimersByTimeAsync(600);
    expect($$("#plot *")).toHaveLength(0);
    expect($$("#levels *, #axis *")).toHaveLength(0);
    expect($("#now").hidden).toBe(true);
    expect($("#message").textContent).toBe("Could not load weather data. Retrying automatically.");
    expect($("#status").textContent).toBe("");
  });

  it("shows loading while it fetches a new location, then its chart", async () => {
    let answer;
    const api = vi
      .fn()
      .mockResolvedValueOnce(RAIN)
      .mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const { $, $$, setSetting } = await load({ api });
    setSetting("longitude", "4.9");
    await vi.advanceTimersByTimeAsync(600);
    expect($("#message").textContent).toBe("Loading…");
    expect($$("#plot *")).toHaveLength(0);
    answer(DRY);
    await vi.advanceTimersByTimeAsync(0);
    expect($$("#plot rect")).toHaveLength(24);
    expect($("#status").textContent).toBe("Updated 10:00");
  });

  it("debounces location changes and updates the height for a new aspect ratio", async () => {
    const { Homey, setSetting } = await load();
    setSetting("latitude", "5");
    setSetting("latitude", "52");
    setSetting("aspectRatio", "1:1");
    await vi.advanceTimersByTimeAsync(600);
    expect(Homey.api).toHaveBeenCalledTimes(2);
    expect(Homey.setHeight).toHaveBeenCalledWith("100%");
  });

  it("opens the Buienradar credit in a popup", async () => {
    const { $, Homey } = await load();
    $("#credit").click();
    expect(Homey.popup).toHaveBeenCalledWith("https://www.buienradar.nl");
  });

  it("draws bars to scale, with a minimum height for drizzle", async () => {
    const { $$ } = await load();
    const bars = $$("#plot rect");
    const width = 100 / 24;
    expect(Number(bars[2].getAttribute("x"))).toBeCloseTo(2 * width + width * 0.12, 6);
    expect(Number(bars[2].getAttribute("width"))).toBeCloseTo(width * 0.76, 6);
    expect(Number(bars[0].getAttribute("height"))).toBe(0);
    // 6 mm/h is the peak: the scale tops out at 9 mm/h, so it is (6/9)^0.7 of the height.
    expect(Number(bars[5].getAttribute("height"))).toBeCloseTo((6 / 9) ** 0.7 * 100, 6);
    expect(Number(bars[5].getAttribute("y"))).toBeCloseTo(100 - (6 / 9) ** 0.7 * 100, 6);
  });

  it("places the level lines on the same scale", async () => {
    const heavy = forecast([20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const { $$ } = await load({ api: vi.fn().mockResolvedValue(heavy) });
    const tops = $$(".level").map((line) => Number.parseFloat(line.style.top));
    expect(tops).toHaveLength(3);
    expect(tops[0]).toBeCloseTo(100 - (1 / 22) ** 0.7 * 100, 3);
  });

  it("labels every half hour on the time axis, with every other label minor", async () => {
    const { $$ } = await load();
    const labels = $$("#axis span");
    expect(labels.map((l) => l.textContent)).toEqual(["10:00", "10:30", "11:00", "11:30"]);
    expect(labels.map((l) => l.className)).toEqual(["", "minor", "", "minor"]);
    expect(Number.parseFloat(labels[1].style.left)).toBeCloseTo((6 / 23) * 100, 3);
  });

  it("draws the line style through every point, closed into an area", async () => {
    const { $ } = await load({ settings: { graphStyle: "line" } });
    const d = $(".stroke").getAttribute("d");
    expect(d.startsWith("M0,100 L")).toBe(true);
    expect(d.split(" ")).toHaveLength(24);
    expect($(".area").getAttribute("d")).toBe(`${d} L100,100 L0,100 Z`);
  });

  it("uses the chosen colour and falls back to blue", async () => {
    const { document, setSetting } = await load({ settings: { color: "green" } });
    expect(document.body.style.getPropertyValue("--accent")).toBe(
      "var(--homey-color-green-500, #26c281)",
    );
    setSetting("color", "bogus");
    await vi.advanceTimersByTimeAsync(0);
    expect(document.body.style.getPropertyValue("--accent")).toBe(
      "var(--homey-color-blue-500, #0099ff)",
    );
  });

  it("re-renders without fetching when a display setting changes", async () => {
    const { Homey, $$, setSetting } = await load();
    setSetting("graphStyle", "smooth");
    await vi.advanceTimersByTimeAsync(1000);
    expect($$("#plot rect")).toHaveLength(0);
    expect(Homey.api).toHaveBeenCalledTimes(1);
  });

  it("refreshes at most every 5 minutes, whatever the setting", async () => {
    const { Homey } = await load({ settings: { refreshInterval: "60" } });
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 - 1);
    expect(Homey.api).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(Homey.api).toHaveBeenCalledTimes(2);
  });

  it("reschedules when the refresh interval changes", async () => {
    const { Homey, setSetting } = await load({ settings: { refreshInterval: "1800" } });
    setSetting("refreshInterval", "300");
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    expect(Homey.api).toHaveBeenCalledTimes(2);
  });

  it("uses the height of the chosen aspect ratio and 16:9 for an unknown one", async () => {
    const square = await load({ settings: { aspectRatio: "4:3" } });
    expect(square.Homey.ready).toHaveBeenCalledWith({ height: "75%" });
    const unknown = await load({ settings: { aspectRatio: "9:1" } });
    expect(unknown.Homey.ready).toHaveBeenCalledWith({ height: "56.25%" });
  });

  it("shows the update time in the footer", async () => {
    const { $ } = await load();
    expect($("#status").textContent).toBe("Updated 10:00");
  });

  it("explains an invalid location and other errors", async () => {
    const invalid = await load({ api: vi.fn().mockRejectedValue(new Error("INVALID_LOCATION")) });
    expect(invalid.$("#message").textContent).toContain("not valid");
    const other = await load({ api: vi.fn().mockRejectedValue(new Error("UPSTREAM")) });
    expect(other.$("#message").textContent).toBe(
      "Could not load weather data. Retrying automatically.",
    );
    expect(other.$("#now").hidden).toBe(true);
    expect(other.$$("#plot *")).toHaveLength(0);
  });

  it("shows the loading text until the data arrives", () => {
    const { $ } = loadWidget(import.meta.dirname, { api: () => new Promise(() => {}) });
    expect($("#message").textContent).toBe("Loading…");
  });

  it("hides the now line when the time is outside the forecast", async () => {
    vi.setSystemTime(new Date("2026-10-02T14:00:00Z"));
    const { $ } = await load();
    expect($("#now").hidden).toBe(true);
  });

  it("follows the forecast past midnight", async () => {
    vi.setSystemTime(new Date("2026-10-02T22:05:00Z"));
    const api = vi.fn().mockResolvedValue(forecast(Array(24).fill(0), "23:50"));
    const { $, $$ } = await load({ api });
    expect($$("#axis span").map((l) => l.textContent)).toEqual([
      "23:50",
      "00:20",
      "00:50",
      "01:20",
    ]);
    // 00:05 in Amsterdam is 3 steps after 23:50.
    expect(Number.parseFloat($("#now").style.left)).toBeCloseTo((3 / 23) * 100, 3);
  });

  it("puts the tooltip of a line graph on the nearest point", async () => {
    const { document, window, $ } = await load({ settings: { graphStyle: "smooth" } });
    const chart = document.querySelector("#chart");
    chart.getBoundingClientRect = () => ({ left: 0, width: 230, top: 0, height: 100 });
    chart.dispatchEvent(new window.MouseEvent("click", { bubbles: true, clientX: 51 }));
    expect($("#tooltip").textContent).toBe("10:25 · 6 mm/h");
    expect(Number.parseFloat($("#marker").style.left)).toBeCloseTo((5 / 23) * 100, 3);
    expect(Number.parseFloat($("#marker").style.top)).toBeCloseTo(100 - (6 / 9) ** 0.7 * 100, 3);
  });

  it("hides the tooltip when tapping outside the chart", async () => {
    const { document, window, $ } = await load();
    const chart = document.querySelector("#chart");
    chart.getBoundingClientRect = () => ({ left: 0, width: 240, top: 0, height: 100 });
    chart.dispatchEvent(new window.MouseEvent("click", { bubbles: true, clientX: 51 }));
    $("#status").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    expect($("#tooltip").hidden).toBe(true);
    expect($("#marker").hidden).toBe(true);
  });

  it("refreshes when shown after the interval and only moves the now line when shown early", async () => {
    const { document, window, Homey, $ } = await load({ settings: { refreshInterval: "1800" } });
    const setVisibility = (state) => {
      Object.defineProperty(window.document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new window.Event("visibilitychange"));
    };
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
    setVisibility("visible");
    expect(Homey.api).toHaveBeenCalledTimes(1);
    expect(Number.parseFloat($("#now").style.left)).toBeCloseTo((4.4 / 23) * 100, 1);
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    setVisibility("visible");
    expect(Homey.api).toHaveBeenCalledTimes(2);
  });
});
