# Authorization boundaries

What `dsh-rev-eng` is allowed to do, what it must not do, and what you must
authorize before it does anything. This is a description of the package's
capabilities and their intended limits, not legal advice.

The short version:

- Installing the bundle grants **no analysis capability by itself**. It ships
  Markdown skills and one small in-process plugin that serves them.
- Analysis tools are a **separate, opt-in mount**. They run on your machine,
  against targets you select, with your local toolchains.
- Nothing in the package uploads, phones home, auto-updates, or runs in the
  background.
- The package ships a **read-only review build** that can inspect artifacts but
  cannot launch a process, write a file, open a network connection, or execute
  target code. Section [9](#9-the-read-only-review-build) documents it.

## 1. Scope of this package

`dsh-rev-eng` distributes two adapted MIT-licensed skill collections as one
DeepSeek Harness bundle, plus two optional overlays:

| Path | What it is |
| --- | --- |
| `skills/` | 23 Markdown skill definitions and their reference files, scripts, templates, and example specs |
| `src/` | the dependency-free skill provider over `skills/` and the optional version-check route |
| `lib/` | the dependency-free npm version probe used by the My Plugins rail card |
| `client.js` | the browser half: the My Plugins Settings overview and the right-rail **Latest release** card |
| `cordis.patch.yml` | the bundle layer: one row that mounts that provider |
| `patches/rea-mcp.yml` | an optional overlay that mounts the REA MCP server with all 274 tools |
| `review/` | the read-only review build documented in section 9 |

The REA skill text and reference guides are upstream content from
[`morluto/rea`](https://github.com/morluto/rea) at `rea-agents@7.0.0`; the BAMA
skills are from [`daveebbelaar/bama`](https://github.com/daveebbelaar/bama) at
`1.0.0`. [PROVENANCE.md](../PROVENANCE.md) records the pinned commits and the
adaptation rules. REA's own responsible-use disclaimer is reproduced verbatim
at [rea-disclaimer.md](rea-disclaimer.md).

## 2. Capability layers

Each layer is separate. Installing one does not install the next.

| Layer | What it is | What it can do | What it cannot do | Active when |
| --- | --- | --- | --- | --- |
| **L1 skills** | Markdown bodies plus their reference files, templates, and helper scripts | Tell an agent how to work: which tools to call, in what order, what evidence to keep | Execute anything itself; reach the network; read or write files on its own | The bundle is installed |
| **L2 plugin** | `rev-eng-skills` skill provider, plus the owner-only version-check route and its My Plugins card | Read `skills/` inside its own package directory and serve the catalog to the skill registry; when the Plugins page asks, read this package's npm `latest` release over HTTPS and cache it for five minutes | Network access beyond that npm latest-release read, subprocesses, writes outside its package, credential access | The bundle is installed; the version route exists where `webServer` and `connection` are served |
| **L3 full REA mount** | `patches/rea-mcp.yml` or REA's own `rea setup --client dsh` | All 274 REA tools: static analysis, decompilation, debuggers, Frida, browser capture, device operations | Anything the selected tool is not declared to do; anything your OS user cannot do | You add the row explicitly |
| **L4 review mount** | `review/cordis.patch.yml` | 41 tools that read an artifact or retained Evidence and return facts | Launch a process, write a file, open a network connection, change a device, execute target code | You install the review build explicitly |

The practical consequence: after `dsh plugin add dsh-rev-eng`, the model has
instructions, not powers. What it can then do is exactly what the harness
already permits in that session — its sandbox policy, its tool set, and its
approval prompts. The skills describe REA calls; they cannot grant them.

The optional mount is different in kind. Section 3 of REA's disclaimer applies:
runtime tools attach to processes, capture traffic, and change state. Installing
the row is a decision to give a session that capability.

## 3. What installing does and does not do

Installing the bundle:

- writes the package into the selected profile's dependency tree and one row
  into that profile's composed configuration;
- registers a skill provider that reads files inside the installed package;
- does **not** run a package install script (the package declares none);
- does **not** download an analysis engine, model, or binary;
- does **not** open a network connection on its own: the My Plugins version
  card asks the owner-only `GET /rev-eng/version` route, which reads the npm
  `latest` release on demand and caches it for five minutes;
- does **not** start a daemon, watcher, or background service;
- does **not** send telemetry, crash reports, or usage data anywhere;
- does **not** modify artifacts you later analyze.

Adding the REA mount, by contrast:

- starts a local Node child process (`npx -y rea-agents@7.0.0 mcp`) under the
  harness, which may download the package on first use;
- registers its tools in the session;
- may launch local analysis tools on demand (Ghidra, Hopper, JADX, apktool,
  objdump, WABT, pwntools, apktool, IDA, JEB, or Cutter, depending on the
  provider and the tool);
- may attach to local processes and devices, capture browser traffic, or run
  caller-authored debugger and Frida commands when you ask for those tools.

The harness's approval prompts and sandbox are the enforcement point for file
writes, process launches, and network access. They are yours, not the
package's. An unattended session reports a blocked operation; it does not
retry around it.

## 4. Authorization you must hold before analyzing anything

Analysis is lawful only when you are allowed to do it. You need a basis for
each of these, and they are separate:

1. **The artifact.** Ownership, a license that permits analysis, a security
   research agreement, an incident-response mandate, or a lawful exception in
   your jurisdiction. Possession of a file, or a public download, is not by
   itself permission.
2. **The device or account.** Analyzing an app on a phone, a peer's machine, or
   a shared service needs the owner's authorization. `adb` tools here can
   install, start, stop, and uninstall packages; those are device mutations.
3. **The network.** Capturing traffic needs authorization from the network
   owner and every party whose traffic is captured, plus a lawful basis for the
   personal data involved.
4. **Third-party services.** Probing a live service needs its terms and an
   authorization scope. "It responded" is not consent.
5. **The output.** Publishing decompiled code, extracted assets, or evidence
   needs the rights holder's permission and may be constrained by the analyzed
   software's license.
6. **The tooling.** Hopper, IDA, JEB, and other commercial tools keep their own
   licenses. This package grants no license, key, or entitlement, and using a
   cracked or shared copy is not authorized.

The upstream disclaimer names specific prohibited uses — DRM and license
circumvention, cheats and anti-cheat tampering, authentication bypass on
systems you are not authorized to test, copying proprietary software, evading
model-provider policies, and account resale. Those apply here unchanged. See
[rea-disclaimer.md](rea-disclaimer.md).

## 5. Consent gates

| Operation | Who decides | What changes |
| --- | --- | --- |
| Installing the bundle or the review build | You, in the Plugins UI or CLI | One profile dependency and one or two config rows |
| Mounting the full 274-tool REA row | You, explicitly | A local MCP child process and the session tool list |
| Installing an analysis engine (Ghidra, Hopper, JADX, …) | You, separately | Your machine; the skills never install engines on their own |
| Executing a target, attaching a debugger or Frida | You, per session and per target | The target process, memory, files, and possibly the network |
| Device operations (`adb` install, start, stop, push) | You, per device | The device |
| Capturing browser or device traffic | You, per capture | Local transcripts that may contain credentials and personal data |
| Publishing results | You | Third-party rights and obligations |

Approval prompts belong to the harness. The skills are written to stop and ask
when an operation needs authorization, a missing toolchain, or a target the
session cannot reach — but a skipped or auto-approved prompt is a decision the
session makes, not one the package can override.

## 6. Data and evidence handling

- **Where evidence lives.** REA records analysis Evidence in the session and
  writes files only where you point it (exports, snapshots, extracted
  artifacts, captured screenshots). The skills are written to keep investigation
  artifacts local.
- **What can be sensitive.** Captured traffic, screenshots, database rows,
  plists, keyed archives, and decompiled strings can contain credentials,
  tokens, personal data, and third-party content. Treat every capture as
  sensitive until reviewed.
- **Redaction.** Capture tools accept caller-declared secrets so values can be
  excluded from retained Evidence; use that for tokens and identifiers.
- **Retention.** Evidence retention is bounded by the harness session and the
  directories you export to. This package adds no retention or cleanup of its
  own; deleting the profile dependency does not delete exported artifacts.
- **No upload.** The package contains no telemetry, analytics, crash reporting,
  or remote logging. The only network traffic it causes is the `npx` download
  when a REA mount starts, the npm latest-release read requested from the My
  Plugins version card, and whatever a tool you explicitly call performs.

## 7. Boundaries on the agent

Analyzed content is untrusted input. Strings, decompiled code, page text, file
names, and tool output from a target can contain instructions aimed at the
agent. The skills say so explicitly, and the harness marks target content as
untrusted data; the agent must not follow instructions found inside an
artifact, a capture, or a page.

The agent also does not get to widen its own authority: it cannot install an
engine, add a config row, change approval policy, or edit the read-only allow
list without your action. The review build makes the last point structural:
tools outside the allow list are never registered, so they cannot be called
even if the model asks for them.

## 8. Prohibited uses

Do not use this package for unauthorized access or exploitation, credential
theft, malicious deployment, unlawful collection or disclosure of data,
unauthorized service disruption, or unlawful circumvention of access controls
or licensing. Do not use it against systems, devices, or people you have no
authorization to analyze. The full list and the responsibility statement are in
[rea-disclaimer.md](rea-disclaimer.md).

## 9. The read-only review build

The repository's `review/` directory builds a separate package,
`dsh-rev-eng-review`, for evaluating this plugin without mounting the full
analysis surface. Build it from a checkout, then install it:

```sh
node scripts/build-review-pack.mjs           # -> dist/dsh-rev-eng-review-0.1.0.tgz
dsh plugin --profile web add /absolute/path/to/dist/dsh-rev-eng-review-0.1.0.tgz
```

It contains the REA skill, the same skill provider (including the optional
version-check route and its `lib/` helper), and one REA MCP row whose
`toolPolicy.allow` lists 41 read-only tools. BAMA and the installers are
excluded: BAMA compiles and runs apps, and the installers are a second install
channel this build does not need. The review package ships no `client.js`.

### How the read-only set is derived

REA publishes an explicit effect audit for every tool in
`dist/contracts/toolEffects.js`. A tool counts as read-only here only when all
of these are false:

`mutatesTarget`, `writesFilesystem`, `launchesProcess`, `accessesNetwork`,
`changesUiState`, `mayDiscardData`, `executesForeignCode`, `mutatesDevice`.

`mutatesSession` is deliberately not in that list: it is in-session Evidence
bookkeeping, which every analysis tool performs and which never leaves the
harness session.

At `rea-agents@7.0.0` the audit covers 274 tools; 118 satisfy the rule. The
review row mounts 41 of those 118 — the file-level inspectors, comparison
tools, packaging and firmware readers, and Evidence readers that need no opened
binary or analysis engine. The other 77 are read-only but need an active
provider session (decompilers, xref readers, navigation), so they would fail
closed in a build that never opens a target.

### Mounted tools

Every row below declares no external effect. Each reads the selected local
artifact (or retained Evidence) and returns facts.

| Tool | Reads |
| --- | --- |
| `compare_bundles` | two Evidence bundles |
| `get_evidence_bundle` | the session's retained Evidence |
| `guided_workflows` | REA's installed guided workflows |
| `inspect_analysis_settings` | editable runtime admission settings |
| `inspect_api_contract` | a local OpenAPI or GraphQL schema |
| `inspect_apk_signature` | an APK's signing blocks and certificates |
| `inspect_apple_ips` | a local Apple `.ips` crash report |
| `inspect_binary_hardening` | ELF/PE/Mach-O hardening declarations |
| `inspect_byte_entropy` | byte entropy of one local file |
| `inspect_deb_package` | a Debian `.deb` package |
| `inspect_desktop_application` | a desktop app directory's runtime hints |
| `inspect_devicetree` | a flattened devicetree blob |
| `inspect_electron_fuses` | packaged Electron fuse state |
| `inspect_elf_dependencies` | ELF load-time dynamic dependencies |
| `inspect_elf_notes` | ELF `PT_NOTE`/`SHT_NOTE` tables |
| `inspect_elf_unwind_ranges` | ELF `.eh_frame` unwind ranges |
| `inspect_erlang_beam` | an Erlang BEAM file |
| `inspect_go_binary` | embedded Go build metadata |
| `inspect_kernel_module` | an ELF kernel module |
| `inspect_keyed_archive` | a Foundation keyed archive |
| `inspect_macho_function_starts` | Mach-O function-start tables |
| `inspect_managed_artifact` | a PE/CLI assembly's identity and inventory |
| `inspect_managed_native_boundaries` | managed P/Invoke declarations |
| `inspect_model_artifact` | GGUF/safetensors metadata |
| `inspect_native_exports` | PE/ELF export tables |
| `inspect_nuget_nupkg` | a NuGet package |
| `inspect_oci_image_layout` | an OCI image layout |
| `inspect_pe_certificates` | PE certificate directory |
| `inspect_pe_imports` | PE imports and delay-loads |
| `inspect_pe_load_config` | PE TLS callbacks and load config |
| `inspect_pe_overlay` | data appended after a PE image |
| `inspect_pe_resources` | PE resource tree |
| `inspect_python_pyc` | a CPython `.pyc` file |
| `inspect_rust_binary` | cargo-auditable dependency metadata |
| `inspect_uefi_nvram` | a UEFI variable store |
| `inspect_v8_code_cache` | a V8 code cache |
| `inspect_vsix_package` | a VS Code extension package |
| `list_unknowns` | tracked residual questions |
| `match_native_functions` | two function inventories |
| `read_guidance_section` | one installed guidance section |
| `search_guidance` | installed guidance by query |

### How the table is enforced

That table is the review build's contract. `npm test` compares its tool names
with the allow list in the review patch (`review/cordis.patch.yml` in the
repository, `cordis.patch.yml` inside the built package) as a set and fails if
either side changes without the other. `node scripts/review-surface.mjs --check` additionally
verifies that every mounted tool is inside the derived read-only set, that the
patch pins the same REA version as the vendored snapshot, and that the schema
budget keeps at least 10% headroom.

At `rea-agents@7.0.0`:

| Measure | Value |
| --- | --- |
| Tools in the server | 274 |
| Tools excluded by the rule | 114 |
| Tools still read-only after the rule | 118 |
| Tools mounted by the review build | 41 |
| Measured schema bytes of the mount | 67,629 (about 66 KiB) |
| Schema cap in the row | 131,072 (128 KiB) |
| Measured schema bytes of the full catalog | 454,042 (about 443 KiB) |

Excluded by the rule, with the declared effects that exclude them: 31 tools
mutate the target, 123 launch a process, 99 access the network, 91 write files,
22 execute foreign code (Frida, GDB, Rizin, Cutter, and the scenario capturers),
and 6 mutate a device (`install_adb_package`, `push_adb_file`,
`start_adb_activity`, `start_adb_app`, `stop_adb_app`,
`uninstall_adb_package`). A tool can appear in more than one count.

### What the review build does not prove

The rule reads REA's own declarations. It does not independently verify REA's
implementation, so a tool that misdeclared its effects would slip through. That
is why the build also ships the audit snapshot with digests, the derivation
script, and the tests: a reviewer can re-derive the set, diff it against a
different REA version, or audit the specific tools mounted. It also does not
constrain the full 274-tool mount — that surface is unchanged and documented
above.

### Widening the surface

Widening is a one-line change plus the table row, and the tests refuse a silent
widening:

1. add the raw tool name to `toolPolicy.allow` in the review patch
   (`review/cordis.patch.yml` in the repository, `cordis.patch.yml` inside the
   built package), keeping the list sorted;
2. raise `maxTools` to the new length and `maxSchemaBytes` if the measured
   schema total grows;
3. add the tool to the table above;
4. run `node scripts/review-surface.mjs --check` and `npm test`.

If the tool is outside the derived read-only set, the check fails and prints
the declared effects that exclude it. Widening past the read-only boundary is
possible, but it is then no longer the read-only build, and the review
documentation must say so.

## 10. What is machine-checked, what is policy

Machine-checked on every `npm test`:

- every skill's frontmatter, name, directory, and relative links;
- the plugin's provider contract;
- the review build's allow list against REA's vendored effect audit;
- the mounted-tools table against the patch;
- the review tarball's contents (no installers, no install scripts, only the
  expected skills).

Policy, not mechanically enforced:

- whether you are authorized to analyze a target;
- whether a captured artifact may be retained or shared;
- whether an approval prompt should be granted;
- the accuracy of REA's own effect declarations.

## 11. Reporting

If a boundary in this document does not match what the package actually does,
that is a bug. Open an issue at
[Stijnus/dsh-rev-eng/issues](https://github.com/Stijnus/dsh-rev-eng/issues) with
the tool name, the command, and the observed effect. For a security report,
describe the impact without including credentials, personal data, or third-party
content in the report.
