/**
 * Video logic: which YouTube video or playlist the settings name, and what the widget shows for
 * it (docs/decisions.md D-030). Every URL the widget loads is built here from allow-listed parts:
 * an 11-character video id, a playlist id, whole numbers and fixed flags, never from the input
 * text itself. Pure. In the widget page this defines the global `Video`; in Node (tests) it is a
 * CommonJS module.
 */
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Video = api;
})(globalThis, () => {
  /**
   * @typedef {{ state: "empty" } | { state: "invalid" }
   *   | { state: "ready", videoId?: string, playlistId?: string, start: number }} Source
   * @typedef {{ height: string, source: Source, autoplay: boolean, mute: boolean, loop: boolean,
   *   controls: boolean }} Config
   * @typedef {{ kind: "message", title: string, text: string }
   *   | { kind: "player", src: string }
   *   | { kind: "facade", thumbnail: string | null, src: string }} View
   */

  const EMBED_ORIGIN = "https://www.youtube-nocookie.com";
  const VIDEO_ID = /^[\w-]{11}$/;
  const PLAYLIST_ID = /^(?:PL|UU|UL|LL|FL|RD|OL|PU|EL)[\w-]{10,}$/;
  const YOUTUBE_HOST = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/;
  const VIDEO_PATH = /^\/(?:shorts|live|embed|v)\/([\w-]{11})(?:[/?#]|$)/;
  // A Map, so an aspect ratio named like an object property ("constructor") is unknown.
  const DEFAULT_HEIGHT = "56.25%";
  const HEIGHTS = new Map([
    ["1:1", "100%"],
    ["4:3", "75%"],
    ["16:9", DEFAULT_HEIGHT],
    ["9:16", "177.78%"],
    ["21:9", "42.86%"],
    ["3:1", "33.33%"],
  ]);

  /** @param {string} text */
  const parseUrl = (text) => {
    try {
      return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      return null;
    }
  };

  /** "90", "90s", "1m30s" or "1h2m3s" as seconds; 0 for anything else. */
  const parseTimestamp = (/** @type {string | null} */ value) => {
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(String(value));
    if (!match) return 0;
    const [, hours = 0, minutes = 0, seconds = 0] = match;
    return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
  };

  /**
   * A bare video or playlist id, or a YouTube watch, youtu.be, shorts, live, embed or playlist
   * link.
   * @returns {{ empty?: true, invalid?: true, videoId?: string, playlistId?: string,
   *   start?: number }}
   */
  const parseInput = (raw) => {
    const text = String(raw ?? "").trim();
    if (!text) return { empty: true };
    if (VIDEO_ID.test(text)) return { videoId: text };
    if (PLAYLIST_ID.test(text)) return { playlistId: text };

    const url = parseUrl(text);
    if (!url || !YOUTUBE_HOST.test(url.hostname)) return { invalid: true };

    const params = url.searchParams;
    // A youtu.be link names the video in its path; with an empty path, ?v= still counts.
    const shortId = url.hostname.endsWith("youtu.be") ? url.pathname.split("/")[1] || null : null;
    const candidate = shortId ?? params.get("v") ?? VIDEO_PATH.exec(url.pathname)?.[1];
    const videoId = candidate && VIDEO_ID.test(candidate) ? candidate : undefined;
    const list = params.get("list");
    const playlistId = list && PLAYLIST_ID.test(list) ? list : undefined;

    if (!videoId && !playlistId) return { invalid: true };
    return { videoId, playlistId, start: parseTimestamp(params.get("t") ?? params.get("start")) };
  };

  /**
   * The video setting names the video (else the playlist's), the playlist setting the playlist
   * (else the video link's). "Start at" wins over a timestamp in the video link.
   * @returns {Source}
   */
  const readSource = (settings) => {
    const video = parseInput(settings.videoId);
    const playlist = parseInput(settings.playlistId);
    if (video.empty && playlist.empty) return { state: "empty" };
    if (video.invalid || playlist.invalid) return { state: "invalid" };
    return {
      state: "ready",
      videoId: video.videoId ?? playlist.videoId,
      playlistId: playlist.playlistId ?? video.playlistId,
      start: Math.max(0, Number.parseInt(settings.start, 10) || 0) || video.start || 0,
    };
  };

  /**
   * The settings as the page uses them: the height for the aspect ratio (16:9 for an unknown
   * one), the source and the player options.
   * @param {Record<string, any>} settings
   * @returns {Config}
   */
  const readConfig = (settings) => ({
    height: HEIGHTS.get(String(settings.aspectRatio)) ?? DEFAULT_HEIGHT,
    source: readSource(settings),
    autoplay: Boolean(settings.autoplay),
    mute: Boolean(settings.mute),
    loop: Boolean(settings.loop),
    controls: Boolean(settings.controls),
  });

  /**
   * The URL of a player that starts at once (autoplay, or after the tap on the thumbnail).
   * `origin` is the page's own, passed on so the player accepts the IFrame API commands of
   * `visibilityMessage`; only a web page has one.
   */
  const embedUrl = (source, /** @type {Config} */ config, /** @type {string} */ origin) => {
    const { videoId, playlistId, start } = source;
    const params = new URLSearchParams();
    if (playlistId) params.set("list", playlistId);
    params.set("autoplay", "1");
    // Browsers only allow autoplay without sound, so autoplay always mutes.
    if (config.autoplay || config.mute) params.set("mute", "1");
    if (!config.controls) params.set("controls", "0");
    if (config.loop) {
      params.set("loop", "1");
      // A single video only loops when it is also passed as its own playlist.
      if (!playlistId) params.set("playlist", videoId);
    }
    if (start > 0) params.set("start", String(start));
    params.set("playsinline", "1");
    params.set("rel", "0");
    params.set("enablejsapi", "1");
    if (/^https?:\/\//.test(origin)) params.set("origin", origin);
    const path = videoId ? encodeURIComponent(videoId) : "videoseries";
    return `${EMBED_ORIGIN}/embed/${path}?${params}`;
  };

  /** @param {"empty" | "invalid" | "ios"} name @returns {View} */
  const message = (name) => ({
    kind: "message",
    title: `widgets.video.${name}Title`,
    text: `widgets.video.${name}Message`,
  });

  /**
   * What the widget shows: a message, the player (autoplay), or a thumbnail with a play button
   * that loads the player with `src` (the player only loads after a tap). Two equal views show
   * the same thing, so the page rebuilds only when the view changes.
   * @param {Config} config
   * @param {{ ios: boolean, origin: string }} env
   * @returns {View}
   */
  const view = (config, { ios, origin }) => {
    // The Homey app cannot play embedded YouTube videos on iOS.
    if (ios) return message("ios");
    const { source } = config;
    if (source.state !== "ready") return message(source.state);
    const src = embedUrl(source, config, origin);
    if (config.autoplay) return { kind: "player", src };
    const thumbnail = source.videoId
      ? `https://i.ytimg.com/vi/${encodeURIComponent(source.videoId)}/hqdefault.jpg`
      : null;
    return { kind: "facade", thumbnail, src };
  };

  /**
   * iPhone, iPod, iPad, or iPadOS (which presents itself as a Mac with a touch screen);
   * `simulate` is the sandbox's "Simulate iOS" scenario.
   * @param {{ userAgent: string, platform?: string, maxTouchPoints?: number, simulate?: unknown }} device
   */
  const isIOS = ({ userAgent, platform, maxTouchPoints = 0, simulate }) =>
    Boolean(simulate) ||
    /iPad|iPhone|iPod/.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1);

  /**
   * The IFrame API command for the player when the dashboard is hidden or shown: wall tablets
   * keep dashboards open for days, so the video pauses while hidden and an autoplaying video
   * resumes. Null when there is nothing to send.
   * @param {boolean} hidden
   * @param {Config} config
   */
  const visibilityMessage = (hidden, config) => {
    const func = hidden ? "pauseVideo" : config.autoplay ? "playVideo" : null;
    return func && JSON.stringify({ event: "command", func, args: [] });
  };

  return { EMBED_ORIGIN, isIOS, readConfig, view, visibilityMessage };
});
