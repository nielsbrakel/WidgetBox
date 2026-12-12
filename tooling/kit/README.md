# @homey-widgets/kit

Small helpers every Homey widget page needs: reporting its height, ticking on the minute, reading
the clock in the Homey's time zone, translating error codes. One plain script that defines the
global `WidgetKit` in a page and is a CommonJS module in tests.

Homey serves nothing from outside a widget's `public/` folder and apps can't have runtime
dependencies, so the kit is copied into each widget that loads it:

```html
<script src="vendor/widget-kit.js"></script>
```

It also has a small stylesheet with what every page shares: a transparent page in Homey's text
color and font, `--text-light` for secondary text that stays readable (Homey's own light text is
below WCAG AA contrast), and `.color-blue|green|orange|red` classes that set `--accent` from
Homey's colors for a shared color setting. Link it before the widget's own stylesheet:

```html
<link rel="stylesheet" href="vendor/widget-kit.css" /> <link rel="stylesheet" href="style.css" />
```

```sh
widget-kit sync    # write missing or stale copies, remove unused ones
widget-kit check   # report them and fail (CI, pre-commit)
widget-kit sync --apps homey   # apps in another folder than apps/
```

Never edit a copy: it starts with a `GENERATED` header and the check fails on any change.
