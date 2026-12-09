/*
 * Aquarium art: decor drawers (plants, stones, wood, ornaments) and their glow and outlines.
 */
((root) => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded as a classic script, not a module
  "use strict";

  const { TAU, rgba, shade, mix, artPixel, prng } = root.AquaArtKit;

  // ── Decor ──────────────────────────────────────────────────────────

  /*
   * Each decor item draws at anchor (x, y = its base on the sand) with scale s
   * (s = 1 at a 360 px tall tank). Items with a cave opening return a `hole` ellipse and
   * an `outline` Path2D so fish can be drawn "inside" them (see Scene).
   * Layered items (anemone, rock cave) split into back and front passes.
   */

  function sway(t, x, amt) {
    return Math.sin(t * 0.9 + x * 0.05) * amt;
  }

  function leafBlade(ctx, x, y, h, w, bend, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.6 + bend * 0.5, y - h * 0.55, x + bend, y - h);
    ctx.quadraticCurveTo(x + w * 0.6 + bend * 0.5, y - h * 0.55, x + w / 2, y);
    ctx.closePath();
    ctx.fill();
  }

  function leaf(ctx, x, y, len, wid, ang, color, vein) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.5, wid, 0, 0);
    ctx.fill();
    if (vein) {
      ctx.strokeStyle = vein;
      ctx.lineWidth = Math.max(0.5, wid * 0.12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.9, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // A small flower: round petals around a contrasting centre.
  function flower(ctx, x, y, r, petal, centre, petals) {
    if (r <= 0) return;
    ctx.fillStyle = petal;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TAU - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.6, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = centre;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.38, 0, TAU);
    ctx.fill();
  }

  function rockBlob(ctx, x, y, rx, ry, color, seed) {
    const rnd = prng(seed);
    const g = ctx.createLinearGradient(x, y - ry, x, y + ry);
    g.addColorStop(0, shade(color, 0.18));
    g.addColorStop(1, shade(color, -0.25));
    ctx.fillStyle = g;
    ctx.beginPath();
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + (i / n) * Math.PI;
      const r = 0.85 + rnd() * 0.25;
      const px = x + Math.cos(a) * rx * r;
      const py = y + Math.sin(a) * ry * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.25, y - ry * 0.6, rx * 0.35, ry * 0.18, -0.2, 0, TAU);
    ctx.fill();
  }

  /*
   * Hardscape. Stones are angular polygons shaded in three flat tones (lit face, body, shadow
   * side) like hand-placed pixel art; wood is built from tapered limbs with a lit upper edge.
   */
  const STONE = {
    seiryu: { light: "#b4b9bd", mid: "#7f858b", dark: "#4b5056", vein: "#e2e5e6" },
    dragon: { light: "#c49c68", mid: "#97724a", dark: "#5c432c", vein: "#6c4f33" },
    river: { light: "#c9bba0", mid: "#9a8c76", dark: "#625747", vein: null },
    river2: { light: "#a9a6a0", mid: "#7c7973", dark: "#4f4c48", vein: null },
    live: { light: "#bcae9c", mid: "#8e8274", dark: "#564c44", vein: null },
  };

  function stonePath(x, y, w, h, seed, lean, sides) {
    const rnd = prng(seed);
    const p = new Path2D();
    const n = sides || 8;
    let peak = null;
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + (i / n) * Math.PI;
      const r = i === 0 || i === n ? 1 : 0.82 + rnd() * 0.26;
      const py = y + Math.sin(a) * h * r;
      const px = x + Math.cos(a) * (w / 2) * r + ((y - py) / h) * lean * w;
      if (i > 0 && i < n && (!peak || py < peak.y)) peak = { x: px, y: py };
      if (i === 0) p.moveTo(px, y);
      else p.lineTo(px, i === n ? y : py);
    }
    p.closePath();
    return { path: p, peak };
  }

  function stone(ctx, x, y, w, h, pal, seed, opts = {}) {
    const lean = opts.lean || 0;
    const { path, peak } = stonePath(x, y, w, h, seed, lean, opts.sides);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(x + w * 0.08, y, w * 0.58, Math.max(artPixel(), h * 0.08), 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = pal.mid;
    ctx.fillRect(x - w, y - h * 1.2, w * 2, h * 1.3);
    // Lit face on the upper left, shadow side on the right.
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.moveTo(x - w, y - h * 1.3);
    ctx.lineTo(peak.x + w * 0.04, y - h * 1.3);
    ctx.lineTo(peak.x - w * 0.02, peak.y + h * 0.1);
    ctx.lineTo(x - w * 0.12 + lean * w * 0.3, y - h * 0.45);
    ctx.lineTo(x - w, y - h * 0.3);
    ctx.fill();
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.moveTo(peak.x + w * 0.12, y - h * 1.3);
    ctx.lineTo(x + w, y - h * 1.3);
    ctx.lineTo(x + w, y + 1);
    ctx.lineTo(x + w * 0.22, y + 1);
    ctx.lineTo(x + w * 0.18 + lean * w * 0.4, y - h * 0.55);
    ctx.fill();
    // Grounded base.
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x - w, y - h * 0.12, w * 2, h * 0.14);
    const rnd = prng(seed + 7);
    if (pal.vein) {
      // Calcite veins and cracks running across the stone.
      ctx.strokeStyle = pal.vein;
      ctx.lineWidth = Math.max(artPixel(), w * 0.02);
      for (let i = 0; i < 3; i++) {
        const vy = y - h * (0.25 + rnd() * 0.55);
        ctx.beginPath();
        ctx.moveTo(x - w * 0.6, vy + rnd() * h * 0.1);
        ctx.lineTo(x - w * (0.1 - rnd() * 0.2), vy - h * (0.04 + rnd() * 0.1));
        ctx.lineTo(x + w * 0.6, vy - h * (0.1 + rnd() * 0.15));
        ctx.stroke();
      }
    }
    if (opts.holes) {
      // Dragon stone: weathered pockets with a lit lower rim.
      for (let i = 0; i < opts.holes; i++) {
        const hx = x + (rnd() - 0.5) * w * 0.7;
        const hy = y - h * (0.2 + rnd() * 0.6);
        const r = w * (0.04 + rnd() * 0.05);
        ctx.fillStyle = pal.light;
        ctx.beginPath();
        ctx.ellipse(hx + artPixel(), hy + artPixel(), r, r * 0.7, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#2e2016";
        ctx.beginPath();
        ctx.ellipse(hx, hy, r, r * 0.7, 0, 0, TAU);
        ctx.fill();
      }
    }
    if (opts.coralline) {
      for (let i = 0; i < opts.coralline; i++) {
        ctx.fillStyle = ["#a8508a", "#c97aa8", "#7a4aa0"][i % 3];
        ctx.beginPath();
        ctx.ellipse(
          x + (rnd() - 0.5) * w * 0.8,
          y - h * (0.15 + rnd() * 0.7),
          w * (0.06 + rnd() * 0.06),
          h * 0.06,
          rnd(),
          0,
          TAU,
        );
        ctx.fill();
      }
    }
    if (opts.moss) {
      ctx.fillStyle = "#4f8a3a";
      for (let i = 0; i < opts.moss; i++) {
        const mx = peak.x + (rnd() - 0.6) * w * 0.5;
        const my = peak.y + rnd() * h * 0.25;
        ctx.fillRect(mx, my, w * 0.08, Math.max(artPixel(), h * 0.05));
      }
    }
    ctx.restore();
  }

  // Sample a quadratic curve into points.
  function curve(x0, y0, cx, cy, x1, y1, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const u = 1 - k;
      out.push([
        u * u * x0 + 2 * u * k * cx + k * k * x1,
        u * u * y0 + 2 * u * k * cy + k * k * y1,
      ]);
    }
    return out;
  }

  // A tapered branch along pts, lit on its upper side, with bark grain.
  function limb(ctx, pts, w0, w1, pal) {
    const left = [];
    const right = [];
    const n = pts.length - 1;
    for (let i = 0; i <= n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len;
      const ny = (b[0] - a[0]) / len;
      const w = (w0 + (w1 - w0) * (i / n)) / 2;
      left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
      right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
    }
    // The lit edge is whichever side faces up.
    const upIsLeft = left[0][1] + left[n][1] < right[0][1] + right[n][1];
    const strip = (from, to, k, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const x = from[i][0] + (to[i][0] - from[i][0]) * k;
        const y = from[i][1] + (to[i][1] - from[i][1]) * k;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = n; i >= 0; i--) ctx.lineTo(from[i][0], from[i][1]);
      ctx.fill();
    };
    strip(left, right, 1, pal.mid);
    strip(upIsLeft ? left : right, upIsLeft ? right : left, 0.3, pal.light);
    strip(upIsLeft ? right : left, upIsLeft ? left : right, 0.3, pal.dark);
    if (w0 > artPixel() * 4) {
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = artPixel();
      ctx.beginPath();
      for (let i = 1; i < n; i++) {
        const x = left[i][0] + (right[i][0] - left[i][0]) * 0.55;
        const y = left[i][1] + (right[i][1] - left[i][1]) * 0.55;
        if (i === 1) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  const WOOD = {
    drift: { light: "#a47c52", mid: "#76563a", dark: "#46321f" },
    spider: { light: "#d2b48c", mid: "#a5845b", dark: "#6a5236" },
  };

  // Java moss clinging to wood and stone.
  function mossTuft(ctx, x, y, r, seed) {
    const rnd = prng(seed);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 3 ? "#3f7d32" : "#62a246";
      const a = rnd() * Math.PI + Math.PI;
      const d = rnd() * r;
      ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, r * 0.5, r * 0.35);
    }
  }

  // Tentacles of a bubble-tip anemone fanning out from the oral disc.
  function anemoneTentacles(ctx, x, y, s, t, back) {
    const n = back ? 19 : 11;
    const disc = y - 20 * s;
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      const a = Math.PI + 0.15 + f * (Math.PI - 0.3);
      const r0 = (back ? 16 : 20) * s;
      const bx = x + Math.cos(a) * r0;
      const by = disc + (back ? -3 * s : 3 * s) + Math.sin(a) * r0 * 0.25;
      const len = ((back ? 22 : 15) + Math.sin(i * 2.3) * 4) * s;
      const wave = Math.sin(t * 1.3 + i * 0.8) * 3 * s;
      const ex = bx + Math.cos(a) * len * 0.75 + wave;
      const ey = by + Math.sin(a) * len * (back ? 1 : 0.8);
      ctx.strokeStyle = back ? "#b4475e" : "#d4607a";
      ctx.lineWidth = 4.2 * s;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + wave * 0.5, (by + ey) / 2, ex, ey);
      ctx.stroke();
      // Swollen bubble tip with a pale end.
      ctx.fillStyle = back ? "#d86a86" : "#ee86a0";
      ctx.beginPath();
      ctx.arc(ex, ey, 3 * s, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#ffd2dc";
      ctx.fillRect(ex - s, ey - 2.4 * s, 1.8 * s, 1.6 * s);
    }
  }

  function glowDot(ctx, x, y, r, color, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const DECOR = {
    vallisneria(ctx, x, y, s, t) {
      // Runners add blades as the plant spreads; blades lengthen as it matures.
      const rnd = prng(11 + look.seed);
      const n = 3 + Math.round(look.g * 6);
      const tall = 0.3 + 0.7 * look.g;
      for (let i = 0; i < n; i++) {
        const bx = x + (i - (n - 1) / 2) * 5 * s;
        const h = (70 + rnd() * 60) * s * tall;
        const c = i % 2 ? "#3f9a4a" : "#57b55a";
        const bend = sway(t + i * 0.4, bx, 10 * s) + (i - n / 2) * 4 * s * tall;
        leafBlade(ctx, bx, y, h, 5 * s, bend, c);
      }
      // Female flowers ride a thin spiral stalk up to the light.
      if (look.bloom > 0) {
        const fx = x + 3 * s + sway(t, x, 6 * s);
        const fy = y - 150 * s * (0.6 + 0.4 * look.bloom);
        ctx.strokeStyle = "#7cbf6a";
        ctx.lineWidth = s;
        ctx.beginPath();
        ctx.moveTo(x + 3 * s, y);
        ctx.quadraticCurveTo(x - 6 * s, (y + fy) / 2, fx, fy);
        ctx.stroke();
        flower(ctx, fx, fy, 6 * s * look.bloom, "#f4f0ff", "#f2d14a", 3);
      }
    },
    anubias(ctx, x, y, s, t) {
      ctx.strokeStyle = "#2f5e2f";
      ctx.lineWidth = 2 * s;
      const rnd = prng(12 + look.seed);
      const n = 2 + Math.round(look.g * 4);
      const k = 0.55 + 0.45 * look.g;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.4 + sway(t, x + i, 0.06);
        const len = (14 + rnd() * 10) * s * k;
        const ex = x + Math.cos(a) * len;
        const ey = y - 4 * s + Math.sin(a) * len;
        ctx.beginPath();
        ctx.moveTo(x, y - 2 * s);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        leaf(ctx, ex, ey, 16 * s * k, 7 * s * k, a, i % 2 ? "#2e7a3a" : "#3a8f45", "#5fb86a");
      }
      // A white spathe on its own stalk, like a small peace lily.
      if (look.bloom > 0) {
        const fx = x + 4 * s;
        const fy = y - 30 * s;
        ctx.strokeStyle = "#4f8a46";
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.moveTo(x + 2 * s, y - 3 * s);
        ctx.quadraticCurveTo(x + 6 * s, y - 18 * s, fx, fy);
        ctx.stroke();
        leaf(ctx, fx, fy, 14 * s * look.bloom, 7 * s * look.bloom, -1.25, "#f5f2e6", "#d8d3c0");
        ctx.fillStyle = "#e8d27a";
        ctx.fillRect(fx + 1 * s, fy - 9 * s * look.bloom, 2.2 * s, 7 * s * look.bloom);
      }
      rockBlob(ctx, x, y, 12 * s, 6 * s, "#7d7a70", 3);
    },
    pebbles(ctx, x, y, s) {
      // Rounded river stones half sunk in the sand.
      stone(ctx, x - 10 * s, y, 24 * s, 13 * s, STONE.river, 1, { sides: 11 });
      stone(ctx, x + 10 * s, y + 1, 18 * s, 9 * s, STONE.river2, 2, { sides: 11 });
      stone(ctx, x + 1 * s, y + 2, 12 * s, 6 * s, STONE.river, 3, { sides: 9 });
    },
    hairgrass(ctx, x, y, s, t) {
      // Dwarf hairgrass spreads by runners from a few tufts into a dense lawn.
      const rnd = prng(51 + look.seed);
      const w = (16 + 34 * look.g) * s;
      const n = 8 + Math.round(look.g * 20);
      const cols = ["#4f9e3c", "#6cbb4a", "#3d8030", "#86cc5a"];
      ctx.lineWidth = artPixel();
      for (let i = 0; i < n; i++) {
        const bx = x + (rnd() - 0.5) * w;
        const by = y + rnd() * 3 * s;
        const h = (6 + 14 * look.g) * s * (0.7 + rnd() * 0.6);
        const lean = (rnd() - 0.5) * 5 * s + sway(t, bx, 1.6 * s);
        ctx.strokeStyle = cols[i % 4];
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + lean, by - h);
        ctx.stroke();
      }
    },
    seiryu_stone(ctx, x, y, s) {
      // A small iwagumi: a tall main stone with two companions.
      stone(ctx, x + 3 * s, y, 40 * s, 64 * s, STONE.seiryu, 5, { lean: 0.14, sides: 7, moss: 3 });
      stone(ctx, x - 22 * s, y + 1, 22 * s, 24 * s, STONE.seiryu, 9, { lean: -0.12, sides: 6 });
      stone(ctx, x + 25 * s, y + 2, 16 * s, 13 * s, STONE.seiryu, 12, { sides: 6 });
    },
    moss_ball(ctx, x, y, s, t) {
      const r = 11 * s * (0.45 + 0.55 * look.g);
      const cy = y - r * 0.9 + Math.sin(t * 0.5) * 0.6 * s;
      const g = ctx.createRadialGradient(x - r * 0.3, cy - r * 0.3, r * 0.2, x, cy, r);
      g.addColorStop(0, "#7cc46a");
      g.addColorStop(1, "#2f6b2a");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, TAU);
      ctx.fill();
      const rnd = prng(13);
      ctx.fillStyle = "rgba(160,220,120,0.5)";
      for (let i = 0; i < 26; i++) {
        const a = rnd() * TAU;
        const d = rnd() * r;
        ctx.fillRect(x + Math.cos(a) * d, cy + Math.sin(a) * d, 1.2 * s, 1.2 * s);
      }
    },
    chest(ctx, x, y, s, t, golden) {
      const w = 34 * s;
      const h = 18 * s;
      const wood = golden ? "#e8b72e" : "#8a5a2b";
      const band = golden ? "#fff0a8" : "#4a3220";
      const open = Math.max(0, Math.sin(t * 0.35)) ** 6;
      // Body.
      ctx.fillStyle = wood;
      ctx.fillRect(x - w / 2, y - h, w, h);
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      for (let i = 1; i < 4; i++) ctx.fillRect(x - w / 2, y - h + (i * h) / 4, w, 0.8 * s);
      ctx.fillStyle = band;
      ctx.fillRect(x - w / 2 + 3 * s, y - h, 3 * s, h);
      ctx.fillRect(x + w / 2 - 6 * s, y - h, 3 * s, h);
      if (open > 0.05) {
        ctx.fillStyle = "#ffd84a";
        ctx.beginPath();
        ctx.ellipse(x, y - h, w * 0.4, 4 * s * open, 0, Math.PI, TAU);
        ctx.fill();
        glowDot(ctx, x, y - h - 4 * s, 18 * s * open, "#ffe9a0", 0.6 * open);
      }
      // Lid hinged at the back.
      ctx.save();
      ctx.translate(x - w / 2, y - h);
      ctx.rotate(-open * 0.9);
      ctx.fillStyle = shade(wood, 0.1);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(w / 2, -12 * s, w, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = band;
      ctx.fillRect(3 * s, -6 * s, 3 * s, 6 * s);
      ctx.fillRect(w - 6 * s, -6 * s, 3 * s, 6 * s);
      ctx.restore();
      ctx.fillStyle = golden ? "#ffffff" : "#d8b44a";
      ctx.fillRect(x - 2.5 * s, y - h + 2 * s, 5 * s, 6 * s);
      if (golden) {
        const sp = (t * 1.3) % 3;
        if (sp < 1) glowDot(ctx, x + 10 * s, y - h * 0.6, 6 * s, "#ffffff", 1 - sp);
      }
    },
    golden_chest(ctx, x, y, s, t) {
      DECOR.chest(ctx, x, y, s, t, true);
    },
    driftwood(ctx, x, y, s) {
      // A big weathered branch: a log on the sand with a limb reaching up to the light.
      const P = WOOD.drift;
      limb(
        ctx,
        curve(x - 72 * s, y - 2 * s, x - 5 * s, y - 16 * s, x + 55 * s, y - 3 * s, 10),
        13 * s,
        8 * s,
        P,
      );
      limb(
        ctx,
        curve(x - 50 * s, y - 6 * s, x - 2 * s, y - 24 * s, x + 30 * s, y - 92 * s, 12),
        15 * s,
        6 * s,
        P,
      );
      limb(
        ctx,
        curve(x - 14 * s, y - 34 * s, x - 38 * s, y - 52 * s, x - 46 * s, y - 92 * s, 8),
        7 * s,
        2.5 * s,
        P,
      );
      limb(
        ctx,
        curve(x + 22 * s, y - 72 * s, x + 46 * s, y - 84 * s, x + 66 * s, y - 112 * s, 8),
        5 * s,
        2 * s,
        P,
      );
      limb(
        ctx,
        curve(x + 30 * s, y - 92 * s, x + 28 * s, y - 108 * s, x + 20 * s, y - 126 * s, 6),
        4.5 * s,
        1.5 * s,
        P,
      );
      limb(
        ctx,
        curve(x + 40 * s, y - 6 * s, x + 56 * s, y - 20 * s, x + 64 * s, y - 34 * s, 5),
        5 * s,
        2 * s,
        P,
      );
      mossTuft(ctx, x - 44 * s, y - 6 * s, 6 * s, 3);
      mossTuft(ctx, x - 26 * s, y - 52 * s, 5 * s, 4);
      mossTuft(ctx, x + 18 * s, y - 72 * s, 5 * s, 5);
    },
    spider_wood(ctx, x, y, s) {
      // Fine branching spider wood, reaching high behind the fish.
      const P = WOOD.spider;
      const rnd = prng(61);
      const branch = (x0, y0, ang, len, w, depth) => {
        const x1 = x0 + Math.cos(ang) * len;
        const y1 = y0 + Math.sin(ang) * len;
        const bend = (rnd() - 0.5) * len * 0.5;
        const cx = (x0 + x1) / 2 - Math.sin(ang) * bend;
        const cy = (y0 + y1) / 2 + Math.cos(ang) * bend;
        limb(ctx, curve(x0, y0, cx, cy, x1, y1, 6), w, w * 0.6, P);
        if (depth > 0) {
          branch(x1, y1, ang - 0.3 - rnd() * 0.35, len * 0.74, w * 0.62, depth - 1);
          branch(x1, y1, ang + 0.3 + rnd() * 0.35, len * 0.68, w * 0.58, depth - 1);
        }
      };
      branch(x - 4 * s, y, -Math.PI / 2 - 0.42, 46 * s, 10 * s, 3);
      branch(x + 6 * s, y, -Math.PI / 2 + 0.38, 42 * s, 9 * s, 3);
      branch(x, y, -Math.PI / 2 - 0.05, 30 * s, 7 * s, 2);
      limb(
        ctx,
        curve(x - 26 * s, y, x - 8 * s, y - 10 * s, x + 2 * s, y - 2 * s, 5),
        6 * s,
        9 * s,
        P,
      );
      limb(ctx, curve(x + 26 * s, y + 1, x + 10 * s, y - 8 * s, x, y - 2 * s, 5), 5 * s, 9 * s, P);
      mossTuft(ctx, x - 2 * s, y - 6 * s, 6 * s, 6);
    },
    castle: {
      outline(x, y, s) {
        const p = new Path2D();
        p.rect(x - 38 * s, y - 70 * s, 76 * s, 70 * s);
        p.rect(x - 50 * s, y - 95 * s, 24 * s, 95 * s);
        p.rect(x + 26 * s, y - 85 * s, 24 * s, 85 * s);
        return p;
      },
      hole(x, y, s) {
        return { x, y: y - 16 * s, rx: 12 * s, ry: 16 * s };
      },
      back(ctx, x, y, s) {
        const hole = DECOR.castle.hole(x, y, s);
        ctx.fillStyle = "#14151c";
        ctx.beginPath();
        ctx.ellipse(hole.x, hole.y, hole.rx, hole.ry, 0, 0, TAU);
        ctx.fill();
      },
      front(ctx, x, y, s, t) {
        const stone = "#b9b2a6";
        const tower = (cx, top, w) => {
          const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
          g.addColorStop(0, shade(stone, -0.15));
          g.addColorStop(0.5, stone);
          g.addColorStop(1, shade(stone, -0.3));
          ctx.fillStyle = g;
          ctx.fillRect(cx - w / 2, top, w, y - top);
          for (let i = 0; i < 3; i++)
            ctx.fillRect(cx - w / 2 + i * (w / 2.5), top - 6 * s, w / 5, 6 * s);
          ctx.fillStyle = "#2a2a33";
          ctx.fillRect(cx - 2 * s, top + 12 * s, 4 * s, 8 * s);
        };
        tower(x - 38 * s, y - 95 * s, 24 * s);
        tower(x + 38 * s, y - 85 * s, 24 * s);
        const g = ctx.createLinearGradient(0, y - 70 * s, 0, y);
        g.addColorStop(0, shade(stone, 0.05));
        g.addColorStop(1, shade(stone, -0.25));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.rect(x - 28 * s, y - 70 * s, 56 * s, 70 * s);
        const h = DECOR.castle.hole(x, y, s);
        ctx.moveTo(h.x + h.rx, h.y + h.ry);
        ctx.lineTo(h.x + h.rx, h.y);
        ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, Math.PI, true);
        ctx.lineTo(h.x - h.rx, h.y + h.ry);
        ctx.fill("evenodd");
        for (let i = 0; i < 4; i++) ctx.fillRect(x - 28 * s + i * 15 * s, y - 76 * s, 9 * s, 6 * s);
        ctx.strokeStyle = "rgba(0,0,0,0.15)";
        ctx.lineWidth = 1;
        for (let r = 0; r < 6; r++) {
          ctx.beginPath();
          ctx.moveTo(x - 28 * s, y - r * 11 * s - 8 * s);
          ctx.lineTo(x + 28 * s, y - r * 11 * s - 8 * s);
          ctx.stroke();
        }
        ctx.fillStyle = "#e05a4a";
        ctx.beginPath();
        const wave = Math.sin(t * 2) * 3 * s;
        ctx.moveTo(x - 38 * s, y - 101 * s);
        ctx.lineTo(x - 38 * s, y - 120 * s);
        ctx.lineTo(x - 22 * s, y - 115 * s + wave);
        ctx.lineTo(x - 38 * s, y - 110 * s);
        ctx.fill();
        ctx.fillStyle = "rgba(60,120,50,0.6)";
        ctx.beginPath();
        ctx.ellipse(x - 18 * s, y - 2 * s, 14 * s, 5 * s, 0, 0, TAU);
        ctx.fill();
      },
    },
    java_fern(ctx, x, y, s, t) {
      const n = 3 + Math.round(look.g * 5);
      const k = 0.45 + 0.55 * look.g;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.25 + sway(t, x + i * 9, 0.08);
        leaf(
          ctx,
          x + (i - (n - 1) / 2) * 2 * s,
          y,
          (26 + (i % 3) * 7) * s * k,
          4 * s,
          a,
          i % 2 ? "#2f6d34" : "#3b8240",
          "#1f4f24",
        );
      }
    },
    sword_plant(ctx, x, y, s, t) {
      const n = 5 + 2 * Math.round(look.g * 3);
      const k = 0.35 + 0.65 * look.g;
      const mid = (n - 1) / 2;
      // A long flower stalk with whorls of small white flowers, drawn behind the leaves.
      if (look.bloom > 0) {
        const top = y - 120 * s * (0.5 + 0.5 * look.bloom);
        const bend = sway(t, x, 8 * s);
        ctx.strokeStyle = "#5f9a4a";
        ctx.lineWidth = 1.3 * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x, (y + top) / 2, x + bend, top);
        ctx.stroke();
        for (let w = 0; w < 3; w++) {
          const f = 0.62 + w * 0.17;
          const wx = x + bend * f * f;
          const wy = y + (top - y) * f;
          flower(ctx, wx - 4 * s, wy, 4 * s * look.bloom, "#ffffff", "#f0d25a", 3);
          flower(ctx, wx + 4 * s, wy, 4 * s * look.bloom, "#ffffff", "#f0d25a", 3);
        }
      }
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i - mid) * 0.2 + sway(t, x + i * 5, 0.06);
        leaf(
          ctx,
          x,
          y,
          (48 + (mid - Math.abs(i - mid)) * 9) * s * k,
          7 * s * (0.6 + 0.4 * k),
          a,
          i % 2 ? "#3f9f3a" : "#4fb447",
          "#2c7a2a",
        );
      }
    },
    monte_carlo(ctx, x, y, s) {
      // A low cushion of tiny round leaves that creeps outwards as it grows.
      const rnd = prng(71 + look.seed);
      const w = (12 + 30 * look.g) * s;
      const h = (4 + 7 * look.g) * s;
      const n = 14 + Math.round(look.g * 60);
      const pts = [];
      for (let i = 0; i < n; i++) {
        const u = rnd() - 0.5;
        const top = h * Math.sqrt(Math.max(0, 1 - 4 * u * u));
        pts.push([x + u * w, y + 1 * s - rnd() * top, rnd()]);
      }
      pts.sort((a, b) => b[1] - a[1]);
      for (const [px, py, k] of pts) {
        const up = (y - py) / (h || 1);
        ctx.fillStyle = up > 0.6 ? "#8ad055" : k > 0.5 ? "#5cad3e" : "#41892f";
        ctx.beginPath();
        ctx.arc(px, py, 2.1 * s, 0, TAU);
        ctx.fill();
      }
    },
    dragon_stone(ctx, x, y, s) {
      stone(ctx, x - 2 * s, y, 46 * s, 56 * s, STONE.dragon, 21, {
        lean: -0.16,
        sides: 9,
        holes: 6,
      });
      stone(ctx, x + 26 * s, y + 1, 24 * s, 25 * s, STONE.dragon, 23, { sides: 7, holes: 2 });
      stone(ctx, x - 26 * s, y + 2, 14 * s, 10 * s, STONE.dragon, 25, { sides: 6 });
    },
    rotala(ctx, x, y, s, t) {
      // Rotala: a bunch of stems with paired leaves that turn orange and pink towards the light.
      const rnd = prng(81 + look.seed);
      const n = 3 + Math.round(look.g * 4);
      for (let i = 0; i < n; i++) {
        const bx = x + (i - (n - 1) / 2) * 6 * s + (rnd() - 0.5) * 3 * s;
        const h = (32 + 78 * look.g) * s * (0.8 + rnd() * 0.3);
        const steps = Math.max(4, Math.round(h / (5 * s)));
        let tip = [bx, y];
        for (let k = 1; k <= steps; k++) {
          const f = k / steps;
          const px = bx + sway(t + i, bx, 5 * s) * f * f + (i - n / 2) * 3 * s * f;
          const py = y - h * f;
          ctx.strokeStyle = "#5b7d38";
          ctx.lineWidth = Math.max(artPixel(), 1.2 * s);
          ctx.beginPath();
          ctx.moveTo(tip[0], tip[1]);
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.fillStyle =
            f < 0.45 ? "#4f9a3e" : f < 0.75 ? "#c48a3a" : f < 0.9 ? "#e2703c" : "#f08aa0";
          const lw = (f > 0.85 ? 3 : 4.5) * s;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(px + side * lw * 0.7, py, lw, 1.6 * s, side * 0.4, 0, TAU);
            ctx.fill();
          }
          tip = [px, py];
        }
        if (look.bloom > 0 && i % 2 === 0)
          flower(ctx, tip[0], tip[1] - 3 * s, 3.6 * s * look.bloom, "#f7b8d8", "#fff2a0", 4);
      }
    },
    root(ctx, x, y, s, t) {
      ctx.lineCap = "round";
      const rnd = prng(21);
      for (let i = 0; i < 7; i++) {
        const x0 = x + (rnd() - 0.5) * 70 * s;
        ctx.strokeStyle = i % 2 ? "#4a3220" : "#5c3f28";
        ctx.lineWidth = (4 + rnd() * 5) * s;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.bezierCurveTo(
          x0 + (rnd() - 0.5) * 50 * s,
          y - 40 * s,
          x0 + (rnd() - 0.5) * 70 * s,
          y - 70 * s,
          x0 + (rnd() - 0.5) * 60 * s,
          y - (90 + rnd() * 30) * s,
        );
        ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        leaf(
          ctx,
          x + (rnd() - 0.5) * 60 * s,
          y - (60 + rnd() * 50) * s,
          10 * s,
          4 * s,
          rnd() * TAU + sway(t, i, 0.2),
          "#4f9a46",
          null,
        );
      }
    },
    stump: {
      hole(x, y, s) {
        return { x: x + 2 * s, y: y - 13 * s, rx: 10 * s, ry: 12 * s };
      },
      outline(x, y, s) {
        const p = new Path2D();
        p.rect(x - 26 * s, y - 58 * s, 52 * s, 58 * s);
        return p;
      },
      back(ctx, x, y, s) {
        const h = DECOR.stump.hole(x, y, s);
        ctx.fillStyle = "#120c08";
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, TAU);
        ctx.fill();
      },
      front(ctx, x, y, s) {
        const g = ctx.createLinearGradient(x - 26 * s, 0, x + 26 * s, 0);
        g.addColorStop(0, "#4b3424");
        g.addColorStop(0.5, "#7a5638");
        g.addColorStop(1, "#3e2a1c");
        ctx.fillStyle = g;
        const h = DECOR.stump.hole(x, y, s);
        ctx.beginPath();
        ctx.moveTo(x - 26 * s, y);
        ctx.lineTo(x - 22 * s, y - 55 * s);
        ctx.lineTo(x - 8 * s, y - 50 * s);
        ctx.lineTo(x + 4 * s, y - 58 * s);
        ctx.lineTo(x + 22 * s, y - 52 * s);
        ctx.lineTo(x + 26 * s, y);
        ctx.closePath();
        ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, TAU);
        ctx.fill("evenodd");
        ctx.strokeStyle = "rgba(30,18,10,0.5)";
        ctx.lineWidth = 1.2 * s;
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.moveTo(x - 20 * s + i * 10 * s, y - 50 * s);
          ctx.lineTo(x - 22 * s + i * 11 * s, y - 2 * s);
          ctx.stroke();
        }
        ctx.fillStyle = "#4f8f3e";
        ctx.beginPath();
        ctx.ellipse(x - 10 * s, y - 52 * s, 12 * s, 4 * s, 0.1, 0, TAU);
        ctx.fill();
      },
    },
    ludwigia(ctx, x, y, s, t) {
      const stems = 2 + Math.round(look.g * 2);
      for (let st = 0; st < stems; st++) {
        const bx = x + (st - (stems - 1) / 2) * 9 * s;
        const h = (60 + st * 12) * s * (0.3 + 0.7 * look.g);
        const bend = sway(t + st, bx, 6 * s);
        ctx.strokeStyle = "#7a3b2a";
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.moveTo(bx, y);
        ctx.quadraticCurveTo(bx, y - h / 2, bx + bend, y - h);
        ctx.stroke();
        for (let k = 1; k < 9; k++) {
          const f = k / 9;
          const lx = bx + bend * f * f;
          const ly = y - h * f;
          const c = mix("#5f9a3a", "#e0452c", f);
          leaf(ctx, lx, ly, 8 * s, 3 * s, -0.5, c, null);
          leaf(ctx, lx, ly, 8 * s, 3 * s, Math.PI + 0.5, c, null);
        }
        if (look.bloom > 0 && st % 2 === 0) {
          flower(ctx, bx + bend, y - h - 3 * s, 5 * s * look.bloom, "#ffd84a", "#e08a1a", 4);
        }
      }
    },
    clay_cave: {
      hole(x, y, s) {
        return { x: x + 14 * s, y: y - 9 * s, rx: 6 * s, ry: 8 * s };
      },
      outline(x, y, s) {
        const p = new Path2D();
        p.rect(x - 20 * s, y - 20 * s, 40 * s, 20 * s);
        return p;
      },
      back(ctx, x, y, s) {
        const h = DECOR.clay_cave.hole(x, y, s);
        ctx.fillStyle = "#1a0d08";
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, TAU);
        ctx.fill();
      },
      front(ctx, x, y, s) {
        const g = ctx.createLinearGradient(0, y - 20 * s, 0, y);
        g.addColorStop(0, "#d27a4a");
        g.addColorStop(1, "#8f4626");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - 20 * s, y);
        ctx.quadraticCurveTo(x - 22 * s, y - 20 * s, x, y - 19 * s);
        ctx.lineTo(x + 12 * s, y - 18 * s);
        ctx.lineTo(x + 12 * s, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#b5603a";
        ctx.beginPath();
        const h = DECOR.clay_cave.hole(x, y, s);
        ctx.ellipse(h.x - 1 * s, h.y, h.rx + 3 * s, h.ry + 2 * s, 0, 0, TAU);
        ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, TAU);
        ctx.fill("evenodd");
      },
    },
    idol(ctx, x, y, s, t) {
      const g = ctx.createLinearGradient(x - 20 * s, 0, x + 20 * s, 0);
      g.addColorStop(0, "#6f7a6a");
      g.addColorStop(0.5, "#a3ad9a");
      g.addColorStop(1, "#5c6658");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 18 * s, y);
      ctx.lineTo(x - 20 * s, y - 52 * s);
      ctx.quadraticCurveTo(x, y - 66 * s, x + 20 * s, y - 52 * s);
      ctx.lineTo(x + 18 * s, y);
      ctx.fill();
      ctx.fillStyle = "#3a4236";
      ctx.fillRect(x - 12 * s, y - 44 * s, 8 * s, 5 * s);
      ctx.fillRect(x + 4 * s, y - 44 * s, 8 * s, 5 * s);
      ctx.fillRect(x - 9 * s, y - 26 * s, 18 * s, 4 * s);
      const glow = 0.5 + 0.5 * Math.sin(t * 0.8);
      glowDot(ctx, x - 8 * s, y - 41 * s, 6 * s, "#7dffb0", 0.6 * glow);
      glowDot(ctx, x + 8 * s, y - 41 * s, 6 * s, "#7dffb0", 0.6 * glow);
      ctx.fillStyle = "rgba(80,150,60,0.75)";
      ctx.beginPath();
      ctx.ellipse(x - 10 * s, y - 56 * s, 12 * s, 4 * s, -0.3, 0, TAU);
      ctx.fill();
    },
    anemone: {
      // Bubble-tip anemone: a short column, the oral disc and a dome of swollen tentacles.
      // Clownfish nestle between the back and front tentacles.
      back(ctx, x, y, s, t) {
        ctx.fillStyle = "#7e3236";
        ctx.beginPath();
        ctx.moveTo(x - 13 * s, y);
        ctx.lineTo(x - 17 * s, y - 20 * s);
        ctx.lineTo(x + 17 * s, y - 20 * s);
        ctx.lineTo(x + 13 * s, y);
        ctx.fill();
        ctx.fillStyle = "#a4474a";
        ctx.fillRect(x - 12 * s, y - 19 * s, 7 * s, 18 * s);
        anemoneTentacles(ctx, x, y, s, t, true);
        ctx.fillStyle = "#c4606a";
        ctx.beginPath();
        ctx.ellipse(x, y - 20 * s, 18 * s, 5 * s, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#6e2a34";
        ctx.fillRect(x - 2 * s, y - 21 * s, 4 * s, 2 * s);
      },
      front(ctx, x, y, s, t) {
        anemoneTentacles(ctx, x, y, s, t, false);
      },
    },
    brain_coral(ctx, x, y, s) {
      const r = 22 * s;
      const g = ctx.createRadialGradient(
        x - r * 0.3,
        y - r * 0.9,
        r * 0.2,
        x,
        y - r * 0.5,
        r * 1.1,
      );
      g.addColorStop(0, "#f5d58a");
      g.addColorStop(1, "#b98a3a");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y - 2 * s, r, r * 0.85, 0, Math.PI, TAU);
      ctx.fill();
      ctx.strokeStyle = "rgba(120,80,30,0.55)";
      ctx.lineWidth = 1.4 * s;
      const rnd = prng(31);
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        let px = x + (rnd() - 0.5) * r * 1.4;
        let py = y - 4 * s - rnd() * r * 0.7;
        ctx.moveTo(px, py);
        for (let k = 0; k < 5; k++) {
          px += (rnd() - 0.5) * 8 * s;
          py += (rnd() - 0.5) * 5 * s;
          ctx.lineTo(px, Math.min(py, y - 3 * s));
        }
        ctx.stroke();
      }
    },
    staghorn(ctx, x, y, s, t) {
      ctx.lineCap = "round";
      const grow = (x0, y0, len, ang, w, d) => {
        const x1 = x0 + Math.cos(ang) * len;
        const y1 = y0 + Math.sin(ang) * len;
        ctx.strokeStyle = d % 2 ? "#d9a07a" : "#e8b48f";
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        if (d > 0) {
          grow(x1, y1, len * 0.75, ang - 0.45, w * 0.75, d - 1);
          grow(x1, y1, len * 0.7, ang + 0.4, w * 0.7, d - 1);
        } else {
          ctx.fillStyle = "#b8e0ff";
          ctx.beginPath();
          ctx.arc(x1, y1, w * 0.5 * (1 + 0.2 * Math.sin(t * 2 + x1)), 0, TAU);
          ctx.fill();
        }
      };
      grow(x, y, 26 * s, -Math.PI / 2, 6 * s, 3);
      grow(x - 8 * s, y, 18 * s, -Math.PI / 2 - 0.5, 5 * s, 2);
      grow(x + 8 * s, y, 18 * s, -Math.PI / 2 + 0.5, 5 * s, 2);
    },
    sea_fan(ctx, x, y, s, t) {
      const b = sway(t, x, 0.04);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b);
      ctx.strokeStyle = "#a83a6a";
      ctx.lineWidth = 1.2 * s;
      for (let i = 0; i < 28; i++) {
        const a = -Math.PI / 2 + (i / 27 - 0.5) * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -6 * s);
        ctx.quadraticCurveTo(
          Math.cos(a) * 40 * s,
          -6 * s + Math.sin(a) * 50 * s,
          Math.cos(a) * 60 * s,
          Math.sin(a) * 92 * s,
        );
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(220,90,140,0.7)";
      for (let r = 1; r < 7; r++) {
        ctx.beginPath();
        ctx.ellipse(0, -6 * s, r * 10 * s, r * 14 * s, 0, Math.PI + 0.35, TAU - 0.35);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = "#6a2a4a";
      ctx.fillRect(x - 3 * s, y - 8 * s, 6 * s, 8 * s);
    },
    rock_cave: {
      outline(x, y, s) {
        // Lumpy silhouette of three stacked boulders.
        const pts = [
          [-63, -10],
          [-64, -28],
          [-58, -48],
          [-42, -58],
          [-32, -78],
          [-10, -92],
          [12, -88],
          [30, -76],
          [46, -64],
          [60, -44],
          [65, -18],
          [62, -6],
        ];
        const p = new Path2D();
        p.moveTo(x - 57 * s, y + 2);
        for (const [px, py] of pts) p.lineTo(x + px * s, y + py * s);
        p.lineTo(x + 55 * s, y + 2);
        p.closePath();
        return p;
      },
      hole(x, y, s) {
        return { x: x - 6 * s, y: y - 24 * s, rx: 20 * s, ry: 18 * s };
      },
      back(ctx, x, y, s) {
        const h = DECOR.rock_cave.hole(x, y, s);
        ctx.fillStyle = "#1c222c";
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#07090e";
        ctx.beginPath();
        ctx.ellipse(h.x + 2 * s, h.y + 1 * s, h.rx * 0.78, h.ry * 0.74, 0, 0, TAU);
        ctx.fill();
      },
      front(ctx, x, y, s) {
        // Stacked live rock around a dark opening, crusted with coralline algae.
        const P = STONE.live;
        const outline = DECOR.rock_cave.outline(x, y, s);
        const h = DECOR.rock_cave.hole(x, y, s);
        const p = new Path2D();
        p.addPath(outline);
        p.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, TAU);
        ctx.save();
        ctx.clip(p, "evenodd");
        ctx.fillStyle = P.mid;
        ctx.fillRect(x - 70 * s, y - 100 * s, 140 * s, 104 * s);
        ctx.fillStyle = P.light;
        ctx.beginPath();
        ctx.moveTo(x - 70 * s, y - 100 * s);
        ctx.lineTo(x + 6 * s, y - 100 * s);
        ctx.lineTo(x - 18 * s, y - 62 * s);
        ctx.lineTo(x - 44 * s, y - 46 * s);
        ctx.lineTo(x - 70 * s, y - 30 * s);
        ctx.fill();
        ctx.fillStyle = P.dark;
        ctx.beginPath();
        ctx.moveTo(x + 30 * s, y - 100 * s);
        ctx.lineTo(x + 70 * s, y - 100 * s);
        ctx.lineTo(x + 70 * s, y + 4);
        ctx.lineTo(x + 30 * s, y + 4);
        ctx.lineTo(x + 40 * s, y - 50 * s);
        ctx.fill();
        // Seams between the stacked boulders.
        ctx.strokeStyle = "#3e3530";
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.moveTo(x - 64 * s, y - 50 * s);
        ctx.quadraticCurveTo(x - 30 * s, y - 60 * s, x - 6 * s, y - 52 * s);
        ctx.quadraticCurveTo(x + 24 * s, y - 44 * s, x + 30 * s, y - 70 * s);
        ctx.moveTo(x + 24 * s, y + 2);
        ctx.quadraticCurveTo(x + 18 * s, y - 24 * s, x + 32 * s, y - 48 * s);
        ctx.stroke();
        const rnd = prng(41);
        for (let i = 0; i < 14; i++) {
          const px = x + (rnd() - 0.5) * 110 * s;
          const py = y - rnd() * 86 * s;
          const pr = (3 + rnd() * 5) * s;
          const dx = (px - h.x) / (h.rx + pr);
          const dy = (py - h.y) / (h.ry + pr);
          if (dx * dx + dy * dy < 1) continue;
          ctx.fillStyle = ["#a8508a", "#c97aa8", "#7a4aa0", "#c8a07a"][i % 4];
          ctx.beginPath();
          ctx.ellipse(px, py, pr, pr * 0.6, rnd(), 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        // Dark lip around the opening.
        ctx.strokeStyle = "#2a2422";
        ctx.lineWidth = 2.5 * s;
        ctx.beginPath();
        ctx.ellipse(h.x, h.y, h.rx + 1 * s, h.ry + 1 * s, 0, Math.PI * 0.85, Math.PI * 2.15);
        ctx.stroke();
      },
    },
    live_rock(ctx, x, y, s) {
      // Live rock stacked into a reef wall, with coralline crusts and zoanthid polyps.
      const P = STONE.live;
      const o = { sides: 9, coralline: 5 };
      stone(ctx, x - 30 * s, y, 62 * s, 46 * s, P, 31, o);
      stone(ctx, x + 30 * s, y, 56 * s, 38 * s, P, 33, o);
      stone(ctx, x - 4 * s, y - 34 * s, 52 * s, 42 * s, P, 35, o);
      stone(ctx, x + 14 * s, y - 68 * s, 30 * s, 26 * s, P, 37, { sides: 7, coralline: 3 });
      const rnd = prng(39);
      for (let i = 0; i < 12; i++) {
        const px = x - 40 * s + rnd() * 80 * s;
        const py = y - 10 * s - rnd() * 60 * s;
        ctx.fillStyle = i % 3 ? "#5ad08a" : "#ff9a4a";
        ctx.fillRect(px, py, 2.4 * s, 2.4 * s);
        ctx.fillStyle = "#2a4a3a";
        ctx.fillRect(px + 0.8 * s, py + 0.8 * s, 0.8 * s, 0.8 * s);
      }
    },
    giant_clam(ctx, x, y, s, t) {
      const open = 0.5 + 0.5 * Math.sin(t * 0.4);
      ctx.fillStyle = "#d8d0bc";
      ctx.beginPath();
      ctx.ellipse(x, y - 4 * s, 22 * s, 9 * s, 0, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = "#2a7ad8";
      ctx.beginPath();
      ctx.ellipse(x, y - 6 * s, 19 * s, 3 + 6 * s * open, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(140,230,255,0.7)";
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(x - 14 * s + i * 5.6 * s, y - 7 * s - 3 * s * open, 1.4 * s, 0, TAU);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(x, y - 6 * s);
      ctx.scale(1, -0.4 - 0.4 * (1 - open));
      ctx.fillStyle = "#e8e0cc";
      ctx.beginPath();
      ctx.ellipse(0, 0, 22 * s, 18 * s, 0, 0, Math.PI);
      ctx.fill();
      ctx.restore();
      if (open > 0.6) {
        ctx.fillStyle = "#fbf7ff";
        ctx.beginPath();
        ctx.arc(x, y - 9 * s, 3.5 * s, 0, TAU);
        ctx.fill();
        glowDot(ctx, x, y - 9 * s, 10 * s, "#ffffff", (open - 0.6) * 1.5);
      }
    },
    glow_crystal(ctx, x, y, s) {
      const shards = [
        [-10, 34, -0.25],
        [0, 46, 0],
        [9, 30, 0.3],
        [16, 20, 0.5],
        [-16, 18, -0.5],
      ];
      for (const [dx, h, a] of shards) {
        ctx.save();
        ctx.translate(x + dx * s, y);
        ctx.rotate(a);
        const g = ctx.createLinearGradient(-5 * s, 0, 5 * s, 0);
        g.addColorStop(0, "#5a3fd0");
        g.addColorStop(0.5, "#b9a8ff");
        g.addColorStop(1, "#3f2aa0");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-5 * s, 0);
        ctx.lineTo(-5 * s, -h * s * 0.8);
        ctx.lineTo(0, -h * s);
        ctx.lineTo(5 * s, -h * s * 0.8);
        ctx.lineTo(5 * s, 0);
        ctx.fill();
        ctx.restore();
      }
    },
    tube_worms(ctx, x, y, s, t) {
      for (let i = 0; i < 7; i++) {
        const bx = x + (i - 3) * 6 * s;
        const h = (30 + ((i * 13) % 25)) * s;
        const b = sway(t + i, bx, 3 * s);
        ctx.strokeStyle = "#e8e2d4";
        ctx.lineWidth = 5 * s;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx, y);
        ctx.quadraticCurveTo(bx, y - h / 2, bx + b, y - h);
        ctx.stroke();
        const open = 0.6 + 0.4 * Math.sin(t * 0.7 + i * 1.3);
        ctx.fillStyle = "#e0263a";
        ctx.beginPath();
        ctx.ellipse(bx + b, y - h - 4 * s * open, 4.5 * s, 5 * s * open, 0, 0, TAU);
        ctx.fill();
      }
    },
    whale_bone(ctx, x, y, s) {
      ctx.lineCap = "round";
      ctx.strokeStyle = "#e7e0cf";
      ctx.lineWidth = 7 * s;
      ctx.beginPath();
      ctx.moveTo(x - 62 * s, y - 6 * s);
      ctx.quadraticCurveTo(x, y - 16 * s, x + 62 * s, y - 4 * s);
      ctx.stroke();
      ctx.lineWidth = 4.5 * s;
      for (let i = 0; i < 7; i++) {
        const bx = x - 48 * s + i * 15 * s;
        const h = (70 - Math.abs(i - 3) * 9) * s;
        ctx.strokeStyle = i % 2 ? "#d7d0bf" : "#e7e0cf";
        ctx.beginPath();
        ctx.moveTo(bx, y - 11 * s);
        ctx.bezierCurveTo(bx - 14 * s, y - h * 0.6, bx + 6 * s, y - h, bx + 20 * s, y - h * 0.85);
        ctx.stroke();
      }
      ctx.fillStyle = "#d9d2c0";
      ctx.beginPath();
      ctx.ellipse(x + 58 * s, y - 12 * s, 16 * s, 11 * s, -0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#1a1a24";
      ctx.beginPath();
      ctx.arc(x + 62 * s, y - 15 * s, 3.5 * s, 0, TAU);
      ctx.fill();
    },
    sea_lily(ctx, x, y, s, t) {
      const h = 64 * s;
      const b = sway(t, x, 5 * s);
      ctx.strokeStyle = "#c0a9e8";
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x, y - h / 2, x + b, y - h);
      ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i - 4.5) * 0.32 + Math.sin(t * 0.9 + i) * 0.12;
        const len = 26 * s;
        ctx.strokeStyle = i % 2 ? "#ffd27a" : "#ffb34a";
        ctx.lineWidth = 1.6 * s;
        ctx.beginPath();
        ctx.moveTo(x + b, y - h);
        const ex = x + b + Math.cos(a) * len;
        const ey = y - h + Math.sin(a) * len;
        ctx.quadraticCurveTo(
          x + b + Math.cos(a) * len * 0.5,
          y - h + Math.sin(a) * len * 0.3 - 6 * s,
          ex,
          ey,
        );
        ctx.stroke();
        for (let k = 1; k < 5; k++) {
          const px = x + b + Math.cos(a) * len * (k / 5);
          const py = y - h + Math.sin(a) * len * (k / 5) - 2 * s;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + 3 * s, py - 3 * s);
          ctx.stroke();
        }
      }
    },
    vent(ctx, x, y, s, t) {
      const g = ctx.createLinearGradient(x - 20 * s, 0, x + 20 * s, 0);
      g.addColorStop(0, "#2a2226");
      g.addColorStop(0.5, "#4a3a38");
      g.addColorStop(1, "#201a1c");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 30 * s, y);
      ctx.lineTo(x - 14 * s, y - 70 * s);
      ctx.lineTo(x - 8 * s, y - 92 * s);
      ctx.lineTo(x + 8 * s, y - 92 * s);
      ctx.lineTo(x + 16 * s, y - 64 * s);
      ctx.lineTo(x + 32 * s, y);
      ctx.fill();
      ctx.fillStyle = "#3a2e2e";
      ctx.beginPath();
      ctx.moveTo(x + 14 * s, y - 40 * s);
      ctx.lineTo(x + 30 * s, y - 52 * s);
      ctx.lineTo(x + 34 * s, y - 40 * s);
      ctx.lineTo(x + 22 * s, y - 20 * s);
      ctx.fill();
      // Glowing mineral cracks.
      const glow = 0.6 + 0.4 * Math.sin(t * 1.7);
      ctx.strokeStyle = `rgba(255,120,40,${0.7 * glow})`;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(x - 6 * s, y - 88 * s);
      ctx.lineTo(x - 2 * s, y - 60 * s);
      ctx.lineTo(x - 8 * s, y - 30 * s);
      ctx.moveTo(x + 4 * s, y - 70 * s);
      ctx.lineTo(x + 10 * s, y - 40 * s);
      ctx.stroke();
      glowDot(ctx, x, y - 92 * s, 18 * s, "#ff8a3a", 0.35 * glow);
      // Smoke plume.
      for (let i = 0; i < 9; i++) {
        const k = (t * 0.25 + i / 9) % 1;
        const py = y - 92 * s - k * 120 * s;
        const px = x + Math.sin(k * 6 + t) * 8 * s * k;
        ctx.fillStyle = `rgba(60,52,62,${0.22 * (1 - k)})`;
        ctx.beginPath();
        ctx.arc(px, py, (6 + k * 18) * s, 0, TAU);
        ctx.fill();
      }
    },
    relic(ctx, x, y, s, t) {
      const g = ctx.createLinearGradient(0, y - 70 * s, 0, y);
      g.addColorStop(0, "#4a5068");
      g.addColorStop(1, "#262a3c");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 22 * s, y);
      ctx.lineTo(x - 18 * s, y - 50 * s);
      ctx.quadraticCurveTo(x, y - 74 * s, x + 18 * s, y - 50 * s);
      ctx.lineTo(x + 22 * s, y);
      ctx.fill();
      const glow = 0.5 + 0.5 * Math.sin(t * 0.9);
      ctx.strokeStyle = `rgba(110,240,255,${0.5 + 0.5 * glow})`;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.arc(x, y - 44 * s, 9 * s, 0, TAU);
      ctx.moveTo(x, y - 35 * s);
      ctx.lineTo(x, y - 12 * s);
      ctx.moveTo(x - 8 * s, y - 22 * s);
      ctx.lineTo(x + 8 * s, y - 22 * s);
      ctx.stroke();
      glowDot(ctx, x, y - 44 * s, 20 * s, "#6ef0ff", 0.35 * glow);
    },
  };

  // Glow pass for decor that emits light (drawn additively after the night overlay).
  const DECOR_GLOW = {
    glow_crystal(ctx, x, y, s, t) {
      glowDot(ctx, x, y - 26 * s, 42 * s, "#a890ff", 0.35 + 0.15 * Math.sin(t * 1.3));
    },
    tube_worms(ctx, x, y, s, t) {
      glowDot(ctx, x, y - 40 * s, 30 * s, "#ff4a5a", 0.18 + 0.08 * Math.sin(t));
    },
    sea_lily(ctx, x, y, s, t) {
      glowDot(ctx, x, y - 64 * s, 34 * s, "#ffc35a", 0.25 + 0.1 * Math.sin(t * 0.8));
    },
    vent(ctx, x, y, s, t) {
      glowDot(ctx, x, y - 70 * s, 50 * s, "#ff7a2a", 0.22 + 0.08 * Math.sin(t * 1.7));
    },
    relic(ctx, x, y, s, t) {
      glowDot(ctx, x, y - 44 * s, 36 * s, "#6ef0ff", 0.25 + 0.15 * Math.sin(t * 0.9));
    },
    idol(ctx, x, y, s, t) {
      glowDot(ctx, x, y - 41 * s, 20 * s, "#7dffb0", 0.2 + 0.1 * Math.sin(t * 0.8));
    },
    chest(ctx, x, y, s, t) {
      const open = Math.max(0, Math.sin(t * 0.35)) ** 6;
      if (open > 0.05) glowDot(ctx, x, y - 22 * s, 26 * s, "#ffe08a", 0.5 * open);
    },
  };
  DECOR_GLOW.golden_chest = DECOR_GLOW.chest;

  // Bounding size used for hit testing and slot previews (in units of s).
  const DECOR_BOX = { S: { w: 44, h: 40 }, M: { w: 60, h: 100 }, L: { w: 120, h: 110 } };

  // Growth state of the item being drawn: g 0..1 from sprout to mature, bloom 0..1 while it
  // flowers. Plants read it to add leaves and flowers; other living decor (coral) just scales.
  const MATURE = { g: 1, bloom: 0, seed: 0 };
  let look = MATURE;
  const GROWS_BY_ITSELF = new Set([
    "vallisneria",
    "anubias",
    "moss_ball",
    "java_fern",
    "sword_plant",
    "ludwigia",
    "hairgrass",
    "monte_carlo",
    "rotala",
  ]);

  function drawDecor(ctx, id, x, y, s, t, pass, state) {
    const d = DECOR[id];
    if (!d) return;
    look = state || MATURE;
    if (typeof d === "function") {
      if (pass === "back") return;
      if (look.g < 1 && !GROWS_BY_ITSELF.has(id)) {
        const k = 0.4 + 0.6 * look.g;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(k, k);
        d(ctx, 0, 0, s, t);
        ctx.restore();
      } else d(ctx, x, y, s, t);
      look = MATURE;
      return;
    }
    if (pass === "back" || pass === "all") d.back(ctx, x, y, s, t);
    if (pass === "front" || pass === "all") d.front(ctx, x, y, s, t);
  }

  function decorHole(id, x, y, s) {
    const d = DECOR[id];
    return d?.hole ? d.hole(x, y, s) : null;
  }

  function decorOutline(id, x, y, s) {
    const d = DECOR[id];
    return d?.outline ? d.outline(x, y, s) : null;
  }

  function drawDecorGlow(ctx, id, x, y, s, t) {
    if (DECOR_GLOW[id]) DECOR_GLOW[id](ctx, x, y, s, t);
  }

  root.AquaArtDecor = {
    DECOR_BOX,
    sway,
    glowDot,
    drawDecor,
    drawDecorGlow,
    decorHole,
    decorOutline,
  };
})(typeof self !== "undefined" ? self : this);
