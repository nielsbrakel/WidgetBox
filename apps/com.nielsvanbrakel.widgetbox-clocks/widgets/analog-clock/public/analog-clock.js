/**
 * Analog clock logic: the settings, the dial for each style and the hand angles. No DOM, no
 * clock: callers pass a reading from WidgetKit.readClock(). The dial is a
 * 100 x 100 SVG with its centre at 50,50; angles run clockwise from 12 o'clock.
 * Loaded by index.html as a plain script (global `AnalogClock`) and by the unit tests with
 * require().
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.AnalogClock = api;
})(globalThis, () => {
  const SMALL_SIZES = ["xsmall", "small"];

  /**
   * @typedef {{ x1: string, y1: string, x2: string, y2: string, className: string }} Marker
   * @typedef {{ x: string, y: string, text: string }} HourNumber
   * @typedef {ReturnType<typeof readConfig>} Config
   */

  /**
   * Normalises the widget settings; anything missing falls back to the default. The date sits
   * at 3 o'clock, which is too small to read on the two smallest sizes; only the swiss style has
   * the red tip on its second hand.
   */
  const readConfig = (settings) => {
    const style = settings.style || "modern";
    const size = settings.size || "medium";
    const showSeconds = Boolean(settings.showSeconds);
    return {
      style,
      showSeconds,
      showDate: Boolean(settings.showDate) && !SMALL_SIZES.includes(size),
      showSecondTip: style === "swiss",
      size,
      color: settings.color || "red",
      align: settings.horizontalAlignment || "center",
      tickMs: showSeconds ? 1000 : 60000,
    };
  };

  /** A point at `radius` from the centre, as SVG attribute values. */
  const polar = (/** @type {number} */ angle, /** @type {number} */ radius) => {
    const radians = (angle * Math.PI) / 180;
    return {
      x: (50 + radius * Math.sin(radians)).toFixed(2),
      y: (50 - radius * Math.cos(radians)).toFixed(2),
    };
  };

  /** @returns {Marker} */
  const marker = (angle, outer, inner, className) => {
    const from = polar(angle, outer);
    const to = polar(angle, inner);
    return { x1: from.x, y1: from.y, x2: to.x, y2: to.y, className };
  };

  /** @returns {HourNumber} */
  const hourNumber = (/** @type {number} */ hour) => ({
    ...polar(hour * 30, 37),
    text: String(hour),
  });

  /**
   * The marks of the dial for a style (minimal, modern, classic, swiss, or the default ticks),
   * clockwise from 12. Minute 15 (3 o'clock) is left free when the date is shown there.
   * @returns {(Marker | HourNumber)[]}
   */
  const dialMarks = (/** @type {string} */ style, /** @type {boolean} */ showDate) => {
    const marks = [];
    for (let minute = 0; minute < 60; minute += 1) {
      if (showDate && minute === 15) continue;
      const angle = minute * 6;
      const isHour = minute % 5 === 0;

      if (style === "minimal") {
        if (minute % 15 === 0) marks.push(marker(angle, 45, 39, "marker major"));
      } else if (style === "modern") {
        if (isHour) marks.push(marker(angle, 45, 37, "marker major"));
      } else if (style === "classic") {
        marks.push(isHour ? hourNumber(minute / 5 || 12) : marker(angle, 46, 44, "marker minor"));
      } else if (style === "swiss") {
        marks.push(
          isHour ? marker(angle, 46, 35, "marker major") : marker(angle, 46, 42, "marker minor"),
        );
      } else {
        marks.push(
          isHour ? marker(angle, 46, 40, "marker major") : marker(angle, 46, 44, "marker minor"),
        );
      }
    }
    return marks;
  };

  /** Hand angles in degrees; the hour hand moves on with the minutes. */
  const handAngles = (
    /** @type {{ hours: number, minutes: number, seconds: number }} */ reading,
  ) => ({
    hour: (reading.hours % 12) * 30 + reading.minutes * 0.5,
    minute: reading.minutes * 6,
    second: reading.seconds * 6,
  });

  /** Classes for #app. */
  const appClasses = (/** @type {Config} */ config) =>
    [
      `style-${config.style}`,
      `size-${config.size}`,
      `color-${config.color}`,
      `align-${config.align}`,
      config.showSeconds ? "has-seconds" : "",
    ].join(" ");

  return { appClasses, dialMarks, handAngles, readConfig };
});
