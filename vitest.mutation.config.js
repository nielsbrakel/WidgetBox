import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config.js";

// Mutation testing (stryker.config.mjs) runs the unit tests on instrumented copies of the code.
export default mergeConfig(
  base,
  defineConfig({
    test: {
      // These tests read the sources as text: Stryker's instrumented copies contain
      // `new Function(` (the repo check), and their strings are wrapped in mutant switches (the
      // aquarium catalog's checks of the ids and icons engine.js and views.js handle).
      testNamePattern: /^(?!.*(never turns strings into code|read from its source))/,
      // Instrumented code is slower: the aquarium's weeks-long pacing simulation takes several
      // times its normal second.
      testTimeout: 60_000,
    },
  }),
);
