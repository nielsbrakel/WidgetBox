import { handleAquariumApi } from "./mocks/aquariumMocks";
import { handleWeatherApi, WEATHER_WIDGETS } from "./mocks/weatherMocks";
import { SCENARIOS } from "./scenarios";

/**
 * The text at a dotted key of a locale file, with `{token}`s filled in from `tokens` (unknown
 * ones stay as they are); null when the key names no text.
 * @param {Record<string, any> | null} locale
 * @param {string} key
 * @param {Record<string, unknown>} [tokens]
 * @returns {string | null}
 */
export function translate(locale, key, tokens) {
  /** @type {unknown} */
  let value = locale;
  for (const part of key.split(".")) {
    value = value && typeof value === "object" && Object.hasOwn(value, part) ? value[part] : null;
  }
  if (typeof value !== "string") return null;
  if (!tokens) return value;
  return value.replace(/\{(\w+)\}/g, (text, name) =>
    Object.hasOwn(tokens, name) && tokens[name] != null ? String(tokens[name]) : text,
  );
}

/**
 * The Homey widget SDK as the sandbox gives it to a widget page (`window.Homey`): settings,
 * translations, height and the widget API, answered by the mocks of the active debug scenario.
 * The e2e tests read `readyCount`, `missingTranslations` and `lastPopupUrl`
 * (tests/e2e/widget-contract.spec.ts): a widget that never calls ready() spins forever on a
 * Homey, calling it twice is undefined, and a missing translation shows as its key.
 */
class MockHomey {
  /** @param {{ widgetId: string, onHeightChange?: (height: number | string) => void }} options */
  constructor({ widgetId, onHeightChange = () => {} }) {
    this.widgetId = widgetId;
    this.onHeightChange = onHeightChange;
    this.widgetInstanceId = "mock-widget-id-12345";
    /** @type {Record<string, unknown>} */
    this.settings = {};
    /** @type {Record<string, any> | null} */
    this.localeData = null;
    this.activeScenario = "default";
    this.readyCount = 0;
    /** @type {Set<string>} */
    this.missingTranslations = new Set();
    /** @type {string | undefined} */
    this.lastPopupUrl = undefined;
    /** @type {Map<string, Function[]>} */
    this.listeners = new Map();
  }

  on(event, listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  setLocaleData(data) {
    this.localeData = data;
  }

  ready(options) {
    this.readyCount += 1;
    console.log("[MockHomey] Widget ready", options);
    if (options?.height != null) this.onHeightChange(options.height);
  }

  __(key, tokens) {
    const text = translate(this.localeData, key, tokens);
    if (text !== null) return text;
    this.missingTranslations.add(key);
    console.warn(`[MockHomey] Missing translation: ${key}`);
    return key;
  }

  getSettings() {
    return { ...this.settings };
  }

  /** What the sandbox's settings panel calls: one `settings.set` event per changed key. */
  updateSettings(changes) {
    this.settings = { ...this.settings, ...changes };
    for (const [key, value] of Object.entries(changes)) {
      for (const listener of this.listeners.get("settings.set") ?? []) listener(key, value);
    }
  }

  setHeight(height) {
    console.log(`[MockHomey] setHeight: ${height}`);
    this.onHeightChange(height);
  }

  getWidgetInstanceId() {
    return this.widgetInstanceId;
  }

  async popup(url) {
    console.log(`[MockHomey] popup: ${url}`);
    this.lastPopupUrl = url;
  }

  setScenario(scenarioId) {
    this.activeScenario = scenarioId;
  }

  async api(method, endpoint, body) {
    if (endpoint.startsWith("/state")) return this.stateApi(method, endpoint, body);

    const scenario = SCENARIOS[this.widgetId]?.[this.activeScenario] ?? { type: "mock" };
    if (scenario.type === "error") throw new Error("Simulated API Error (Debug Scenario)");

    if (WEATHER_WIDGETS.includes(this.widgetId)) {
      return handleWeatherApi(this.widgetId, { ...scenario, id: this.activeScenario }, endpoint);
    }
    if (this.widgetId === "aquarium") return handleAquariumApi(method, body, this.activeScenario);
    return { mock: true, message: "Mock response" };
  }

  /**
   * The timer and stopwatch state endpoint, kept in localStorage per widget type and instance
   * like the `<prefix>_<instanceId>` settings keys on a real Homey. Mirrors lib/widgetState.js:
   * both reads and writes return the stored state plus Homey's clock.
   */
  stateApi(method, endpoint, body) {
    const instanceId = new URLSearchParams(endpoint.split("?")[1]).get("widgetId");
    const key = `mock_state_${this.widgetId}_${instanceId}`;
    if (method === "PUT") {
      const state = { ...body, updatedAt: Date.now() };
      localStorage.setItem(key, JSON.stringify(state));
      return { ...state, serverNow: Date.now() };
    }
    if (method === "GET") {
      const data = localStorage.getItem(key);
      return data ? { ...JSON.parse(data), serverNow: Date.now() } : null;
    }
    if (method === "DELETE") localStorage.removeItem(key);
    return null;
  }
}

export default MockHomey;
