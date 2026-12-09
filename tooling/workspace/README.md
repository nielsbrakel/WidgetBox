# @homey-widgets/workspace

Finds the Homey apps and widgets in a repository and reads its `homey-widgets.config.json`. The
other `@homey-widgets` packages use it; it has no dependencies.

An app is any folder in the apps folder with an `app.json` or `.homeycompose/app.json`; a widget is
a folder in its `widgets/` with a `widget.compose.json`.

```js
import { homeyApps, loadConfig, widgetsOf } from "@homey-widgets/workspace";

const config = loadConfig(process.cwd());
for (const app of homeyApps(config.appsDir)) console.log(app.id, widgetsOf(app).length);
```

## homey-widgets.config.json

Optional, at the repository root. Every key has a default:

| Key               | Default               | Used for                                                           |
| ----------------- | --------------------- | ------------------------------------------------------------------ |
| `appsDir`         | `"apps"`              | Where the Homey apps are                                           |
| `languages`       | `["en"]`              | The languages release notes need, and the sandbox switches between |
| `stripPrefixes`   | `[]`                  | Dropped from an app id's last segment to get its short name        |
| `bundleBudgetsKb` | `{ "default": 1024 }` | Most KB a built app may ship, per app id or `default`              |
| `sandbox`         | `{}`                  | `defaultWidget`: the widget the sandbox opens first                |
