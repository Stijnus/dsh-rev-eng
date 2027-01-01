/**
 * Tests for the read-only review build.
 *
 * These lock the three claims docs/AUTHORIZATION.md makes about the review
 * package: the mounted tools are a subset of REA's declared read-only set, the
 * documentation and the patch list the same tools, and the staged package
 * contains no installer or install hook.
 *
 * Run: npm test
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  EXTERNAL_EFFECT_FLAGS,
  checkSurface,
  deriveReadOnly,
  readAllowList,
  readPatchInteger,
  readPinnedReaVersion,
} from '../scripts/review-surface.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const REVIEW_DIR = join(ROOT, 'review')
const AUTHORIZATION = join(ROOT, 'docs/AUTHORIZATION.md')

/**
 * Run one repository script and return its result.
 * @param {string} script - script path relative to the repository root
 * @param {string[]} args - arguments
 * @returns {{status: number, stdout: string, stderr: string}} process result
 */
function runScript(script, args) {
  return spawnSync(process.execPath, [join(ROOT, script), ...args], {
    cwd: ROOT,
    encoding: 'utf8',
  })
}

/**
 * Load the review patch, snapshot and authorization document.
 * @returns {Promise<{patch: string, snapshot: object, doc: string}>} review inputs
 */
async function reviewInputs() {
  const entries = (await readdir(REVIEW_DIR)).filter(entry => /^rea-\d+\.\d+\.\d+-surface\.json$/.test(entry))
  assert.equal(entries.length, 1, 'exactly one vendored REA surface snapshot')
  return {
    patch: await readFile(join(REVIEW_DIR, 'cordis.patch.yml'), 'utf8'),
    snapshot: JSON.parse(await readFile(join(REVIEW_DIR, entries[0]), 'utf8')),
    doc: await readFile(AUTHORIZATION, 'utf8'),
  }
}

test('review surface validator passes on the committed inputs', () => {
  const result = runScript('scripts/review-surface.mjs', [])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /review surface OK: 41 of 118 read-only tools mounted/)
})

test('vendored effect audit is pinned and internally consistent', async () => {
  const { snapshot } = await reviewInputs()
  assert.equal(snapshot.source.package, 'rea-agents')
  assert.equal(snapshot.source.version, '7.0.0')
  assert.match(snapshot.source.auditSha256, /^[a-f0-9]{64}$/)
  assert.match(snapshot.source.catalogSha256, /^[a-f0-9]{64}$/)
  assert.equal(snapshot.source.toolCount, 274)
  assert.equal(Object.keys(snapshot.tools).length, 274)
  assert.equal(snapshot.selected.length, 118)
  assert.deepEqual(snapshot.rule.externalEffectFlags, [...EXTERNAL_EFFECT_FLAGS])
})

test('the read-only rule reproduces the vendored selection', async () => {
  const { snapshot } = await reviewInputs()
  const audit = {}
  for (const [name, entry] of Object.entries(snapshot.tools)) audit[name] = entry.effects
  const { readOnly } = deriveReadOnly(audit)
  assert.deepEqual(readOnly, snapshot.selected)
})

test('every mounted tool declares no external effect', async () => {
  const { patch, snapshot } = await reviewInputs()
  const allow = readAllowList(patch)
  for (const name of allow) {
    const effects = snapshot.tools[name]?.effects
    assert.ok(effects, `${name} must exist in the vendored audit`)
    for (const flag of EXTERNAL_EFFECT_FLAGS) {
      assert.equal(effects[flag], false, `${name} declares ${flag}`)
    }
  }
})

test('the allow list is sorted, unique, and matches maxTools', async () => {
  const { patch } = await reviewInputs()
  const allow = readAllowList(patch)
  assert.deepEqual([...allow].sort(), allow)
  assert.equal(new Set(allow).size, allow.length)
  assert.equal(readPatchInteger(patch, 'maxTools'), allow.length)
  assert.ok(readPatchInteger(patch, 'maxSchemaBytes') >= 1024)
})

test('execution, device and mutation tools are not mounted', async () => {
  const { patch } = await reviewInputs()
  const allow = new Set(readAllowList(patch))
  const forbidden = [
    'open_binary',
    'procedure_pseudo_code',
    'decompile_all',
    'gdb_console',
    'start_gdb_session',
    'execute_rizin_command',
    'instrument_with_frida',
    'capture_browser_scenario',
    'capture_process_scenario',
    'observe_native_calls',
    'install_adb_package',
    'push_adb_file',
    'start_adb_app',
    'uninstall_adb_package',
    'update_analysis_settings',
    'set_comment',
    'annotate_native_function',
  ]
  for (const name of forbidden) assert.equal(allow.has(name), false, `${name} must not be mounted`)
})

test('the review patch pins the snapshot version and mounts one MCP row', async () => {
  const { patch, snapshot } = await reviewInputs()
  assert.equal(readPinnedReaVersion(patch), snapshot.source.version)
  assert.match(patch, /serverName: rea-review/)
  assert.match(patch, /failOnStartupError: false/)
  assert.match(patch, /id: rev-eng-skills/)
  assert.match(patch, /name: dsh-rev-eng-review/)
  assert.doesNotMatch(patch, /serverName: rea\n/)
})

test('the authorization document lists exactly the mounted tools', async () => {
  const { patch, doc } = await reviewInputs()
  const documented = [...doc.matchAll(/^\| `([a-z0-9_]+)` \|/gm)].map(match => match[1])
  assert.equal(documented.length, 41, 'the mounted-tools table has one row per tool')
  assert.deepEqual([...documented].sort(), readAllowList(patch))
  for (const flag of EXTERNAL_EFFECT_FLAGS) {
    assert.ok(doc.includes(`\`${flag}\``), `docs/AUTHORIZATION.md must name ${flag}`)
  }
  assert.ok(doc.includes('rea-disclaimer.md'), 'the document must link the upstream disclaimer')
})

test('the review manifest is private, hook-free and scoped to the REA skill', async () => {
  const manifest = JSON.parse(await readFile(join(REVIEW_DIR, 'package.json'), 'utf8'))
  assert.equal(manifest.name, 'dsh-rev-eng-review')
  assert.equal(manifest.private, true)
  assert.equal(manifest.scripts, undefined, 'no lifecycle scripts')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.deepEqual(manifest.files, [
    'src/',
    'lib/',
    'skills/',
    'surface/',
    'docs/',
    'cordis.patch.yml',
    'README.md',
    'PROVENANCE.md',
    'CHANGELOG.md',
    'LICENSE',
  ])
})

test('a dry-run stage contains one skill and no installer', async () => {
  const before = runScript('scripts/build-review-pack.mjs', ['--dry-run'])
  assert.equal(before.status, 0, before.stderr)
  const staged = before.stdout.split('\n').filter(line => line.startsWith('  ')).map(line => line.trim())
  assert.ok(staged.includes('docs/AUTHORIZATION.md'))
  assert.ok(staged.some(path => /^surface\/rea-\d+\.\d+\.\d+-surface\.json$/.test(path)))
  assert.equal(staged.filter(path => path.startsWith('skills/') && path.endsWith('/SKILL.md')).length, 1)
  for (const path of staged) {
    assert.doesNotMatch(path, /^scripts\//, `staged build must not ship ${path}`)
    assert.doesNotMatch(path, /^skills\/(?:bama|rev-eng)\//, `staged build must not ship ${path}`)
  }
})

test('the review surface check rejects a widened allow list', async () => {
  const { patch, snapshot } = await reviewInputs()
  const widened = patch.replace('            - compare_bundles\n', '            - compare_bundles\n            - open_binary\n')
  const result = checkSurface({ path: 'in-memory', document: snapshot }, widened)
  assert.ok(result.problems.some(problem => problem.includes('open_binary')), 'open_binary must be rejected')
})

test('the review surface check rejects a drift in maxTools', async () => {
  const { patch, snapshot } = await reviewInputs()
  const drifted = patch.replace(/maxTools: \d+/, 'maxTools: 42')
  const result = checkSurface({ path: 'in-memory', document: snapshot }, drifted)
  assert.ok(result.problems.some(problem => problem.includes('maxTools')))
})

test('the checkout does not ship the review snapshot outside review/', async () => {
  const entries = await readdir(join(ROOT, 'docs'))
  assert.equal(entries.filter(entry => entry.endsWith('-surface.json')).length, 0)
  const snapshotStat = await stat(join(REVIEW_DIR, 'rea-7.0.0-surface.json'))
  assert.ok(snapshotStat.size > 10_000, 'the vendored audit must contain every tool entry')
})
