/**
 * WidgetKit: small helpers every WidgetBox widget page needs (docs/decisions.md D-014).
 *
 * This file is the source. `pnpm kit:sync` copies it into `widgets/<id>/public/vendor/` of every
 * widget that loads `vendor/widget-kit.js`, so each Homey app stays self-contained. In a widget
 * page it defines the global `WidgetKit`; in Node (tests) it is a CommonJS module.
 */
((root, factory) => {
  const kit = factory();
  if (typeof module === "object" && module.exports) module.exports = kit;
  else root.WidgetKit = kit;
})(globalThis, () => {
  /** Whether the page is hidden (the dashboard is closed or the screen is off). */
  const isHidden = () => document.visibilityState === "hidden";

  /**
   * Reports the widget's height to Homey: the first call is `Homey.ready({ height })`, later calls
   * use `Homey.setHeight()` and only when the height changed (so a ResizeObserver can call it
   * freely without feedback loops).
   */
  const createHeightReporter = (
    Homey,
    measure = () => document.body.getBoundingClientRect().height,
  ) => {
    /** @type {number | null} */
    let reported = null;
    return () => {
      const height = Math.ceil(measure());
      if (height === reported) return;
      if (reported === null) Homey.ready({ height });
      else Homey.setHeight(height);
      reported = height;
    };
  };

  /**
   * Runs `tick` now and then just after every `getInterval()` boundary of the wall clock (every
   * second, every minute), so a clock changes when the time does. Stops while the page is hidden
   * and ticks again as soon as it is shown. `getInterval` is read on every tick.
   */
  const createTicker = (tick, getInterval, { slackMs = 20 } = {}) => {
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timer = null;
    const stop = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const run = () => {
      tick();
      const interval = getInterval();
      timer = setTimeout(run, interval - (Date.now() % interval) + slackMs);
    };
    const start = () => {
      stop();
      run();
    };
    document.addEventListener("visibilitychange", () => {
      if (isHidden()) stop();
      else start();
    });
    return { start, stop };
  };

  /**
   * Returns `t(key, fallback, tokens)` that reads `<namespace>.<key>` from the app's locales and
   * fills `{token}` placeholders. A missing translation gives `fallback`.
   */
  const createTranslator = (Homey, namespace = "") => {
    const prefix = namespace ? `${namespace}.` : "";
    return (key, fallback = "", tokens) => {
      const fullKey = `${prefix}${key}`;
      const value = Homey.__(fullKey);
      const text = !value || value === fullKey || value === key ? fallback : value;
      if (!tokens) return text;
      return text.replace(/\{(\w+)\}/g, (match, name) =>
        name in tokens ? String(tokens[name]) : match,
      );
    };
  };

  /**
   * What a clock on the wall shows at `date`, in the device's time zone: hours as on a 24-hour
   * clock, or 1-12 when `hour12`, plus am/pm. `minuteKey` counts minutes since the epoch, so it
   * changes every minute, also when a page wakes from sleep in the same minute of another hour.
   * @param {Date} date
   */
  const readClock = (date, hour12 = false) => {
    const hours = date.getHours();
    return {
      hours: hour12 ? hours % 12 || 12 : hours,
      minutes: date.getMinutes(),
      seconds: date.getSeconds(),
      /** @type {"am" | "pm"} */
      period: hours < 12 ? "am" : "pm",
      minuteKey: Math.floor(date.getTime() / 60000),
    };
  };

  /** A number with at least two digits, as clocks show hours, minutes and seconds: 7 → "07". */
  const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");

  /** The width available for content: clientWidth minus horizontal padding. */
  const contentWidth = (element) => {
    const style = getComputedStyle(element);
    return element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  };

  /**
   * Keeps a widget's items in step with the copy stored on Homey (the stopwatch and timer state
   * routes). Local edits are saved after `delayMs` of quiet, so a burst of taps is one write.
   * While a save is pending or in flight, states from Homey are ignored so a stale broadcast
   * never undoes a tap; a state equal to the last one synced (an echo of our own save) is ignored
   * too. `now()` is Homey's clock, from the `serverNow` every response carries.
   *
   * - `request(method, body)` calls the widget API and resolves to its state.
   * - `canonical(items)` gives the stored form, used for saving and for spotting echoes.
   * - `getItems()` / `setItems(items)` read and replace the widget's items.
   */
  const createStateSync = ({
    request,
    canonical,
    getItems,
    setItems,
    delayMs = 300,
    onError = console.error,
  }) => {
    let clockOffsetMs = 0;
    /** @type {ReturnType<typeof setTimeout> | null} */
    let saveTimer = null;
    let writesInFlight = 0;
    let lastSyncedJson = "";

    const now = () => Date.now() + clockOffsetMs;
    const isSaving = () => saveTimer !== null || writesInFlight > 0;
    const syncClock = (state) => {
      if (typeof state?.serverNow === "number") clockOffsetMs = state.serverNow - Date.now();
    };

    /** Takes a state from Homey. Returns true when the items changed and the view must update. */
    const receive = (state) => {
      if (isSaving()) return false;
      syncClock(state);
      if (!Array.isArray(state?.items)) return false;
      const json = JSON.stringify(canonical(state.items));
      if (json === lastSyncedJson) return false;
      lastSyncedJson = json;
      setItems(state.items);
      return true;
    };

    const load = async () => {
      try {
        return receive(await request("GET"));
      } catch (err) {
        onError(err);
        return false;
      }
    };

    const flush = async () => {
      if (saveTimer === null) return;
      clearTimeout(saveTimer);
      saveTimer = null;
      const items = canonical(getItems());
      lastSyncedJson = JSON.stringify(items);
      writesInFlight += 1;
      try {
        syncClock(await request("PUT", { items }));
      } catch (err) {
        onError(err);
      } finally {
        writesInFlight -= 1;
      }
    };

    const saveSoon = () => {
      if (saveTimer !== null) clearTimeout(saveTimer);
      saveTimer = setTimeout(flush, delayMs);
    };

    return { flush, isSaving, load, now, receive, saveSoon };
  };

  /**
   * Loads a widget's data now (`refresh()`) and again `intervalMs()` after every load, while the
   * page is visible. `load()` resolves to the data; `onData(data)` shows it, and `onError(error)`
   * runs when the load, or showing its data, failed. A hidden page waits; shown again, it loads at
   * once when the interval has passed, and otherwise calls `onShow()` and waits for the rest.
   * `schedule()` reads `intervalMs()` again, for a setting that changed it. A load that answers
   * after a newer one started (a setting changed while it was slow) is dropped, so older data
   * never replaces newer.
   */
  const createPoller = ({ load, onData, onError, intervalMs, onShow = () => {} }) => {
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timer = null;
    let lastLoad = 0;
    let loads = 0;
    const stop = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    };
    const schedule = () => {
      stop();
      if (isHidden()) return;
      timer = setTimeout(refresh, Math.max(lastLoad + intervalMs() - Date.now(), 0));
    };
    const refresh = async () => {
      stop();
      lastLoad = Date.now();
      const current = ++loads;
      try {
        const data = await load();
        if (current !== loads) return;
        onData(data);
      } catch (error) {
        if (current !== loads) return;
        onError(error);
      }
      schedule();
    };
    document.addEventListener("visibilitychange", () => {
      if (isHidden()) {
        stop();
      } else if (Date.now() - lastLoad >= intervalMs()) {
        refresh();
      } else {
        schedule();
        onShow();
      }
    });
    return { refresh, schedule };
  };

  /**
   * The translation key in `keys` (error code → key) for the first code the error's message
   * contains, or null. Widget APIs reject with a short code (`LOCATION_REQUIRED`) as the message.
   * @param {unknown} error
   * @param {Record<string, string>} keys
   * @returns {string | null}
   */
  const errorKey = (error, keys) => {
    const message = String(/** @type {{ message?: unknown }} */ (error)?.message ?? "");
    const code = Object.keys(keys).find((candidate) => message.includes(candidate));
    return code === undefined ? null : keys[code];
  };

  return {
    contentWidth,
    createHeightReporter,
    createPoller,
    createStateSync,
    createTicker,
    createTranslator,
    errorKey,
    pad,
    readClock,
  };
});
