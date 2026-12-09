import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const Header = createRequire(import.meta.url)("./public/header.js");

describe("readConfig", () => {
  it("is medium, bold, left-aligned and in the Homey text color by default", () => {
    expect(Header.readConfig({ text: "Kitchen" })).toEqual({
      text: "Kitchen",
      height: 40,
      fontSize: "var(--homey-font-size-large, 20px)",
      lineHeight: "var(--homey-line-height-large, 28px)",
      fontWeight: "bold",
      textAlign: "left",
      color: "",
    });
  });

  it.each([
    ["xsmall", "small", "14px", "20px", 24],
    ["small", "default", "17px", "24px", 32],
    ["medium", "large", "20px", "28px", 40],
    ["large", "xlarge", "24px", "32px", 48],
    ["xlarge", "xxlarge", "32px", "40px", 56],
    ["huge", "large", "20px", "28px", 40],
    ["constructor", "large", "20px", "28px", 40],
    ["__proto__", "large", "20px", "28px", 40],
    [undefined, "large", "20px", "28px", 40],
  ])(
    "size %j uses the Homey %s font (%s on %s) and is %d px high",
    (size, font, px, line, height) => {
      const config = Header.readConfig({ size });
      expect(config.fontSize).toBe(`var(--homey-font-size-${font}, ${px})`);
      expect(config.lineHeight).toBe(`var(--homey-line-height-${font}, ${line})`);
      expect(config.height).toBe(height);
    },
  );

  it.each([
    ["thin", "300"],
    ["normal", "normal"],
    ["bold", "bold"],
    ["heavy", "bold"],
    ["constructor", "bold"],
    [undefined, "bold"],
  ])("weight %j is %s", (fontWeight, weight) => {
    expect(Header.readConfig({ fontWeight }).fontWeight).toBe(weight);
  });

  it.each([
    ["left", "left"],
    ["center", "center"],
    ["right", "right"],
    ["justify", "left"],
    [undefined, "left"],
  ])("alignment %j aligns %s", (horizontalAlignment, align) => {
    expect(Header.readConfig({ horizontalAlignment }).textAlign).toBe(align);
  });

  it.each([
    ["default", ""],
    ["blue", "var(--homey-color-blue-500, #0099ff)"],
    ["green", "var(--homey-color-green-500, #26c281)"],
    ["orange", "var(--homey-color-orange-500, #ff9500)"],
    ["red", "var(--homey-color-red-500, #ff3b30)"],
    ["purple", "var(--homey-color-purple-500, #a855f7)"],
    ["pink", ""],
    ["toString", ""],
    ["__proto__", ""],
  ])("color %j is %j (empty: the Homey text color)", (color, css) => {
    expect(Header.readConfig({ color }).color).toBe(css);
  });

  it.each([
    ["Garden", "Garden"],
    ["", ""],
    [undefined, ""],
    [null, ""],
  ])("text %j shows %j", (text, shown) => {
    expect(Header.readConfig({ text }).text).toBe(shown);
  });
});
