/**
 * Rain graph logic: settings, the rain scale and what to draw where (docs/decisions.md D-030).
 * Positions are percentages of the chart (the SVG's viewBox is 0 0 100 100). Pure functions; the
 * current time is passed in. In the widget page this defines the global `RainGraph`; in Node
 * (tests) it is a CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RainGraph = api;
})(globalThis, () => {
  /** @typedef {{ time: string, mmPerHour: number }} Point "HH:MM" in Europe/Amsterdam. */

  const ASPECT_RATIOS = { "1:1": "100%", "4:3": "75%", "16:9": "56.25%", "2:1": "50%" };
  const BLUE = "var(--homey-color-blue-500, #0099ff)";
  const COLORS = {
    blue: BLUE,
    green: "var(--homey-color-green-500, #26c281)",
    orange: "var(--homey-color-orange-500, #ff9500)",
    red: "var(--homey-color-red-500, #ff3b30)",
    purple: "var(--homey-color-purple-500, #a855f7)",
  };
  const LEVELS = [
    { mm: 1, key: "light" },
    { mm: 4, key: "moderate" },
    { mm: 8, key: "heavy" },
  ];
  const MIN_SCALE_MM = 9;
  const SCALE_POWER = 0.7;
  const MIN_BAR_HEIGHT = 1.5;
  const MIN_REFRESH_MS = 5 * 60 * 1000;
  const AXIS_STEP = 6;
  const DATA_SETTINGS = ["latitude", "longitude"];

  const AMSTERDAM_TIME = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Amsterdam",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  /** `map[key]` for one of the map's own keys, else `fallback` (also for "__proto__" and the like). */
  const lookup = (map, key, fallback) => (Object.hasOwn(map, key) ? map[key] : fallback);

  /** The widget height for the aspect ratio setting; 16:9 for an unknown one. */
  const height = (aspectRatio) => lookup(ASPECT_RATIOS, aspectRatio, ASPECT_RATIOS["16:9"]);

  /** The CSS colour of the bars and line; blue for "default" and unknown values. */
  const accent = (color) => lookup(COLORS, color, BLUE);

  /** The refresh interval setting (seconds) in ms, at least 5 minutes. */
  const refreshMs = (seconds) => Math.max(Number(seconds) * 1000 || 0, MIN_REFRESH_MS);

  /** Settings that change which data is shown; the others only change the drawing. */
  const isDataSetting = (key) => DATA_SETTINGS.includes(key);

  /** The line and smooth styles draw a line; anything else draws bars. */
  const isLine = (style) => style === "line" || style === "smooth";

  /** Power scale: keeps drizzle visible next to heavy showers. Returns 0..100 (% of height). */
  const scale = (mm, maxMm) => {
    const ratio = Math.min(Math.max(mm / maxMm, 0), 1);
    return ratio ** SCALE_POWER * 100;
  };

  /**
   * The peak of the forecast and the top of the scale: 10 % above the peak, at least 9 mm/h.
   * @param {Point[]} points
   */
  const chartScale = (points) => {
    const peak = Math.max(...points.map((point) => point.mmPerHour));
    return { peak, maxMm: Math.max(peak * 1.1, MIN_SCALE_MM) };
  };

  /** The light, moderate and heavy lines below the top of the scale, `top` in %. */
  const levels = (maxMm) =>
    LEVELS.filter((level) => level.mm < maxMm).map((level) => ({
      key: level.key,
      top: 100 - scale(level.mm, maxMm),
    }));

  /** X position (%) of point `index` on a line through all points. */
  const lineX = (index, count) => (index / (count - 1)) * 100;

  /**
   * A label every half hour (six points); every other one is minor and hidden on narrow widgets.
   * @param {Point[]} points
   */
  const axisLabels = (points) => {
    const labels = [];
    for (let i = 0; i < points.length; i += AXIS_STEP) {
      labels.push({
        text: points[i].time,
        left: lineX(i, points.length),
        minor: (i / AXIS_STEP) % 2 === 1,
      });
    }
    return labels;
  };

  /**
   * One bar per point, 76 % of its slot wide; any rain is drawn at least 1.5 % high.
   * @param {Point[]} points
   */
  const bars = (points, maxMm) => {
    const width = 100 / points.length;
    return points.map((point, i) => {
      const barHeight =
        point.mmPerHour > 0 ? Math.max(scale(point.mmPerHour, maxMm), MIN_BAR_HEIGHT) : 0;
      return {
        x: i * width + width * 0.12,
        width: width * 0.76,
        y: 100 - barHeight,
        height: barHeight,
      };
    });
  };

  /** Straight segments through the points. */
  const linePath = (coordinates) =>
    coordinates.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");

  /** Catmull-Rom spline through the points, with control points clamped to the plot. */
  const smoothPath = (coordinates) => {
    const clamp = (y) => Math.max(0, Math.min(100, y));
    let d = `M${coordinates[0][0]},${coordinates[0][1]}`;
    for (let i = 0; i < coordinates.length - 1; i++) {
      const p0 = coordinates[i - 1] ?? coordinates[i];
      const p1 = coordinates[i];
      const p2 = coordinates[i + 1];
      const p3 = coordinates[i + 2] ?? p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6);
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6);
      d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
    }
    return d;
  };

  /**
   * The line (`stroke`) and the filled area under it (`area`), straight or smooth.
   * @param {Point[]} points
   */
  const linePaths = (points, maxMm, smooth) => {
    const coordinates = points.map((point, i) => [
      lineX(i, points.length),
      100 - scale(point.mmPerHour, maxMm),
    ]);
    const stroke = smooth ? smoothPath(coordinates) : linePath(coordinates);
    return { stroke, area: `${stroke} L100,100 L0,100 Z` };
  };

  /**
   * Minutes since the first point's midnight, so a forecast that passes midnight keeps increasing.
   * @param {Point[]} points
   */
  const toTimeline = (points) => {
    let offset = 0;
    let previous = -1;
    return points.map(({ time }) => {
      const [h, m] = time.split(":").map(Number);
      let minutes = h * 60 + m + offset;
      if (minutes < previous) {
        offset += 1440;
        minutes += 1440;
      }
      previous = minutes;
      return minutes;
    });
  };

  /**
   * Minutes since midnight in Europe/Amsterdam, the time zone of the raintext "HH:MM" values.
   * @param {Date} date
   */
  const amsterdamMinutes = (date) => {
    const [h, m] = AMSTERDAM_TIME.format(date).split(":").map(Number);
    return h * 60 + m;
  };

  /**
   * Where the current time is on the chart (% of the width), or null outside the forecast.
   * @param {Point[]} points
   * @param {Date} date
   */
  const nowPosition = (points, date) => {
    const timeline = toTimeline(points);
    let now = amsterdamMinutes(date);
    // More than 12 hours before the first point: the forecast started yesterday evening.
    if (now < timeline[0] - 720) now += 1440;
    if (now < timeline[0] || now > timeline[timeline.length - 1]) return null;
    for (let i = 1; i < timeline.length; i++) {
      if (now <= timeline[i]) {
        const index = i - 1 + (now - timeline[i - 1]) / (timeline[i] - timeline[i - 1]);
        return lineX(index, points.length);
      }
    }
    return 100;
  };

  /**
   * The point under a tap at `ratio` (0..1) of the chart's width, and where its marker goes (%).
   * @param {Point[]} points
   */
  const tooltipAt = (points, ratio, style) => {
    const clamped = Math.min(Math.max(ratio, 0), 1);
    const count = points.length;
    const line = isLine(style);
    const index = line
      ? Math.round(clamped * (count - 1))
      : Math.min(Math.floor(clamped * count), count - 1);
    const point = points[index];
    const x = line ? lineX(index, count) : ((index + 0.5) / count) * 100;
    return { point, x, y: 100 - scale(point.mmPerHour, chartScale(points).maxMm) };
  };

  return {
    accent,
    amsterdamMinutes,
    axisLabels,
    bars,
    chartScale,
    height,
    isDataSetting,
    isLine,
    levels,
    linePaths,
    nowPosition,
    refreshMs,
    scale,
    smoothPath,
    toTimeline,
    tooltipAt,
  };
});
