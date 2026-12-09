# Releasing

Each Homey app has its own version and is released on its own. Releases are automatic after a
one-time setup; publishing always waits for the owner's approval. Until that setup is done the
workflow fails safe: weather and the aquarium are held, an upload without the token stops before
it starts, and nothing is tagged that was not uploaded.

## How a change reaches the App Store

1. **A pull request adds a changeset** for each app it changes (`pnpm changeset`), with one
   `en:` and one `nl:` line. See [.changeset/README.md](../.changeset/README.md).
2. **Merging to `main`** runs [release.yml](../.github/workflows/release.yml). It opens or updates
   a pull request called **Release: version apps** that bumps each changed app's version and
   writes its store changelog into `.homeychangelog.json` (`pnpm release:version`, which runs
   `changeset version` and then `widget-release sync-versions`).
3. **Merging the version pull request** puts the new versions on `main`. Every app whose version
   has no tag yet and that is not on hold (`widget-release plan`; `releaseHold` in `homey-widgets.config.json` while `HOMEY_RELEASE_HOLD` is unset) is validated and then waits
   in the **homey-app-store** environment for your approval.
4. **After approval** the job first checks that the `HOMEY_PAT` secret is there, then the Homey CLI
   uploads the build (`homey app publish`, headless). Only after the upload does the job tag the
   version (`com.nielsvanbrakel.widgetbox-clocks@0.2.0`) and create a GitHub release, so a tag
   means "uploaded". A failed upload leaves no tag, and the next push to `main` tries it again.
   The run summary links to the app in the Homey developer tools.
5. **You release the build** to Test or Live in the
   [Homey developer tools](https://tools.developer.homey.app). Athom reviews Live releases: say in
   the submission note why the app is separate from similar apps (for Weather, what it adds over
   Athom's own Buienradar app).

An app that has never been in the store needs no changeset for its changes: its first version is
0.1.0 with the changelog "First release.". Upload it with a manual run of the **Release**
workflow (below), so that the store's first changelog does not list fixes nobody met.

Apps on hold are versioned but never uploaded or tagged automatically. The hold is the repository
variable `HOMEY_RELEASE_HOLD`, a comma-separated list of short names (`clocks`, `weather`,
`layout`, `video`, `aquarium`). While the variable is not set, `weather,aquarium` is held; set it to
`none` to hold nothing. To upload a held app anyway, or to retry an upload, run the **Release**
workflow by hand: pick the app and untick **dry run**. A manual run with **dry run** ticked only
validates. A manual upload tags the version too, unless it is tagged already.

## What happened on 2026-12-08, and what the tags mean today

The first push to `main` ran the old workflow, which tagged before uploading. It tagged clocks,
layout, video and weather at 0.1.0 and tried to upload all four; every upload failed because the
`homey-app-store` environment had no `HOMEY_PAT` secret (the CLI then waits for an interactive
login and times out). None of the four is in the store, but their 0.1.0 tags exist, so the
workflow does not plan them again. Keep those tags: they stop an unapproved first upload, and
first uploads are manual anyway (below). The aquarium has no tag and is held.

## First store upload of an app

1. Finish the one-time setup below.
2. Run **Release** by hand for the app with **dry run** ticked, then again with it unticked, and
   approve the deployment.
3. Commit a snapshot of the app's released ids (app id, widget ids, setting ids and dropdown
   values) and the repo test that compares against it: REQ-REL-006 in
   [requirements.md](requirements.md), D-008. From then on a release that drops a released id
   fails.
4. Move the build to Test or Live in the Homey developer tools.

## One-time setup (owner)

1. **Homey token.** Create a personal access token at
   <https://tools.developer.homey.app/me> (the account that owns the apps).
2. **Environment.** Settings → Environments → New environment `homey-app-store`:
   - Required reviewers: yourself.
   - Deployment branches and tags: only `main`.
   - Environment secret `HOMEY_PAT`: the token from step 1. Don't add it as a repository secret.
   - Check that an environment of this name was not created without reviewers by an earlier run
     (GitHub creates a missing environment, empty, when a workflow names it).
3. **Variable** (optional while the default fits). Settings → Secrets and variables → Actions →
   Variables: `HOMEY_RELEASE_HOLD`. Unset means `weather,aquarium`, which is right until Buienradar
   and Windy have given written permission and the aquarium is ready. Set it to the apps to hold
   (or `none`) to release the others automatically.
4. **Actions permissions.** Settings → Actions → General → Workflow permissions: tick **Allow
   GitHub Actions to create and approve pull requests** (for the version pull request).
5. **Dependency graph.** Settings → Security → enable **Dependency graph** (the dependency review
   job in CI needs it), and **Private vulnerability reporting** (SECURITY.md).
6. **Branch protection.** A ruleset for `main` (CI does not run for `dev`, D-029): require pull requests and the status
   checks **ci-ok** and **security-ok** (`security.yml`: CodeQL and gitleaks), and **Require code
   scanning results** so a CodeQL alert blocks the merge too. A tag ruleset for `com.nielsvanbrakel.*` (the tags are
   `<package name>@<version>`, so this covers the `widgetbox-*` apps and the aquarium) that only
   allows creation by GitHub Actions.

Pull requests opened by the workflow's own token don't start CI. Close and reopen the version
pull request to run CI on it, or add a GitHub App token later if that gets annoying.

## Versioning rules

- **patch**: fixes and small polish.
- **minor**: new widgets, new settings, new options in a dropdown.
- **major**: a change that breaks widgets people already placed, such as removing or renaming a
  widget or setting id, or changing what a setting value means.

Widget ids and setting ids are frozen once an app is in the store (docs/decisions.md D-008).

## Manual fallback

```bash
cd apps/com.nielsvanbrakel.widgetbox-layout
pnpm exec homey app validate --level publish
pnpm exec homey app publish
```

Answer **No** when the CLI offers to bump the version: the version comes from changesets. Then
push a tag for the version (`com.nielsvanbrakel.widgetbox-layout@0.2.0`; the tag ruleset must
list you as a bypass actor), or the next push to `main` tries to upload it again.

## When an upload fails

- **The job stops at "Check the Homey token"**: the `homey-app-store` environment has no
  `HOMEY_PAT` secret. Add it (setup step 2) and re-run the job.
- **The upload asks for a login** (`Please log in with homey login`, or a five-minute wait): the
  same cause; the token check catches it first.
- **Any other failure**: nothing was tagged. Re-run the failed job, or push again to `main`.
