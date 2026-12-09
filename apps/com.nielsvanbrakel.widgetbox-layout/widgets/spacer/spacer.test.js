import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const Spacer = createRequire(import.meta.url)("./public/spacer.js");

describe("readConfig", () => {
  it.each([
    [{ height: 32 }, 32],
    [{ height: 48 }, 48],
    [{ height: "64" }, 64],
    [{ height: 64.9 }, 64],
    [{ height: 8 }, 8],
    [{ height: 7 }, 8],
    [{ height: 0 }, 8],
    [{ height: -20 }, 8],
    [{ height: 200 }, 200],
    [{ height: 201 }, 200],
    [{ height: 5000 }, 200],
    [{}, 32],
    [{ height: null }, 32],
    [{ height: "" }, 32],
    [{ height: "abc" }, 32],
    [{ height: Number.NaN }, 32],
  ])("%j is %d pixels high", (settings, height) => {
    expect(Spacer.readConfig(settings)).toEqual({ height });
  });
});
