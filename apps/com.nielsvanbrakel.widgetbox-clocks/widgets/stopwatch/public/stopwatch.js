/**
 * Stopwatch logic: settings, the start/stop/lap state machine and what the widget shows.
 * No DOM, no clock: callers pass `now` (Homey's clock, ms) and new ids.
 * Loaded by index.html as a plain script (global `Stopwatch`) and by the unit tests with
 * require().
 *
 * A stopwatch is `{ id, elapsedMs, startedAt, laps, isNew }`: `elapsedMs` is the time up to the
 * last stop, `startedAt` is set while running and `laps` holds the total time at each lap.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Stopwatch = api;
})(globalThis, () => {
  const MAX_LAPS = 99;
  const VISIBLE_LAPS = 3;
  const HUNDREDTHS_TICK_MS = 50;
  const TICK_SLACK_MS = 5;

  /**
   * @typedef {{ id: string, elapsedMs: number, startedAt: number | null, laps: number[],
   *   isNew?: boolean }} StopwatchState
   * @typedef {ReturnType<typeof readConfig>} Config
   * @typedef {{ now: number, config: Config, createId: () => string }} Context
   */

  const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");
  /** A count from 1 to 10; anything that is not a number, or zero, gives the fallback. */
  const count = (value, fallback) =>
    Math.min(10, Math.max(1, Math.round(Number(value)) || fallback));

  // --- Settings ---

  /** Normalises the widget settings; anything missing or invalid falls back to the default. */
  const readConfig = (settings) => ({
    showMilliseconds: settings.showMilliseconds !== false,
    showLaps: settings.showLaps === true,
    allowAdding: settings.allowAddingStopwatches !== false,
    initialCount: count(settings.initialStopwatches, 1),
    maxCount: count(settings.maxStopwatches, 3),
  });

  /** @returns {StopwatchState} */
  const createStopwatch = (/** @type {string} */ id) => ({
    id,
    elapsedMs: 0,
    startedAt: null,
    laps: [],
    isNew: true,
  });

  // --- Time ---

  const isRunning = (/** @type {StopwatchState} */ sw) => sw.startedAt !== null;

  const isUntouched = (/** @type {StopwatchState} */ sw) =>
    sw.startedAt === null && sw.elapsedMs === 0;

  /** The time shown: what was stopped, plus the time since the start while running. */
  const elapsedMs = (/** @type {StopwatchState} */ sw, /** @type {number} */ now) =>
    sw.elapsedMs + (sw.startedAt === null ? 0 : Math.max(0, now - sw.startedAt));

  /** `main` is [h:]mm:ss, `fraction` the hundredths as ".hh". */
  const formatParts = (/** @type {number} */ ms) => {
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    const main = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    return { main, fraction: `.${pad(Math.floor((ms % 1000) / 10))}` };
  };

  const formatText = (/** @type {number} */ ms, /** @type {boolean} */ showMilliseconds) => {
    const { main, fraction } = formatParts(ms);
    return showMilliseconds ? `${main}${fraction}` : main;
  };

  // --- The list of stopwatches ---

  /**
   * Makes the number of stopwatches match the settings; returns the same list when nothing
   * changed. With adding disabled the count is fixed to the configured number; untouched
   * stopwatches are removed from the end first so nothing that holds a time is lost.
   * @param {StopwatchState[]} list
   * @param {Config} config
   * @param {() => StopwatchState} newStopwatch
   */
  const reconcileCount = (list, config, newStopwatch) => {
    const target = config.allowAdding
      ? Math.max(1, Math.min(list.length || config.initialCount, config.maxCount))
      : config.initialCount;
    const next = [...list];
    while (next.length < target) next.push(newStopwatch());
    if (!config.allowAdding) {
      while (next.length > target && isUntouched(/** @type {StopwatchState} */ (next.at(-1)))) {
        next.pop();
      }
    }
    return next.length === list.length ? list : next;
  };

  /** @type {Record<string, (sw: StopwatchState, now: number) => StopwatchState>} */
  const TRANSITIONS = {
    toggle: (sw, now) =>
      sw.startedAt === null
        ? { ...sw, startedAt: now }
        : { ...sw, elapsedMs: elapsedMs(sw, now), startedAt: null },
    reset: (sw) => ({ ...sw, elapsedMs: 0, startedAt: null, laps: [] }),
    lap: (sw, now) =>
      isRunning(sw) && sw.laps.length < MAX_LAPS
        ? { ...sw, laps: [...sw.laps, elapsedMs(sw, now)] }
        : sw,
  };

  /**
   * Applies a button press. `id` names the stopwatch; `add` needs none. Returns the new list,
   * or null when the action is unknown or its stopwatch is gone.
   * @param {StopwatchState[]} list
   * @param {string} action
   * @param {string | undefined} id
   * @param {Context} context
   * @returns {StopwatchState[] | null}
   */
  const act = (list, action, id, { now, config, createId }) => {
    if (action === "add") {
      return list.length < config.maxCount ? [...list, createStopwatch(createId())] : list;
    }
    const sw = list.find((candidate) => candidate.id === id);
    if (!sw) return null;
    if (action === "remove") return list.filter((other) => other !== sw);
    const transition = TRANSITIONS[action];
    if (!transition) return null;
    return list.map((other) => (other === sw ? transition(sw, now) : other));
  };

  const canAdd = (/** @type {StopwatchState[]} */ list, /** @type {Config} */ config) =>
    config.allowAdding && list.length < config.maxCount;

  const canRemove = (/** @type {StopwatchState[]} */ list, /** @type {Config} */ config) =>
    config.allowAdding && list.length > 1;

  /**
   * The newest laps first, each with its own time (split) and the total; from three laps on,
   * the fastest and slowest of all laps are marked.
   * @param {number[]} laps
   */
  const lapRows = (laps) => {
    const splits = laps.map((total, i) => total - (i > 0 ? laps[i - 1] : 0));
    const markBest = splits.length >= 3;
    const fastest = Math.min(...splits);
    const slowest = Math.max(...splits);
    const rows = [];
    for (let i = splits.length - 1; i >= Math.max(0, splits.length - VISIBLE_LAPS); i--) {
      const mark =
        markBest && splits[i] === fastest
          ? "fastest"
          : markBest && splits[i] === slowest
            ? "slowest"
            : "";
      rows.push({ number: i + 1, split: splits[i], total: laps[i], mark });
    }
    return rows;
  };

  /**
   * The buttons next to a stopwatch, in order: `label` is a translation key, `icon` a symbol id.
   * @param {StopwatchState} sw
   * @param {Config} config
   * @param {boolean} removable
   */
  const buttons = (sw, config, removable) => {
    const button = (action, icon, label, variant = "", disabled = false) => ({
      action,
      icon,
      label,
      variant,
      disabled,
    });
    const running = isRunning(sw);
    return [
      running && config.showLaps
        ? button("lap", "lap", "lap", "", sw.laps.length >= MAX_LAPS)
        : button("reset", "reset", "reset", "", isUntouched(sw)),
      button("toggle", running ? "pause" : "play", running ? "pause" : "start", "btn-primary"),
      ...(removable ? [button("remove", "close", "remove", "btn-ghost")] : []),
    ];
  };

  /**
   * Ms until the shown time changes: 20 Hz with hundredths, else the next whole second of the
   * soonest running stopwatch (plus a little slack). Null when nothing runs.
   * @param {StopwatchState[]} list
   */
  const nextTickDelay = (list, /** @type {number} */ now, /** @type {boolean} */ showMs) => {
    const running = list.filter(isRunning);
    if (running.length === 0) return null;
    if (showMs) return HUNDREDTHS_TICK_MS;
    const untilNextSecond = running.map((sw) => 1000 - (elapsedMs(sw, now) % 1000));
    return Math.min(...untilNextSecond) + TICK_SLACK_MS;
  };

  /** The items as stored on Homey: same fields, order and rounding, to save and spot echoes. */
  const canonical = (/** @type {StopwatchState[]} */ items) =>
    items.map(({ id, elapsedMs: elapsed, startedAt, laps }) => ({
      id,
      elapsedMs: Math.round(elapsed),
      startedAt,
      laps: laps.map(Math.round),
    }));

  return {
    act,
    buttons,
    canAdd,
    canonical,
    canRemove,
    createStopwatch,
    elapsedMs,
    formatParts,
    formatText,
    isRunning,
    isUntouched,
    lapRows,
    nextTickDelay,
    readConfig,
    reconcileCount,
  };
});
