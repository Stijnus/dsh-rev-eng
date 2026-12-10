#!/usr/bin/env node
/**
 * Validate market-index.json against package.json.
 *
 * The index records published releases, so it must agree with the package
 * manifest at rest:
 *
 * - the single plugin entry is this package (name, homepage, repository);
 * - its category is the package's `dsh.catalog.category` and is declared in the
 *   index metadata with both locales;
 * - every version entry has a version, a past Unix publish time, the npm source
 *   and this package's `engines.dsh`;
 * - versions are unique, ordered by publish time, and never ahead of the
 *   package version;
 * - once the package version is published on npm, the index must list it.
 *
 * The published check needs the registry. `--offline` skips it and validates
 * only the local relationship, which is what `npm test` runs; CI runs the
 * network form so a forgotten index update after a publish fails the build.
 *
 * Usage:
 *   node scripts/check-market-index.mjs
 *   node scripts/check-market-index.mjs --offline
 *   node scripts/check-market-index.mjs --json
 */

import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const NPM_REGISTRY = 'https://registry.npmjs.org/'
const EARLIEST_PUBLISH = 1_577_836_800 // 2020-01-01
const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/

/**
 * Compare two plain or prerelease semver strings by numeric triple.
 * @param {string} left - first version
 * @param {string} right - second version
 * @returns {number} negative, zero or positive like a comparator
 */
export function compareVersions(left, right) {
  const parse = version => {
    const match = SEMVER.exec(version)
    if (match === null) throw new Error(`not a semantic version: ${version}`)
    return [Number(match[1]), Number(match[2]), Number(match[3])]
  }
  const a = parse(left)
  const b = parse(right)
  for (let index = 0; index < 3; index++) {
    if (a[index] !== b[index]) return a[index] - b[index]
  }
  return 0
}

/**
 * Normalize a repository reference for comparison: drop the git+ prefix, the
 * .git suffix and a trailing slash.
 * @param {string} value - repository URL
 * @returns {string} comparable URL
 */
function normalizeRepository(value) {
  return value
    .replace(/^git\+/, '')
    .replace(/\.git\/?$/, '')
    .replace(/\/$/, '')
}

/**
 * Normalize a homepage for comparison: drop a #readme fragment and a trailing
 * slash.
 * @param {string} value - homepage URL
 * @returns {string} comparable URL
 */
function normalizeHomepage(value) {
  return value.replace(/#readme$/, '').replace(/\/$/, '')
}

/**
 * Validate the index against the manifest.
 *
 * @param {object} input - inputs
 * @param {object} input.pkg - parsed package.json
 * @param {object} input.index - parsed market-index.json
 * @param {boolean | null} input.published - whether `pkg.version` is on npm;
 *   null when the registry was not consulted
 * @param {number} input.now - current Unix time in seconds
 * @returns {{problems: string[], warnings: string[], facts: object}} result
 */
export function validateMarketIndex({ pkg, index, published, now }) {
  const problems = []
  const warnings = []
  const fail = message => problems.push(message)
  const warn = message => warnings.push(message)

  if (!SEMVER.test(String(pkg.version))) throw new Error(`package.json version is not semver: ${pkg.version}`)
  if (index === null || typeof index !== 'object') {
    return { problems: ['market-index.json is not an object'], warnings, facts: {} }
  }
  if (index.format !== 1) fail(`market-index.json format must be 1, got ${JSON.stringify(index.format)}`)
  if (!Array.isArray(index.plugins) || index.plugins.length !== 1) {
    fail(`market-index.json must list exactly one plugin, got ${Array.isArray(index.plugins) ? index.plugins.length : 'none'}`)
    return { problems, warnings, facts: {} }
  }

  const plugin = index.plugins[0]
  if (plugin.name !== pkg.name) fail(`index plugin name ${JSON.stringify(plugin.name)} != package name ${JSON.stringify(pkg.name)}`)
  for (const field of ['title', 'description']) {
    for (const locale of ['en', 'zh']) {
      if (typeof plugin[field]?.[locale] !== 'string' || plugin[field][locale].trim() === '') {
        fail(`index plugin ${field}.${locale} is missing or empty`)
      }
    }
  }

  const category = plugin.metadata?.category
  if (category !== pkg.dsh?.catalog?.category) {
    fail(`index category ${JSON.stringify(category)} != package dsh.catalog.category ${JSON.stringify(pkg.dsh?.catalog?.category)}`)
  } else {
    const declared = index.metadata?.categories?.[category]
    if (declared === undefined) fail(`index metadata.categories does not declare ${JSON.stringify(category)}`)
    else {
      for (const locale of ['en', 'zh']) {
        if (typeof declared.title?.[locale] !== 'string' || declared.title[locale].trim() === '') {
          fail(`index category ${category} title.${locale} is missing or empty`)
        }
      }
    }
  }

  if (typeof plugin.homepage !== 'string' || typeof pkg.homepage !== 'string' || normalizeHomepage(plugin.homepage) !== normalizeHomepage(pkg.homepage)) {
    fail(`index homepage ${JSON.stringify(plugin.homepage)} != package homepage ${JSON.stringify(pkg.homepage)}`)
  }
  const indexRepo = plugin.repository?.url
  const packageRepo = pkg.repository?.url
  if (typeof indexRepo !== 'string' || typeof packageRepo !== 'string' || normalizeRepository(indexRepo) !== normalizeRepository(packageRepo)) {
    fail(`index repository ${JSON.stringify(indexRepo)} != package repository ${JSON.stringify(packageRepo)}`)
  }

  const versions = plugin.versions
  if (!Array.isArray(versions) || versions.length === 0) {
    fail('index plugin has no versions')
    return { problems, warnings, facts: { plugin: plugin.name } }
  }

  const seen = new Set()
  let previousTimestamp = 0
  for (const entry of versions) {
    const label = entry?.version ?? '<missing>'
    if (!SEMVER.test(String(label))) {
      fail(`version entry ${JSON.stringify(label)} is not semver`)
      continue
    }
    if (seen.has(label)) fail(`version ${label} appears more than once`)
    seen.add(label)

    if (!Number.isInteger(entry.publishTimestamp) || entry.publishTimestamp < EARLIEST_PUBLISH) {
      fail(`version ${label} has no plausible publishTimestamp`)
    } else {
      if (entry.publishTimestamp > now + 86_400) fail(`version ${label} publishTimestamp is in the future`)
      if (entry.publishTimestamp <= previousTimestamp) fail(`versions are not ordered by publishTimestamp at ${label}`)
      previousTimestamp = entry.publishTimestamp
    }

    if (entry.source?.type !== 'npm') fail(`version ${label} source.type must be npm`)
    if (entry.source?.registry !== NPM_REGISTRY) fail(`version ${label} source.registry must be ${NPM_REGISTRY}`)
    if (entry.engines?.dsh !== pkg.engines?.dsh) {
      fail(`version ${label} engines.dsh ${JSON.stringify(entry.engines?.dsh)} != package engines.dsh ${JSON.stringify(pkg.engines?.dsh)}`)
    }
  }

  const newest = versions.reduce((best, entry) => (entry.publishTimestamp > best.publishTimestamp ? entry : best), versions[0])
  const relationship = compareVersions(newest.version, pkg.version)
  if (relationship > 0) {
    fail(`index lists ${newest.version}, ahead of package version ${pkg.version}`)
  } else if (relationship < 0) {
    if (published === true) {
      fail(`package version ${pkg.version} is published but the index stops at ${newest.version}; record the publish time`)
    } else if (published === false) {
      warnings.push(`package version ${pkg.version} is not published yet; the index correctly lists ${newest.version}`)
    } else {
      warnings.push(`index is behind package version ${pkg.version} (registry not consulted)`)
    }
  }

  return {
    problems,
    warnings,
    facts: {
      plugin: plugin.name,
      packageVersion: pkg.version,
      indexVersion: newest.version,
      entries: versions.length,
      category,
      published,
    },
  }
}

/**
 * Read one JSON file.
 * @param {string} name - file name at the repository root
 * @returns {Promise<object>} parsed document
 */
async function readJson(name) {
  return JSON.parse(await readFile(join(ROOT, name), 'utf8'))
}

/**
 * Ask the registry whether one exact version exists.
 * @param {string} name - package name
 * @param {string} version - exact version
 * @returns {Promise<boolean>} whether the version is published
 */
async function isPublished(name, version) {
  const response = await fetch(`${NPM_REGISTRY}${encodeURIComponent(name)}/${encodeURIComponent(version)}`, {
    method: 'GET',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (response.status === 200) return true
  if (response.status === 404) return false
  throw new Error(`registry answered ${response.status} for ${name}@${version}`)
}

async function main() {
  const args = process.argv.slice(2)
  const offline = args.includes('--offline')
  const json = args.includes('--json')
  const unknown = args.filter(argument => !['--offline', '--json'].includes(argument))
  if (unknown.length > 0) throw new Error(`unknown argument: ${unknown[0]}`)

  const pkg = await readJson('package.json')
  const index = await readJson('market-index.json')
  const now = Math.floor(Date.now() / 1000)

  let published = null
  if (!offline) {
    published = await isPublished(pkg.name, pkg.version)
  }

  const { problems, warnings, facts } = validateMarketIndex({ pkg, index, published, now })
  if (json) console.log(JSON.stringify({ problems, warnings, facts }, null, 2))

  if (problems.length > 0) {
    for (const problem of problems) console.error(`market index: ${problem}`)
    process.exitCode = 1
    return
  }
  if (!json) {
    const state = published === true ? 'published' : published === false ? 'not published yet' : 'registry not consulted'
    console.log(`market index OK: ${facts.plugin} ${facts.indexVersion} (${state}); package ${facts.packageVersion}; ${facts.entries} version entr${facts.entries === 1 ? 'y' : 'ies'}`)
  }
  for (const warning of warnings) console.error(`market index: note: ${warning}`)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`market-index: ${error.message}`)
    process.exitCode = 1
  })
}
