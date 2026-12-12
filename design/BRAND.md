# Brand

The apps are one family, **Pane**: each app is called Pane and its category (Pane Time, Pane Weather, Pane Media, Pane Frame, Pane Play; D-037). They share a drawing style, the Peekaboo mark and a store image layout; they differ in hue, mood and subject.

Sort a widget into the category that answers the question a person has when they look at it, not by where its data comes from: Time (when is it?), Weather (what's it like outside?, so the Windy map too), Media (what can I watch or listen to?), Frame (how do I lay it out?), Play (something fun). Ideas that fit none yet (transport departures, waste pickup, energy prices) wait until there are three or more of them.

## Family rules

- **Icons** (`apps/*/assets/icon.svg`): the Peekaboo mark, a 960×960 line drawing, `stroke-width="44"`, round caps and joins, `fill="none"`, content inside 40–920 so it uses the canvas. Every icon is the same rounded pane (`rect x=60 y=60 840×840 rx=200`) with two solid eyes (`r=44`) peeking up from the bottom, and one simple line sign of its category above them: a clock (Time), a cloud (Weather), a play triangle (Media), two header lines (Frame). Pane Play has no sign: its eyes sit higher, above a smile. No other solid shapes, no text, no backgrounds. Homey draws the icon white on the brand color. `design/app-icons/preview.html` shows every icon that way at 240, 64 and 32 px.
- **Store images** (`apps/*/assets/images`): the app's real widgets on a Homey-style dashboard, tinted with the app's brand color. Room title on the left with a short mood line in the brand color. `small.jpg` is a close-up of one or two widgets because a whole dashboard is unreadable at 250×175. Rendered by `design/store-images/render.mjs`.
- **Widgets themselves** keep Homey's own colors, fonts and spacing. Brand colors live around the widgets (store listing, icon, store images), never inside them, so they still feel native on the dashboard.

## Palette

One hue per app, spread around the wheel so they are easy to tell apart side by side. Every brand color has at least 4.5:1 contrast with white for the icon. The source of truth is `design/store-images/brand.mjs`; `brandColor` in each app's `.homeycompose/app.json` matches it.

| App          | Brand color          | Contrast with white | Store image mood                  |
| ------------ | -------------------- | ------------------- | --------------------------------- |
| Pane Time    | `#4646D8` indigo     | 6.7:1               | dark, bedroom in the morning      |
| Pane Weather | `#0A6FC2` sky blue   | 5.2:1               | light, hallway before heading out |
| Pane Frame   | `#0F7A5C` green      | 5.3:1               | light, calm sectioned dashboard   |
| Pane Media   | `#D1401A` red-orange | 4.7:1               | dark, living room movie night     |
| Pane Play    | `#CC3D5C` raspberry  | 4.8:1               | its own pixel-art store images    |

Indigo is also the family color (the logo). Homey's own blue (`#0080D9`) was considered for Weather but has only 4.1:1 with white.

The previous colors (purple, blue, slate, deep orange, teal) had two near neighbours (blue and teal) and a slate that read as greyed out in the store list.

## Store text

What the store shows next to the images, in English and Dutch (`README.nl.txt`, `nl` in the
compose manifest):

- **Description** (`description` in `.homeycompose/app.json`): one specific sentence about what
  the app does, not "adds support for X".
- **`README.txt`**: plain text, no Markdown, URLs, changelog or app name (the store shows the
  name above it). Two short paragraphs that tell what you can do, not a feature or settings list.
  A Pane app's README starts with the family sentence, followed in the same paragraph by what the app is about:
  "Pane is a small family of widgets made to feel at home on your Homey dashboard." /
  "Pane is een kleine familie widgets die zich thuis voelen op je Homey-dashboard."
- **Tone**: friendly, functional and humble; no "premium", "stunning" or "ultimate". Say
  "several" or "a collection of" rather than a count, so the text stays true as widgets come
  and go.
- **Widget previews** (`preview-light.png`, `preview-dark.png`): 1024×1024, transparent, simple
  shapes and no text, made from the Athom Figma widget preview template.

`design/store-images/render.mjs` captures the real widgets from the sandbox (start `pnpm sandbox`
first) at a frozen 10:09 and writes the three JPGs at quality 82; `scenes.mjs` says which widgets
go where. Run it again after a widget changes how it looks.

## Name

**Pane** (adopted 2026-12-12, D-037). Every widget is a pane, a clear window onto one part of the home. App names are "Pane" and a category word, the same in English and Dutch so the family reads as one brand; the Dutch words people search for (klok, weer, aftellen) are in the tags. Every app has the tag `pane`.

Checked before adopting: no app in the Homey App Store was called Pane (all 1,866 listed apps, December 2026). "Panne" means a breakdown in Flemish and "pane" is bread in Italian; neither was judged a problem. Not checked: trademarks and domains.

App ids (`com.nielsvanbrakel.widgetbox-*`) stay as they are: users never see them, and changing them after a release would split installs. The repository keeps the name WidgetBox.
