/**
 * Countdown logic: the settings, how long until (or since) the chosen date, and its texts. No DOM,
 * no clock: callers pass the current Date.
 * Loaded by index.html as a plain script after vendor/widget-kit.js (global `Countdown`) and by
 * the unit tests with require().
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/widget-kit.js"));
  } else root.Countdown = factory(root.WidgetKit);
})(globalThis, (/** @type {typeof import("./vendor/widget-kit.js")} */ { pad }) => {
  const DAY_MS = 86400000;
  const MINUTE_MS = 60000;

  /** Allowed values per setting; the first is the default. */
  const CHOICES = {
    display: ["days", "detailed"],
    size: ["medium", "xsmall", "small", "large", "xlarge"],
    color: ["default", "blue", "green", "orange", "red", "purple"],
    align: ["center", "left", "right"],
  };

  /** The value when it is one of the choices, else the first choice. */
  const choose = (/** @type {string[]} */ choices, /** @type {unknown} */ value) =>
    choices.find((choice) => choice === value) ?? choices[0];

  /**
   * A date written as YYYY-MM-DD that exists in the calendar, or null.
   * @param {unknown} text
   */
  const parseDate = (text) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof text === "string" ? text.trim() : "");
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    const check = new Date(Date.UTC(year, month - 1, day));
    const exists =
      check.getUTCFullYear() === year &&
      check.getUTCMonth() === month - 1 &&
      check.getUTCDate() === day;
    return exists ? { year, month, day } : null;
  };

  /**
   * A time written as HH:MM on a 24-hour clock, else midnight.
   * @param {unknown} text
   */
  const parseTime = (text) => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(typeof text === "string" ? text.trim() : "");
    return match
      ? { hours: Number(match[1]), minutes: Number(match[2]) }
      : { hours: 0, minutes: 0 };
  };

  /** @typedef {ReturnType<typeof readConfig>} Config */

  /** Normalises the widget settings; anything missing or unknown falls back to the default. */
  const readConfig = (settings) => {
    const date = parseDate(settings.date);
    return {
      title: typeof settings.title === "string" ? settings.title.trim() : "",
      target: date ? { ...date, ...parseTime(settings.time) } : null,
      display: choose(CHOICES.display, settings.display),
      countUp: settings.countUp === true,
      size: choose(CHOICES.size, settings.size),
      color: choose(CHOICES.color, settings.color),
      align: choose(CHOICES.align, settings.horizontalAlignment),
      tickMs: MINUTE_MS,
    };
  };

  /** Whole calendar days from `now`'s date to the target's date; daylight saving does not count. */
  const calendarDays = (
    /** @type {Date} */ now,
    /** @type {{ year: number, month: number, day: number }} */ target,
  ) =>
    Math.round(
      (Date.UTC(target.year, target.month - 1, target.day) -
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
        DAY_MS,
    );

  /** Splits whole minutes into days, hours and minutes. */
  const split = (/** @type {number} */ totalMinutes) => ({
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
  });

  /**
   * Where `now` stands against the target: `unset` without a date; `until` and `since` with the
   * days (and, when detailed, hours and minutes) to or from it; `today` on the day when counting
   * days; `done` once it has passed and the widget does not count up.
   * @param {Date} now
   * @param {Config} config
   */
  const status = (now, { target, display, countUp }) => {
    if (!target) return { kind: "unset" };
    if (display === "days") {
      const days = calendarDays(now, target);
      if (days > 0) return { kind: "until", days };
      if (days === 0) return { kind: "today" };
      return countUp ? { kind: "since", days: -days } : { kind: "done" };
    }
    const moment = new Date(
      target.year,
      target.month - 1,
      target.day,
      target.hours,
      target.minutes,
    ).getTime();
    const left = moment - now.getTime();
    if (left > 0) return { kind: "until", ...split(Math.ceil(left / MINUTE_MS)) };
    return countUp ? { kind: "since", ...split(Math.floor(-left / MINUTE_MS)) } : { kind: "done" };
  };

  /**
   * The big value and the caption under it, translated with `t(key, fallback)`.
   * @param {{ kind: string, days?: number, hours?: number, minutes?: number }} current
   * @param {(key: string, fallback: string) => string} t
   */
  const texts = (current, t) => {
    if (current.kind === "unset") {
      return { value: "", caption: t("setDate", "Choose a date in the widget settings") };
    }
    if (current.kind === "today") return { value: t("today", "Today"), caption: "" };
    if (current.kind === "done") return { value: t("done", "It's here"), caption: "" };
    const until = current.kind === "until";
    const days = current.days ?? 0;
    if (current.hours === undefined) {
      const caption = until
        ? days === 1
          ? t("dayToGo", "day to go")
          : t("daysToGo", "days to go")
        : days === 1
          ? t("dayAgo", "day ago")
          : t("daysAgo", "days ago");
      return { value: String(days), caption };
    }
    const parts = [
      days > 0 ? `${days}${t("daysShort", "d")}` : "",
      `${current.hours}${t("hoursShort", "h")}`,
      `${pad(current.minutes ?? 0)}${t("minutesShort", "m")}`,
    ].filter(Boolean);
    return { value: parts.join(" "), caption: until ? t("toGo", "to go") : t("ago", "ago") };
  };

  /** What a screen reader reads: the title, then the value and caption. */
  const spokenText = (
    /** @type {string} */ title,
    /** @type {{ value: string, caption: string }} */ { value, caption },
  ) => {
    const text = [value, caption].filter(Boolean).join(" ");
    return title ? `${title}: ${text}` : text;
  };

  /** Classes for #app. */
  const appClasses = (/** @type {Config} */ config) => [
    `size-${config.size}`,
    `color-${config.color}`,
    `align-${config.align}`,
  ];

  return { appClasses, readConfig, spokenText, status, texts };
});
