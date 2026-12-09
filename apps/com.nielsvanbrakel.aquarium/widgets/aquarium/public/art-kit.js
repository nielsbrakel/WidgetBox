/*
 * Aquarium art kit: colour helpers, the size of one art pixel and seeded randomness, shared by
 * the other art scripts (art-biomes.js, art-fish.js, art-decor.js, art.js).
 */
((root) => {
  // biome-ignore lint/suspicious/noRedundantUseStrict: loaded as a classic script, not a module
  "use strict";

  const TAU = Math.PI * 2;

  // ── Colour helpers ─────────────────────────────────────────────────

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  // amt -1..1: negative darkens, positive lightens.
  function shade(hex, amt) {
    const [r, g, b] = hexToRgb(hex);
    const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
    return `#${((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1)}`;
  }

  function mix(a, b, t) {
    const x = hexToRgb(a);
    const y = hexToRgb(b);
    const f = (i) => Math.round(x[i] + (y[i] - x[i]) * t);
    return `#${((1 << 24) | (f(0) << 16) | (f(1) << 8) | f(2)).toString(16).slice(1)}`;
  }

  // Small deterministic PRNG for decorative detail (spots, pebbles…).
  // Fish read on tiny screens thanks to a dark ink outline in their own hue.
  // Size of one art pixel in CSS px; the scene sets it so outlines are exactly one pixel wide.
  let artPx = 1;
  function setArtPixel(px) {
    artPx = px;
  }

  // Pixel-art outline in a darker tone of the fill. Dark fish swim in dark water, so they get a
  // lighter rim instead.
  function ink(hex) {
    const [r, g, b] = hexToRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum < 0.3 ? shade(hex, 0.45) : shade(hex, -0.5);
  }

  function artPixel() {
    return artPx;
  }

  function inkWidth() {
    return artPx;
  }

  // Below this length (CSS px) fine detail turns into noise, so patterns get bolder and simpler.
  const SMALL_FISH = 34;

  function prng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function strSeed(str) {
    let h = 7;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 2654435761) >>> 0;
    return h;
  }

  root.AquaArtKit = {
    TAU,
    rgba,
    shade,
    mix,
    setArtPixel,
    artPixel,
    ink,
    inkWidth,
    SMALL_FISH,
    prng,
    strSeed,
  };
})(typeof self !== "undefined" ? self : this);
