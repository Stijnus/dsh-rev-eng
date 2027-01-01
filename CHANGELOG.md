# Changelog

All notable changes to this package are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.8] - 2027-01-01

### Fixed

- **My Plugins → Latest release:** the Host version route now reads the installed
  `package.json` version on every request instead of the version captured when the
  Host module loaded, and a cached npm answer re-evaluates the status when that
  version changes. A version bump in a linked checkout — or a release published
  without reloading the plugin — no longer shows **Update available** for a copy
  that is already current.

## [0.2.7] - 2027-01-01

### Added

- My Plugins integration for `dsh-rev-eng`. `client.js` registers
  `plugins.bundle.config` keyed by the package name, showing a concise
  read-only overview of the REA and BAMA skill packs (the bundle has no
  user-configurable plugin settings), and `plugins.bundle.settings`, which
  portals a **Latest release** card with **Check again** into the plugin
  page's right-hand Version information rail below the native facts.
- Host `GET /rev-eng/version` route (owner-only, `?refresh=1` bypass, five
  minute cache) backed by the dependency-free `lib/version-check.js` helper
  and this package's own name, version, and repository URL. The route is
  optional: profiles without `webServer` and `connection` keep the skill
  provider.
- English and Chinese plugin-page dictionaries for the overview and version card,
  plus tests for version comparison, the probe, the route, the client slot
  registration, the rail portal, every status, refresh, and unmount cleanup.

### Changed

- `lib/` now ships in the npm package, and the read-only review build stages
  it too because it mounts the same plugin source.
- README privacy notes now mention the npm latest-release lookup the version
  card performs on request.

## [0.2.6] - 2026-12-29

### Changed

- Support DeepSeek Harness 0.4.0-rc.1: `engines.dsh` now accepts
  `>=0.4.0-rc.1 <0.5.0-0`; `market-index.json` records the same range.

## [0.2.5] - 2026-12-13

Documentation-only release so the npm tarball carries the corrected `vendor/`
wording. No skill content or tool-surface change.

### Changed

- Documentation only: `PROVENANCE.md`, `README.md`, and the adaptation notes now
  state that `vendor/` is the gitignored, dev-only staging directory, regenerated
  from the pinned upstream commits and never published. The wording landed after
  0.2.4 was packed, so the published 0.2.4 tarball still carries the earlier
  sentence; no runtime behavior, skill content, or tool surface changed.

## [0.2.4] - 2026-12-13

Reliability fixes found while re-verifying the pack on DSH 0.3.0-rc.1. No skill
content or tool-surface change.

### Fixed

- The packaged skill provider now resolves `undefined` when a listed skill is no
  longer loadable, matching the `SkillProvider.get` contract: a skill directory
  removed between `list()` and `get()` no longer turns a `skill` tool call into a
  provider error.
- A scaffold created from the npm package now gets the template `.gitignore`
  again. npm strips every file named `.gitignore` from the tarball, so the
  template ships it as `.gitignore.template` and `new-app.sh` copies it into
  place, still merging missing lines into an existing `.gitignore` when the
  folder was already present.

## [0.2.3] - 2026-12-13

Compatibility release so the pack loads on the DSH 0.3 line.

Published to npm on 2026-12-13T09:01:05.048Z (Unix `1797152465`) with a SLSA
provenance attestation naming `.github/workflows/release.yml`.

### Fixed

- `engines.dsh` now allows the 0.3 release line (`>=0.2.1-rc.3 <0.4.0-0`), so the
  plugin loads on DSH 0.3.0-rc.1 instead of being refused as incompatible and
  left unusable.
- The market index records the same `engines.dsh` range as the package manifest,
  so `npm run check:market` agrees with `package.json` again.

## [0.2.2] - 2026-12-10

Documentation refresh so the README shipped on npm matches the repository. No
skill, tool-surface or plugin-behaviour change.

Published to npm on 2026-12-10T17:46:47.275Z (Unix `1796924807`) with a SLSA
provenance attestation naming `.github/workflows/release.yml`.

### Changed

- README: the npm badge is static (`npm-v0.2.2`); the npm install example is
  pinned to `dsh-rev-eng@0.2.2` next to the unversioned latest command; a new
  "Update an existing install" section documents upgrading in place from the
  npm `latest` tag; the changelog link text now names 0.2.2.
- Repository metadata: the homepage points at the npm package and the topics
  cover `dsh-plugin`, `reverse-engineering`, `binary-analysis` and `decompiler`
  so the plugin is easier to find.

## [0.2.1] - 2026-12-10

Market index and its validator. No skill or tool-surface change: the plugin
behaves exactly as in 0.2.0.

Published to npm on 2026-12-10T17:33:32.438Z (Unix `1796924012`) with a SLSA
provenance attestation naming `.github/workflows/release.yml`.

### Added

- `npm run check:market` validates `market-index.json` against `package.json`:
  plugin name, category declaration, homepage and repository, npm source,
  `engines.dsh`, unique and time-ordered versions, and the version
  relationship. CI runs the network form, which fails when a published package
  version is missing from the index; `npm test` runs the offline form.
- Market index: this repository now ships its own DSH format-1
  `market-index.json` pinning `dsh-rev-eng` 0.2.0, and the package is listed in
  the suite index (`Stijnus/dsh-composer-predictions`) under a new `development`
  category. Both entries carry the 0.2.0 publish time, `1796683670`
  (`2026-12-07T22:47:50.975Z`), and the `engines.dsh` range.

### Changed

- The release workflow purges the jsDelivr copies of both market indexes after a
  publish, so a fresh version is not hidden behind a cached index.
- `RELEASING.md` records the market-index step for future releases, and
  `.github/workflows/release.yml` publishes with npm trusted publishing.

## [0.2.0] - 2026-12-07

Upstream refresh plus the read-only review build. REA moves from 6.8.0 to
7.0.0 (229 → 274 MCP tools, skill revision 49 → 63) and BAMA from 1.0.0 to
1.1.1. The plugin package version follows to 0.2.0.

Published to npm on 2026-12-07T22:47:50.975Z (Unix `1796683670`) with a SLSA
provenance attestation naming `.github/workflows/release.yml`.

### Changed

- **REA 7.0.0.** Pinned to commit `fc6867c5145d81031fe7637a56b75e4b720f20c9`. The skill
  body, all eight upstream reference guides and the description are the 7.0.0
  text with the dsh adaptation re-applied; `references/desktop-build.md` is new.
  The dsh guide gains the 7.0.0 tool-surface controls (`--tool-families`,
  `--tool-catalog-profile hot-cold`), the `update_mode` recovery path, and the
  new provider notes.
- **BAMA 1.1.1.** Pinned to commit `22dc792ea040a35270c219c669f626594267aa1f`.
  Adds `mac-design/app-shell.md` and updates the app-shell grid guidance,
  layout checks, build/snapshot scripts, and the agent-CLI template.
- `patches/rea-mcp.yml`, both installers, `verification/verify.sh`, the README,
  `docs/adaptation.md` and `PROVENANCE.md` pin `rea-agents@7.0.0`.
- The review build regenerates its effect audit for 7.0.0. `scripts/review-surface.mjs`
  now accepts both audit shapes: the single `TOOL_EFFECTS` record in 6.x and
  the per-family `*_TOOL_CONTRACTS` arrays from 7.0.0 on.
- `npm test` runs both test files and syntax-checks the review scripts.
- `README.md` documents the authorization boundaries and links the review build.

### Added

- `docs/AUTHORIZATION.md`: authorization boundaries for every capability layer —
  what installing the bundle grants, what the optional REA mount can do, the
  authorization a user must hold for an artifact, a device, a network and the
  output, consent gates, data handling, and prohibited uses.
- Read-only review build under `review/`: a private `dsh-rev-eng-review`
  package that ships the REA skill and one REA MCP row limited by
  `toolPolicy.allow` to 41 tools whose `rea-agents@7.0.0` effect audit declares
  no target mutation, file write, process launch, network access, UI change,
  data loss, foreign-code execution or device mutation. BAMA and the drop-in
  installers are excluded. At 7.0.0, 118 of 274 tools satisfy the rule.
- `scripts/review-surface.mjs` derives the read-only set from the vendored
  effect audit and fails on drift; `review/rea-7.0.0-surface.json` records the
  audit tree, catalog and package digests plus the per-tool effects.
- `scripts/build-review-pack.mjs` stages and packs the review build with an
  isolated npm cache, so the build writes only inside the checkout.
- `test/review.test.mjs` and the review checks in `verification/verify.sh`:
  allow-list invariants, the mounted-tools table, and staged package contents.

## [0.1.0] - 2026-10-28

Initial release: two adapted agent-skill collections, packaged as one DeepSeek
Harness plugin bundle with 23 skills.

### Added

- **REA 6.8.0**, the `reverse-engineer-anything` skill, adapted for dsh: the
  skill body, 7 upstream references, and a new `references/dsh-harness.md` that
  covers the official dsh client setup, the pack-provided MCP overlay, and the
  CLI fallback. Pinned to commit `3b242491a430b3807853436bfeb9568d606169ac`.
- **BAMA 1.0.0**, all 21 skills and their references, scripts, templates, and
  example specs, adapted for dsh. Pinned to commit
  `15356bd8ebff408222ad21395aea09bd74b15310`.
- Pack router skill `rev-eng` (user-invocable as `/rev-eng`) that routes between
  the two packs.
- Plugin layer `rev-eng-skills` that registers a skill provider over the
  packaged `skills/` tree at rank 400, source `bundled`, so every profile that
  installs the bundle sees all 23 skills.
- Optional REA MCP overlay at `patches/rea-mcp.yml` (id `rea-mcp`, `npx`
  launcher, `toolCallTimeoutMs: 600000`) as an alternative to REA's own
  `rea setup --client dsh`.
- Drop-in installers for users who do not install the bundle:
  `scripts/install.sh` and `scripts/install.ps1`. Targets: `$DSH_HOME/skills`
  by default, `--project <dir>` for one project, `--user-agents` for the shared
  agent root. Flags: `--list`, `--uninstall`.
- Documentation: `README.md`, `PROVENANCE.md`, `docs/adaptation.md`, and the
  verbatim upstream disclaimer at `docs/rea-disclaimer.md`.
- README demo animation (`docs/demo/rev-eng.gif`) and asciinema recording
  (`docs/demo/rev-eng.cast`), rendered from a real `/rev-eng` session.
- Package metadata for the dsh bundle layer and the dsh compatibility range.
- Published to npm as `dsh-rev-eng@0.1.0` and to GitHub at
  https://github.com/Stijnus/dsh-rev-eng.

### Notes

- Requires DeepSeek Harness `>=0.2.1-rc.3 <0.3.0-0` and Node.js >= 22.
- Both upstream packs are MIT licensed. See [LICENSE](LICENSE) and
  [PROVENANCE.md](PROVENANCE.md).
- REA is a dual-use analysis toolkit. See `docs/rea-disclaimer.md`.
