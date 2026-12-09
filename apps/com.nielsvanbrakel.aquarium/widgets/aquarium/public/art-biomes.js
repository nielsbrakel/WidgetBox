/*
 * Aquarium art: the tank backgrounds of each biome, light rays and caustics.
 */
((root) => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded as a classic script, not a module
  "use strict";

  const { TAU, rgba, prng, strSeed } = root.AquaArtKit;

  // ── Biomes ─────────────────────────────────────────────────────────

  const BIOMES = {
    pond: {
      top: "#7fd3d0",
      mid: "#3a9fae",
      deep: "#1d5e72",
      sand: "#dcc08a",
      sandDark: "#b39461",
      pebbles: ["#c9b089", "#a98f6a", "#e6d3ad", "#8f7b5f"],
      haze: "rgba(58,159,174,0.22)",
      silhouette: "#2a7e86",
      rays: 0.16,
    },
    amazon: {
      top: "#a7c48a",
      mid: "#5f8d63",
      deep: "#2a4a38",
      sand: "#8a6a45",
      sandDark: "#5e472e",
      pebbles: ["#7a5c3c", "#9b7a50", "#5a4330", "#b58d5a"],
      haze: "rgba(95,141,99,0.24)",
      silhouette: "#3c6446",
      rays: 0.12,
      leafLitter: true,
    },
    reef: {
      top: "#7fd8f5",
      mid: "#2f9fd8",
      deep: "#145a9c",
      sand: "#f2e8cf",
      sandDark: "#d4c39b",
      pebbles: ["#efe2c4", "#fbf5e6", "#d9c7a0", "#f6c9b5"],
      haze: "rgba(47,159,216,0.2)",
      silhouette: "#2a7cb8",
      rays: 0.2,
    },
    abyss: {
      top: "#1d3460",
      mid: "#0f1f42",
      deep: "#050b1e",
      sand: "#2a2f45",
      sandDark: "#181b2c",
      pebbles: ["#343a55", "#262b40", "#41476a", "#1e2236"],
      haze: "rgba(15,31,66,0.3)",
      silhouette: "#14244a",
      rays: 0.05,
      snow: true,
      dark: true,
    },
  };

  const SAND_TOP = 0.8;

  /*
   * Static background: water gradient, far silhouettes and the sand bed. Rendered once into
   * an offscreen canvas per size/biome.
   */
  function drawBackground(ctx, W, H, biomeId) {
    const b = BIOMES[biomeId];
    const sandY = H * SAND_TOP;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, b.top);
    g.addColorStop(0.45, b.mid);
    g.addColorStop(1, b.deep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Surface shimmer line.
    const sg = ctx.createLinearGradient(0, 0, 0, H * 0.06);
    sg.addColorStop(0, "rgba(255,255,255,0.35)");
    sg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H * 0.06);

    const rnd = prng(strSeed(biomeId));
    // Far silhouettes: soft hills and plant shapes in the water colour.
    ctx.fillStyle = rgba(b.silhouette, b.dark ? 0.5 : 0.45);
    ctx.beginPath();
    ctx.moveTo(0, sandY);
    for (let x = 0; x <= W; x += W / 8) {
      ctx.quadraticCurveTo(x + W / 16, sandY - H * (0.08 + rnd() * 0.12), x + W / 8, sandY);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    ctx.strokeStyle = rgba(b.silhouette, 0.5);
    ctx.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const x = rnd() * W;
      const h = H * (0.12 + rnd() * 0.22);
      ctx.lineWidth = 2 + rnd() * 3;
      ctx.beginPath();
      ctx.moveTo(x, sandY + 2);
      ctx.quadraticCurveTo(
        x + (rnd() - 0.5) * 30,
        sandY - h * 0.6,
        x + (rnd() - 0.5) * 20,
        sandY - h,
      );
      ctx.stroke();
    }

    // Sand bed with a soft rim and depth gradient.
    const sandG = ctx.createLinearGradient(0, sandY, 0, H);
    sandG.addColorStop(0, b.sand);
    sandG.addColorStop(1, b.sandDark);
    ctx.fillStyle = sandG;
    ctx.beginPath();
    ctx.moveTo(0, sandY + 4);
    for (let x = 0; x <= W; x += W / 6) {
      ctx.quadraticCurveTo(x + W / 12, sandY - 3 + rnd() * 6, x + W / 6, sandY + 2 + rnd() * 4);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(0, sandY + 2, W, 2);

    // Grains and pebbles.
    for (let i = 0; i < 220; i++) {
      const x = rnd() * W;
      const y = sandY + 6 + rnd() ** 0.8 * (H - sandY - 6);
      ctx.fillStyle = rgba(b.pebbles[i % b.pebbles.length], 0.55);
      ctx.fillRect(x, y, 1.2, 1.2);
    }
    for (let i = 0; i < 26; i++) {
      const x = rnd() * W;
      const y = sandY + 8 + rnd() * (H - sandY - 10);
      const r = 1.5 + rnd() * 3 * (y / H);
      ctx.fillStyle = b.pebbles[i % b.pebbles.length];
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.3, r, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.beginPath();
      ctx.ellipse(x - r * 0.3, y - r * 0.35, r * 0.5, r * 0.3, 0, 0, TAU);
      ctx.fill();
    }
    if (b.leafLitter) {
      for (let i = 0; i < 16; i++) {
        const x = rnd() * W;
        const y = sandY + 6 + rnd() * (H - sandY - 8);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rnd() * TAU);
        ctx.fillStyle = ["#7a4a22", "#9b5f2a", "#5e3a1c"][i % 3];
        ctx.beginPath();
        ctx.ellipse(0, 0, 5 + rnd() * 4, 2 + rnd() * 1.5, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Animated god rays from the surface.
  function drawRays(ctx, W, H, biomeId, t, light) {
    const b = BIOMES[biomeId];
    const alpha = b.rays * light;
    // Dim rays vanish under the night overlay but still cost a full blend pass.
    if (alpha < 0.01 || light < 0.35) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 5; i++) {
      const x = W * (0.1 + i * 0.21) + Math.sin(t * 0.13 + i * 1.7) * W * 0.04;
      const w = W * (0.05 + 0.03 * Math.sin(t * 0.21 + i));
      const a = alpha * (0.6 + 0.4 * Math.sin(t * 0.3 + i * 2.1));
      const g = ctx.createLinearGradient(0, 0, 0, H * SAND_TOP);
      g.addColorStop(0, `rgba(255,255,240,${a})`);
      g.addColorStop(1, "rgba(255,255,240,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.4, 0);
      ctx.lineTo(x + w * 0.4, 0);
      ctx.lineTo(x + w * 1.6 + W * 0.06, H * SAND_TOP);
      ctx.lineTo(x - w * 0.2 + W * 0.06, H * SAND_TOP);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Caustic light dancing on the sand.
  function drawCaustics(ctx, W, H, t, light) {
    if (light < 0.05) return;
    const sandY = H * SAND_TOP;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = `rgba(255,255,230,${0.07 * light})`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 12; i++) {
      const x = ((i * 97 + t * 8 * (i % 2 ? 1 : -1)) % (W + 40)) - 20;
      const y = sandY + 8 + ((i * 37) % Math.max(1, H - sandY - 12));
      const r = 6 + (i % 4) * 3 + Math.sin(t + i) * 2;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.8, r * 0.45, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  root.AquaArtBiomes = { BIOMES, SAND_TOP, drawBackground, drawRays, drawCaustics };
})(typeof self !== "undefined" ? self : this);
