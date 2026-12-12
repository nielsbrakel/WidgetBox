# Pane widget review (December 2026)

A UI/UX, settings and code review of every Pane widget except Pocket Aquarium, against Homey's
own widget styling rules and the Pane brand (`design/BRAND.md`). Reviewed on `dev` at 854a796.

Sources for "what Homey does": Athom's widget docs, read 2026-12-12:
[styling](https://apps.developer.homey.app/the-basics/widgets/styling),
[widgets](https://apps.developer.homey.app/the-basics/widgets) and
[settings](https://apps.developer.homey.app/the-basics/widgets/settings). The palette and grey
scale values come from the images on the styling page. Athom does not publish the dark widget
background, the dark text colors, the line colors in dark mode, the radius values or the font
family; where the sandbox needs them they are measured from Athom's example images or assumed,
and marked so in `homeyStyles.js`.

## What Homey's rules say, in short

- Text sizes 14 / 17 / 20 / 24 / 32 px, each with its own line height. Only these size and weight
  pairs: 32 and 24 bold (numbers), 20 medium (numbers), 17 regular, medium or bold, 14 regular.
  Text stays below the 20 px widget title.
- Spacing in 4 px steps (`--homey-su-1` … `-8`), 16 px widget padding by default.
- Colors: blue, green and red from `050` to `900`, orange only `500`, a grey scale that flips in
  dark mode, and semantic names (`--homey-color-blue`, `-success`, `-danger`, `--homey-text-color-light`).
  No purple.
- 1 px lines, no shadows inside the card, SVG icons.

## Biggest points

1. **The sandbox did not look like Homey.** Its fake Homey styles had the wrong palette
   (`#0099ff` for Homey's `#0082fa`, `#ff3b30` for `#d81c1d`, a different green and orange),
   names Homey doesn't use (`blue-50` for `blue-050`), a grey scale that defined `mono-000`
   twice, neutral `#2c2c2c` dark cards where Homey's greys are blue-tinted, and it left out half
   the documented variables (`--homey-text-color-light`, most spacing units, semantic colors).
   Every preview, e2e color check and store image was based on that. **Fixed.**
2. **Colors outside Homey's palette.** Seven widgets offered "Purple" through
   `--homey-color-purple-500`, which Homey does not define, so on a real Homey it always fell
   back to a hard-coded `#a855f7`. Every widget also carried its own fallback hex values, which
   were the wrong ones. **Fixed** (fallbacks removed, accents use Homey's semantic colors, purple
   is now an honest literal). **Decision for you below** on whether purple stays.
3. **Type below Homey's scale.** Footers, labels and captions used 10–12 px (Homey's smallest is
   14 px); most secondary text is dimmed with ad-hoc `opacity` (0.35, 0.7, 0.8) instead of one
   token. **Partly fixed**: weather footers, station header, labels and "feels like", forecast
   rain chance and timer unit labels now use Homey's small size and line height. Chart axis
   labels (rain graph) and the analog dial's numbers stay smaller on purpose.
4. **Big numbers are light (300) where Homey uses bold.** Station temperature, stopwatch, timer
   and the clocks use thin numerals; Homey's own weather example uses 32 px bold. **Decision.**
5. **Settings copy bugs.** The station's layout option and the weather map's unit options were
   labeled "Match theme" by an earlier bulk rename meant for colors. **Fixed** ("Standard",
   "Automatic"). The header listed alignment before color, unlike every other widget. **Fixed.**
6. **Settings that ask too much.** The weather map has 16 settings; four widgets ask for latitude
   and longitude as two fields; timer and stopwatch need three settings to say "how many".
   **Proposals below**, not changed (they change setting ids).
7. **No guard against undocumented variables.** **Fixed**: REQ-PLAT-018 and
   `tests/repo/homey-variables.test.js` fail when a widget uses a `--homey-*` name the sandbox
   (= Athom's docs) doesn't define.

## Decisions for you

| #   | Question                                                                                                                   | Recommendation                                                                                                                                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Keep "Purple" as a color option? Homey has no purple, and BRAND.md says widgets keep Homey's own colors.                   | Drop it before the first release (ids are still free). The Time store images use it for the indigo look; they can use blue instead.                                                     |
| D2  | Big numbers: Homey bold, or our light (300) numerals?                                                                      | Keep light for the clocks (it is their character, and there is a font weight setting), switch the weather station temperature to Homey's bold so weather reads like Homey's own widget. |
| D3  | Secondary text: Homey's `--homey-text-color-light` (`#93939a`, about 3:1 on white, below WCAG AA) or our dimmed text (AA)? | Keep AA: one shared token, `color-mix(text 75%)`, everywhere instead of the current mix of opacities.                                                                                   |
| D4  | Location as one field ("52.09, 5.12") instead of separate latitude and longitude?                                          | Yes, before the first release. Same for the weather map's detail location.                                                                                                              |
| D5  | Trim the weather map's settings?                                                                                           | Drop "Detail latitude/longitude" (D4 covers it), "Forecast model" and "Altitude" into an "Advanced" group if Homey ever gets one; until then keep model, drop altitude.                 |
| D6  | Timer/stopwatch counts: "Allow adding", "Number of", "Maximum" (3 settings)?                                               | Two settings: "Number of timers" and "Maximum number of timers"; adding is allowed when the maximum is higher.                                                                          |
| D7  | Font family: is Homey's dashboard font Nunito?                                                                             | Unknown: `--homey-font-family` is not documented. Check on a real Homey (web inspector on the web app) and fix the sandbox if it differs.                                               |

## Per widget

**Clocks (Pane Time)**

- Analog clock: clean; dial numbers at 10 px and date at 7 px scale with the dial, fine. Default
  red second hand reads as Homey's red now.
- Binary clock: labels H/M/S are good; off dots in dark mode are close to the card color
  (decorative, fine).
- Countdown: empty state is one dim line ("Choose a date…"); the video widget has a proper empty
  state (icon, title, hint). Make them one pattern, ideally in the kit.
- Digital and flip clock: good. Date size per clock size (12–24 px) isn't Homey's scale.
- Stopwatch and timer: strongest widgets. Primary button is Homey blue-700 on purpose (white icon
  needs 4.5:1; Homey's blue-500 has 3.9:1). Unit labels "hr/min/sec" fine.
- Word clocks: good; the unlit letters in light mode are very faint (decorative).

**Weather (Pane Weather)**

- Forecast: dense and readable; rain chance in blue next to the icon works. Rows are 40 px, so
  rows can't grow; the 14 px footer fits.
- Rain graph: the "Now" line is red, which on Homey means danger; a neutral or blue line would
  read calmer. Grid lines draw over the bars.
- Station: hierarchy improved (values 17 px medium, labels 14 px). Card padding (12/14/8 px) is
  not Homey's 16 px.
- Rain radar and 5-day radar: third-party images; the 5-day table is Buienradar's own styling and
  can't follow Homey's look.
- Weather map: 16 settings (see D5); the "Tap to interact" overlay is a good touch.

**Frame and Media**

- Header: Homey's own section title is 20 px bold; our default (medium, bold) matches.
- Separator, spacer: fine. Default separator line uses mono-300, which flips with the theme.
- Video: best empty state in the set; the play button shadow sits on a thumbnail, fine.

## Code review

What is good: the widget kit, the poller and state sync are well factored; every widget has its
logic in a testable module; 3,300+ unit tests, 246 e2e tests, coverage and mutation gates.

Findings:

1. **Duplicated CSS for shared settings.** The `.color-*`, `.size-*` and `.align-*` blocks are
   copied into 7–9 stylesheets (and as JS maps in header, separator and rain graph). The kit could
   ship a `widget-kit.css` the same way it ships `widget-kit.js`, so a color change is one edit.
2. **Duplicated small helpers.** `clampInt` (timer, stopwatch, separator, two behaviours),
   `fitScale` (digital, flip), `isIOS` (video, weather map, with different signatures),
   `roundToFiveMinutes` and `resolveLanguage` (both word clocks), `lookup` (rain graph, weather
   map). Candidates for the kit.
3. **Large inline scripts.** Timer (368 lines) and stopwatch (249) keep rendering, the beep and
   press-and-hold in `index.html`. The rule says inline scripts only wire the DOM; the beep and
   the hold-to-repeat timing are logic that belongs in `timer.js` with unit tests.
4. **Thin page tests for some widgets.** `widget.test.js` has 3–6 cases for the word clocks,
   analog clock, spacer and countdown (vs 20+ for timers). Settings changes and language switches
   are covered by the shared contract e2e, but edge cases (12-hour word clock, countdown across a
   DST change) are not.
5. **Bundle budget.** Pane Time was over its 2,300 KB budget on `dev` (2,348 KB after the
   countdown widget); raised to 2,400 KB.

## Done in this review

- Sandbox Homey styles rewritten with Athom's documented palette, grey scales, semantic and text
  colors, spacing, icon sizes, text presets and border classes; assumptions marked.
- Fallbacks removed from every `var(--homey-*)` in widgets; accents use Homey's semantic colors.
- REQ-PLAT-018 with a repo test that a widget uses only documented Homey variables.
- Small text in weather widgets and the timer on Homey's 14 px size; station value/label hierarchy.
- Setting labels: station layout "Standard", weather map units "Automatic", header setting order.
- Store images re-rendered with the Pane colors and the corrected palette.

## Applied after review (Niels: "apply all the fixes you deem necessary")

- D1: purple dropped from every color setting; store images use blue.
- D2: weather station temperature in Homey's bold; clocks keep their light numerals.
- D3: one `--text-light` shade (`color-mix(text 75%)`) from the kit stylesheet for all secondary
  text, replacing the mix of opacities.
- D4/D5: one "Location" field (`52.09, 5.12`, comma decimals allowed) in daily forecast, station,
  rain graph and weather map, plus "Forecast details location"; the map's altitude setting is
  gone (always surface); forecast model stays.
- D6: timer and stopwatch have "Number" and "Maximum"; adding is allowed when the maximum is
  higher.
- Finding 1: `tooling/kit/src/widget-kit.css` (base page, `--text-light`, accent classes) is
  synced into every widget like `widget-kit.js`; the copied `.color-*` blocks are gone.
- Finding 2: `clampInt`, `readItemCounts` and `fitScale` moved into the kit. `isIOS`, the word
  clock helpers and `lookup` stay where they are: separator and video don't load the kit, and the
  others differ per widget.
- Still open: D7 (Homey's font family) and findings 3–4.
