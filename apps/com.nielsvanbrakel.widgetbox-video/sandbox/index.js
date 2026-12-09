// The video widget in the sandbox (@homey-widgets/sandbox): its debug scenarios. Development
// only: .homeyignore keeps sandbox/ out of the app.
export default {
  scenarios: {
    video: {
      default: { label: "Normal (Default)", type: "mock" },
      ios: { label: "Simulate iOS", type: "mock", globals: { __SIMULATE_IOS__: true } },
    },
  },
};
