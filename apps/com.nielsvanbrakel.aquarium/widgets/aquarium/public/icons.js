/*
 * Aquarium pixel icons: the grids and the SVG shapes drawn from them. ui.js builds the elements;
 * nothing here touches the DOM.
 */
((root, factory) => {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AquaIcons = factory();
})(typeof self !== "undefined" ? self : this, () => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded as a classic script, not a module
  "use strict";

  // ── Icons ──────────────────────────────────────────────────────────
  // Pixel icons on a 10 by 10 grid, drawn like the tank sprites. "x" takes the text colour, "d" is
  // the text colour at low opacity and the other letters are fixed colours from ICON_COLORS.
  // "." is empty.

  const ICON_COLORS = {
    o: "#7a4a0c",
    y: "#ffcf3a",
    w: "#fff3b0",
    s: "#e3961c",
    q: "#5e5396",
    p: "#d9d2ff",
    h: "#ffffff",
    m: "#a89ee6",
    f: "#ff7a2a",
    g: "#ffd23e",
  };

  const mirror = (rows) => rows.map((r) => [...r].reverse().join(""));

  const LEFT = [
    "..........",
    ".....xx...",
    "....xx....",
    "...xx.....",
    "..xx......",
    "..xx......",
    "...xx.....",
    "....xx....",
    ".....xx...",
    "..........",
  ];

  const GRIDS = {
    coin: [
      "...oooo...",
      ".ooyyyyoo.",
      ".oywwyyyo.",
      "oywyyyyyso",
      "oywyyyyyso",
      "oyyyyyyyso",
      "oyyyyyysso",
      ".oyyyysso.",
      ".oossssoo.",
      "...oooo...",
    ],
    pearl: [
      "...qqqq...",
      ".qqppppqq.",
      ".qphhpppq.",
      "qphhppppmq",
      "qphpppppmq",
      "qpppppppmq",
      "qppppppmmq",
      ".qppppmmq.",
      ".qqmmmmqq.",
      "...qqqq...",
    ],
    // A tin of flakes with food sprinkling out.
    food: [
      "d...d...d.",
      "..d...d...",
      "..xxxxxx..",
      ".xxxxxxxx.",
      "..xxxxxx..",
      "..xddddx..",
      "..xdxxdx..",
      "..xddddx..",
      "..xxxxxx..",
      "..xxxxxx..",
    ],
    // A wand with a spark: play drops a light toy for the fish to chase.
    play: [
      "....d..x..",
      "......xxx.",
      ".......x..",
      ".....x...d",
      "....xx....",
      "...xx.....",
      "..xx......",
      ".xx.......",
      "xx........",
      "x.........",
    ],
    shop: [
      "...xxxx...",
      "..x....x..",
      "..x....x..",
      "xxxxxxxxxx",
      ".xxdxxdxx.",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      "..xxxxxx..",
    ],
    menu: [
      "..........",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      "..........",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      "..........",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      "..........",
    ],
    close: [
      "..........",
      ".xx....xx.",
      ".xxx..xxx.",
      "..xxxxxx..",
      "...xxxx...",
      "...xxxx...",
      "..xxxxxx..",
      ".xxx..xxx.",
      ".xx....xx.",
      "..........",
    ],
    left: LEFT,
    right: mirror(LEFT),
    lock: [
      "...xxxx...",
      "..xx..xx..",
      "..x....x..",
      "..x....x..",
      ".xxxxxxxx.",
      ".xxxddxxx.",
      ".xxxddxxx.",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      "..........",
    ],
    check: [
      "..........",
      "..........",
      "........xx",
      ".......xx.",
      "......xx..",
      "xx...xx...",
      ".xx.xx....",
      "..xxx.....",
      "...x......",
      "..........",
    ],
    star: [
      "....xx....",
      "....xx....",
      "...xxxx...",
      "xxxxxxxxxx",
      ".xxxxxxxx.",
      "..xxxxxx..",
      "..xxxxxx..",
      ".xxx..xxx.",
      ".xx....xx.",
      "..........",
    ],
    fish: [
      "..........",
      "..........",
      "...xxxx...",
      ".xxxxxxx.x",
      "xx.xxxxxxx",
      "xxxxxxxxxx",
      ".xxxxxxx.x",
      "...xxxx...",
      "..........",
      "..........",
    ],
    tank: [
      "..........",
      "x........x",
      "x........x",
      "xddddddddx",
      "xdddxxdxdx",
      "xddxxxxxdx",
      "xdddxxdxdx",
      "xddddddddx",
      "xxxxxxxxxx",
      ".x......x.",
    ],
    book: [
      "..xxxxxxx.",
      ".x.xxxxxx.",
      ".x.xddddx.",
      ".x.xxxxxx.",
      ".x.xxxxxx.",
      ".x.xxxxxx.",
      ".x.xxxxxx.",
      ".x.xxxxxx.",
      ".xddddddx.",
      "..xxxxxxx.",
    ],
    help: [
      "..xxxxx...",
      ".xx...xx..",
      ".xx...xx..",
      "......xx..",
      ".....xx...",
      "....xx....",
      "....xx....",
      "..........",
      "....xx....",
      "....xx....",
    ],
    trophy: [
      ".xxxxxxxx.",
      "xxxxxxxxxx",
      "x.xxxxxx.x",
      "x.xxxxxx.x",
      ".xxxxxxxx.",
      "..xxxxxx..",
      "....xx....",
      "....xx....",
      "..xxxxxx..",
      "..xxxxxx..",
    ],
    egg: [
      "....xx....",
      "...xxxx...",
      "..xxxxxx..",
      "..xdxxxx..",
      ".xdxxxxxx.",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      "..xxxxxx..",
      "...xxxx...",
    ],
    water: [
      "....xx....",
      "....xx....",
      "...xxxx...",
      "...xxxx...",
      "..xxxxxx..",
      ".xdxxxxxx.",
      ".xdxxxxxx.",
      ".xxxxxxxx.",
      "..xxxxxx..",
      "...xxxx...",
    ],
    upgrade: [
      "....xx....",
      "...xxxx...",
      "..xxxxxx..",
      ".xxxxxxxx.",
      "xxx.xx.xxx",
      "....xx....",
      "....xx....",
      "....xx....",
      "....xx....",
      "..........",
    ],
    sparkle: [
      "....x.....",
      "....x.....",
      "...xxx....",
      "xxxxxxxxx.",
      "...xxx....",
      "....x.....",
      "....x.....",
      "........x.",
      ".......xxx",
      "........x.",
    ],
    move: [
      "....xx....",
      "...xxxx...",
      "....xx....",
      ".x..xx..x.",
      "xxxxxxxxxx",
      "xxxxxxxxxx",
      ".x..xx..x.",
      "....xx....",
      "...xxxx...",
      "....xx....",
    ],
    reset: [
      "....xxx...",
      "x.xxx.xxx.",
      "xxx.....xx",
      "xxxx....xx",
      "........xx",
      "xx......xx",
      "xx......xx",
      ".xx....xx.",
      "..xxxxxx..",
      "..........",
    ],
    plus: [
      "..........",
      "....xx....",
      "....xx....",
      "....xx....",
      ".xxxxxxxx.",
      ".xxxxxxxx.",
      "....xx....",
      "....xx....",
      "....xx....",
      "..........",
    ],
    flame: [
      "....f.....",
      "....ff....",
      "...fff....",
      "...ffff.f.",
      "..fffffff.",
      ".fffgffff.",
      ".fffggfff.",
      ".ffggggff.",
      "..ffggff..",
      "...ffff...",
    ],
  };

  /**
   * An icon as SVG shapes: the viewBox and one path per colour, in the order the colours first
   * appear, with each run of equal cells on a row as one rectangle. Null for an unknown name.
   * @param {string} name
   * @returns {{ viewBox: string, paths: { d: string, fill: string, faded: boolean }[] } | null}
   */
  function iconShape(name) {
    if (!Object.hasOwn(GRIDS, name)) return null;
    const rows = GRIDS[name];
    /** @type {Map<string, string>} */
    const paths = new Map();
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; ) {
        const c = row[x];
        let n = 1;
        while (row[x + n] === c) n++;
        if (c !== ".") paths.set(c, `${paths.get(c) || ""}M${x} ${y}h${n}v1h-${n}z`);
        x += n;
      }
    });
    return {
      viewBox: `0 0 ${rows[0].length} ${rows.length}`,
      paths: [...paths].map(([c, d]) => ({
        d,
        fill: Object.hasOwn(ICON_COLORS, c) ? ICON_COLORS[c] : "currentColor",
        faded: c === "d",
      })),
    };
  }

  return { iconShape };
});
