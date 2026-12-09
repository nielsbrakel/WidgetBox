// The aquarium in the sandbox (@homey-widgets/sandbox): named saves as debug scenarios, played on
// the real game rules (aquarium-mocks.js). Development only: .homeyignore keeps sandbox/ out of
// the app.
import { handleAquariumApi } from "./aquarium-mocks.js";

export default {
  scenarios: {
    aquarium: {
      default: { label: "Fresh Start (tutorial)", type: "mock", group: "Progression" },
      "pond-day2": { label: "Pond, day 2", type: "mock", group: "Progression" },
      amazon: { label: "Amazon unlocked", type: "mock", group: "Progression" },
      reef: { label: "Coral reef (eel + clownfish)", type: "mock", group: "Progression" },
      "abyss-night": { label: "Abyss", type: "mock", group: "Progression" },
      eggs: { label: "Eggs ready", type: "mock", group: "Situations" },
      "tank-full": { label: "Tank full + eggs", type: "mock", group: "Situations" },
      neglected: { label: "Away for 3 days", type: "mock", group: "Situations" },
      rich: { label: "Everything unlocked", type: "mock", group: "Situations" },
      "garden-pond": { label: "Garden: Pond plants growing", type: "mock", group: "Art gallery" },
      "garden-amazon": { label: "Garden: Amazon in bloom", type: "mock", group: "Art gallery" },
      "planted-amazon": {
        label: "Planted: dense Amazon scape",
        type: "mock",
        group: "Art gallery",
      },
      "planted-pond": { label: "Planted: dense pond scape", type: "mock", group: "Art gallery" },
      "life-stages": { label: "Fish at every life stage", type: "mock", group: "Art gallery" },
      "gallery-pond": { label: "Gallery: Pond", type: "mock", group: "Art gallery" },
      "gallery-amazon": { label: "Gallery: Amazon", type: "mock", group: "Art gallery" },
      "gallery-reef": { label: "Gallery: Reef", type: "mock", group: "Art gallery" },
      "gallery-abyss": { label: "Gallery: Abyss", type: "mock", group: "Art gallery" },
    },
  },

  /** @param {{ widgetId: string, method: string, body: unknown, scenarioId: string }} call */
  api({ widgetId, method, body, scenarioId }) {
    if (widgetId !== "aquarium") return undefined;
    return handleAquariumApi(method, body, scenarioId);
  },
};
