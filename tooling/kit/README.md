# @homey-widgets/kit

Small helpers every Homey widget page needs: reporting its height, ticking on the minute, reading
the clock in the Homey's time zone, translating error codes. One plain script that defines the
global `WidgetKit` in a page and is a CommonJS module in tests.

Homey serves nothing from outside a widget's `public/` folder and apps can't have runtime
dependencies, so the kit is copied into each widget that loads it:

```html
<script src="vendor/widget-kit.js"></script>
```

```sh
widget-kit sync    # write missing or stale copies, remove unused ones
widget-kit check   # report them and fail (CI, pre-commit)
widget-kit sync --apps homey   # apps in another folder than apps/
```

Never edit a copy: it starts with a `GENERATED` header and the check fails on any change.
