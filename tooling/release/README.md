# @homey-widgets/release

Release tools for a monorepo of Homey apps versioned with
[changesets](https://github.com/changesets/changesets).

```sh
widget-release sync-versions          # after `changeset version`
widget-release plan                   # in a release workflow, prints apps=<json>
widget-release check-bundles [app…]   # homey app build, then check each bundle
```

- **sync-versions** copies each app's new `package.json` version into `.homeycompose/app.json`
  and `app.json`, and its release notes into `.homeychangelog.json`. A changeset has one line per
  configured language (`en: …`, `nl: …`); the store's 400-character limit is enforced.
- **plan** reads `PUBLISHED` (changesets/action's output), `APP` (a manual run's short name) and
  `HOLD` (short names never published automatically) from the environment.
- **check-bundles** fails a build that ships development files (tests, docs, `sandbox/`, Markdown,
  `node_modules` beyond Homey's stub) or exceeds its budget in `bundleBudgetsKb`.

Settings come from `homey-widgets.config.json` (see `@homey-widgets/workspace`).
