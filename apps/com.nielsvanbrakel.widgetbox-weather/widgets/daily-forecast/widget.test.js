import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

const ICON = "https://cdn.buienradar.nl/resources/images/icons/weather/96x96/J.png";

function forecast(count) {
  return {
    place: "Utrecht",
    days: Array.from({ length: count }, (_, i) => ({
      date: `2026-10-${String(2 + i).padStart(2, "0")}`,
      min: 8 + i,
      max: 15 + i,
      rainChance: i * 10,
      rainMm: 0,
      iconUrl: i === 1 ? "javascript:alert(1)" : ICON,
    })),
    updatedAt: "2026-10-02T08:00:00.000Z",
  };
}

describe("REQ-WTH-001 REQ-WTH-003 REQ-WTH-004 REQ-WTH-007 daily-forecast widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-02T07:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  async function load(options = {}) {
    const widget = loadWidget(import.meta.dirname, {
      api: vi.fn().mockResolvedValue(forecast(5)),
      ...options,
    });
    await vi.advanceTimersByTimeAsync(0);
    return widget;
  }

  it("requests the configured location and number of days", async () => {
    const { Homey } = await load({ settings: { latitude: "52", longitude: "5", days: "3" } });
    expect(Homey.api).toHaveBeenCalledWith("GET", "/?latitude=52&longitude=5&days=3");
  });

  it("renders a row per day with client-side day names", async () => {
    const { document } = await load();
    const rows = document.querySelectorAll(".day");
    expect(rows).toHaveLength(5);
    expect(rows[0].querySelector(".long").textContent).toBe("Today");
    expect(rows[1].querySelector(".long").textContent).toBe("Tomorrow");
    expect(rows[2].querySelector(".long").textContent).toBe("Sunday");
    expect(rows[2].querySelector(".rain").textContent).toBe("20%");
    expect(rows[0].querySelector(".rain").textContent).toBe("");
    expect(document.querySelector("#status").textContent).toMatch(/^Utrecht · /);
  });

  it("drops days before today in Amsterdam after midnight", async () => {
    vi.setSystemTime(new Date("2026-10-02T22:30:00Z"));
    const { document } = await load();
    const rows = document.querySelectorAll(".day");
    expect(rows).toHaveLength(4);
    expect(rows[0].querySelector(".long").textContent).toBe("Today");
    expect(rows[1].querySelector(".long").textContent).toBe("Tomorrow");
  });

  it("only loads icons from the Buienradar CDN", async () => {
    const { document } = await load();
    const icons = document.querySelectorAll(".icon");
    expect(icons[0].getAttribute("src")).toBe(ICON);
    expect(icons[1].hasAttribute("src")).toBe(false);
  });

  it("shows skeleton rows before the data arrives and calls ready once", async () => {
    const { document, Homey } = loadWidget(import.meta.dirname, {
      api: () => new Promise(() => {}),
    });
    expect(document.querySelectorAll(".day")).toHaveLength(5);
    expect(document.querySelector("#days").classList.contains("skeleton")).toBe(true);
    expect(Homey.ready).toHaveBeenCalledTimes(1);
  });

  it("shows an error state", async () => {
    const { $ } = await load({ api: vi.fn().mockRejectedValue(new Error("UPSTREAM")) });
    expect($("#days").hidden).toBe(true);
    expect($("#message").textContent).toContain("Could not load weather data");
  });

  it("explains a missing or invalid location", async () => {
    const missing = await load({ api: vi.fn().mockRejectedValue(new Error("LOCATION_REQUIRED")) });
    expect(missing.$("#message").textContent).toBe("Set a location in the widget settings");
    const invalid = await load({ api: vi.fn().mockRejectedValue(new Error("INVALID_LOCATION")) });
    expect(invalid.$("#message").textContent).toContain("not valid");
  });

  it("falls back to 5 days for an unknown day count", async () => {
    const { Homey, $$ } = await load({
      api: vi.fn().mockResolvedValue(forecast(7)),
      settings: { days: "4" },
    });
    expect(Homey.api).toHaveBeenCalledWith("GET", "/?latitude=&longitude=&days=5");
    expect($$(".day")).toHaveLength(5);
  });

  it("shows 7 days when asked", async () => {
    const { $$ } = await load({
      api: vi.fn().mockResolvedValue(forecast(7)),
      settings: { days: 7 },
    });
    expect($$(".day")).toHaveLength(7);
  });

  it("draws each day's temperature range on the scale of the whole week", async () => {
    const { $$ } = await load();
    // Minimum 8 to maximum 19 over five days: an 11 degree scale.
    const fills = $$(".range span");
    expect(fills).toHaveLength(5);
    expect(Number.parseFloat(fills[0].style.left)).toBeCloseTo(0, 3);
    expect(Number.parseFloat(fills[0].style.right)).toBeCloseTo((4 / 11) * 100, 3);
    expect(Number.parseFloat(fills[4].style.left)).toBeCloseTo((4 / 11) * 100, 3);
    expect(Number.parseFloat(fills[4].style.right)).toBeCloseTo(0, 3);
    expect($$(".min").map((min) => min.textContent)).toEqual(["8°", "9°", "10°", "11°", "12°"]);
    expect($$(".temps > span:last-child")[0].textContent).toBe("15°");
  });

  it("shows a dash and no range for a day without temperatures", async () => {
    const data = forecast(2);
    data.days[1].min = null;
    data.days[1].max = null;
    const { $$ } = await load({ api: vi.fn().mockResolvedValue(data) });
    expect($$(".min")[1].textContent).toBe("—");
    expect($$(".range")[1].children).toHaveLength(0);
    // A one-day range still gets a 1 degree scale instead of dividing by zero.
    expect($$(".range span")[0].style.left).toBe("0%");
  });

  it("explains the rain chance in a tooltip", async () => {
    const { $$ } = await load();
    expect($$(".rain")[1].title).toBe("Chance of rain");
    expect($$(".rain")[0].title).toBe("");
  });

  it("names the days in Dutch, with short names without a dot", async () => {
    const { $$ } = await load({ language: "nl" });
    expect($$(".long").map((day) => day.textContent)).toEqual([
      "Vandaag",
      "Morgen",
      "Zondag",
      "Maandag",
      "Dinsdag",
    ]);
    expect($$(".short").map((day) => day.textContent)).toEqual(["Vandaag", "Za", "Zo", "Ma", "Di"]);
  });

  it("hides an icon that fails to load", async () => {
    const { $$, window } = await load();
    const icon = $$(".icon")[0];
    icon.dispatchEvent(new window.Event("error"));
    expect(icon.style.visibility).toBe("hidden");
  });

  it("keeps the last forecast and marks it offline when a refresh fails", async () => {
    const api = vi.fn().mockResolvedValueOnce(forecast(5)).mockRejectedValue(new Error("UPSTREAM"));
    const { $, $$ } = await load({ api });
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(api).toHaveBeenCalledTimes(2);
    expect($$(".day")).toHaveLength(5);
    expect($("#status").textContent).toMatch(/^Offline · updated/);
  });

  it("shows skeleton rows and refetches after a setting change", async () => {
    const { Homey, $, $$, setSetting } = await load();
    setSetting("days", "3");
    await vi.advanceTimersByTimeAsync(599);
    expect(Homey.api).toHaveBeenCalledTimes(1);
    Homey.api.mockReturnValue(new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(1);
    expect(Homey.api).toHaveBeenLastCalledWith("GET", "/?latitude=&longitude=&days=3");
    expect($$(".day")).toHaveLength(3);
    expect($("#days").classList.contains("skeleton")).toBe(true);
  });

  it("waits for a burst of setting changes to settle before refetching", async () => {
    const { Homey, setSetting } = await load();
    setSetting("days", "3");
    await vi.advanceTimersByTimeAsync(400);
    setSetting("days", "7");
    await vi.advanceTimersByTimeAsync(400);
    expect(Homey.api).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(Homey.api).toHaveBeenCalledTimes(2);
    expect(Homey.api).toHaveBeenLastCalledWith("GET", "/?latitude=&longitude=&days=7");
  });

  it("shows the error for a new location instead of the old forecast", async () => {
    const api = vi.fn().mockResolvedValueOnce(forecast(5)).mockRejectedValue(new Error("UPSTREAM"));
    const { $, setSetting } = await load({ api });
    setSetting("latitude", "60");
    await vi.advanceTimersByTimeAsync(600);
    expect($("#days").hidden).toBe(true);
    expect($("#message").hidden).toBe(false);
  });

  it("replaces an error with the forecast once a refetch works", async () => {
    const api = vi.fn().mockRejectedValueOnce(new Error("UPSTREAM")).mockResolvedValue(forecast(5));
    const { $, $$, setSetting } = await load({ api });
    expect($("#message").hidden).toBe(false);
    setSetting("days", "5");
    await vi.advanceTimersByTimeAsync(600);
    expect($$(".day")).toHaveLength(5);
    expect($("#days").hidden).toBe(false);
    expect($("#message").hidden).toBe(true);
  });

  it("opens the Buienradar credit in a popup", async () => {
    const { $, Homey } = await load();
    $("#credit").click();
    expect(Homey.popup).toHaveBeenCalledWith("https://www.buienradar.nl");
  });

  it("re-renders on show so the days move on after midnight, and refetches when due", async () => {
    vi.setSystemTime(new Date("2026-10-02T21:50:00Z"));
    const { document, window, Homey, $$ } = await load();
    expect($$(".day")).toHaveLength(5);
    const setVisibility = (state) => {
      Object.defineProperty(window.document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      document.dispatchEvent(new window.Event("visibilitychange"));
    };
    setVisibility("hidden");
    vi.setSystemTime(new Date("2026-10-02T22:10:00Z"));
    setVisibility("visible");
    expect(Homey.api).toHaveBeenCalledTimes(1);
    expect($$(".day")).toHaveLength(4);
    setVisibility("hidden");
    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    setVisibility("visible");
    expect(Homey.api).toHaveBeenCalledTimes(2);
  });
});
