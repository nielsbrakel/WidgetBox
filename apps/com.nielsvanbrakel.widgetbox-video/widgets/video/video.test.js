import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const Video = createRequire(import.meta.url)("./public/video.js");

const VIDEO_ID = "dQw4w9WgXcQ";
const OTHER_ID = "9bZkp7q19f0";
const PLAYLIST_ID = "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf";
const ORIGIN = "https://my.homey.app";

const source = (videoId, playlistId, start) => readSource({ videoId, playlistId, start });
const readSource = (settings) => Video.readConfig(settings).source;
const ready = (videoId, playlistId, start = 0) => ({ state: "ready", videoId, playlistId, start });

/** The view of the settings on a non-iOS device at ORIGIN. */
const viewOf = (settings, env = {}) =>
  Video.view(Video.readConfig(settings), { ios: false, origin: ORIGIN, ...env });
const params = (src) => Object.fromEntries(new URL(src).searchParams);

describe("REQ-VID-001 readConfig: which video or playlist", () => {
  it.each([
    [VIDEO_ID, ready(VIDEO_ID)],
    [`  ${VIDEO_ID}  `, ready(VIDEO_ID)],
    ["a-b_c-d_e-f", ready("a-b_c-d_e-f")],
    [`https://www.youtube.com/watch?v=${VIDEO_ID}&feature=share`, ready(VIDEO_ID)],
    [`http://youtube.com/watch?v=${VIDEO_ID}`, ready(VIDEO_ID)],
    [`m.youtube.com/watch?v=${VIDEO_ID}`, ready(VIDEO_ID)],
    [`www.youtube.com/watch?v=${VIDEO_ID}`, ready(VIDEO_ID)],
    [`HTTPS://WWW.YOUTUBE.COM/watch?v=${VIDEO_ID}`, ready(VIDEO_ID)],
    [`https://music.youtube.com/watch?v=${VIDEO_ID}`, ready(VIDEO_ID)],
    [`https://youtu.be/${VIDEO_ID}?si=abc`, ready(VIDEO_ID)],
    [`youtu.be/${VIDEO_ID}`, ready(VIDEO_ID)],
    [`https://youtu.be/?v=${VIDEO_ID}`, ready(VIDEO_ID)],
    [`https://youtu.be/?v=${VIDEO_ID}&t=90`, ready(VIDEO_ID, undefined, 90)],
    [`https://www.youtube.com/shorts/${VIDEO_ID}`, ready(VIDEO_ID)],
    [`https://www.youtube.com/live/${VIDEO_ID}?feature=shared`, ready(VIDEO_ID)],
    [`https://www.youtube.com/embed/${VIDEO_ID}`, ready(VIDEO_ID)],
    [`https://www.youtube-nocookie.com/embed/${VIDEO_ID}`, ready(VIDEO_ID)],
    [`https://www.youtube.com/v/${VIDEO_ID}/`, ready(VIDEO_ID)],
    [`https://www.youtube.com/shorts/${VIDEO_ID}#top`, ready(VIDEO_ID)],
    [`https://www.youtube.com/embed/${VIDEO_ID}?start=5`, ready(VIDEO_ID, undefined, 5)],
    [`https://youtu.be/${VIDEO_ID}?t=1m30s`, ready(VIDEO_ID, undefined, 90)],
    [`https://youtu.be/${VIDEO_ID}?t=90`, ready(VIDEO_ID, undefined, 90)],
    [`https://youtu.be/${VIDEO_ID}?t=90s`, ready(VIDEO_ID, undefined, 90)],
    [`https://youtu.be/${VIDEO_ID}?t=1h2m3s`, ready(VIDEO_ID, undefined, 3723)],
    [`https://youtu.be/${VIDEO_ID}?t=2m`, ready(VIDEO_ID, undefined, 120)],
    [`https://youtu.be/${VIDEO_ID}?t=soon`, ready(VIDEO_ID)],
    [`https://youtu.be/${VIDEO_ID}?t=12h`, ready(VIDEO_ID, undefined, 43200)],
    [`https://youtu.be/${VIDEO_ID}?t=15m`, ready(VIDEO_ID, undefined, 900)],
    [`https://youtu.be/${VIDEO_ID}?t=x90`, ready(VIDEO_ID)],
    [`https://youtu.be/${VIDEO_ID}?t=90x`, ready(VIDEO_ID)],
    [`https://www.youtu.be/${VIDEO_ID}`, ready(VIDEO_ID)],
    [`youtube.com/watch?v=${VIDEO_ID}&next=https://example.com`, ready(VIDEO_ID)],
    [
      `https://www.youtube.com/watch?v=${VIDEO_ID}&list=${PLAYLIST_ID}`,
      ready(VIDEO_ID, PLAYLIST_ID),
    ],
  ])("finds the video in %j", (videoId, expected) => {
    expect(source(videoId)).toEqual(expected);
  });

  it.each([
    [PLAYLIST_ID],
    [`https://www.youtube.com/playlist?list=${PLAYLIST_ID}`],
    [`https://www.youtube.com/watch?list=${PLAYLIST_ID}`],
  ])("finds the playlist in %j", (playlistId) => {
    expect(source("", playlistId)).toEqual(ready(undefined, PLAYLIST_ID));
  });

  it.each([
    ["UU", true],
    ["UL", true],
    ["LL", true],
    ["FL", true],
    ["RD", true],
    ["OL", true],
    ["PU", true],
    ["EL", true],
    ["XX", false],
  ])("a playlist id may start with %s: %s", (prefix, valid) => {
    expect(source("", `${prefix}abcdefghij`).state).toBe(valid ? "ready" : "invalid");
  });

  it("takes a playlist id or link from the video setting too", () => {
    expect(source(PLAYLIST_ID)).toEqual(ready(undefined, PLAYLIST_ID));
    expect(source(PLAYLIST_ID, PLAYLIST_ID.replace("PL", "UU"))).toEqual(
      ready(undefined, PLAYLIST_ID.replace("PL", "UU")),
    );
  });

  it("starts a playlist at the video when both are set", () => {
    expect(source(VIDEO_ID, PLAYLIST_ID)).toEqual(ready(VIDEO_ID, PLAYLIST_ID));
    expect(
      source(`https://youtu.be/${VIDEO_ID}`, `https://youtube.com/watch?v=${OTHER_ID}`),
    ).toEqual(ready(VIDEO_ID));
    expect(source("", `https://youtube.com/watch?v=${OTHER_ID}&list=${PLAYLIST_ID}`)).toEqual(
      ready(OTHER_ID, PLAYLIST_ID),
    );
    expect(
      source(`https://youtube.com/watch?v=${VIDEO_ID}&list=${PLAYLIST_ID}`, `PLzzzzzzzzzz`),
    ).toEqual(ready(VIDEO_ID, "PLzzzzzzzzzz"));
  });

  it.each([
    [undefined, undefined],
    ["", ""],
    ["   ", null],
    [null, null],
  ])("is empty without a video (%j) or playlist (%j)", (videoId, playlistId) => {
    expect(source(videoId, playlistId)).toEqual({ state: "empty" });
  });

  it.each([
    ["hello"],
    ["dQw4w9WgXc"],
    ["dQw4w9WgXcQQ"],
    ["dQw4w9WgXc!"],
    // Other hosts, also ones that only look like YouTube.
    [`https://example.com/watch?v=${VIDEO_ID}`],
    [`https://evilyoutube.com/watch?v=${VIDEO_ID}`],
    [`https://youtube.com.evil.example/watch?v=${VIDEO_ID}`],
    [`https://youtube.co/watch?v=${VIDEO_ID}`],
    [`https://notyoutu.be/${VIDEO_ID}`],
    [`https://youtube.com@evil.example/watch?v=${VIDEO_ID}`],
    [`https://evil.example/youtube.com/watch?v=${VIDEO_ID}`],
    [`https://evil.example/?u=youtube.com&v=${VIDEO_ID}`],
    // Other schemes never become a link.
    [`javascript:alert(1)//youtube.com/watch?v=${VIDEO_ID}`],
    [`javascript://youtube.com/%0Aalert(1)`],
    [`data:text/html,<script>alert(1)</script>youtube.com`],
    [`ftp://youtube.com/watch?v=${VIDEO_ID}`],
    [`file:///youtube.com/watch?v=${VIDEO_ID}`],
    // A YouTube link without a usable id.
    ["https://www.youtube.com/"],
    ["https://www.youtube.com/watch?v=short"],
    [`https://www.youtube.com/watch?v=${VIDEO_ID}"><script>`],
    [`https://www.youtube.com/watch?v=${VIDEO_ID}/../../evil`],
    [`https://www.youtube.com/channel/${VIDEO_ID}`],
    [`https://www.youtube.com/embed/${VIDEO_ID}x`],
    [`https://youtu.be/`],
    [`https://youtu.be/?v=${VIDEO_ID}"><script>`],
    [`https://www.youtube.com/playlist?list=PL<script>xxxxxxxx`],
    ["https://youtube.com:99999/watch"],
    // Names of object properties are plain text.
    ["__proto__"],
  ])("does not recognise %j", (videoId) => {
    expect(source(videoId)).toEqual({ state: "invalid" });
  });

  it("only takes the id from a YouTube link with credentials or path tricks", () => {
    expect(source(`https://evil.example@youtube.com/watch?v=${VIDEO_ID}`)).toEqual(ready(VIDEO_ID));
    expect(source(`https://youtube.com/x/../watch?v=${VIDEO_ID}`)).toEqual(ready(VIDEO_ID));
    expect(source(`https://youtu.be/${VIDEO_ID}/../${OTHER_ID}`)).toEqual(ready(OTHER_ID));
  });

  it("is invalid when either input is not recognised", () => {
    expect(source(VIDEO_ID, "hello")).toEqual({ state: "invalid" });
    expect(source("hello", PLAYLIST_ID)).toEqual({ state: "invalid" });
  });

  it.each([
    [30, 30],
    ["45", 45],
    [0, 90],
    ["", 90],
    [-5, 90],
    ["abc", 90],
    [undefined, 90],
  ])("starts at %j seconds, else at the link's timestamp: %d", (start, expected) => {
    expect(source(`https://youtu.be/${VIDEO_ID}?t=90`, "", start).start).toBe(expected);
  });

  it("starts at the setting even without a timestamp in the link", () => {
    expect(source(VIDEO_ID, "", 12.7).start).toBe(12);
  });
});

describe("readConfig: height and options", () => {
  it.each([
    ["1:1", "100%"],
    ["4:3", "75%"],
    ["16:9", "56.25%"],
    ["9:16", "177.78%"],
    ["21:9", "42.86%"],
    ["3:1", "33.33%"],
    ["2:1", "56.25%"],
    [undefined, "56.25%"],
    ["constructor", "56.25%"],
    ["__proto__", "56.25%"],
  ])("aspect ratio %j is %s high", (aspectRatio, height) => {
    expect(Video.readConfig({ aspectRatio }).height).toBe(height);
  });

  it("reads the checkboxes as booleans", () => {
    expect(
      Video.readConfig({ autoplay: true, mute: 1, loop: "", controls: undefined }),
    ).toMatchObject({ autoplay: true, mute: true, loop: false, controls: false });
  });
});

describe("view", () => {
  it.each([
    [{}, "emptyTitle", "emptyMessage"],
    [{ videoId: "hello" }, "invalidTitle", "invalidMessage"],
  ])("shows a message for %j", (settings, title, text) => {
    expect(viewOf(settings)).toEqual({
      kind: "message",
      title: `widgets.video.${title}`,
      text: `widgets.video.${text}`,
    });
  });

  it("explains on iOS that the video cannot play there, whatever the settings", () => {
    const ios = {
      kind: "message",
      title: "widgets.video.iosTitle",
      text: "widgets.video.iosMessage",
    };
    expect(viewOf({ videoId: VIDEO_ID, autoplay: true }, { ios: true })).toEqual(ios);
    expect(viewOf({}, { ios: true })).toEqual(ios);
  });

  it("plays an autoplaying video at once, muted, without controls", () => {
    const view = viewOf({ videoId: VIDEO_ID, autoplay: true });
    expect(view.kind).toBe("player");
    expect(view.src.startsWith(`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?`)).toBe(true);
    expect(params(view.src)).toEqual({
      autoplay: "1",
      mute: "1",
      controls: "0",
      playsinline: "1",
      rel: "0",
      enablejsapi: "1",
      origin: ORIGIN,
    });
  });

  it("shows the thumbnail with a play button that starts the video", () => {
    const view = viewOf({ videoId: VIDEO_ID, controls: true, mute: true });
    expect(view.kind).toBe("facade");
    expect(view.thumbnail).toBe(`https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`);
    expect(params(view.src)).toEqual({
      autoplay: "1",
      mute: "1",
      playsinline: "1",
      rel: "0",
      enablejsapi: "1",
      origin: ORIGIN,
    });
  });

  it("mutes only with autoplay or the mute setting", () => {
    expect(params(viewOf({ videoId: VIDEO_ID }).src).mute).toBeUndefined();
    expect(params(viewOf({ videoId: VIDEO_ID, mute: true }).src).mute).toBe("1");
  });

  it("shows a playlist without a thumbnail and plays it as a video series", () => {
    const view = viewOf({ playlistId: PLAYLIST_ID, loop: true });
    expect(view.thumbnail).toBeNull();
    const url = new URL(view.src);
    expect(url.pathname).toBe("/embed/videoseries");
    expect(url.searchParams.get("list")).toBe(PLAYLIST_ID);
    expect(url.searchParams.get("loop")).toBe("1");
    expect(url.searchParams.has("playlist")).toBe(false);
  });

  it("loops a single video by passing it as its own playlist", () => {
    const view = viewOf({ videoId: VIDEO_ID, autoplay: true, loop: true });
    expect(params(view.src)).toMatchObject({ loop: "1", playlist: VIDEO_ID });
  });

  it("starts a playlist at its video", () => {
    const url = new URL(viewOf({ videoId: VIDEO_ID, playlistId: PLAYLIST_ID, autoplay: true }).src);
    expect(url.pathname).toBe(`/embed/${VIDEO_ID}`);
    expect(url.searchParams.get("list")).toBe(PLAYLIST_ID);
  });

  it("passes a start time only when there is one", () => {
    expect(params(viewOf({ videoId: VIDEO_ID, autoplay: true, start: 42 }).src).start).toBe("42");
    expect(params(viewOf({ videoId: VIDEO_ID, autoplay: true }).src).start).toBeUndefined();
  });

  it.each([
    ["http://192.168.1.20", "http://192.168.1.20"],
    ["https://my.homey.app", "https://my.homey.app"],
    ["null", undefined],
    ["file://", undefined],
    ["about:blank#http://example.com", undefined],
    ["", undefined],
  ])("tells the player the page's origin %j only for a web page", (origin, sent) => {
    expect(params(viewOf({ videoId: VIDEO_ID, autoplay: true }, { origin }).src).origin).toBe(sent);
  });

  it("is the same view for settings that only change the height", () => {
    const settings = { videoId: VIDEO_ID, autoplay: true };
    expect(viewOf({ ...settings, aspectRatio: "1:1" })).toEqual(viewOf(settings));
  });
});

describe("isIOS", () => {
  it.each([
    [{ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" }, true],
    [{ userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)" }, true],
    [{ userAgent: "Mozilla/5.0 (iPod touch; CPU iPhone OS 12_0)" }, true],
    // iPadOS presents itself as a Mac with a touch screen.
    [{ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 }, true],
    [{ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 1 }, false],
    [{ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 }, false],
    [{ userAgent: "Mozilla/5.0 (Linux; Android 14)", platform: "Linux", maxTouchPoints: 5 }, false],
    [{ userAgent: "Mozilla/5.0 (Linux; Android 14)", simulate: true }, true],
  ])("%j is iOS: %s", (device, expected) => {
    expect(Video.isIOS(device)).toBe(expected);
  });
});

describe("visibilityMessage", () => {
  const command = (func) => JSON.stringify({ event: "command", func, args: [] });

  it.each([
    [true, true, command("pauseVideo")],
    [true, false, command("pauseVideo")],
    [false, true, command("playVideo")],
    [false, false, null],
  ])("hidden %s with autoplay %s sends %j", (hidden, autoplay, message) => {
    expect(Video.visibilityMessage(hidden, Video.readConfig({ autoplay }))).toBe(message);
  });

  it("goes to the player's origin only", () => {
    expect(Video.EMBED_ORIGIN).toBe("https://www.youtube-nocookie.com");
  });
});
