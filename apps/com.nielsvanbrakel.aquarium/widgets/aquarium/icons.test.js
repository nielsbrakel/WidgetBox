import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { iconShape } = require("./public/icons.js");

describe("iconShape", () => {
  it("draws each run of equal cells on a row as one rectangle", () => {
    const plus = iconShape("plus");
    expect(plus.viewBox).toBe("0 0 10 10");
    expect(plus.paths).toEqual([
      {
        d: "M4 1h2v1h-2zM4 2h2v1h-2zM4 3h2v1h-2zM1 4h8v1h-8zM1 5h8v1h-8zM4 6h2v1h-2zM4 7h2v1h-2zM4 8h2v1h-2z",
        fill: "currentColor",
        faded: false,
      },
    ]);
  });

  it("gives fixed colours their own path, in the order they first appear", () => {
    const coin = iconShape("coin");
    expect(coin.paths.map((p) => p.fill)).toEqual(["#7a4a0c", "#ffcf3a", "#fff3b0", "#e3961c"]);
  });

  it("fades the cells marked d and keeps them in the text colour", () => {
    const food = iconShape("food");
    expect(food.paths).toEqual([
      expect.objectContaining({ fill: "currentColor", faded: true }),
      expect.objectContaining({ fill: "currentColor", faded: false }),
    ]);
    expect(food.paths[0].d.startsWith("M0 0h1v1h-1z")).toBe(true);
  });

  it("mirrors the left arrow for the right one", () => {
    expect(iconShape("left").paths[0].d).toContain("M5 1h2v1h-2z");
    expect(iconShape("right").paths[0].d).toContain("M3 1h2v1h-2z");
  });

  it.each(["nope", "constructor", "__proto__", "toString"])("has no shape for %s", (name) => {
    expect(iconShape(name)).toBeNull();
  });
});
