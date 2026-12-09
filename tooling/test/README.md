# @homey-widgets/test

Test helpers for Homey widgets. `loadWidget` loads a widget's real `public/index.html` in jsdom,
inlines the scripts it loads from its own folder, and calls its `onHomeyReady` with a mocked Homey
SDK that translates from the app's `locales/`.

```js
import { loadWidget } from "@homey-widgets/test/load-widget";
import { vi } from "vitest";

vi.useFakeTimers();
const { $, Homey, ready, setSetting } = loadWidget(import.meta.dirname, {
  settings: { size: "large" },
  language: "en",
});
await ready;
expect(Homey.ready).toHaveBeenCalled();
```

Options: `settings`, `api` (the widget API mock), `language`, `instanceId`, `reducedMotion` and
`beforeReady(window)`. It returns the window, the Homey mock, `ready`, `$`, `$$`, `emit(event,
...args)` and `setSetting(key, value)`. Peer dependencies: `vitest` and `jsdom`.
