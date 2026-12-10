/**
 * Tests for the market-index check.
 *
 * The real package.json and market-index.json are the base fixture; each test
 * mutates one field and expects the matching problem. The script's CLI is also
 * exercised so `npm test` covers the committed pair.
 *
 * Run: npm test
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { compareVersions, validateMarketIndex } from '../scripts/check-market-index.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const NOW = 1_800_000_000

/**
 * Load the committed manifest and index.
 * @returns {Promise<{pkg: object, index: object}>} base fixtures
 */
async function base() {
  return {
    pkg: JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')),
    index: JSON.parse(await readFile(join(ROOT, 'market-index.json'), 'utf8')),
  }
}

/**
 * Validate a mutated copy.
 * @param {(pkg: object, index: object) => void} mutate - in-place mutation
 * @param {boolean | null} published - registry answer to pass through
 * @returns {Promise<{problems: string[], warnings: string[]}>} result
 */
async function check(mutate, published = true) {
  const { pkg, index } = await base()
  mutate(pkg, index)
  return validateMarketIndex({ pkg, index, published, now: NOW })
}

test('the committed index is structurally consistent with package.json', async () => {
  const { pkg, index } = await base()
  // Offline semantics, the same mode `npm test` runs: the index may legitimately
  // be one release behind between a version bump and the post-publish index
  // commit, so only a registry answer may turn that into a problem. CI runs the
  // network form and enforces the exact published version.
  const result = validateMarketIndex({ pkg, index, published: null, now: NOW })
  assert.deepEqual(result.problems, [])
})

test('the CLI passes offline on the committed files', () => {
  const result = spawnSync(process.execPath, [join(ROOT, 'scripts/check-market-index.mjs'), '--offline'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /market index OK: dsh-rev-eng/)
})

test('version comparison orders releases and ignores prerelease tags', () => {
  assert.ok(compareVersions('0.2.0', '0.1.9') > 0)
  assert.ok(compareVersions('1.0.0', '0.9.9') > 0)
  assert.equal(compareVersions('0.2.0-rc.1', '0.2.0'), 0)
  assert.throws(() => compareVersions('0.2', '0.2.0'))
})

test('an index ahead of package.json fails even offline', async () => {
  const result = await check((pkg) => { pkg.version = '0.1.0' }, null)
  assert.ok(result.problems.some(problem => problem.includes('ahead of package version')))
})

test('a published package version missing from the index fails', async () => {
  const result = await check((pkg) => { pkg.version = '0.3.0' }, true)
  assert.ok(result.problems.some(problem => problem.includes('is published but the index stops')))
})

test('an unpublished package version only warns', async () => {
  const result = await check((pkg) => { pkg.version = '0.3.0' }, false)
  assert.deepEqual(result.problems, [])
  assert.equal(result.warnings.length, 1)
  assert.match(result.warnings[0], /not published yet/)
})

test('engines drift fails', async () => {
  const result = await check((pkg, index) => { index.plugins[0].versions[0].engines.dsh = '>=0.1.0' })
  assert.ok(result.problems.some(problem => problem.includes('engines.dsh')))
})

test('category drift fails', async () => {
  const result = await check((pkg) => { pkg.dsh.catalog.category = 'skills' })
  assert.ok(result.problems.some(problem => problem.includes('index category')))
})

test('an undeclared category fails', async () => {
  const result = await check((pkg, index) => { delete index.metadata.categories.development })
  assert.ok(result.problems.some(problem => problem.includes('does not declare')))
})

test('a duplicate version fails', async () => {
  const result = await check((pkg, index) => {
    index.plugins[0].versions.push({ ...index.plugins[0].versions[0] })
  })
  assert.ok(result.problems.some(problem => problem.includes('appears more than once')))
})

test('unordered publish times fail', async () => {
  const result = await check((pkg, index) => {
    index.plugins[0].versions.unshift({ ...index.plugins[0].versions[0], version: '0.1.0', publishTimestamp: 1_799_999_999 })
  })
  assert.ok(result.problems.some(problem => problem.includes('not ordered by publishTimestamp')))
})

test('a future publish time fails', async () => {
  const result = await check((pkg, index) => { index.plugins[0].versions[0].publishTimestamp = NOW + 86_401 })
  assert.ok(result.problems.some(problem => problem.includes('in the future')))
})

test('a missing locale fails', async () => {
  const result = await check((pkg, index) => { delete index.plugins[0].title.zh })
  assert.ok(result.problems.some(problem => problem.includes('title.zh')))
})

test('repository and homepage drift fail', async () => {
  let result = await check((pkg, index) => { index.plugins[0].repository.url = 'https://github.com/Stijnus/other' })
  assert.ok(result.problems.some(problem => problem.includes('repository')))
  result = await check((pkg, index) => { index.plugins[0].homepage = 'https://example.com' })
  assert.ok(result.problems.some(problem => problem.includes('homepage')))
})

test('a plugin-name mismatch fails', async () => {
  const result = await check((pkg, index) => { index.plugins[0].name = 'other-plugin' })
  assert.ok(result.problems.some(problem => problem.includes('plugin name')))
})

test('a non-npm source fails', async () => {
  const result = await check((pkg, index) => { index.plugins[0].versions[0].source.type = 'git' })
  assert.ok(result.problems.some(problem => problem.includes('source.type')))
})
