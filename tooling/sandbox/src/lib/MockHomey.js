/**
 * @typedef {{ label: string, type: "mock" | "error" | "real", group?: string,
 *   globals?: Record<string, unknown> }} Scenario
 * @typedef {{ widgetId: string, method: string, endpoint: string, body: any,
 *   scenarioId: string, scenario: Scenario }} ApiCall
 * @typedef {{ scenarios?: Record<string, Record<string, Scenario>>,
 *   api?: (call: ApiCall) => unknown }} SandboxPlugin
 *   What an app's `sandbox/index.js` exports: debug scenarios per widget id, and answers to the
 *   widget API calls (undefined for a placeholder answer).
 */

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
 * translations, height and the widget API, answered by the app's sandbox plugin in the active
 * debug scenario.
 * The e2e tests read `readyCount`, `missingTranslations` and `lastPopupUrl`
 * (tests/e2e/widget-contract.spec.ts): a widget that never calls ready() spins forever on a
 * Homey, calling it twice is undefined, and a missing translation shows as its key.
 */
class MockHomey {
  /**
   * @param {{ widgetId: string, plugin?: SandboxPlugin,
   *   onHeightChange?: (height: number | string) => void }} options
   */
  constructor({ widgetId, plugin = {}, onHeightChange = () => {} }) {
    this.widgetId = widgetId;
    this.plugin = plugin;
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
    const scenarios = this.plugin.scenarios?.[this.widgetId] ?? {};
    /** @type {Scenario} */
    const scenario = Object.hasOwn(scenarios, this.activeScenario)
      ? scenarios[this.activeScenario]
      : { label: "", type: "mock" };
    if (scenario.type === "error") throw new Error("Simulated API Error (Debug Scenario)");
    const call = { widgetId: this.widgetId, method, endpoint, body, scenario };
    const answer = await this.plugin.api?.({ ...call, scenarioId: this.activeScenario });
    return answer === undefined ? { mock: true, message: "Mock response" } : answer;
  }
}

export default MockHomey;
