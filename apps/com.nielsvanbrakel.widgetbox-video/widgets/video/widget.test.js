import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWidget } from "../../../../tests/helpers/loadWidget.js";

const VIDEO_ID = "dQw4w9WgXcQ";
const PLAYLIST_ID = "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf";

const load = (settings, options = {}) => loadWidget(import.meta.dirname, { settings, ...options });
const embedUrl = (page) => new URL(page.$("iframe").src);

describe("REQ-VID-002 REQ-VID-003 REQ-VID-004 REQ-VID-005 REQ-VID-006 REQ-VID-007 REQ-PLAT-002 REQ-PLAT-008 video widget", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("is ready once at the height of the aspect ratio", () => {
    expect(load({ aspectRatio: "4:3" }).Homey.ready).toHaveBeenCalledWith({ height: "75%" });
    const page = load({});
    expect(page.Homey.ready).toHaveBeenCalledTimes(1);
    expect(page.Homey.ready).toHaveBeenCalledWith({ height: "56.25%" });
  });

  it("uses the 16:9 height for an aspect ratio named like an object property", () => {
    expect(load({ aspectRatio: "constructor" }).Homey.ready).toHaveBeenCalledWith({
      height: "56.25%",
    });
    const page = load({ aspectRatio: "1:1" });
    page.setSetting("aspectRatio", "__proto__");
    vi.advanceTimersByTime(150);
    expect(page.Homey.setHeight).toHaveBeenCalledWith("56.25%");
  });

  it("keeps the playing video when a change does not change the player (autoplay already mutes)", () => {
    const page = load({ videoId: VIDEO_ID, autoplay: true });
    const player = page.$("iframe");
    page.setSetting("mute", true);
    vi.advanceTimersByTime(150);
    expect(page.$("iframe")).toBe(player);
  });

  it("asks for a video when none is set", () => {
    const page = load({ videoId: "", playlistId: "" });
    expect(page.$(".message-title").textContent).toBe("No video yet");
    expect(page.$(".message-text").textContent).toContain("widget settings");
    expect(page.$(".message").getAttribute("role")).toBe("status");
    expect(page.$("iframe")).toBeNull();
  });

  it("explains an input it does not recognise, in Dutch too", () => {
    expect(load({ videoId: "hello" }).$(".message-title").textContent).toBe("Link not recognized");
    expect(load({ videoId: "hello" }, { language: "nl" }).$(".message-title").textContent).toBe(
      "Link niet herkend",
    );
  });

  it("plays an autoplaying video muted in the privacy-enhanced player", () => {
    const page = load({ videoId: `https://youtu.be/${VIDEO_ID}?t=90`, autoplay: true });
    const url = embedUrl(page);
    expect(url.origin).toBe("https://www.youtube-nocookie.com");
    expect(url.pathname).toBe(`/embed/${VIDEO_ID}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      autoplay: "1",
      mute: "1",
      controls: "0",
      start: "90",
      playsinline: "1",
      rel: "0",
      enablejsapi: "1",
      origin: "http://localhost",
    });
    expect(page.$("iframe").title).toBe("YouTube video player");
    // The embed refuses to play without the page's origin as referrer.
    expect(page.$("iframe").referrerPolicy).toBe("strict-origin-when-cross-origin");
    expect(page.$("iframe").allowFullscreen).toBe(true);
  });

  it("shows the thumbnail and a play button, and loads the player only after a tap", () => {
    const page = load({ videoId: VIDEO_ID, autoplay: false, controls: true });
    const button = page.$("button.facade");
    expect(button.getAttribute("aria-label")).toBe("Play video");
    expect(page.$(".facade img").src).toBe(`https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`);
    expect(page.$("iframe")).toBeNull();
    button.click();
    const url = embedUrl(page);
    expect(url.searchParams.get("autoplay")).toBe("1");
    expect(url.searchParams.has("mute")).toBe(false);
    expect(url.searchParams.has("controls")).toBe(false);
  });

  it("drops a thumbnail that fails to load", () => {
    const page = load({ videoId: VIDEO_ID, autoplay: false });
    page.$(".facade img").dispatchEvent(new page.window.Event("error"));
    expect(page.$(".facade img")).toBeNull();
    expect(page.$(".facade .play-icon")).not.toBeNull();
  });

  it("shows a playlist without a thumbnail", () => {
    const page = load({ playlistId: PLAYLIST_ID, autoplay: false });
    expect(page.$(".facade img")).toBeNull();
    page.$("button.facade").click();
    expect(embedUrl(page).pathname).toBe("/embed/videoseries");
    expect(embedUrl(page).searchParams.get("list")).toBe(PLAYLIST_ID);
  });

  it("loops a single video by passing it as its own playlist", () => {
    const url = embedUrl(load({ videoId: VIDEO_ID, autoplay: true, loop: true }));
    expect(url.searchParams.get("loop")).toBe("1");
    expect(url.searchParams.get("playlist")).toBe(VIDEO_ID);
  });

  it("applies setting changes once they settle, and resizes for a new aspect ratio", async () => {
    const page = load({ videoId: VIDEO_ID, autoplay: true });
    const first = page.$("iframe");
    page.setSetting("aspectRatio", "4:3");
    await vi.advanceTimersByTimeAsync(100);
    page.setSetting("aspectRatio", "1:1");
    await vi.advanceTimersByTimeAsync(100);
    expect(page.Homey.setHeight).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(50);
    expect(page.Homey.setHeight).toHaveBeenCalledWith("100%");
    expect(page.$("iframe")).toBe(first);

    page.setSetting("controls", true);
    await vi.advanceTimersByTimeAsync(150);
    expect(page.$("iframe")).not.toBe(first);
    expect(embedUrl(page).searchParams.has("controls")).toBe(false);
    expect(page.Homey.setHeight).toHaveBeenCalledTimes(1);
  });

  it("pauses the player while the dashboard is hidden and resumes an autoplaying video", () => {
    const page = load({ videoId: VIDEO_ID, autoplay: true });
    const post = vi.spyOn(page.$("iframe").contentWindow, "postMessage");
    const setVisibility = (state) => {
      Object.defineProperty(page.document, "visibilityState", {
        configurable: true,
        get: () => state,
      });
      page.document.dispatchEvent(new page.window.Event("visibilitychange"));
    };
    setVisibility("hidden");
    setVisibility("visible");
    expect(post.mock.calls).toEqual([
      [
        JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
        "https://www.youtube-nocookie.com",
      ],
      [
        JSON.stringify({ event: "command", func: "playVideo", args: [] }),
        "https://www.youtube-nocookie.com",
      ],
    ]);
  });

  it("explains that iOS cannot play the video and loads no player there", () => {
    const page = load(
      { videoId: VIDEO_ID, autoplay: true, aspectRatio: "9:16" },
      { beforeReady: (window) => Object.assign(window, { __SIMULATE_IOS__: true }) },
    );
    expect(page.$(".message-title").textContent).toBe("Video is not available on iPhone and iPad");
    expect(page.$("iframe")).toBeNull();
    expect(page.Homey.ready).toHaveBeenCalledWith({ height: "177.78%" });

    page.setSetting("aspectRatio", "1:1");
    vi.advanceTimersByTime(150);
    expect(page.Homey.setHeight).not.toHaveBeenCalled();
  });
});
