/*
 * Aquarium art: procedural vector drawing for fish, decor, backgrounds and effects.
 *
 * Everything is drawn with Canvas 2D paths so it stays crisp at any widget size.
 * Fish bodies are pre-rendered into small sprites (cached per species/variant/size);
 * only fins and tails are drawn live so they can move. Coordinates are CSS pixels.
 *
 * The drawing is split by subject into ordered scripts: art-kit.js, art-biomes.js, art-fish.js,
 * art-decor.js, then this file with the coins, algae, eggs, food and shop previews.
 */
((root) => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded as a classic script, not a module
  "use strict";

  const { TAU, rgba, shade, artPixel, prng, setArtPixel } = root.AquaArtKit;
  const B = root.AquaArtBiomes;
  const { SPECIAL, speciesArt, drawFish, drawEel, FISH, palette, drawFishGlow } = root.AquaArtFish;
  const { DECOR_BOX, decorHole, decorOutline, drawDecor, drawDecorGlow, glowDot } =
    root.AquaArtDecor;

  // ── Items & effects ────────────────────────────────────────────────

  // Coin size and colour grow with value so piles read at a glance.
  function drawCoin(ctx, x, y, r, t, value) {
    const tier = value >= 500 ? 3 : value >= 100 ? 2 : value >= 20 ? 1 : 0;
    const colors = [
      ["#ffe27a", "#e0a81e", "#9c6c08"],
      ["#fff0a8", "#f2b824", "#a5700a"],
      ["#d6fbff", "#5fd7f0", "#16809a"],
      ["#ffd6f6", "#e86ad0", "#8a1f78"],
    ][tier];
    const spin = Math.cos(t * 2.2);
    const w = r * (0.35 + 0.65 * Math.abs(spin));
    ctx.fillStyle = colors[2];
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.12, w, r, 0, 0, TAU);
    ctx.fill();
    const g = ctx.createLinearGradient(x - w, y - r, x + w, y + r);
    g.addColorStop(0, colors[0]);
    g.addColorStop(1, colors[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, w, r, 0, 0, TAU);
    ctx.fill();
    if (w > r * 0.5) {
      ctx.strokeStyle = rgba(colors[2], 0.5);
      ctx.lineWidth = Math.max(0.8, r * 0.12);
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.62, r * 0.62, 0, 0, TAU);
      ctx.stroke();
    }
    const glint = (t * 0.7 + x * 0.01) % 2.5;
    if (glint < 0.4) {
      const a = 1 - glint / 0.4;
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.4 - r * 0.5, y - r * 0.6);
      ctx.lineTo(x + w * 0.4 + r * 0.5, y - r * 0.6);
      ctx.moveTo(x + w * 0.4, y - r * 1.1);
      ctx.lineTo(x + w * 0.4, y - r * 0.1);
      ctx.stroke();
    }
  }

  // Algae smear on the front glass: soft green blotch made of overlapping puffs.
  /*
   * Algae film stuck on the front glass: a flat, lumpy patch with darker spots and a few
   * hair-like strands. Each scrub (hp) shrinks and fades it.
   */
  function drawAlgae(ctx, x, y, r, hp, max, seed, t) {
    const rnd = prng(seed);
    const k = 0.5 + 0.5 * (hp / max);
    const R = r * (0.6 + 0.4 * k);
    ctx.save();
    // Lumpy outline.
    const n = 11;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const d = R * (0.7 + rnd() * 0.35);
      pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85]);
    }
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % n];
      if (i === 0) ctx.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
      else ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    const [fx, fy] = pts[0];
    const [sx, sy] = pts[1];
    ctx.quadraticCurveTo(fx, fy, (fx + sx) / 2, (fy + sy) / 2);
    ctx.fillStyle = `rgba(78,128,46,${0.42 * k})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(150,196,90,${0.35 * k})`;
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.stroke();
    // Darker colonies inside the film.
    ctx.fillStyle = `rgba(46,92,30,${0.45 * k})`;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(
        x + (rnd() - 0.5) * R * 1.1,
        y + (rnd() - 0.5) * R * 0.9,
        R * (0.1 + rnd() * 0.14),
        R * (0.08 + rnd() * 0.1),
        rnd() * TAU,
        0,
        TAU,
      );
      ctx.fill();
    }
    // Strands drifting a little in the current.
    ctx.strokeStyle = `rgba(110,170,70,${0.4 * k})`;
    ctx.lineWidth = Math.max(0.8, r * 0.035);
    ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const a = rnd() * TAU;
      const bx = x + Math.cos(a) * R * 0.75;
      const by = y + Math.sin(a) * R * 0.65;
      const len = R * (0.14 + rnd() * 0.16);
      const sway = Math.sin(t * 1.2 + i + seed) * len * 0.25;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(
        bx + Math.cos(a) * len * 0.6 + sway,
        by + Math.sin(a) * len * 0.6,
        bx + Math.cos(a) * len + sway * 1.5,
        by + Math.sin(a) * len + len * 0.2,
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDebris(ctx, x, y, r, seed) {
    const rnd = prng(seed);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = ["#5a4630", "#6e5a3a", "#4a3a28", "#7a6a48"][i % 4];
      ctx.beginPath();
      ctx.ellipse(
        x + (rnd() - 0.5) * r * 2,
        y - rnd() * r * 0.4,
        r * (0.25 + rnd() * 0.3),
        r * (0.15 + rnd() * 0.15),
        rnd() * 3,
        0,
        TAU,
      );
      ctx.fill();
    }
  }

  function drawEggs(ctx, x, y, r, ready, t, m) {
    if (m) return drawShopEgg(ctx, x, y, r, ready, t, m === 2);
    const rnd = prng(Math.round(x * 31));
    for (let i = 0; i < 9; i++) {
      const ex = x + (rnd() - 0.5) * r * 1.8;
      const ey = y + (rnd() - 0.5) * r;
      const g = ctx.createRadialGradient(ex - r * 0.08, ey - r * 0.08, 0, ex, ey, r * 0.26);
      g.addColorStop(0, "rgba(255,255,240,0.95)");
      g.addColorStop(1, ready ? "rgba(255,200,120,0.85)" : "rgba(230,220,190,0.75)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.24, 0, TAU);
      ctx.fill();
      if (ready) {
        ctx.fillStyle = "#222";
        ctx.beginPath();
        ctx.arc(ex + r * 0.05, ey, r * 0.06, 0, TAU);
        ctx.fill();
      }
    }
    if (ready) glowDot(ctx, x, y, r * 1.6, "#fff2b0", 0.25 + 0.15 * Math.sin(t * 3));
  }

  // A single bought egg resting on the sand, rocking gently once it is ready to hatch.
  function drawShopEgg(ctx, x, y, r, ready, t, gold) {
    const rock = ready ? Math.sin(t * 6) * 0.12 * Math.max(0, Math.sin(t * 1.3)) : 0;
    ctx.save();
    ctx.translate(x, y + r * 0.2);
    ctx.rotate(rock);
    const h = r * 0.95;
    const w = r * 0.7;
    const g = ctx.createRadialGradient(-w * 0.3, -h * 0.5, 0, 0, -h * 0.3, h * 1.1);
    if (gold) {
      g.addColorStop(0, "#fff6c8");
      g.addColorStop(0.5, "#f5c542");
      g.addColorStop(1, "#a8741a");
    } else {
      g.addColorStop(0, "#fffdf4");
      g.addColorStop(1, "#d9cca8");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.bezierCurveTo(w, -h, w, 0, w * 0.95, -h * 0.05);
    ctx.bezierCurveTo(w * 0.9, h * 0.3, -w * 0.9, h * 0.3, -w * 0.95, -h * 0.05);
    ctx.bezierCurveTo(-w, 0, -w, -h, 0, -h);
    ctx.fill();
    if (!gold) {
      ctx.fillStyle = "rgba(90,140,160,0.55)";
      for (const [dx, dy, dr] of [
        [-0.3, -0.55, 0.09],
        [0.25, -0.35, 0.07],
        [-0.1, -0.15, 0.06],
        [0.35, -0.7, 0.05],
      ]) {
        ctx.beginPath();
        ctx.arc(dx * w * 1.4, dy * h, dr * r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    if (gold || ready)
      glowDot(
        ctx,
        x,
        y - r * 0.2,
        r * 1.8,
        gold ? "#ffd75a" : "#fff2b0",
        (gold ? 0.3 : 0.2) + 0.15 * Math.sin(t * 3),
      );
  }

  const FOOD_COLORS = {
    flakes: ["#f2a03a", "#e8d24a", "#d8603a"],
    pellets: ["#a8642e", "#8f5426"],
    worms: ["#c8283a", "#a01e30"],
    brine: ["#ff8a6a", "#ffb08a"],
    krill: ["#ff5a3a", "#ffa07a"],
  };

  function drawFood(ctx, kind, x, y, r, seed, t) {
    const cols = FOOD_COLORS[kind] || FOOD_COLORS.flakes;
    ctx.fillStyle = cols[seed % cols.length];
    if (kind === "flakes") {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 1.5 + seed);
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.3);
      ctx.lineTo(r * 0.6, -r * 0.7);
      ctx.lineTo(r, r * 0.4);
      ctx.lineTo(-r * 0.4, r * 0.6);
      ctx.fill();
      ctx.restore();
    } else if (kind === "worms") {
      ctx.strokeStyle = cols[0];
      ctx.lineWidth = r * 0.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x, y - r * Math.sin(t * 4 + seed), x + r, y);
      ctx.stroke();
    } else if (kind === "brine" || kind === "krill") {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.45, Math.sin(t * 3 + seed) * 0.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#222";
      ctx.fillRect(x + r * 0.5, y - r * 0.2, r * 0.25, r * 0.25);
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.75, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.25, 0, TAU);
      ctx.fill();
    }
  }

  function drawBubble(ctx, x, y, r) {
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = Math.max(0.6, r * 0.18);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, TAU);
    ctx.fill();
  }

  // Play toy: a glowing light ball.
  function drawToy(ctx, x, y, r, t) {
    glowDot(ctx, x, y, r * 3.2, "#fff3a0", 0.45 + 0.15 * Math.sin(t * 6));
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(1, "#ffcf3a");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  /*
   * Render a small preview of a species or decor item into a data URL, used in the shop
   * and Fishdex. Results are cached.
   */
  const previewCache = new Map();

  const PREVIEW_PIXELS = 56;

  // Snap anti-aliased edges to whole pixels; translucent areas keep one partial alpha step.
  function hardenEdges(ctx, w, h) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 3; i < d.length; i += 4) {
      const a = d[i];
      if (a === 0 || a === 255) continue;
      d[i] = a < 90 ? 0 : a > 200 ? 255 : 170;
    }
    ctx.putImageData(img, 0, 0);
  }

  function preview(kind, id, variant, size, opts) {
    const silhouette = opts?.silhouette;
    const key = `${kind}|${id}|${variant}|${size}|${silhouette ? 1 : 0}`;
    if (previewCache.has(key)) return previewCache.get(key);
    // Previews are pixel art too: a small grid the page scales up with image-rendering: pixelated.
    const dpr = PREVIEW_PIXELS / size;
    const canvas = document.createElement("canvas");
    canvas.width = PREVIEW_PIXELS;
    canvas.height = PREVIEW_PIXELS;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = false;
    const tankPx = artPixel();
    setArtPixel(1 / dpr);
    if (kind === "fish") {
      const art = speciesArt(id);
      if (id === "moray") {
        const pts = [];
        for (let i = 0; i < 16; i++)
          pts.push({
            x: size * 0.85 - i * size * 0.05,
            y: size * 0.5 + Math.sin(i * 0.7) * size * 0.08,
          });
        drawEel(ctx, variant, pts, size * 0.06, { phase: 1 });
      } else {
        // Big veil tails reach far behind the body, so shrink those fish and shift them forward.
        const tail = Math.max(1, art.tailSize || 0);
        const L = (size * 0.62 * Math.min(1.25, Math.max(0.8, art.len))) / (1 + (tail - 1) * 1.6);
        const x = id === "jelly" ? 0.5 : 0.56 + (tail - 1) * 0.6;
        ctx.translate(size * x, size * (id === "jelly" ? 0.4 : SPECIAL[id] ? 0.66 : 0.52));
        drawFish(ctx, id, variant, L, { phase: 1.2, effort: 0, dpr });
      }
    } else if (kind === "decor") {
      const box = DECOR_BOX[opts.size];
      const s = Math.min((size * 0.9) / box.w, (size * 0.9) / box.h);
      drawDecor(ctx, id, size / 2, size * 0.94, s, 1, "all");
    }
    setArtPixel(tankPx);
    hardenEdges(ctx, PREVIEW_PIXELS, PREVIEW_PIXELS);
    if (silhouette) {
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "rgba(20,40,60,0.55)";
      ctx.fillRect(0, 0, size, size);
    }
    const url = canvas.toDataURL();
    previewCache.set(key, url);
    return url;
  }

  root.AquaArt = {
    setArtPixel,
    hardenEdges,
    BIOMES: B.BIOMES,
    SAND_TOP: B.SAND_TOP,
    FISH,
    SPECIAL,
    DECOR_BOX,
    speciesArt,
    palette,
    rgba,
    shade,
    drawBackground: B.drawBackground,
    drawRays: B.drawRays,
    drawCaustics: B.drawCaustics,
    drawFish,
    drawFishGlow,
    drawEel,
    drawDecor,
    drawDecorGlow,
    decorHole,
    decorOutline,
    drawCoin,
    drawAlgae,
    drawDebris,
    drawEggs,
    drawFood,
    drawBubble,
    drawToy,
    glowDot,
    preview,
  };
})(typeof self !== "undefined" ? self : this);
