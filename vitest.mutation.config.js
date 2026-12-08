import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config.js";

// Mutation testing (stryker.config.mjs) runs the unit tests on instrumented copies of the code.
export default mergeConfig(
  base,
  defineConfig({
    test: {
      // This repo check reads the sources as text, and Stryker's instrumented copies contain
      // `new Function(`.
      testNamePattern: /^(?!.*never turns strings into code)/,
      // Instrumented code is slower: the aquarium's weeks-long pacing simulation takes several
      // times its normal second.
      testTimeout: 60_000,
    },
  }),
);
