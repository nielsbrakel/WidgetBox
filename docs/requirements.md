# Requirements

What WidgetBox does and must keep doing, as short sentences a test can check. Words are those of
[CONTEXT.md](CONTEXT.md); the reasons are in [decisions.md](decisions.md).

Every requirement has an id that never changes or gets reused. Its status is one of:

- **Active**: true today. At least one test names the id (see [testing.md](testing.md#requirement-ids)).
- **Manual**: true today, but only a person can check it: the row says how, and the
  [release checklist](testing.md#release-checklist) repeats it before each release.
- **Planned**: intended, not true yet. No test names it until it is done and the row says Active.

`tests/repo/requirements.test.js` fails when an Active requirement is named by no test, when a
test names an id that is not here, and when a test names a Planned one.

## Every widget (PLAT)

| ID           | Requirement                                                                                                                                                                           | Status |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| REQ-PLAT-001 | Every widget calls `Homey.ready()` exactly once, in English and in Dutch, without a missing translation or an uncaught error.                                                         | Active |
| REQ-PLAT-002 | A widget's height comes from its content, a setting, an aspect ratio or a fixed height; a content-sized widget reports its height to Homey only when it changes.                      | Active |
| REQ-PLAT-003 | Widgets follow Homey's light and dark theme through Homey's CSS variables and the `homey-dark-mode` class, never `prefers-color-scheme`.                                              | Active |
| REQ-PLAT-004 | Every text a user sees exists in English and Dutch: app and widget names and descriptions, settings and their options, and the widgets' own text. No locale key is unused or missing. | Active |
| REQ-PLAT-005 | Widget names, setting labels and options are written in sentence case (D-010).                                                                                                        | Active |
| REQ-PLAT-006 | A shared setting (size, color, horizontal alignment, font weight, time format) has the same id, label and options in every widget that has it (D-010).                                | Active |
| REQ-PLAT-007 | A widget applies a changed setting without being reloaded; only the aquarium reads its settings when it loads.                                                                        | Active |
| REQ-PLAT-008 | A setting value a widget does not know, also one named like an object property, counts as the setting's default.                                                                      | Active |
| REQ-PLAT-009 | Animated widgets stop endless animation when the system asks for reduced motion (D-021).                                                                                              | Active |
| REQ-PLAT-010 | Every widget passes axe's WCAG 2.2 AA rules in the light and the dark theme (D-021).                                                                                                  | Active |
| REQ-PLAT-011 | Settings and remote data reach a page as text or through a fixed lookup, never as HTML, and no shipped file turns a string into code.                                                 | Active |
| REQ-PLAT-012 | Apps and widgets contact only a fixed list of hosts, over https; embedded frames get a referrer policy and new windows open without an opener.                                        | Active |
| REQ-PLAT-013 | A widget API refuses a malformed id, body or action before it stores anything, and caps what it stores.                                                                               | Active |
| REQ-PLAT-014 | Each app ships on its own: no runtime dependencies and no code from outside its folder; the shared widget code in it is an unedited copy of `tooling/kit` (D-003, D-014).             | Active |
| REQ-PLAT-015 | A widget does no periodic work while the dashboard is hidden, and catches up as soon as it is shown again.                                                                            | Active |
| REQ-PLAT-016 | Every interaction is a tap; nothing needs hover, a swipe or a drag, which the dashboard takes for scrolling. Timer, stopwatch and video buttons are at least 44 px.                   | Active |
| REQ-PLAT-017 | Every widget works on a real Homey Pro, in the Homey app on Android and iOS and in the web app, in light and dark. Manual: the [release checklist](testing.md#release-checklist).     | Manual |
| REQ-PLAT-018 | Widgets use only the CSS variables Homey documents; the sandbox defines each of them with Athom's published values, so a preview matches a real dashboard.                            | Active |

## Clocks (CLK)

| ID          | Requirement                                                                                                                                                  | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| REQ-CLK-001 | A clock shows the device's local time and is right again at once when the dashboard wakes, also after sleeping a whole number of hours.                      | Active |
| REQ-CLK-002 | A clock with a time format shows 12- or 24-hour time; in 12-hour time its AM or PM is translated.                                                            | Active |
| REQ-CLK-003 | A screen reader reads the time of every clock, in the dashboard's language.                                                                                  | Active |
| REQ-CLK-004 | The analog clock has five styles (modern, minimal, classic, classic without numbers, Swiss), an optional second hand and an optional date.                   | Active |
| REQ-CLK-005 | The digital clock shows optional seconds and an optional date in one of nine formats, in the dashboard's language, and turns the date over at midnight.      | Active |
| REQ-CLK-006 | The flip clock flips a card when its digit changes, without flaps under reduced motion, with optional seconds and colons and a period card in 12-hour time.  | Active |
| REQ-CLK-007 | The binary clock lights a column of dots per digit, horizontally or vertically, with optional labels and seconds, and keeps every dot inside a narrow card.  | Active |
| REQ-CLK-008 | The word clocks (grid and sentence) tell the time in five-minute steps in English or Dutch, in Homey's language unless one is chosen.                        | Active |
| REQ-CLK-009 | The countdown shows the calendar days, or days, hours and minutes, to a chosen date; it says today on the day and is done after it, or counts up when asked. | Active |
| REQ-CLK-010 | The ring clock fills a ring for the hours (a day, or 12 hours in 12-hour time), the minutes and optional seconds, with the time in the middle.               | Active |
| REQ-CLK-011 | The dot matrix clock lights the time in five by seven dots per digit, with optional seconds and a period in 12-hour time.                                    | Active |

## Timers and stopwatches (TMR)

| ID          | Requirement                                                                                                                                                                                       | Status |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| REQ-TMR-001 | A stopwatch starts, pauses and resets, shows hundredths unless they are turned off, and records laps, newest first, with the fastest and the slowest marked.                                      | Active |
| REQ-TMR-002 | A timer's duration is set with steppers (wrapping around, by keyboard, repeating while held) up to 23:59:59; Start is disabled at zero.                                                           | Active |
| REQ-TMR-003 | A running timer counts down and can be paused and reset; at zero it shows that time is up and the overtime, with Restart and Done.                                                                | Active |
| REQ-TMR-004 | A timer that finishes while its widget is shown alerts once; one that finished while nobody watched does not. The beep of Play sound is in the [release checklist](testing.md#release-checklist). | Active |
| REQ-TMR-005 | Timers and stopwatches live on the Homey per widget instance: they keep running across reloads, show the same on every screen and use the Homey's clock; a paused timer gains no time (D-004).    | Active |
| REQ-TMR-006 | A widget starts with its initial number of timers or stopwatches, adds more up to the maximum and removes them, and keeps a fixed number when the maximum equals the initial number.              | Active |
| REQ-TMR-007 | A changed default duration moves idle timers to it.                                                                                                                                               | Active |
| REQ-TMR-008 | State that was not written for 180 days is deleted (D-005).                                                                                                                                       | Active |
| REQ-TMR-009 | The timer and the stopwatch fit a narrow dashboard column.                                                                                                                                        | Active |

## Weather (WTH)

| ID          | Requirement                                                                                                                                                                                                                           | Status  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| REQ-WTH-001 | A widget's own location setting ("52.09, 5.12") wins; when they are empty the Homey's location is used; a missing or invalid location is explained, never guessed (D-007).                                                            | Active  |
| REQ-WTH-002 | All Buienradar data goes through one cached service per app: equal requests are shared, upstream calls time out and are size-capped, and widgets get normalised data and short error codes (D-006).                                   | Active  |
| REQ-WTH-003 | When a refresh fails, a widget keeps its last data and marks it offline; without earlier data it shows an error that says it retries, never a broken image.                                                                           | Active  |
| REQ-WTH-004 | A widget refreshes on its interval only while shown (the rain graph at most every 5 minutes), loads at once when shown after the interval, ignores an answer older than a newer one, and shows when it updated.                       | Active  |
| REQ-WTH-005 | The rain graph shows the next two hours as bars, a line or a smooth line, with light, moderate and heavy level lines, a now line in Amsterdam time, a tooltip on tap, a dry message and a notice outside the Netherlands and Belgium. | Active  |
| REQ-WTH-006 | The weather station shows the nearest or the chosen station's measurements with translated labels, the wind direction in the dashboard's language, the observation time and a dash for a missing value.                               | Active  |
| REQ-WTH-007 | The weather forecast shows 3, 5 or 7 days from today in Amsterdam, with day names in the dashboard's language, the lowest and highest temperature and the chance of rain.                                                             | Active  |
| REQ-WTH-008 | The rain radar shows the latest radar image at the smallest size that is sharp for its width and pixel density, and swaps in a new image only once it has loaded.                                                                     | Active  |
| REQ-WTH-009 | The 5-day radar shows Buienradar's gadget in a sandboxed frame scaled to the widget's width, and reloads it periodically.                                                                                                             | Active  |
| REQ-WTH-010 | The weather map shows the interactive map at the chosen location, zoom, layer, model, altitude and units; it stays locked behind a visible hint until tapped, locks again, and unloads after a minute hidden.                         | Active  |
| REQ-WTH-011 | The Buienradar credit is always shown and opens Buienradar in a popup.                                                                                                                                                                | Active  |
| REQ-WTH-012 | On iOS, where the Homey app cannot show it, the weather map shows a translated notice instead.                                                                                                                                        | Active  |
| REQ-WTH-013 | A widget refreshes when the service's cache expires, so its data is never older than one cache period (D-022).                                                                                                                        | Planned |

## Layout (LAY)

| ID          | Requirement                                                                                                                                                | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| REQ-LAY-001 | The header shows its text in the chosen size, weight, alignment and color, ends long text with an ellipsis, and takes the height of its size.              | Active |
| REQ-LAY-002 | The separator draws a 1 to 4 px solid, dashed or dotted line in the theme's grey or a palette color, with a side margin of 0 to 200 px, at a fixed height. | Active |
| REQ-LAY-003 | The spacer is empty space of 8 to 200 px (32 by default) that a screen reader skips.                                                                       | Active |

## Video (VID)

| ID          | Requirement                                                                                                                                                                                          | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| REQ-VID-001 | The video source comes from a YouTube link of any common form (watch, youtu.be, shorts, live, embed, playlist) or a bare video or playlist id; a link's `t=` sets the start, unless Start at is set. | Active |
| REQ-VID-002 | Without a video the widget asks for one; an input it does not recognise is explained.                                                                                                                | Active |
| REQ-VID-003 | The video plays in YouTube's privacy-enhanced player, with a referrer policy, a title and a minimal list of permissions.                                                                             | Active |
| REQ-VID-004 | An autoplaying video starts muted; otherwise the widget shows the thumbnail and a play button, loads the player only after a tap, and then plays with sound unless Muted is on.                      | Active |
| REQ-VID-005 | Loop (one video or a playlist), controls and aspect ratio apply; a change that leaves the player the same keeps the video playing.                                                                   | Active |
| REQ-VID-006 | The player pauses while the dashboard is hidden, and an autoplaying video plays again when it is shown.                                                                                              | Active |
| REQ-VID-007 | On iOS the widget explains that the Homey app cannot play embedded videos, and loads no player.                                                                                                      | Active |

## Pocket Aquarium (AQ)

| ID         | Requirement                                                                                                                                                                                             | Status |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| REQ-AQ-001 | A fresh tank opens with a welcome card and a tutorial played with taps only.                                                                                                                            | Active |
| REQ-AQ-002 | The game is saved on the Homey per widget instance; the widget sends its actions in batches and the Homey applies them with the same deterministic rules, so both reach the same save.                  | Active |
| REQ-AQ-003 | Time away counts: coins, hunger, growth and eggs catch up for up to a week, coins up to the chest's size, and a player who was away is welcomed back.                                                   | Active |
| REQ-AQ-004 | The player levels up; fish are happy from food, clean water, decor and company, and lay eggs that hatch; a diligent player progresses over weeks, not days.                                             | Active |
| REQ-AQ-005 | The shop, goals, Fishdex, upgrades, tanks and help sheets page through their contents and show no raw translation key.                                                                                  | Active |
| REQ-AQ-006 | Selling a fish asks twice.                                                                                                                                                                              | Active |
| REQ-AQ-007 | The player unlocks more tanks and travels between them.                                                                                                                                                 | Active |
| REQ-AQ-008 | A current save with wrong types or unknown content is repaired: unknown ids are dropped and missing fields get their defaults. A save from an older version, or one without tanks, starts a fresh tank. | Active |
| REQ-AQ-009 | A tap takes the nearest thing within a finger's reach, coins first, then the decor drawn in front.                                                                                                      | Active |
| REQ-AQ-010 | Lighting follows the time of day or stays day or night, and Battery saver halves the frame rate. Manual: set each option in the sandbox and look at the tank, and `__aquarium.scene.fps`.               | Manual |
| REQ-AQ-011 | The moray eel slides in and out of its cave along its body without popping: the part behind the rock face shows only in the opening.                                                                    | Active |

## Sandbox (SBX)

| ID          | Requirement                                                                                                                                                                                                | Status |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| REQ-SBX-001 | The sandbox opens on a picker of the apps with widgets, read from their manifests, unless the URL names an app or widget; it lists every widget of the open app, read from the compose files.              | Active |
| REQ-SBX-002 | It shows each widget's settings from its compose file and hands a change to the running widget as Homey does.                                                                                              | Active |
| REQ-SBX-003 | Its fake Homey translates from the app's locales, records missing keys, counts `Homey.ready()` calls and answers `Homey.api()` for the widget's routes.                                                    | Active |
| REQ-SBX-004 | Debug scenarios show a widget without data, with an error, with rain or with a saved game.                                                                                                                 | Active |
| REQ-SBX-005 | The preview switches between the light and dark theme and between widths.                                                                                                                                  | Active |
| REQ-SBX-006 | On a phone or tablet the editor has its own layout: the widget list in a sheet, the settings docked above a bottom bar, a toolbar overflow, Escape and focus that return, and a wide widget scaled to fit. | Active |
| REQ-SBX-007 | The editor passes axe's WCAG 2.2 AA rules in both themes on a phone.                                                                                                                                       | Active |
| REQ-SBX-008 | The sandbox builds into a static site that previews every widget.                                                                                                                                          | Active |
| REQ-SBX-009 | Each app's widgets are grouped by the categories of its sandbox plugin, and every widget of this repository is in one category.                                                                            | Active |

## Releases and quality gates (REL)

| ID          | Requirement                                                                                                                                                                                                                                                                                                | Status  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| REQ-REL-001 | Each app has its own version from changesets; `package.json`, the compose manifest and `app.json` agree, and each version has a plain en and nl store changelog of at most 400 characters (D-012).                                                                                                         | Active  |
| REQ-REL-002 | A release publishes only the apps whose version has no tag yet and that are not on hold (weather and aquarium while the hold variable is unset); it stops before uploading when the token is missing, and tags a version only after its upload; a manual run publishes the one app chosen.                 | Active  |
| REQ-REL-003 | Each app has a store listing: name, description and tags in en and nl, a README in both, an icon, store images at Homey's sizes, light and dark widget previews and a brand color with 4.5:1 contrast to white; no app or widget name carries a third-party brand, and no app name Homey or Athom (D-002). | Active  |
| REQ-REL-004 | A release builds each app and stops when the build holds development files or exceeds the app's size budget.                                                                                                                                                                                               | Active  |
| REQ-REL-005 | Every Active requirement in this file is named by a test, and tests name only requirements in this file.                                                                                                                                                                                                   | Active  |
| REQ-REL-006 | Widget and setting ids of an app in the store never change; a test compares them with the released ids (D-008).                                                                                                                                                                                            | Planned |
