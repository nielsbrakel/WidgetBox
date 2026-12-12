/**
 * Timer logic: settings, the countdown state machine and what the widget shows for it.
 * No DOM, no clock: callers pass `now` (Homey's clock, ms) and new ids.
 * Loaded by index.html as a plain script after vendor/widget-kit.js (global `Timer`) and by the
 * unit tests with require().
 *
 * A timer is `{ id, status, durationMs, remainingMs, startedAt, isNew }`: `status` is idle,
 * running or paused, `remainingMs` is what was left at the last start or pause and `startedAt`
 * is set while running. Finished is derived: a running timer whose remaining time has passed.
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.Timer = factory(root.WidgetKit);
})(
  globalThis,
  (/** @type {typeof import("./vendor/widget-kit.js")} */ { clampInt, pad, readItemCounts }) => {
    const UNITS = [
      { field: "hours", ms: 3600000, max: 23 },
      { field: "minutes", ms: 60000, max: 59 },
      { field: "seconds", ms: 1000, max: 59 },
    ];
    const ALERT_WINDOW_MS = 5000;
    const TICK_SLACK_MS = 5;

    /**
     * @typedef {{ id: string, status: "idle" | "running" | "paused", durationMs: number,
     *   remainingMs: number, startedAt: number | null, isNew?: boolean }} TimerState
     * @typedef {ReturnType<typeof readConfig>} Config
     * @typedef {{ now: number, config: Config, createId: () => string }} Context
     */

    // --- Settings ---

    /** Normalises the widget settings; anything missing or invalid falls back to the default. */
    const readConfig = (settings) => ({
      defaultDurationMs:
        clampInt(settings.defaultHours, 0, 23, 0) * 3600000 +
        clampInt(settings.defaultMinutes, 0, 59, 5) * 60000 +
        clampInt(settings.defaultSeconds, 0, 59, 0) * 1000,
      playSound: settings.playSound !== false,
      ...readItemCounts(settings.initialTimers, settings.maxTimers),
    });

    /** @returns {TimerState} */
    const createTimer = (/** @type {string} */ id, /** @type {Config} */ config) => ({
      id,
      status: "idle",
      durationMs: config.defaultDurationMs,
      remainingMs: config.defaultDurationMs,
      startedAt: null,
      isNew: true,
    });

    // --- Time ---

    /** Remaining ms at `now`; negative once a running timer has passed zero (overtime). */
    const remainingAt = (/** @type {TimerState} */ timer, /** @type {number} */ now) =>
      timer.status === "running"
        ? timer.remainingMs - Math.max(0, now - /** @type {number} */ (timer.startedAt))
        : timer.remainingMs;

    const isFinished = (/** @type {TimerState} */ timer, /** @type {number} */ now) =>
      timer.status === "running" && remainingAt(timer, now) <= 0;

    const formatSeconds = (/** @type {number} */ totalSeconds) => {
      const h = Math.floor(totalSeconds / 3600);
      const m = Math.floor((totalSeconds % 3600) / 60);
      const s = totalSeconds % 60;
      return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    };

    /** Countdown text: rounds up while counting down, counts the overtime once finished. */
    const countdownText = (/** @type {TimerState} */ timer, /** @type {number} */ now) => {
      const remaining = remainingAt(timer, now);
      return remaining > 0
        ? formatSeconds(Math.ceil(remaining / 1000))
        : `−${formatSeconds(Math.floor(-remaining / 1000))}`;
    };

    /**
     * The part of the duration that is left, as the progress bar's scale from 1 down to 0. Only
     * a timer that has not finished has a bar; the clamp keeps a stored timer with a negative
     * time left (a corrupt save) at 0 instead of a mirrored bar.
     */
    const progressScale = (/** @type {TimerState} */ timer, /** @type {number} */ now) =>
      Math.max(0, timer.durationMs > 0 ? remainingAt(timer, now) / timer.durationMs : 0).toFixed(4);

    // --- Duration stepper ---

    /** A timer without a duration cannot start; only an idle one can have none. */
    const startDisabled = (/** @type {TimerState} */ timer) => timer.durationMs === 0;

    /**
     * What the duration stepper shows: two digits for each unit, and whether start is disabled.
     * @param {TimerState} timer
     */
    const stepper = (timer) => ({
      units: UNITS.map((unit) => ({
        field: unit.field,
        value: pad(Math.floor(timer.durationMs / unit.ms) % (unit.max + 1)),
      })),
      startDisabled: startDisabled(timer),
    });

    /**
     * Steps one unit of an idle timer's duration up or down, wrapping within the unit
     * (59 seconds + 1 is 0 seconds). Returns the changed timer, or null when it is not idle.
     * @returns {TimerState | null}
     */
    const step = (/** @type {TimerState} */ timer, field, /** @type {number} */ delta) => {
      const unit = UNITS.find((candidate) => candidate.field === field);
      if (timer.status !== "idle" || !unit) return null;
      const current = Math.floor(timer.durationMs / unit.ms) % (unit.max + 1);
      const next = (current + delta + unit.max + 1) % (unit.max + 1);
      const durationMs = timer.durationMs + (next - current) * unit.ms;
      return { ...timer, durationMs, remainingMs: durationMs };
    };

    // --- The list of timers ---

    /**
     * Makes the number of timers match the settings; returns the same list when nothing changed.
     * With adding disabled the count is fixed to the configured number; idle timers are removed
     * from the end first so no running countdown is lost.
     * @param {TimerState[]} timers
     * @param {Config} config
     * @param {() => TimerState} newTimer
     */
    const reconcileCount = (timers, config, newTimer) => {
      const target = config.allowAdding
        ? Math.max(1, Math.min(timers.length || config.initialCount, config.maxCount))
        : config.initialCount;
      const next = [...timers];
      while (next.length < target) next.push(newTimer());
      if (!config.allowAdding) {
        while (next.length > target && /** @type {TimerState} */ (next.at(-1)).status === "idle") {
          next.pop();
        }
      }
      return next.length === timers.length ? timers : next;
    };

    /**
     * Idle timers that still show the old default follow a changed default duration.
     * Returns the same list when no timer changed.
     * @param {TimerState[]} timers
     */
    const applyNewDefault = (timers, previousDefaultMs, defaultMs) => {
      const follows = (/** @type {TimerState} */ timer) =>
        timer.status === "idle" && timer.durationMs === previousDefaultMs;
      if (!timers.some(follows)) return timers;
      return timers.map((timer) =>
        follows(timer) ? { ...timer, durationMs: defaultMs, remainingMs: defaultMs } : timer,
      );
    };

    /** @type {(timer: TimerState) => TimerState} */
    const toIdle = (timer) => ({
      ...timer,
      status: "idle",
      remainingMs: timer.durationMs,
      startedAt: null,
    });

    /** @type {Record<string, (timer: TimerState, now: number) => TimerState>} */
    const TRANSITIONS = {
      toggle(timer, now) {
        if (timer.status === "running") {
          // Clock offset jitter can make the elapsed time negative; the Homey rejects
          // a remaining time above the duration.
          const left = Math.min(timer.durationMs, Math.max(0, remainingAt(timer, now)));
          return { ...timer, status: "paused", remainingMs: left, startedAt: null };
        }
        if (timer.remainingMs > 0) return { ...timer, status: "running", startedAt: now };
        return timer;
      },
      reset: toIdle,
      done: toIdle,
      restart: (timer, now) => ({
        ...timer,
        status: "running",
        remainingMs: timer.durationMs,
        startedAt: now,
      }),
    };

    /**
     * Applies a button press. `id` names the timer; `add` needs none. Returns the new list (the
     * same list when nothing changed), or null when the action is unknown or its timer is gone.
     * @param {TimerState[]} timers
     * @param {string} action
     * @param {string | undefined} id
     * @param {Context} context
     * @returns {TimerState[] | null}
     */
    const act = (timers, action, id, { now, config, createId }) => {
      if (action === "add") {
        return timers.length < config.maxCount
          ? [...timers, createTimer(createId(), config)]
          : timers;
      }
      const timer = timers.find((candidate) => candidate.id === id);
      if (!timer) return null;
      if (action === "remove") return timers.filter((other) => other !== timer);
      const transition = TRANSITIONS[action];
      if (!transition) return null;
      const next = transition(timer, now);
      return next === timer ? timers : timers.map((other) => (other === timer ? next : other));
    };

    const canAdd = (/** @type {TimerState[]} */ timers, /** @type {Config} */ config) =>
      config.allowAdding && timers.length < config.maxCount;

    const canRemove = (/** @type {TimerState[]} */ timers, /** @type {Config} */ config) =>
      config.allowAdding && timers.length > 1;

    /**
     * The buttons next to a timer, in order: `label` is a translation key, `icon` a symbol id.
     * @param {TimerState} timer
     * @param {number} now
     * @param {boolean} removable
     */
    const buttons = (timer, now, removable) => {
      const button = (action, icon, label, variant = "", disabled = false) => ({
        action,
        icon,
        label,
        variant,
        disabled,
      });
      const remove = removable ? [button("remove", "close", "remove", "btn-ghost")] : [];
      if (isFinished(timer, now)) {
        return [
          button("restart", "reset", "restart"),
          button("done", "done", "done", "btn-primary"),
          ...remove,
        ];
      }
      const running = timer.status === "running";
      return [
        ...(timer.status === "idle" ? [] : [button("reset", "reset", "reset")]),
        button(
          "toggle",
          running ? "pause" : "play",
          running ? "pause" : "start",
          "btn-primary",
          startDisabled(timer),
        ),
        ...remove,
      ];
    };

    /**
     * Ms until the countdown text of a running timer changes, plus a little slack; null when no
     * timer runs. Ticking on the second the text changes keeps every display in step.
     * @param {TimerState[]} timers
     */
    const nextTickDelay = (timers, /** @type {number} */ now) => {
      const untilNextSecond = timers
        .filter((timer) => timer.status === "running")
        .map((timer) => {
          const msIntoSecond = ((remainingAt(timer, now) % 1000) + 1000) % 1000;
          return msIntoSecond === 0 ? 1000 : msIntoSecond;
        });
      return untilNextSecond.length > 0 ? Math.min(...untilNextSecond) + TICK_SLACK_MS : null;
    };

    /**
     * What the widget shows for each timer, in order, and whether a timer can be added. Each item
     * has the classes of its element, its name (`key` a translation key, `number` its place),
     * whether time is up, the stepper (idle) or the countdown text (otherwise), the progress
     * bar's scale (null when there is no bar: idle or time up) and its buttons.
     * @param {TimerState[]} timers
     * @param {number} now
     * @param {Config} config
     */
    const view = (timers, now, config) => {
      const removable = canRemove(timers, config);
      const items = timers.map((timer, index) => {
        const finished = isFinished(timer, now);
        const idle = timer.status === "idle";
        return {
          id: timer.id,
          classes: ["item", ...(finished ? ["finished"] : []), ...(timer.isNew ? ["is-new"] : [])],
          name: { key: timers.length > 1 ? "nameNumbered" : "name", number: index + 1 },
          finished,
          stepper: idle ? stepper(timer) : null,
          countdown: idle ? null : countdownText(timer, now),
          progress: idle || finished ? null : progressScale(timer, now),
          buttons: buttons(timer, now, removable),
        };
      });
      return { items, canAdd: canAdd(timers, config) };
    };

    /** True when the timer finished within the last few seconds: alert now, not on a later wake. */
    const justFinished = (/** @type {TimerState} */ timer, /** @type {number} */ now) =>
      isFinished(timer, now) && -remainingAt(timer, now) <= ALERT_WINDOW_MS;

    /** One alert per run of a timer. */
    const alertKey = (/** @type {TimerState} */ timer) => `${timer.id}:${timer.startedAt}`;

    /**
     * Alerts once per finished run, and only when it finished just now. `seen` holds the runs
     * already alerted or seen finished; null is the first look, which counts every finished timer
     * as seen without an alert (they finished while nobody was watching). Returns the new `seen`
     * (the same list when nothing is new) and how many alerts to give.
     * @param {string[] | null} seen
     * @param {TimerState[]} timers
     * @param {number} now
     */
    const alerts = (seen, timers, now) => {
      if (seen === null) {
        return { seen: timers.filter((timer) => isFinished(timer, now)).map(alertKey), alerts: 0 };
      }
      const due = timers
        .filter((timer) => justFinished(timer, now))
        .map(alertKey)
        .filter((key) => !seen.includes(key));
      return { seen: due.length > 0 ? [...seen, ...due] : seen, alerts: due.length };
    };

    /** The items as stored on Homey: same fields, order and rounding, to save and spot echoes. */
    const canonical = (/** @type {TimerState[]} */ items) =>
      items.map(({ id, status, durationMs, remainingMs: remaining, startedAt }) => ({
        id,
        status,
        durationMs,
        remainingMs: Math.round(remaining),
        startedAt,
      }));

    return {
      act,
      alerts,
      applyNewDefault,
      canonical,
      createTimer,
      nextTickDelay,
      readConfig,
      reconcileCount,
      step,
      stepper,
      view,
    };
  },
);
