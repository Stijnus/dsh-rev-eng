#!/usr/bin/env node
/**
 * Derive, check and explain the read-only REA tool surface used by the review
 * package.
 *
 * The review package mounts one REA MCP row with `toolPolicy.allow` limited to
 * tools whose own effect declaration in REA's `dist/contracts/toolEffects.js`
 * reports no external effect. This script re-derives that set from the vendored
 * audit snapshot, cross-checks the allow list in `review/cordis.patch.yml`, and
 * fails on any drift.
 *
 * Usage:
 *   node scripts/review-surface.mjs                 # check the committed review surface
 *   node scripts/review-surface.mjs --print         # print the derived and mounted sets
 *   node scripts/review-surface.mjs --from <dir>    # derive from an extracted rea-agents package
 *   node scripts/review-surface.mjs --from <dir> --write   # rewrite the vendored snapshot
 *
 * `--from` expects the package root (the directory holding `package.json`,
 * `dist/contracts/toolEffects.js` and `dist/mcp-catalog.json`), for example an
 * extracted npm tarball. It never downloads anything.
 */

import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const REVIEW_DIR = join(ROOT, 'review')
const PATCH_PATH = join(REVIEW_DIR, 'cordis.patch.yml')
const SNAPSHOT_PATTERN = /^rea-(\d+\.\d+\.\d+)-surface\.json$/

/**
 * Effects that reach outside the harness session. A tool is read-only only when
 * every one of these is false; `mutatesSession` is in-session Evidence
 * bookkeeping and is deliberately not listed.
 */
export const EXTERNAL_EFFECT_FLAGS = Object.freeze([
  'mutatesTarget',
  'writesFilesystem',
  'launchesProcess',
  'accessesNetwork',
  'changesUiState',
  'mayDiscardData',
  'executesForeignCode',
  'mutatesDevice',
])

/** Public name prefix used when measuring the client-side schema size. */
const PUBLIC_PREFIX = 'mcp__rea-review__'

/**
 * Read every file of interest in a repository-relative set.
 * @param {string} path - absolute path
 * @returns {Promise<string>} file contents
 */
async function readText(path) {
  return readFile(path, 'utf8')
}

/**
 * Extract the `toolPolicy.allow` block sequence from the review patch.
 * @param {string} text - patch YAML
 * @returns {string[]} raw tool names in file order
 */
export function readAllowList(text) {
  const lines = text.split('\n')
  const start = lines.findIndex(line => /^\s*allow:\s*$/.test(line))
  if (start === -1) throw new Error('review patch has no toolPolicy.allow block')
  const names = []
  for (let index = start + 1; index < lines.length; index++) {
    const line = lines[index]
    if (line.trim() === '') continue
    const entry = /^\s*-\s+([A-Za-z0-9_]+)\s*$/.exec(line)
    if (entry !== null) {
      names.push(entry[1])
      continue
    }
    break
  }
  if (names.length === 0) throw new Error('review patch toolPolicy.allow block is empty')
  return names
}

/**
 * Read one integer config field from the review patch.
 * @param {string} text - patch YAML
 * @param {string} field - field name
 * @returns {number} parsed value
 */
export function readPatchInteger(text, field) {
  const match = new RegExp(`^\\s*${field}:\\s*(\\d+)\\s*$`, 'm').exec(text)
  if (match === null) throw new Error(`review patch has no ${field} field`)
  return Number(match[1])
}

/**
 * Read the pinned rea-agents version from the patch launcher args.
 * @param {string} text - patch YAML
 * @returns {string} version
 */
export function readPinnedReaVersion(text) {
  const match = /rea-agents@(\d+\.\d+\.\d+)/.exec(text)
  if (match === null) throw new Error('review patch does not pin a rea-agents version')
  return match[1]
}

/**
 * Derive the read-only tool set from a tool-effects audit.
 * @param {Record<string, Record<string, boolean>>} audit - REA TOOL_EFFECTS map
 * @returns {{ readOnly: string[], excluded: Array<{name: string, effects: string[]}> }}
 */
export function deriveReadOnly(audit) {
  const readOnly = []
  const excluded = []
  for (const name of Object.keys(audit).sort()) {
    const effects = audit[name]
    const external = EXTERNAL_EFFECT_FLAGS.filter(flag => effects[flag] !== false)
    if (external.length === 0) readOnly.push(name)
    else excluded.push({ name, effects: external })
  }
  return { readOnly, excluded }
}

/**
 * Approximate the dsh mcp-client schema byte count for one listed tool.
 * @param {object} tool - mcp-catalog tool entry
 * @returns {number} UTF-8 bytes of the model-facing definition
 */
function schemaBytes(tool) {
  return Buffer.byteLength(JSON.stringify({
    name: `${PUBLIC_PREFIX}${tool.name}`,
    description: tool.description ?? '',
    parameters: tool.inputSchema,
    output: tool.outputSchema ?? null,
  }))
}

/**
 * Hash one file.
 * @param {string} path - absolute path
 * @returns {Promise<string>} lowercase hex SHA-256
 */
async function sha256(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

/**
 * Hash one file or a directory tree of JavaScript modules.
 * @param {string} path - absolute file or directory
 * @returns {Promise<string>} lowercase hex SHA-256
 */
async function sha256Tree(path) {
  const { stat } = await import('node:fs/promises')
  if ((await stat(path)).isFile()) return sha256(path)
  const files = []
  async function walk(dir) {
    const entries = await (await import('node:fs/promises')).readdir(dir, { withFileTypes: true })
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      const child = join(dir, entry.name)
      if (entry.isDirectory()) await walk(child)
      else if (entry.isFile()) files.push(child)
    }
  }
  await walk(path)
  const lines = []
  for (const file of files) lines.push(`${relative(path, file).split(sep).join('/')}:${await sha256(file)}`)
  return createHash('sha256').update(lines.join('\n')).digest('hex')
}

/**
 * Load per-tool effect declarations from an extracted package.
 *
 * REA 6.x exports one `TOOL_EFFECTS` record from dist/contracts/toolEffects.js.
 * REA 7.x splits the audit across `*_TOOL_CONTRACTS` arrays, so every module in
 * dist/contracts is imported and its contract arrays are merged by tool name.
 * The catalog tool list bounds the result: a catalog tool without a contract is
 * an error, not a silent omission.
 *
 * @param {string} contractsDir - absolute dist/contracts directory
 * @param {string[]} catalogNames - every MCP tool name the catalog advertises
 * @returns {Promise<{path: string, digest: string, effects: Record<string, object>}>} audit
 */
async function loadEffects(contractsDir, catalogNames) {
  const single = join(contractsDir, 'toolEffects.js')
  const { stat } = await import('node:fs/promises')
  if ((await stat(single)).isFile()) {
    const module = await import(pathToFileURL(single).href)
    if (module.TOOL_EFFECTS !== undefined && typeof module.TOOL_EFFECTS === 'object') {
      return { path: single, digest: await sha256(single), effects: module.TOOL_EFFECTS }
    }
  }
  const { readdir } = await import('node:fs/promises')
  const files = []
  async function walk(dir) {
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort((left, right) => left.name.localeCompare(right.name))) {
      const child = join(dir, entry.name)
      if (entry.isDirectory()) await walk(child)
      else if (entry.isFile() && entry.name.endsWith('.js')) files.push(child)
    }
  }
  await walk(contractsDir)
  const effects = {}
  const skipped = []
  for (const file of files) {
    let module
    try {
      module = await import(pathToFileURL(file).href)
    } catch (error) {
      skipped.push(`${relative(contractsDir, file)}: ${error.message}`)
      continue
    }
    for (const value of Object.values(module)) {
      if (!Array.isArray(value)) continue
      for (const entry of value) {
        if (entry === null || typeof entry !== 'object') continue
        if (typeof entry.name !== 'string' || typeof entry.effects !== 'object' || entry.effects === null) continue
        effects[entry.name] = entry.effects
      }
    }
  }
  const missing = catalogNames.filter(name => effects[name] === undefined)
  if (missing.length > 0) {
    throw new Error(`no effect contract for catalog tools: ${missing.join(', ')}${skipped.length > 0 ? ` (skipped modules: ${skipped.join('; ')})` : ''}`)
  }
  return { path: contractsDir, digest: await sha256Tree(contractsDir), effects }
}

/**
 * Build a snapshot object from an extracted rea-agents package.
 * @param {string} packageDir - package root
 * @returns {Promise<object>} snapshot document
 */
export async function snapshotFromPackage(packageDir) {
  const dir = resolve(packageDir)
  const manifest = JSON.parse(await readText(join(dir, 'package.json')))
  const contractsDir = join(dir, 'dist/contracts')
  const catalogPath = join(dir, 'dist/mcp-catalog.json')
  const catalog = JSON.parse(await readText(catalogPath))
  const audit = await loadEffects(contractsDir, catalog.tools.map(tool => tool.name))
  const auditPath = audit.path
  const byName = new Map(catalog.tools.map(tool => [tool.name, tool]))
  const names = Object.keys(audit.effects).sort()
  const missing = names.filter(name => !byName.has(name))
  if (missing.length > 0) {
    throw new Error(`tools missing from the catalog: ${missing.join(', ')}`)
  }
  const tools = {}
  for (const name of names) {
    tools[name] = {
      effects: audit.effects[name],
      schemaBytes: schemaBytes(byName.get(name)),
    }
  }
  const { readOnly } = deriveReadOnly(audit.effects)
  return {
    generatedFor: 'dsh-rev-eng review package',
    source: {
      package: 'rea-agents',
      version: manifest.version,
      tarball: `https://registry.npmjs.org/rea-agents/-/rea-agents-${manifest.version}.tgz`,
      auditPath: relative(dir, auditPath),
      auditSha256: audit.digest,
      catalogPath: 'dist/mcp-catalog.json',
      catalogSha256: await sha256(catalogPath),
      toolCount: names.length,
    },
    rule: {
      version: 1,
      externalEffectFlags: [...EXTERNAL_EFFECT_FLAGS],
      note: 'A tool is read-only only when every external effect flag is false. mutatesSession is in-session Evidence bookkeeping and is not an external effect.',
      publicNamePrefix: PUBLIC_PREFIX,
      schemaBytesNote: 'Approximate: name, description, input schema and output schema as the dsh mcp-client counts them.',
    },
    selected: readOnly,
    tools,
  }
}

/**
 * Locate the single vendored snapshot in review/.
 * @returns {Promise<{path: string, document: object}>} snapshot path and parsed document
 */
async function loadSnapshot() {
  const entries = (await readdir(REVIEW_DIR)).filter(entry => SNAPSHOT_PATTERN.test(entry)).sort()
  if (entries.length !== 1) {
    throw new Error(`expected exactly one vendored snapshot in review/, found ${entries.length}`)
  }
  const path = join(REVIEW_DIR, entries[0])
  return { path, document: JSON.parse(await readText(path)) }
}

/**
 * Recompute the derived set from a snapshot and validate the review patch.
 * @param {{path: string, document: object}} snapshot - vendored snapshot
 * @param {string} patchText - review patch YAML
 * @returns {{ mounted: string[], derived: string[], snapshot: object, patch: object }} review surface summary
 */
export function checkSurface(snapshot, patchText) {
  const { document } = snapshot
  const audit = {}
  for (const [name, entry] of Object.entries(document.tools)) audit[name] = entry.effects
  const { readOnly } = deriveReadOnly(audit)
  const problems = []

  if (JSON.stringify(readOnly) !== JSON.stringify(document.selected)) {
    problems.push('vendored `selected` list does not match the rule applied to the vendored effects')
  }
  if (document.source.toolCount !== Object.keys(document.tools).length) {
    problems.push('source.toolCount does not match the vendored tool entries')
  }

  const allow = readAllowList(patchText)
  const maxTools = readPatchInteger(patchText, 'maxTools')
  const maxSchemaBytes = readPatchInteger(patchText, 'maxSchemaBytes')
  const pinned = readPinnedReaVersion(patchText)

  if (pinned !== document.source.version) {
    problems.push(`patch pins rea-agents@${pinned} but the snapshot is ${document.source.version}`)
  }
  if (new Set(allow).size !== allow.length) {
    problems.push('toolPolicy.allow contains duplicates')
  }
  if (JSON.stringify([...allow].sort()) !== JSON.stringify(allow)) {
    problems.push('toolPolicy.allow must be sorted')
  }
  const derivedSet = new Set(readOnly)
  const outside = allow.filter(name => !derivedSet.has(name))
  if (outside.length > 0) {
    problems.push(`allow list contains tools outside the read-only set: ${outside.join(', ')}`)
  }
  for (const name of allow) {
    const effects = document.tools[name]?.effects
    if (effects === undefined) {
      problems.push(`allow list names an unknown tool: ${name}`)
      continue
    }
    const external = EXTERNAL_EFFECT_FLAGS.filter(flag => effects[flag] !== false)
    if (external.length > 0) {
      problems.push(`${name} declares external effects (${external.join(', ')})`)
    }
  }
  const measured = allow.reduce((total, name) => total + (document.tools[name]?.schemaBytes ?? 0), 0)
  if (maxTools !== allow.length) {
    problems.push(`maxTools (${maxTools}) must equal the allow-list length (${allow.length})`)
  }
  if (maxSchemaBytes < Math.ceil(measured * 1.1)) {
    problems.push(`maxSchemaBytes (${maxSchemaBytes}) leaves no headroom over the measured ${measured} bytes`)
  }

  return {
    problems,
    derived: readOnly,
    mounted: allow,
    measuredSchemaBytes: measured,
    maxSchemaBytes,
    maxTools,
    snapshot: document,
    patch: { pinned, allow },
  }
}

/** Parse CLI flags into a mode request. */
function parseArguments(argv) {
  const options = { print: false, check: false, write: false, from: undefined }
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]
    if (argument === '--print') options.print = true
    else if (argument === '--check') options.check = true
    else if (argument === '--write') options.write = true
    else if (argument === '--from') {
      options.from = argv[++index]
      if (options.from === undefined) throw new Error('--from needs a package directory')
    } else if (argument === '--help' || argument === '-h') options.help = true
    else throw new Error(`unknown argument: ${argument}`)
  }
  return options
}

/** Print the derived/mounted comparison. */
function printSurface(result) {
  const { snapshot, derived, mounted } = result
  console.log(`rea-agents ${snapshot.source.version} · ${snapshot.source.toolCount} tools · rule v${snapshot.rule.version}`)
  console.log(`read-only set (derived): ${derived.length} tools`)
  console.log(`mounted by review/cordis.patch.yml: ${mounted.length} tools`)
  console.log(`measured schema bytes: ${result.measuredSchemaBytes} (cap ${result.maxSchemaBytes})`)
  console.log('')
  console.log('mounted:')
  for (const name of mounted) console.log(`  ${name}`)
  console.log('')
  console.log('derived but not mounted:')
  for (const name of derived.filter(name => !mounted.includes(name))) console.log(`  ${name}`)
}

async function main() {
  const options = parseArguments(process.argv.slice(2))
  if (options.help) {
    console.log('Usage: node scripts/review-surface.mjs [--check] [--print] [--from <dir> [--write]]')
    return
  }
  if (options.from !== undefined) {
    const snapshot = await snapshotFromPackage(options.from)
    const version = snapshot.source.version
    const target = join(REVIEW_DIR, `rea-${version}-surface.json`)
    const serialized = `${JSON.stringify(snapshot, null, 2)}\n`
    if (options.write) {
      await writeFile(target, serialized)
      console.log(`wrote ${target.slice(ROOT.length + 1)} (${snapshot.selected.length}/${snapshot.source.toolCount} read-only)`)
    } else {
      console.log(serialized)
    }
    return
  }

  const snapshot = await loadSnapshot()
  const patchText = await readText(PATCH_PATH)
  const result = checkSurface(snapshot, patchText)
  if (result.problems.length > 0) {
    for (const problem of result.problems) console.error(`review surface: ${problem}`)
    process.exitCode = 1
    return
  }
  if (options.print) printSurface(result)
  else console.log(`review surface OK: ${result.mounted.length} of ${result.derived.length} read-only tools mounted, ${result.measuredSchemaBytes} measured schema bytes`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch(error => {
    console.error(`review-surface: ${error.message}`)
    process.exitCode = 1
  })
}
