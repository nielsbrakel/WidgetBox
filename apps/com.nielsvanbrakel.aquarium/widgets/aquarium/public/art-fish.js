/*
 * Aquarium art: fish definitions, their sprites, fins and tails, and the special bodies
 * (eel, rays, jellies and the like).
 */
((root) => {
  "use strict";

  const { TAU, rgba, shade, mix, artPixel, ink, inkWidth, SMALL_FISH, prng, strSeed } =
    root.AquaArtKit;

  // ── Fish definitions ───────────────────────────────────────────────

  /*
   * Generic fish shape parameters (relative to body length L):
   *  len   body length multiplier against the base fish size
   *  top/belly  body height above/below the midline
   *  nose  0 blunt .. 1 pointed
   *  tail  fan | fork | veil | round | double | lunate
   *  dorsal/anal  none | small | tall | long | sail | fringe | double
   *  pattern  see drawPattern
   * pal: three colour variants matching catalog VARIANTS.
   */
  const FISH = {
    guppy: {
      len: 0.66,
      top: 0.16,
      belly: 0.18,
      nose: 0.6,
      tail: "veil",
      tailSize: 0.4,
      dorsal: "flag",
      anal: "small",
      pattern: "tailspots",
      pal: [
        { body: "#b8c6cc", belly: "#eef3f3", fin: "#ff8a3d", accent: "#2f8cff" },
        { body: "#9fbf6c", belly: "#e2efc8", fin: "#e8c63a", accent: "#2e4a26", pattern: "snake" },
        { body: "#f4e8e4", belly: "#ffffff", fin: "#ff5d73", accent: "#ffffff", eye: "#d0283c" },
      ],
    },
    danio: {
      len: 0.56,
      top: 0.11,
      belly: 0.12,
      nose: 0.7,
      tail: "fork",
      tailSize: 0.42,
      dorsal: "small",
      anal: "small",
      pattern: "stripesH",
      pal: [
        { body: "#efe6bd", belly: "#fbf7e6", fin: "#e9dfb0", accent: "#2d58ad" },
        { body: "#efe3b0", belly: "#fbf7e6", fin: "#e9dfb0", accent: "#4b3b26", pattern: "spots" },
        { body: "#ff7ac0", belly: "#ffd6ec", fin: "#ff9ccf", accent: "#c4007a", glow: "#ff7ac0" },
      ],
    },
    white_cloud: {
      len: 0.5,
      top: 0.12,
      belly: 0.12,
      nose: 0.65,
      tail: "fork",
      tailSize: 0.4,
      dorsal: "small",
      anal: "small",
      pattern: "line",
      pal: [
        { body: "#7f8458", belly: "#e6dcc0", fin: "#e0503a", accent: "#f2d24a" },
        { body: "#e2c05a", belly: "#fff2c4", fin: "#ff7a4a", accent: "#fff6cc" },
        { body: "#d8d2c8", belly: "#f6f2ea", fin: "#f0b0a0", accent: "#ffffff" },
      ],
    },
    platy: {
      len: 0.6,
      top: 0.2,
      belly: 0.2,
      nose: 0.4,
      tail: "fan",
      tailSize: 0.45,
      dorsal: "small",
      anal: "small",
      pattern: "none",
      pal: [
        { body: "#ff6d2e", belly: "#ffb46b", fin: "#ff8f3c", accent: "#d94a1a" },
        { body: "#ffc93c", belly: "#fff0b0", fin: "#ffd56a", accent: "#1b1b1b", pattern: "mickey" },
        { body: "#f4f4f2", belly: "#ffffff", fin: "#26262b", accent: "#26262b", pattern: "panda" },
      ],
    },
    goldfish: {
      len: 0.9,
      top: 0.3,
      belly: 0.3,
      nose: 0.3,
      tail: "double",
      tailSize: 0.5,
      dorsal: "tall",
      anal: "small",
      young: {
        body: "#8a7444",
        belly: "#c8b07a",
        fin: "#9a8456",
        accent: "#6a5630",
        tailFin: "#9a8456",
      },
      pattern: "scales",
      pal: [
        { body: "#ff8a1c", belly: "#ffc874", fin: "#ffa640", accent: "#e06a08" },
        {
          body: "#f4efe7",
          belly: "#ffffff",
          fin: "#f7d9c4",
          accent: "#ff7b1c",
          accent2: "#262626",
          pattern: "calico",
        },
        { body: "#2b2c35", belly: "#4a4b57", fin: "#3a3b46", accent: "#1b1c23", eye: "#111" },
      ],
    },
    neon: {
      len: 0.5,
      top: 0.14,
      belly: 0.13,
      nose: 0.6,
      tail: "fork",
      tailSize: 0.38,
      dorsal: "small",
      anal: "small",
      pattern: "neon",
      pal: [
        {
          body: "#6f8196",
          belly: "#e6edf3",
          fin: "#d6e2ec",
          accent: "#22d8ff",
          accent2: "#ff2d4f",
          glow: "#22d8ff",
        },
        {
          body: "#c9b98a",
          belly: "#f2ecd6",
          fin: "#e8dcb6",
          accent: "#ffd23d",
          accent2: "#ff7a2d",
          glow: "#ffd23d",
        },
        {
          body: "#c8d4e0",
          belly: "#f6fbff",
          fin: "#e8f2fa",
          accent: "#e9fdff",
          accent2: "#7fe9ff",
          glow: "#bff6ff",
        },
      ],
    },
    ember: {
      len: 0.4,
      top: 0.14,
      belly: 0.14,
      nose: 0.55,
      tail: "fork",
      tailSize: 0.38,
      dorsal: "small",
      anal: "small",
      pattern: "none",
      pal: [
        { body: "#ff5418", belly: "#ff8a4c", fin: "#ff6a30", accent: "#c43a10" },
        { body: "#ff3a2a", belly: "#ff8a6a", fin: "#ff5a3a", accent: "#a01a10" },
        { body: "#ffb03a", belly: "#ffd890", fin: "#ffc060", accent: "#d08010" },
      ],
    },
    cory: {
      len: 0.6,
      top: 0.24,
      belly: 0.13,
      nose: 0.25,
      tail: "fork",
      tailSize: 0.4,
      dorsal: "tall",
      anal: "small",
      pattern: "spots",
      barbels: true,
      pal: [
        { body: "#b9a487", belly: "#e9dcc4", fin: "#cdbb9c", accent: "#5a4a3a" },
        { body: "#f1ede4", belly: "#ffffff", fin: "#e7e2d8", accent: "#1f1f24", pattern: "panda" },
        { body: "#f5ddcf", belly: "#fff1e8", fin: "#f7e2d6", accent: "#f0c6b4", eye: "#d0283c" },
      ],
    },
    angelfish: {
      len: 0.72,
      top: 0.3,
      belly: 0.3,
      nose: 0.55,
      tail: "fan",
      tailSize: 0.4,
      dorsal: "tall",
      anal: "tall",
      feelers: true,
      pattern: "bars",
      pal: [
        { body: "#e2e5e8", belly: "#f7f8f9", fin: "#d5d9de", accent: "#2b2b31" },
        { body: "#f2f2f2", belly: "#ffffff", fin: "#e3e3e3", accent: "#1f1f24", pattern: "marble" },
        { body: "#ffd56e", belly: "#fff0c4", fin: "#ffe39a", accent: "#ffb733", pattern: "none" },
      ],
    },
    betta: {
      len: 0.66,
      top: 0.17,
      belly: 0.17,
      nose: 0.5,
      tail: "veil",
      tailSize: 0.6,
      dorsal: "small",
      anal: "long",
      pattern: "none",
      pal: [
        { body: "#c41a2e", belly: "#e0414f", fin: "#d81f37", accent: "#5a0b3e" },
        {
          body: "#f6f2ef",
          belly: "#ffffff",
          fin: "#ff7b2e",
          accent: "#262626",
          accent2: "#ff7b2e",
          pattern: "calico",
        },
        { body: "#c7cdd4", belly: "#e8ecf0", fin: "#d31d2a", accent: "#9aa3ad", pattern: "scales" },
      ],
    },
    pleco: {
      len: 0.95,
      top: 0.15,
      belly: 0.09,
      nose: 0.2,
      tail: "fork",
      tailSize: 0.42,
      dorsal: "sail",
      anal: "small",
      pattern: "spots",
      sucker: true,
      pal: [
        { body: "#6b5a3e", belly: "#8a7656", fin: "#5e4f37", accent: "#d9c79a" },
        { body: "#f2d9b8", belly: "#fbecd8", fin: "#ecd0ab", accent: "#fffaf0", eye: "#d0283c" },
        { body: "#f0f0ec", belly: "#ffffff", fin: "#e8e8e4", accent: "#1d1d22", pattern: "zebra" },
      ],
    },
    discus: {
      len: 0.86,
      top: 0.42,
      belly: 0.42,
      nose: 0.25,
      tail: "fan",
      tailSize: 0.3,
      dorsal: "fringe",
      anal: "fringe",
      young: { body: "#8a6a48", belly: "#b89870", fin: "#8a6a48", accent: "#5a4028" },
      pattern: "wavy",
      pal: [
        { body: "#c8572c", belly: "#e07a46", fin: "#b5482a", accent: "#3fc7dc" },
        { body: "#f4e9d4", belly: "#fffaf0", fin: "#f0d8b0", accent: "#e0452c", pattern: "pepper" },
        { body: "#2a7ad1", belly: "#5aa3e8", fin: "#2468b5", accent: "#9ae6ff" },
      ],
    },
    chromis: {
      len: 0.5,
      top: 0.19,
      belly: 0.16,
      nose: 0.5,
      tail: "fork",
      tailSize: 0.5,
      dorsal: "small",
      anal: "small",
      pattern: "shimmer",
      pal: [
        { body: "#62dcbc", belly: "#c4fff0", fin: "#8ff0d4", accent: "#bffcff" },
        { body: "#3d8dff", belly: "#a9d0ff", fin: "#69a9ff", accent: "#d4ecff" },
        { body: "#ffd25a", belly: "#fff1bf", fin: "#ffe28a", accent: "#fff8dc" },
      ],
    },
    clownfish: {
      len: 0.58,
      top: 0.21,
      belly: 0.19,
      nose: 0.35,
      tail: "round",
      tailSize: 0.36,
      dorsal: "double",
      anal: "small",
      pattern: "clown",
      pal: [
        {
          body: "#ff7a1a",
          belly: "#ff9a45",
          fin: "#ff8526",
          accent: "#ffffff",
          accent2: "#1a1a1f",
        },
        {
          body: "#ff7a1a",
          belly: "#ff9a45",
          fin: "#ff8526",
          accent: "#ffffff",
          accent2: "#1a1a1f",
          pattern: "snowflake",
        },
        {
          body: "#1d1e26",
          belly: "#2b2c36",
          fin: "#24252e",
          accent: "#f2f2f2",
          accent2: "#ff7a1a",
          pattern: "clown",
        },
      ],
    },
    gramma: {
      len: 0.58,
      top: 0.17,
      belly: 0.16,
      nose: 0.55,
      tail: "fork",
      tailSize: 0.42,
      dorsal: "long",
      anal: "small",
      pattern: "split",
      pal: [
        { body: "#8a3fd1", belly: "#a865e6", fin: "#9b50dd", accent: "#ffd23a" },
        { body: "#ff5f3d", belly: "#ff8a64", fin: "#ff7350", accent: "#ffd23a" },
        { body: "#cdd8e8", belly: "#eef3fa", fin: "#dbe4f0", accent: "#ffffff" },
      ],
    },
    tang: {
      len: 0.95,
      top: 0.32,
      belly: 0.3,
      nose: 0.5,
      tail: "lunate",
      tailSize: 0.42,
      dorsal: "long",
      anal: "long",
      young: {
        body: "#ffd42a",
        belly: "#ffe680",
        fin: "#ffcc1a",
        accent: "#3a8ad8",
        tailFin: "#ffcc1a",
      },
      pattern: "tang",
      pal: [
        {
          body: "#1f6fe0",
          belly: "#3d8cf0",
          fin: "#1a5fc4",
          accent: "#101423",
          tailFin: "#ffd400",
        },
        {
          body: "#ffd60a",
          belly: "#ffe45c",
          fin: "#ffcc00",
          accent: "#ffffff",
          pattern: "none",
          tailFin: "#ffd60a",
        },
        {
          body: "#5ab4ff",
          belly: "#8ccaff",
          fin: "#ffd400",
          accent: "#1b2340",
          pattern: "powder",
          tailFin: "#5ab4ff",
        },
      ],
    },
    lantern: {
      len: 0.5,
      top: 0.14,
      belly: 0.15,
      nose: 0.4,
      tail: "fork",
      tailSize: 0.42,
      dorsal: "small",
      anal: "small",
      pattern: "photophores",
      bigEye: true,
      pal: [
        { body: "#5f7aa3", belly: "#9ab0cf", fin: "#7d95ba", accent: "#67e8ff", glow: "#67e8ff" },
        { body: "#8a5f52", belly: "#c19484", fin: "#a77a6a", accent: "#ff9a3d", glow: "#ff9a3d" },
        {
          body: "#5a5f99",
          belly: "#8d92c4",
          fin: "#7378b0",
          accent: "#9dff7a",
          accent2: "#ff7ae8",
          glow: "#b8ffa0",
        },
      ],
    },
    hatchet: {
      len: 0.46,
      top: 0.1,
      belly: 0.42,
      nose: 0.5,
      tail: "fork",
      tailSize: 0.34,
      dorsal: "small",
      anal: "small",
      pattern: "silver",
      bigEye: true,
      pal: [
        { body: "#b8c7d9", belly: "#e6eef7", fin: "#c9d6e6", accent: "#8fdcff", glow: "#8fdcff" },
        { body: "#e5c36a", belly: "#fff0c0", fin: "#efd590", accent: "#ffe9a3", glow: "#ffd76a" },
        { body: "#2c3a57", belly: "#4a5d82", fin: "#3a4b6d", accent: "#4f8bff", glow: "#4f8bff" },
      ],
    },
    angler: {
      len: 1.05,
      top: 0.32,
      belly: 0.34,
      nose: 0.05,
      tail: "round",
      tailSize: 0.32,
      dorsal: "small",
      anal: "small",
      pattern: "spots",
      lure: true,
      teeth: true,
      pal: [
        { body: "#3a2f3f", belly: "#4b3e50", fin: "#332838", accent: "#4f4255", glow: "#9fffe0" },
        { body: "#1a1f3a", belly: "#262c4f", fin: "#161a33", accent: "#2b3260", glow: "#6aa8ff" },
        { body: "#e8e0f0", belly: "#f7f2fb", fin: "#ddd3e8", accent: "#cfc3dc", glow: "#ffd36b" },
      ],
    },
  };

  // Special body types use dedicated drawers but share the palette structure.
  const SPECIAL = {
    snail: {
      len: 0.48,
      pal: [
        { body: "#e8c69a", shell: "#a8662e", accent: "#5e3417" },
        { body: "#f4dfb0", shell: "#f0b62e", accent: "#a87512" },
        { body: "#f1ece4", shell: "#f6f1ea", accent: "#cfc4b4" },
      ],
    },
    shrimp: {
      len: 0.6,
      pal: [
        { body: "#ffd84a", accent: "#e8262e", accent2: "#ffffff" },
        { body: "#e01e2a", accent: "#ff6a5a", accent2: "#ffd0c8" },
        { body: "#e9f4ff", accent: "#bcd8f0", accent2: "#ffffff", ghost: true },
      ],
    },
    isopod: {
      len: 0.72,
      pal: [
        { body: "#cbbba3", accent: "#9e8d75" },
        { body: "#c8576b", accent: "#953d50" },
        { body: "#f2eef7", accent: "#d2c9e0" },
      ],
    },
    moray: {
      len: 3.2,
      pal: [
        { body: "#8c9c34", belly: "#c9c86a", accent: "#4c5a1c" },
        { body: "#f0e6d6", belly: "#ffffff", accent: "#5b3b22", pattern: "bands" },
        { body: "#d5dbe6", belly: "#f3f6fa", accent: "#b6bfcf" },
      ],
    },
    jelly: {
      len: 0.9,
      pal: [
        { body: "#a8c8ff", accent: "#d8e6ff", glow: "#a8c8ff" },
        { body: "#c7a8ff", accent: "#8affd8", accent2: "#ff9ae0", glow: "#c0b0ff" },
        { body: "#ff6a86", accent: "#ffc2cf", glow: "#ff6a86" },
      ],
    },
  };

  function speciesArt(id) {
    return FISH[id] || SPECIAL[id];
  }

  function palette(id, variant) {
    const a = speciesArt(id);
    return a.pal[variant] || a.pal[0];
  }

  // ── Generic fish drawing ───────────────────────────────────────────

  function bodyPath(L, def) {
    const top = def.top * L;
    const bot = def.belly * L;
    const nx = L * 0.5;
    const tx = -L * 0.38;
    const ty = Math.min(top, bot) * 0.32;
    const n = def.nose;
    const p = new Path2D();
    p.moveTo(nx, bot * 0.05);
    p.bezierCurveTo(
      nx - L * (0.05 + 0.1 * (1 - n)),
      -top * (0.6 + 0.4 * (1 - n)),
      L * 0.18,
      -top,
      0,
      -top,
    );
    p.bezierCurveTo(-L * 0.18, -top, -L * 0.3, -ty * 1.4, tx, -ty);
    p.lineTo(tx, ty);
    p.bezierCurveTo(-L * 0.3, ty * 1.4, -L * 0.18, bot, 0, bot);
    p.bezierCurveTo(
      L * 0.2,
      bot,
      nx - L * (0.04 + 0.1 * (1 - n)),
      bot * (0.55 + 0.4 * (1 - n)),
      nx,
      bot * 0.05,
    );
    p.closePath();
    return p;
  }

  function drawPattern(ctx, def, pal, L, seed) {
    const top = def.top * L;
    const bot = def.belly * L;
    const pattern = pal.pattern || def.pattern;
    const rnd = prng(seed);
    const small = L < SMALL_FISH;
    switch (pattern) {
      case "stripesH": {
        ctx.fillStyle = pal.accent;
        for (let i = -1; i <= 2; i++) {
          const y = i * (top + bot) * 0.17;
          const w = small ? L * 0.05 : L * 0.026;
          ctx.fillRect(-L * 0.45, y - w / 2, L * 0.88, w);
        }
        break;
      }
      case "line":
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-L * 0.42, -top * 0.22, L * 0.85, Math.max(artPixel(), top * 0.24));
        break;
      case "neon": {
        ctx.fillStyle = pal.accent2;
        ctx.beginPath();
        ctx.rect(-L * 0.42, 0, L * 0.45, bot);
        ctx.fill();
        ctx.fillStyle = pal.accent;
        ctx.fillRect(-L * 0.42, -top * 0.28, L * 0.85, top * (small ? 0.4 : 0.3));
        break;
      }
      case "spots": {
        ctx.fillStyle = pal.accent;
        for (let i = 0, n = small ? 7 : 18; i < n; i++) {
          const x = (rnd() - 0.5) * L * 0.85;
          const y = (rnd() - 0.55) * (top + bot);
          ctx.beginPath();
          ctx.arc(x, y, L * ((small ? 0.04 : 0.015) + rnd() * 0.02), 0, TAU);
          ctx.fill();
        }
        break;
      }
      case "snake": {
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = L * (small ? 0.04 : 0.018);
        for (let i = 0; i < 9; i++) {
          ctx.beginPath();
          ctx.arc(-L * 0.4 + i * L * 0.1, (i % 2 ? 1 : -1) * top * 0.2, L * 0.05, 0, Math.PI * 1.4);
          ctx.stroke();
        }
        break;
      }
      case "tailspots":
        ctx.fillStyle = rgba(pal.accent, 0.6);
        ctx.beginPath();
        ctx.ellipse(-L * 0.22, top * 0.1, L * 0.07, top * 0.35, 0, 0, TAU);
        ctx.fill();
        break;
      case "mickey":
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(-L * 0.32, 0, L * 0.06, 0, TAU);
        ctx.arc(-L * 0.36, -L * 0.06, L * 0.035, 0, TAU);
        ctx.arc(-L * 0.36, L * 0.06, L * 0.035, 0, TAU);
        ctx.fill();
        break;
      case "panda":
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.ellipse(L * 0.3, -top * 0.15, L * 0.08, top * 0.55, 0.2, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-L * 0.3, 0, L * 0.09, (top + bot) * 0.35, 0, 0, TAU);
        ctx.fill();
        break;
      case "scales": {
        if (small) break;
        ctx.strokeStyle = rgba(pal.accent, 0.45);
        ctx.lineWidth = Math.max(0.6, L * 0.012);
        const r = L * 0.05;
        for (let x = -L * 0.3; x < L * 0.3; x += r * 1.3) {
          for (let y = -top; y < bot; y += r * 1.2) {
            ctx.beginPath();
            ctx.arc(x + ((y / r) % 2 ? r * 0.6 : 0), y, r, -0.9, 0.9);
            ctx.stroke();
          }
        }
        break;
      }
      case "calico": {
        const colors = [pal.accent, pal.accent2 || pal.accent];
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = colors[i % 2];
          ctx.beginPath();
          ctx.ellipse(
            (rnd() - 0.5) * L * 0.8,
            (rnd() - 0.5) * (top + bot),
            L * (0.04 + rnd() * 0.07),
            L * (0.03 + rnd() * 0.05),
            rnd() * 3,
            0,
            TAU,
          );
          ctx.fill();
        }
        break;
      }
      case "bars":
        ctx.fillStyle = rgba(pal.accent, 0.85);
        for (const x of [0.22, -0.02, -0.25]) {
          ctx.fillRect(L * x - L * 0.025, -top * 1.4, L * 0.05, (top + bot) * 1.4);
        }
        break;
      case "marble":
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = L * 0.04;
        ctx.lineCap = "round";
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo((rnd() - 0.5) * L, (rnd() - 0.5) * top * 2);
          ctx.bezierCurveTo(
            (rnd() - 0.5) * L,
            (rnd() - 0.5) * top * 2,
            (rnd() - 0.5) * L,
            (rnd() - 0.5) * top * 2,
            (rnd() - 0.5) * L,
            (rnd() - 0.5) * top * 2,
          );
          ctx.stroke();
        }
        break;
      case "zebra":
        ctx.fillStyle = pal.accent;
        for (let i = 0; i < 7; i++) {
          const x = -L * 0.38 + i * L * 0.13;
          ctx.beginPath();
          ctx.moveTo(x, -top * 1.2);
          ctx.lineTo(x + L * 0.05, -top * 1.2);
          ctx.lineTo(x + L * 0.09, bot * 1.2);
          ctx.lineTo(x + L * 0.04, bot * 1.2);
          ctx.fill();
        }
        break;
      case "wavy":
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = L * 0.022;
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath();
          for (let x = -L * 0.4; x <= L * 0.42; x += L * 0.04) {
            const y = i * top * 0.24 + Math.sin(x / (L * 0.06) + i) * L * 0.015;
            if (x === -L * 0.4) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        break;
      case "pepper":
        ctx.fillStyle = pal.accent;
        for (let i = 0, n = small ? 14 : 60, d = small ? 0.045 : 0.018; i < n; i++) {
          ctx.fillRect((rnd() - 0.5) * L * 0.9, (rnd() - 0.5) * (top + bot), L * d, L * d);
        }
        break;
      case "shimmer": {
        const g = ctx.createLinearGradient(-L / 2, -top, L / 2, bot);
        g.addColorStop(0, rgba(pal.accent, 0));
        g.addColorStop(0.5, rgba(pal.accent, 0.5));
        g.addColorStop(1, rgba(pal.accent, 0));
        ctx.fillStyle = g;
        ctx.fillRect(-L / 2, -top, L, top + bot);
        break;
      }
      case "clown":
      case "snowflake": {
        const xs = [0.27, 0.0, -0.3];
        ctx.lineWidth = L * 0.022;
        xs.forEach((x, i) => {
          const w = L * (i === 2 ? 0.05 : 0.08);
          ctx.fillStyle = pal.accent;
          ctx.strokeStyle = pal.accent2;
          ctx.beginPath();
          if (pattern === "snowflake") {
            ctx.ellipse(
              L * x,
              (rnd() - 0.5) * top * 0.4,
              w * (1.2 + rnd() * 0.8),
              top * 1.3,
              (rnd() - 0.5) * 0.6,
              0,
              TAU,
            );
          } else {
            ctx.ellipse(L * x, 0, w, top * 1.3, 0, 0, TAU);
          }
          ctx.fill();
          ctx.stroke();
        });
        if (pal.body === "#1d1e26") {
          ctx.fillStyle = pal.accent2;
          ctx.beginPath();
          ctx.ellipse(L * 0.45, 0, L * 0.12, top, 0, 0, TAU);
          ctx.fill();
        }
        break;
      }
      case "split": {
        const g = ctx.createLinearGradient(L * 0.1, 0, -L * 0.15, 0);
        g.addColorStop(0, rgba(pal.accent, 0));
        g.addColorStop(1, pal.accent);
        ctx.fillStyle = g;
        ctx.fillRect(-L * 0.5, -top * 1.2, L * 0.62, (top + bot) * 1.3);
        break;
      }
      case "tang":
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.moveTo(L * 0.28, -top * 0.55);
        ctx.bezierCurveTo(L * 0.05, -top * 0.95, -L * 0.25, -top * 0.5, -L * 0.36, -top * 0.05);
        ctx.bezierCurveTo(-L * 0.2, -top * 0.2, -L * 0.05, top * 0.15, L * 0.1, top * 0.05);
        ctx.bezierCurveTo(-L * 0.05, -top * 0.3, L * 0.15, -top * 0.3, L * 0.28, -top * 0.55);
        ctx.fill();
        break;
      case "powder":
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.ellipse(L * 0.42, 0, L * 0.1, top * 0.9, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(L * 0.38, bot * 0.55, L * 0.08, bot * 0.35, 0, 0, TAU);
        ctx.fill();
        break;
      case "photophores":
        ctx.fillStyle = pal.accent;
        for (let i = 0, n = small ? 5 : 8; i < n; i++) {
          ctx.beginPath();
          ctx.arc(L * 0.3 - i * L * (0.72 / n), bot * 0.6, L * (small ? 0.04 : 0.026), 0, TAU);
          ctx.fill();
        }
        break;
      case "silver": {
        const g = ctx.createLinearGradient(0, -top, 0, bot);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,255,255,0.45)");
        g.addColorStop(1, "rgba(255,255,255,0.1)");
        ctx.fillStyle = g;
        ctx.fillRect(-L / 2, -top, L, top + bot);
        ctx.fillStyle = pal.accent;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(L * 0.2 - i * L * 0.08, bot * 0.75, L * 0.02, 0, TAU);
          ctx.fill();
        }
        break;
      }
      default:
        break;
    }
  }

  // Pre-rendered static body (shape, gradient, pattern, eye) for one species/variant/size.
  const spriteCache = new Map();

  function bodySprite(id, variant, L, dpr, stage) {
    const key = `${id}|${variant}|${Math.round(L * 2)}|${dpr}|${stage ?? 2}`;
    let sprite = spriteCache.get(key);
    if (sprite) return sprite;
    const def = FISH[id];
    const pal = stagePalette(def, def.pal[variant] || def.pal[0], stage);
    const top = def.top * L;
    const bot = def.belly * L;
    const pad = Math.ceil(L * 0.1) + 2;
    const w = Math.ceil(L + pad * 2);
    const h = Math.ceil(top + bot + pad * 2);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * dpr);
    canvas.height = Math.ceil(h * dpr);
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    c.translate(pad + L / 2, pad + top);
    const body = bodyPath(L, def);
    const g = c.createLinearGradient(0, -top, 0, bot);
    g.addColorStop(0, shade(pal.body, -0.18));
    g.addColorStop(0.45, pal.body);
    g.addColorStop(1, pal.belly);
    c.fillStyle = g;
    c.fill(body);
    c.save();
    c.clip(body);
    drawPattern(c, def, pal, L, strSeed(id + variant));
    // Soft top highlight and bottom shadow give the body volume.
    const hl = c.createRadialGradient(L * 0.1, -top * 0.45, 0, L * 0.1, -top * 0.45, L * 0.45);
    hl.addColorStop(0, "rgba(255,255,255,0.35)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = hl;
    c.fillRect(-L / 2, -top, L, top + bot);
    const sh = c.createLinearGradient(0, 0, 0, bot);
    sh.addColorStop(0.6, "rgba(0,0,0,0)");
    sh.addColorStop(1, "rgba(0,0,0,0.18)");
    c.fillStyle = sh;
    c.fillRect(-L / 2, 0, L, bot);
    c.restore();
    c.lineWidth = inkWidth(L);
    c.strokeStyle = ink(pal.body);
    c.stroke(body);

    // Gill line.
    c.strokeStyle = rgba(shade(pal.body, -0.4), 0.35);
    c.lineWidth = Math.max(0.5, L * 0.012);
    c.beginPath();
    c.arc(L * 0.22, 0, Math.min(top, bot) * 0.75, -1.1, 1.1);
    c.stroke();

    if (def.teeth) {
      c.fillStyle = "#1a0d14";
      c.beginPath();
      c.moveTo(L * 0.5, -top * 0.1);
      c.lineTo(L * 0.2, bot * 0.25);
      c.lineTo(L * 0.48, bot * 0.5);
      c.closePath();
      c.fill();
      c.fillStyle = "#f4f0e6";
      for (let i = 0; i < 5; i++) {
        const x = L * (0.46 - i * 0.05);
        c.beginPath();
        c.moveTo(x, -top * 0.06 + i * bot * 0.05);
        c.lineTo(x - L * 0.015, bot * 0.12 + i * bot * 0.05);
        c.lineTo(x - L * 0.03, -top * 0.04 + i * bot * 0.05);
        c.fill();
      }
    }

    // Eye.
    const eyeR = Math.max(artPixel() * 0.8, L * (def.bigEye ? 0.07 : 0.045));
    const ex = L * (def.teeth ? 0.25 : 0.33);
    const ey = -top * 0.28;
    // A real fish eye: a thin metallic iris around a large dark pupil, with one glint.
    c.fillStyle = pal.eye ? shade(pal.eye, 0.4) : "#c9b57a";
    c.beginPath();
    c.arc(ex, ey, eyeR, 0, TAU);
    c.fill();
    c.fillStyle = pal.eye || "#101014";
    c.beginPath();
    c.arc(ex + eyeR * 0.1, ey, eyeR * 0.72, 0, TAU);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.fillRect(ex + eyeR * 0.15, ey - eyeR * 0.55, artPixel(), artPixel());

    if (def.barbels || def.sucker) {
      c.strokeStyle = rgba(shade(pal.body, -0.3), 0.8);
      c.lineWidth = Math.max(0.5, L * 0.012);
      c.beginPath();
      c.moveTo(L * 0.47, bot * 0.2);
      c.quadraticCurveTo(L * 0.55, bot * 0.5, L * 0.5, bot * 0.75);
      c.stroke();
    }

    sprite = { canvas, w, h, ox: pad + L / 2, oy: pad + top };
    if (spriteCache.size > 300) spriteCache.clear();
    spriteCache.set(key, sprite);
    return sprite;
  }

  function finPath(ctx, kind, L, top, bot, wave, upper) {
    const s = upper ? -1 : 1;
    const base = upper ? top : bot;
    ctx.beginPath();
    switch (kind) {
      case "small":
        ctx.moveTo(L * 0.12, s * base * 0.9);
        ctx.quadraticCurveTo(
          -L * 0.02,
          s * (base + L * 0.1),
          -L * 0.14 + wave,
          s * (base + L * 0.06),
        );
        ctx.lineTo(-L * 0.12, s * base * 0.8);
        break;
      case "flag":
        ctx.moveTo(L * 0.05, s * base * 0.9);
        ctx.quadraticCurveTo(
          -L * 0.12,
          s * (base + L * 0.16),
          -L * 0.3 + wave,
          s * (base + L * 0.1),
        );
        ctx.lineTo(-L * 0.2, s * base * 0.6);
        break;
      case "tall":
        ctx.moveTo(L * 0.16, s * base * 0.9);
        ctx.bezierCurveTo(
          L * 0.05,
          s * (base + L * 0.18),
          -L * 0.1,
          s * (base + L * 0.32),
          -L * 0.26 + wave,
          s * (base + L * 0.34),
        );
        ctx.quadraticCurveTo(-L * 0.15, s * (base + L * 0.1), -L * 0.18, s * base * 0.7);
        break;
      case "long":
        ctx.moveTo(L * 0.15, s * base * 0.9);
        ctx.bezierCurveTo(
          -L * 0.05,
          s * (base + L * 0.22),
          -L * 0.28,
          s * (base + L * 0.18),
          -L * 0.36 + wave * 1.4,
          s * (base + L * 0.1),
        );
        ctx.quadraticCurveTo(-L * 0.3, s * base * 0.8, -L * 0.24, s * base * 0.5);
        break;
      case "sail":
        ctx.moveTo(L * 0.25, s * base * 0.9);
        ctx.quadraticCurveTo(
          L * 0.15,
          s * (base + L * 0.3),
          -L * 0.15 + wave,
          s * (base + L * 0.18),
        );
        ctx.lineTo(-L * 0.1, s * base * 0.8);
        break;
      case "fringe":
        ctx.moveTo(L * 0.35, s * base * 0.55);
        ctx.quadraticCurveTo(0, s * (base + L * 0.14), -L * 0.38 + wave, s * base * 0.3);
        ctx.lineTo(-L * 0.3, s * base * 0.4);
        ctx.quadraticCurveTo(0, s * base * 1.02, L * 0.3, s * base * 0.6);
        break;
      case "double":
        ctx.moveTo(L * 0.18, s * base * 0.9);
        ctx.lineTo(L * 0.05, s * (base + L * 0.1));
        ctx.lineTo(-L * 0.02, s * base * 0.9);
        ctx.quadraticCurveTo(-L * 0.12, s * (base + L * 0.12), -L * 0.24 + wave, s * base * 0.7);
        break;
      default:
        return false;
    }
    ctx.closePath();
    return true;
  }

  function drawTail(ctx, kind, size, top, pal, wave, L) {
    const T = L * size;
    const fin = pal.tailFin || pal.fin;
    ctx.fillStyle = rgba(fin, 0.8);
    ctx.strokeStyle = ink(fin);
    ctx.lineWidth = inkWidth(L);
    ctx.beginPath();
    const h = Math.max(top * 0.9, T * 0.55);
    switch (kind) {
      case "fork":
        ctx.moveTo(0, -top * 0.25);
        ctx.quadraticCurveTo(-T * 0.5, -h * 0.5, -T, -h + wave);
        ctx.quadraticCurveTo(-T * 0.55, 0, -T, h + wave);
        ctx.quadraticCurveTo(-T * 0.5, h * 0.5, 0, top * 0.25);
        break;
      case "lunate":
        ctx.moveTo(0, -top * 0.25);
        ctx.quadraticCurveTo(-T * 0.6, -h * 0.4, -T, -h * 1.1 + wave);
        ctx.quadraticCurveTo(-T * 0.45, 0, -T, h * 1.1 + wave);
        ctx.quadraticCurveTo(-T * 0.6, h * 0.4, 0, top * 0.25);
        break;
      case "round":
        ctx.moveTo(0, -top * 0.3);
        ctx.bezierCurveTo(-T * 0.6, -h * 0.9, -T * 1.2, -h * 0.4 + wave, -T * 1.1, wave);
        ctx.bezierCurveTo(-T * 1.2, h * 0.4 + wave, -T * 0.6, h * 0.9, 0, top * 0.3);
        break;
      case "veil":
        ctx.moveTo(0, -top * 0.3);
        ctx.bezierCurveTo(
          -T * 0.4,
          -h * 0.9,
          -T * 0.9,
          -h * 1.0 + wave,
          -T * 1.05,
          -h * 0.6 + wave * 1.6,
        );
        ctx.quadraticCurveTo(-T * 1.15, wave * 2, -T * 1.05, h * 0.6 + wave * 1.6);
        ctx.bezierCurveTo(-T * 0.9, h * 1.0 + wave, -T * 0.4, h * 0.9, 0, top * 0.3);
        break;
      case "double":
        ctx.moveTo(0, -top * 0.25);
        ctx.bezierCurveTo(-T * 0.5, -h * 1.1, -T * 1.1, -h * 0.9 + wave, -T, -h * 0.15 + wave);
        ctx.quadraticCurveTo(-T * 0.7, wave * 0.5, -T * 0.95, h * 0.2 + wave);
        ctx.bezierCurveTo(-T * 1.1, h * 0.95 + wave, -T * 0.5, h * 1.1, 0, top * 0.25);
        break;
      default:
        ctx.moveTo(0, -top * 0.3);
        ctx.quadraticCurveTo(-T * 0.7, -h, -T, -h * 0.8 + wave);
        ctx.quadraticCurveTo(-T * 0.85, wave, -T, h * 0.8 + wave);
        ctx.quadraticCurveTo(-T * 0.7, h, 0, top * 0.3);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Fin rays.
    ctx.strokeStyle = rgba(shade(fin, -0.3), 0.6);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * top * 0.1);
      ctx.lineTo(-T * 0.85, i * h * 0.32 + wave);
      ctx.stroke();
    }
  }

  /*
   * Draw a fish of length L centred at the origin, facing +x.
   * o.phase drives tail and fin motion, o.effort 0..1 scales the beat amplitude.
   */
  /*
   * Life stages. Fry are pale and see-through with big eyes; juveniles are halfway to the
   * adult colours. Species with a distinct juvenile dress (def.young) wear it while young,
   * such as the yellow juvenile blue tang or bronze goldfish fry.
   */
  const FRY_TINT = "#d9d6c4";

  function stagePalette(def, pal, stage) {
    if (stage == null || stage >= 2) return pal;
    const young = def.young || null;
    const k = stage === 1 ? 0.45 : 0;
    const out = {};
    for (const key of Object.keys(pal)) {
      const v = pal[key];
      if (typeof v !== "string" || v[0] !== "#") {
        out[key] = v;
        continue;
      }
      const base = young?.[key] || mix(v, FRY_TINT, stage === 0 ? 0.55 : 0.25);
      out[key] = young ? mix(base, v, k) : base;
    }
    return out;
  }

  /*
   * Fish only a few art pixels long are drawn pixel by pixel, like a hand-made sprite: a
   * profile of the body, the tail, the one marking that identifies the species and a single
   * eye pixel. Shapes smoothed at that size turn into blobs.
   */
  const TINY_FISH = 15;

  function drawTinyFish(ctx, def, pal, L, o) {
    const p = artPixel();
    const n = Math.max(4, Math.round(L / p));
    const H = Math.max(2, Math.round(n * (def.top + def.belly) * 0.95));
    const mid = Math.round(H * (def.top / (def.top + def.belly)));
    const tailN = Math.max(2, Math.round(n * 0.25));
    const x0 = -n / 2;
    const flick = Math.sin(o.phase) > 0.35 ? 1 : Math.sin(o.phase) < -0.35 ? -1 : 0;
    const px = (i, j, c) => {
      ctx.fillStyle = c;
      ctx.fillRect((x0 + i) * p, (j - mid) * p, p, p);
    };
    // Tail: a fork or fan that opens away from the body and flicks with the beat.
    const tailCol = rgba(pal.tailFin || pal.fin, 0.75);
    for (let i = 0; i < tailN; i++) {
      const spread = Math.round(((tailN - i) / tailN) * H * 0.4 * Math.max(0.8, def.tailSize * 2));
      const dy = i === 0 ? flick : 0;
      for (let j = -spread; j <= spread; j++) {
        if (def.tail === "fork" || def.tail === "lunate")
          if (Math.abs(j) < spread - 1 && i === 0 && spread > 1) continue;
        px(i, mid + j + dy, tailCol);
      }
    }
    // Body profile: blunt at the tail root, full at the shoulder, tapering to the nose.
    const bodyN = n - tailN;
    const cols = [];
    for (let i = 0; i < bodyN; i++) {
      const t = (i + 0.5) / bodyN;
      const prof =
        t < 0.62
          ? 0.45 + 0.55 * Math.sin((t / 0.62) * (Math.PI / 2))
          : Math.sqrt(1 - ((t - 0.62) / 0.42) ** 2);
      const up = Math.max(1, Math.round(def.top * n * 0.95 * prof));
      const dn = Math.max(1, Math.round(def.belly * n * 0.95 * prof));
      cols.push([up, dn]);
      for (let j = -up; j < dn; j++) {
        const c =
          j < -up + 1
            ? shade(pal.body, -0.25)
            : j < 0
              ? pal.body
              : j < dn - 1
                ? pal.belly
                : shade(pal.belly, -0.15);
        px(tailN + i, mid + j, c);
      }
    }
    // Dorsal fin: one or two pixels above the back.
    if (def.dorsal && def.dorsal !== "none" && bodyN > 5) {
      const di = Math.round(bodyN * 0.42);
      const tall = def.dorsal === "tall" || def.dorsal === "sail" ? 2 : 1;
      for (let k = 0; k < tall; k++) px(tailN + di - k, mid - cols[di][0] - 1 - k, pal.fin);
      px(tailN + di - 1, mid - cols[di - 1][0] - 1, pal.fin);
    }
    if ((def.anal === "tall" || def.anal === "long") && bodyN > 5) {
      const ai = Math.round(bodyN * 0.35);
      px(tailN + ai, mid + cols[ai][1], pal.fin);
      px(tailN + ai - 1, mid + cols[ai - 1][1] + 1, pal.fin);
    }
    // Species marking.
    const run = (j, from, to, c) => {
      for (let i = Math.floor(bodyN * from); i < Math.ceil(bodyN * to); i++)
        if (j >= -cols[i][0] && j < cols[i][1]) px(tailN + i, mid + j, c);
    };
    const bar = (t, c) => {
      const i = Math.min(bodyN - 1, Math.round(bodyN * t));
      for (let j = -cols[i][0]; j < cols[i][1]; j++) px(tailN + i, mid + j, c);
    };
    switch (pal.pattern || def.pattern) {
      case "neon":
        run(-1, 0.05, 0.92, pal.accent);
        run(0, 0, 0.5, pal.accent2);
        run(1, 0, 0.5, pal.accent2);
        break;
      case "stripesH":
      case "zebra":
        run(-1, 0, 0.85, pal.accent);
        if (H > 3) run(1, 0, 0.75, pal.accent);
        break;
      case "line":
        run(-1, 0, 0.9, pal.accent);
        break;
      case "spots":
      case "pepper":
        for (let i = 1; i < bodyN - 1; i += 2)
          px(tailN + i, mid - (i % 3 === 0 ? 1 : 0), pal.accent);
        break;
      case "mickey":
        px(tailN, mid, pal.accent);
        px(tailN + 1, mid - 1, pal.accent);
        break;
      case "silver":
        run(-1, 0.05, 0.9, "#f4f8ff");
        break;
      case "clown":
      case "snowflake":
        bar(0.72, "#ffffff");
        bar(0.38, "#ffffff");
        break;
      case "bars":
        bar(0.3, pal.accent);
        bar(0.6, pal.accent);
        break;
      case "split":
        for (let i = 0; i < Math.round(bodyN * 0.5); i++)
          for (let j = -cols[i][0]; j < cols[i][1]; j++) px(tailN + i, mid + j, pal.accent);
        break;
      case "tang":
        run(-1, 0.1, 0.7, pal.accent);
        break;
      case "photophores":
        for (let i = 1; i < bodyN - 1; i += 2)
          px(tailN + i, mid + cols[i][1] - 1, pal.glow || pal.accent);
        break;
      default:
        break;
    }
    // Eye: one dark pixel with a pale ring when there is room.
    const ei = tailN + bodyN - Math.max(2, Math.round(bodyN * 0.18));
    const ej = mid - Math.max(0, Math.round(cols[bodyN - 2][0] * 0.45));
    if (n >= 10) px(ei - 1, ej, mix(pal.body, "#ffffff", 0.5));
    px(ei, ej, o.stage === 0 ? "#05060a" : "#0b0c10");
    if (o.stage === 0 && n >= 7) px(ei, ej - 1, "#05060a");
  }

  function drawFish(ctx, id, variant, L, o) {
    if (SPECIAL[id]) return SPECIAL_DRAW[id](ctx, variant, L, o);
    const def = FISH[id];
    const pal = stagePalette(def, def.pal[variant] || def.pal[0], o.stage);
    if (L / artPixel() < TINY_FISH) {
      ctx.save();
      if (o.stage === 0) ctx.globalAlpha *= 0.8;
      drawTinyFish(ctx, def, pal, L, o);
      ctx.restore();
      return;
    }
    const top = def.top * L;
    const bot = def.belly * L;
    const wave = Math.sin(o.phase) * L * (0.035 + 0.05 * o.effort);
    const finWave = Math.sin(o.phase * 0.7 + 1) * L * 0.03;
    ctx.save();
    ctx.rotate(Math.sin(o.phase) * 0.03 * (0.5 + o.effort));
    // Dorsal and anal fins sit behind the body.
    ctx.fillStyle = rgba(pal.fin, 0.8);
    ctx.strokeStyle = ink(pal.fin);
    ctx.lineWidth = inkWidth(L);
    if (finPath(ctx, def.dorsal, L, top, bot, finWave, true)) {
      ctx.fill();
      ctx.stroke();
    }
    if (finPath(ctx, def.anal, L, top, bot, finWave, false)) {
      ctx.fill();
      ctx.stroke();
    }
    if (def.feelers) {
      ctx.strokeStyle = rgba(pal.fin, 0.9);
      ctx.lineWidth = Math.max(0.6, L * 0.015);
      ctx.beginPath();
      ctx.moveTo(L * 0.12, bot * 0.8);
      ctx.quadraticCurveTo(L * 0.02, bot + L * 0.3, -L * 0.1 + finWave, bot + L * 0.55);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(-L * 0.33, 0);
    ctx.rotate(Math.sin(o.phase) * (0.2 + 0.25 * o.effort));
    drawTail(ctx, def.tail, def.tailSize, Math.min(top, bot), pal, wave * 0.6, L);
    ctx.restore();

    const sprite = bodySprite(id, variant, L, o.dpr || 1, o.stage);
    ctx.drawImage(sprite.canvas, -sprite.ox, -sprite.oy, sprite.w, sprite.h);

    // Pectoral fin flutters in front of the body.
    ctx.fillStyle = rgba(shade(pal.fin, 0.15), 0.6);
    ctx.save();
    ctx.translate(L * 0.16, bot * 0.25);
    ctx.rotate(0.6 + Math.sin(o.phase * 1.6) * 0.35);
    ctx.beginPath();
    ctx.ellipse(-L * 0.06, 0, L * 0.08, L * 0.03, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (def.lure) {
      const lx = L * 0.55 + Math.sin(o.phase * 0.3) * L * 0.04;
      const ly = -top - L * 0.25;
      ctx.strokeStyle = rgba(pal.fin, 0.9);
      ctx.lineWidth = Math.max(0.8, L * 0.02);
      ctx.beginPath();
      ctx.moveTo(L * 0.2, -top * 0.95);
      ctx.quadraticCurveTo(L * 0.45, -top - L * 0.35, lx, ly);
      ctx.stroke();
      ctx.fillStyle = pal.glow;
      ctx.beginPath();
      ctx.arc(lx, ly, L * 0.045, 0, TAU);
      ctx.fill();
    }
    if (o.mouth > 0) {
      ctx.fillStyle = "rgba(20,10,20,0.7)";
      ctx.beginPath();
      ctx.ellipse(L * 0.49, bot * 0.08, L * 0.02 * o.mouth, L * 0.03 * o.mouth, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // Additive glow pass for bioluminescent species (drawn after the night overlay).
  function drawFishGlow(ctx, id, variant, L, o) {
    const pal = palette(id, variant);
    if (!pal.glow) return;
    const def = speciesArt(id);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const pulse = 0.65 + 0.35 * Math.sin(o.phase * 0.25);
    const glowAt = (x, y, r, a) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(pal.glow, a * pulse));
      g.addColorStop(1, rgba(pal.glow, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    if (def.lure) glowAt(L * 0.55, -def.top * L - L * 0.25, L * 0.3, 0.9);
    else if (id === "jelly") glowAt(0, -L * 0.1, L * 0.7, 0.35);
    else if (def.pattern === "photophores" || def.pattern === "silver") {
      for (let i = 0; i < 4; i++)
        glowAt(L * 0.25 - i * L * 0.16, def.belly * L * 0.65, L * 0.14, 0.55);
    } else glowAt(0, 0, L * 0.7, 0.28);
    ctx.restore();
  }

  // ── Special bodies ─────────────────────────────────────────────────

  const SPECIAL_DRAW = {
    snail(ctx, variant, L, o) {
      const pal = SPECIAL.snail.pal[variant];
      const stretch = 1 + Math.sin(o.phase * 0.5) * 0.05 * o.effort;
      // Foot.
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.moveTo(-L * 0.45, 0);
      ctx.quadraticCurveTo(-L * 0.4, -L * 0.2, L * 0.2 * stretch, -L * 0.18);
      ctx.quadraticCurveTo(L * 0.55 * stretch, -L * 0.18, L * 0.55 * stretch, 0);
      ctx.closePath();
      ctx.fill();
      // Eye stalks.
      ctx.strokeStyle = pal.body;
      ctx.lineWidth = L * 0.05;
      ctx.lineCap = "round";
      const wob = Math.sin(o.phase * 0.4) * L * 0.04;
      for (const dx of [0.42, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(L * dx * stretch, -L * 0.12);
        ctx.lineTo(L * (dx + 0.1) * stretch + wob, -L * 0.42);
        ctx.stroke();
        ctx.fillStyle = "#1b1b1f";
        ctx.beginPath();
        ctx.arc(L * (dx + 0.1) * stretch + wob, -L * 0.42, L * 0.035, 0, TAU);
        ctx.fill();
      }
      // Shell spiral.
      const sx = -L * 0.08;
      const sy = -L * 0.42;
      const sg = ctx.createRadialGradient(sx - L * 0.1, sy - L * 0.1, L * 0.05, sx, sy, L * 0.38);
      sg.addColorStop(0, shade(pal.shell, 0.35));
      sg.addColorStop(1, pal.shell);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, L * 0.36, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = L * 0.035;
      ctx.beginPath();
      for (let a = 0; a < TAU * 2.2; a += 0.2) {
        const r = L * 0.3 * (1 - a / (TAU * 2.5));
        const x = sx + Math.cos(a) * r;
        const y = sy + Math.sin(a) * r;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    },

    shrimp(ctx, variant, L, o) {
      const pal = SPECIAL.shrimp.pal[variant];
      ctx.globalAlpha *= pal.ghost ? 0.55 : 1;
      // Legs.
      ctx.strokeStyle = rgba(pal.accent2, 0.85);
      ctx.lineWidth = Math.max(0.6, L * 0.025);
      for (let i = 0; i < 5; i++) {
        const x = L * (0.2 - i * 0.1);
        const k = Math.sin(o.phase * 2 + i) * L * 0.04 * o.effort;
        ctx.beginPath();
        ctx.moveTo(x, -L * 0.1);
        ctx.lineTo(x + k, L * 0.02);
        ctx.stroke();
      }
      // Antennae.
      ctx.strokeStyle = rgba(pal.accent2, 0.9);
      ctx.lineWidth = Math.max(0.5, L * 0.012);
      for (const k of [1, 0.6]) {
        ctx.beginPath();
        ctx.moveTo(L * 0.4, -L * 0.2);
        ctx.bezierCurveTo(
          L * 0.8,
          -L * 0.6 * k,
          L * 1.0,
          -L * 0.3 * k + Math.sin(o.phase) * L * 0.08,
          L * 1.2,
          -L * 0.5 * k,
        );
        ctx.stroke();
      }
      // Curved segmented body, arched like a real cleaner shrimp.
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.moveTo(L * 0.48, -L * 0.2);
      ctx.quadraticCurveTo(L * 0.2, -L * 0.56, -L * 0.25, -L * 0.42);
      ctx.quadraticCurveTo(-L * 0.52, -L * 0.32, -L * 0.58, -L * 0.1);
      ctx.lineTo(-L * 0.38, -L * 0.06);
      ctx.quadraticCurveTo(0, L * 0.02, L * 0.48, -L * 0.08);
      ctx.fill();
      // Segment lines.
      ctx.strokeStyle = rgba(shade(pal.body, -0.35), 0.8);
      ctx.lineWidth = Math.max(artPixel(), L * 0.025);
      for (let i = 0; i < 4; i++) {
        const x = -L * (0.36 - i * 0.12);
        ctx.beginPath();
        ctx.moveTo(x, -L * (0.42 - Math.abs(i - 1.5) * 0.03));
        ctx.lineTo(x + L * 0.02, -L * 0.05);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = L * 0.1;
      ctx.beginPath();
      ctx.moveTo(L * 0.42, -L * 0.3);
      ctx.quadraticCurveTo(L * 0.12, -L * 0.52, -L * 0.42, -L * 0.33);
      ctx.stroke();
      ctx.strokeStyle = pal.accent2;
      ctx.lineWidth = Math.max(artPixel(), L * 0.03);
      ctx.stroke();
      // Tail fan.
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(-L * 0.5, -L * 0.1);
      ctx.lineTo(-L * 0.68, -L * 0.2);
      ctx.lineTo(-L * 0.66, 0.0);
      ctx.fill();
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(L * 0.4, -L * 0.26, L * 0.05, 0, TAU);
      ctx.fill();
    },

    isopod(ctx, variant, L, o) {
      const pal = SPECIAL.isopod.pal[variant];
      ctx.strokeStyle = shade(pal.accent, -0.3);
      ctx.lineWidth = Math.max(0.7, L * 0.025);
      for (let i = 0; i < 7; i++) {
        const x = L * (0.3 - i * 0.1);
        const k = Math.sin(o.phase * 2 + i * 0.8) * L * 0.03 * o.effort;
        ctx.beginPath();
        ctx.moveTo(x, -L * 0.06);
        ctx.lineTo(x + k, L * 0.02);
        ctx.stroke();
      }
      const g = ctx.createLinearGradient(0, -L * 0.35, 0, 0);
      g.addColorStop(0, shade(pal.body, 0.2));
      g.addColorStop(1, pal.accent);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-L * 0.5, -L * 0.04);
      ctx.bezierCurveTo(-L * 0.45, -L * 0.42, L * 0.4, -L * 0.42, L * 0.5, -L * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(shade(pal.accent, -0.4), 0.6);
      ctx.lineWidth = Math.max(0.6, L * 0.015);
      for (let i = 1; i < 8; i++) {
        const x = -L * 0.5 + i * L * 0.125;
        ctx.beginPath();
        ctx.moveTo(x, -L * 0.05);
        ctx.quadraticCurveTo(x + L * 0.02, -L * 0.25, x, -L * 0.33 * Math.sin((i / 8) * Math.PI));
        ctx.stroke();
      }
      ctx.strokeStyle = shade(pal.accent, -0.2);
      ctx.beginPath();
      ctx.moveTo(L * 0.48, -L * 0.1);
      ctx.quadraticCurveTo(L * 0.7, -L * 0.3, L * 0.8, -L * 0.2 + Math.sin(o.phase) * L * 0.03);
      ctx.stroke();
      ctx.fillStyle = "#101014";
      ctx.beginPath();
      ctx.arc(L * 0.4, -L * 0.15, L * 0.03, 0, TAU);
      ctx.fill();
    },

    jelly(ctx, variant, L, o) {
      const pal = SPECIAL.jelly.pal[variant];
      const pulse = Math.sin(o.phase * 0.5);
      const bw = L * (0.42 + pulse * 0.06);
      const bh = L * (0.34 - pulse * 0.05);
      // Tentacles trail below the bell.
      ctx.strokeStyle = rgba(pal.accent, 0.55);
      ctx.lineWidth = Math.max(0.6, L * 0.015);
      for (let i = 0; i < 7; i++) {
        const x0 = -bw * 0.8 + (i / 6) * bw * 1.6;
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        for (let k = 1; k <= 6; k++) {
          ctx.lineTo(x0 + Math.sin(o.phase * 0.6 + k * 0.8 + i) * L * 0.06, k * L * 0.14);
        }
        ctx.stroke();
      }
      // Oral arms.
      ctx.strokeStyle = rgba(pal.accent2 || pal.accent, 0.7);
      ctx.lineWidth = Math.max(1, L * 0.04);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * bw * 0.15, 0);
        ctx.bezierCurveTo(
          s * bw * 0.3,
          L * 0.25,
          -s * bw * 0.2,
          L * 0.4,
          s * bw * 0.1 + Math.sin(o.phase * 0.4) * L * 0.05,
          L * 0.6,
        );
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(0, -bh * 0.4, 0, 0, -bh * 0.2, bw * 1.1);
      g.addColorStop(0, rgba("#ffffff", 0.75));
      g.addColorStop(0.5, rgba(pal.body, 0.5));
      g.addColorStop(1, rgba(pal.body, 0.15));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-bw, 0);
      ctx.bezierCurveTo(-bw, -bh * 1.3, bw, -bh * 1.3, bw, 0);
      ctx.quadraticCurveTo(0, -bh * 0.2, -bw, 0);
      ctx.fill();
      ctx.strokeStyle = rgba(pal.body, 0.8);
      ctx.lineWidth = Math.max(0.6, L * 0.015);
      ctx.stroke();
      ctx.strokeStyle = rgba(pal.accent, 0.6);
      ctx.beginPath();
      for (let i = 0; i < 4; i++)
        ctx.ellipse(0, -bh * 0.35, bw * 0.2, bh * 0.16, (i / 4) * Math.PI, 0, TAU);
      ctx.stroke();
    },
  };

  /*
   * Moray eel: a tapered ribbon along a list of spine points (head first).
   * Points come from the eel's movement trail so the body follows the head's path.
   */
  function drawEel(ctx, variant, pts, W, o) {
    const pal = SPECIAL.moray.pal[variant];
    if (pts.length < 2) return;
    // A part of the body (from index `from` of `total`) keeps the taper of the whole eel and
    // only has a head when it starts at the head.
    const from = o.from || 0;
    const total = o.total || pts.length;
    const first = from ? 0 : 2;
    const left = [];
    const right = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const k = (i + from) / (total - 1);
      const w = W * (k < 0.15 ? 0.75 + k * 1.6 : 1 - (k - 0.15) * 0.95);
      left.push([pts[i].x + nx * w, pts[i].y + ny * w]);
      right.push([pts[i].x - nx * w, pts[i].y - ny * w]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    const head = pts[0];
    const tail = pts[pts.length - 1];
    const g = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
    g.addColorStop(0, shade(pal.body, 0.08));
    g.addColorStop(1, shade(pal.body, -0.15));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rgba(shade(pal.body, -0.5), 0.5);
    ctx.lineWidth = 1;
    ctx.stroke();
    // Mottling or bands along the spine.
    ctx.fillStyle = rgba(pal.accent, 0.55);
    for (let i = Math.max(1, first); i < pts.length - 1; i += pal.pattern === "bands" ? 2 : 1) {
      const p = pts[i];
      const r = W * 0.45 * (1 - (i + from) / total);
      ctx.beginPath();
      if (pal.pattern === "bands")
        ctx.ellipse(
          p.x,
          p.y,
          r * 0.5,
          r * 1.6,
          Math.atan2(pts[i - 1].y - p.y, pts[i - 1].x - p.x),
          0,
          TAU,
        );
      else
        ctx.ellipse(p.x + ((i * 7) % 5) - 2, p.y + ((i * 3) % 3) - 1, r * 0.6, r * 0.45, i, 0, TAU);
      ctx.fill();
    }
    // Dorsal ridge.
    ctx.strokeStyle = rgba(shade(pal.body, 0.25), 0.6);
    ctx.lineWidth = Math.max(1, W * 0.25);
    ctx.beginPath();
    for (let i = first; i < left.length; i++) {
      const p = left[i];
      if (i === first) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
    if (from) return;
    // Head: eye and the slowly opening jaw morays are known for.
    const n = pts[1];
    const ang = Math.atan2(head.y - n.y, head.x - n.x);
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(ang);
    const jaw = 0.5 + 0.5 * Math.sin(o.phase * 0.35);
    // Rounded snout so the head doesn't end in a flat cut.
    ctx.fillStyle = shade(pal.body, 0.08);
    ctx.beginPath();
    ctx.ellipse(W * 0.15, 0, W * 1.05, W * 0.78, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = rgba(shade(pal.body, -0.5), 0.5);
    ctx.lineWidth = 1;
    ctx.stroke();
    // Gill slit.
    ctx.strokeStyle = rgba(shade(pal.body, -0.45), 0.7);
    ctx.lineWidth = Math.max(1, W * 0.12);
    ctx.beginPath();
    ctx.arc(-W * 0.85, 0, W * 0.45, -0.9, 0.9);
    ctx.stroke();
    ctx.fillStyle = "#2a0f12";
    ctx.beginPath();
    ctx.moveTo(W * 0.9, 0);
    ctx.lineTo(-W * 0.4, W * 0.15);
    ctx.lineTo(W * 0.8, W * (0.25 + jaw * 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff8e0";
    ctx.beginPath();
    ctx.arc(-W * 0.05, -W * 0.38, W * 0.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#151515";
    ctx.beginPath();
    ctx.arc(-W * 0.02, -W * 0.38, W * 0.12, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  root.AquaArtFish = { FISH, SPECIAL, speciesArt, palette, drawFish, drawFishGlow, drawEel };
})(typeof self !== "undefined" ? self : this);
