// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { setIframeTheme } from "./homeyStyles.js";

const page = (bodyClass = "") => {
  const doc = document.implementation.createHTMLDocument("widget");
  if (bodyClass) doc.body.className = bodyClass;
  return doc;
};

describe("REQ-SBX-005 setIframeTheme", () => {
  it("marks dark mode the way a Homey dashboard does", () => {
    const doc = page();
    setIframeTheme(doc, "dark");
    expect([...doc.body.classList]).toEqual([
      "homey-theme-dark",
      "homey-dark-mode",
      "homey-widget",
    ]);
    expect(doc.body.dataset.theme).toBe("dark");
  });

  it("switches back to light without leaving dark classes behind", () => {
    const doc = page();
    setIframeTheme(doc, "dark");
    setIframeTheme(doc, "light");
    expect([...doc.body.classList]).toEqual(["homey-widget", "homey-theme-light"]);
  });

  it.each(["homey-widget-full", "homey-widget-small", "homey-widget"])(
    "keeps a page's own %s layout class",
    (layout) => {
      const doc = page(layout);
      setIframeTheme(doc, "light");
      expect(doc.body.classList.contains(layout)).toBe(true);
      expect(doc.body.classList.length).toBe(2);
    },
  );

  it("adds the Homey variables once, however often the theme changes", () => {
    const doc = page();
    setIframeTheme(doc, "light");
    setIframeTheme(doc, "dark");
    const styles = doc.querySelectorAll("#homey-mock-styles");
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toContain("--homey-font-size-default: 17px;");
  });

  it("ignores a frame without a document body", () => {
    expect(() => setIframeTheme(null, "dark")).not.toThrow();
  });
});
