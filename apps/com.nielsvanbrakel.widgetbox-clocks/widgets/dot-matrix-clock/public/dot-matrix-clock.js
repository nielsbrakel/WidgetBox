/**
 * Dot matrix clock logic: the settings, the time text and which dots of the board light up.
 * No DOM, no clock: callers pass a reading from WidgetKit.readClock().
 * Loaded by index.html as a plain script (global `DotMatrixClock`) and by the unit tests with
 * require().
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DotMatrixClock = api;
})(globalThis, () => {
  /** @typedef {ReturnType<typeof readConfig>} Config */

  /** Seven rows per character, top to bottom; # is a lit dot. Digits are five dots wide. */
  const GLYPHS = {
    0: [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
    1: ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
    2: [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
    3: ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
    4: ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
    5: ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
    6: ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
    7: ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
    8: [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
    9: [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
    ":": [".", ".", "#", ".", "#", ".", "."],
  };
  const ROWS = 7;

  /** Normalises the widget settings; anything missing falls back to the default. */
  const readConfig = (settings) => {
    const showSeconds = Boolean(settings.showSeconds);
    return {
      hour12: settings.clockFormat === "12",
      showSeconds,
      size: settings.size || "medium",
      color: settings.color || "orange",
      align: settings.horizontalAlignment || "center",
      tickMs: showSeconds ? 1000 : 60000,
    };
  };

  const pad = (/** @type {number} */ n) => String(n).padStart(2, "0");

  /** The characters on the board: hours padded on a 24-hour clock only. */
  const timeText = (
    /** @type {{ hours: number, minutes: number, seconds: number }} */ reading,
    /** @type {boolean} */ hour12,
    /** @type {boolean} */ showSeconds,
  ) =>
    [hour12 ? String(reading.hours) : pad(reading.hours), pad(reading.minutes)]
      .concat(showSeconds ? [pad(reading.seconds)] : [])
      .join(":");

  /**
   * The board for `text`: seven rows of lit (true) and dark dots, with one dark column between
   * characters. Characters without a glyph are left out.
   */
  const matrix = (/** @type {string} */ text) => {
    const glyphs = [...text].map((char) => GLYPHS[char]).filter(Boolean);
    const rows = Array.from({ length: ROWS }, (_, row) =>
      glyphs.flatMap((glyph, index) => [
        ...(index > 0 ? [false] : []),
        ...[...glyph[row]].map((dot) => dot === "#"),
      ]),
    );
    return { rows, columns: rows[0].length };
  };

  /** Classes for #app. */
  const appClasses = (/** @type {Config} */ config) => [
    `size-${config.size}`,
    `color-${config.color}`,
    `align-${config.align}`,
  ];

  /**
   * The clock's labels, translated with `t(key, fallback)`.
   * @param {(key: string, fallback: string) => string} t
   */
  const labels = (t) => ({ am: t("am", "AM"), pm: t("pm", "PM") });

  return { appClasses, labels, matrix, readConfig, timeText };
});
