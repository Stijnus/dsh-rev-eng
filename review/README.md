# dsh-rev-eng-review

A review build of `dsh-rev-eng` (https://github.com/Stijnus/dsh-rev-eng). It exists so the plugin index
maintainers can evaluate what the package is allowed to do without installing
the full 229-tool analysis surface. Authorization boundaries are documented in
[`docs/AUTHORIZATION.md`](docs/AUTHORIZATION.md); this file covers what the
review build contains and how to check it.

## What is in the build

| | Production `dsh-rev-eng` | Review `dsh-rev-eng-review` |
| --- | --- | --- |
| Skills | 23 (21 BAMA + REA + `rev-eng` router) | 1 (`reverse-engineer-anything`) |
| Plugin layer | `rev-eng-skills` skill provider | the same provider |
| REA MCP row | opt-in overlay, all 229 tools | bundled, 28 read-only tools |
| Installers (`scripts/install.*`) | yes | **no** |
| Package install scripts | none | none |

BAMA is excluded because it builds and runs macOS apps: it compiles, writes
files, and drives build tools. The review build is limited to reading artifacts.

## Install and inspect

```sh
# Build the tarball from a checkout of the repository
node scripts/build-review-pack.mjs
# -> dist/dsh-rev-eng-review-0.1.0.tgz

# Install it into a dsh profile
dsh plugin --profile web add /absolute/path/to/dist/dsh-rev-eng-review-0.1.0.tgz
dsh --profile web --dump-config   # shows the two review rows
dsh --profile web
```

The REA row appears as `mcp__rea-review__<rawName>`. It never uses the `rea`
namespace, so it can coexist with a production REA registration for
side-by-side comparison. Tools are limited to the 28 names in
[`cordis.patch.yml`](cordis.patch.yml); the model cannot call any other REA
tool because the client never registers it.

## What the tools can and cannot do

Every allow-listed tool reads the selected local file (or retained Evidence) and
returns facts. None of them launches a process, writes a file, opens a network
connection, changes a device, or executes target code. That is not a promise
this package makes about REA in general: it is the effect declaration REA
publishes for each tool in `dist/contracts/toolEffects.js`, and
`scripts/review-surface.mjs` checks the allow list against it.

Consequences worth knowing before you start:

- Native decompilation is **not** available here. `open_binary` and the
  decompilers launch an analysis engine, so they are excluded. Use the
  production overlay when you need that.
- Browser, Frida, debugger, device and target-execution tools are excluded. So
  are the 30 tools that declare target mutation and the 51 that write files.
- The 28 tools still include a large schema surface (about 442 KiB at
  `rea-agents@6.8.0`). Mount this row only in the profile you are reviewing.

## Verify it yourself

```sh
node scripts/review-surface.mjs --check     # rule, snapshot, allow list, budgets
node scripts/review-surface.mjs --print     # mounted and derived sets
npm test                                    # includes the review checks
```

`--check` fails when:

- the allow list contains a tool outside the derived read-only set,
- a listed tool's declared effects reach outside the session,
- the patch pins a different REA version than the vendored snapshot,
- `maxTools` no longer matches the allow-list length,
- `maxSchemaBytes` leaves less than 10% headroom over the measured schema size.

`npm test` adds the package-level checks: the mounted-tools table in
`docs/AUTHORIZATION.md` must name exactly the allow-listed tools, and a staged
build must contain no installer, no install script and no BAMA skill.

## Provenance

The read-only set is derived from `rea-agents@6.8.0`, MIT licensed, Copyright
(c) 2026 morluto. `rea-6.8.0-surface.json` records the tarball, audit file and
catalog digests used to derive it (shipped as `surface/rea-6.8.0-surface.json`
in the built tarball). Regenerate with:

```sh
npm pack rea-agents@6.8.0 --pack-destination /tmp
tar xzf /tmp/rea-agents-6.8.0.tgz -C /tmp
node scripts/review-surface.mjs --from /tmp/package --write
```

Review the diff before committing: a version bump can rename tools, and the
allow list is pinned to names, not to indexes.
