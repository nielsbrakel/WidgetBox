/**
 * Flip clock logic: what the cards show and how the settings style the clock. No DOM, no clock:
 * callers pass a reading from WidgetKit.readClock().
 * Loaded by index.html as a plain script (global `FlipClock`) and by the unit tests with require().
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FlipClock = api;
})(globalThis, () => {
  /** @typedef {{ am: string, pm: string }} PeriodLabels */

  const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");

  /**
   * The text of each card: two digits for hours, minutes and seconds, and the am/pm label on a
   * 12-hour clock (null on a 24-hour clock).
   * @param {{ hours: number, minutes: number, seconds: number, period: "am" | "pm" }} reading
   * @param {boolean} hour12
   * @param {PeriodLabels} labels
   */
  const cards = (reading, hour12, labels) => ({
    hours: pad(reading.hours),
    minutes: pad(reading.minutes),
    seconds: pad(reading.seconds),
    period: hour12 ? labels[reading.period] : null,
  });

  /** The longer period label: an invisible copy keeps the card's width when it flips. */
  const periodSizer = (/** @type {PeriodLabels} */ labels) =>
    labels.am.length >= labels.pm.length ? labels.am : labels.pm;

  /** Classes for #app from the settings, with their defaults. */
  const appClasses = (settings) =>
    [
      `size-${settings.size || "medium"}`,
      `color-${settings.color || "default"}`,
      `align-${settings.horizontalAlignment || "center"}`,
      settings.showColons === false ? "hide-colons" : "",
    ].join(" ");

  /** Scale that shrinks the clock to the available width; never grows it. */
  const fitScale = (/** @type {number} */ natural, /** @type {number} */ available) =>
    natural > available ? available / natural : 1;

  return { appClasses, cards, fitScale, periodSizer };
});
