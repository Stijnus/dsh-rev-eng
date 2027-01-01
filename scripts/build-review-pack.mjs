#!/usr/bin/env node
/**
 * Build the read-only review package.
 *
 * Stages review/package.json, the REA skill, the plugin source, the
 * authorization documentation, and the vendored effect-audit snapshot into
 * `.review-build/`, then runs `npm pack` to produce
 * `dist/dsh-rev-eng-review-<version>.tgz`.
 *
 * The staging directory is the package root: `files` in review/package.json is
 * relative to it, which is why this script copies rather than packing review/
 * in place.
 *
 * Usage:
 *   node scripts/build-review-pack.mjs            # build the tarball
 *   node scripts/build-review-pack.mjs --dry-run  # list what would be staged
 */

import { execFile } from 'node:child_process'
import { cp, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const REVIEW_DIR = join(ROOT, 'review')
const BUILD_DIR = join(ROOT, '.review-build')
const STAGE_DIR = join(BUILD_DIR, 'stage')
const DIST_DIR = join(ROOT, 'dist')

/** Paths copied from the repository into the staged package. */
const COPIES = [
  { from: 'review/package.json', to: 'package.json' },
  { from: 'review/cordis.patch.yml', to: 'cordis.patch.yml' },
  { from: 'review/README.md', to: 'README.md' },
  { from: 'src', to: 'src' },
  { from: 'lib', to: 'lib' },
  { from: 'skills/reverse-engineer-anything', to: 'skills/reverse-engineer-anything' },
  { from: 'docs/AUTHORIZATION.md', to: 'docs/AUTHORIZATION.md' },
  { from: 'docs/rea-disclaimer.md', to: 'docs/rea-disclaimer.md' },
  { from: 'LICENSE', to: 'LICENSE' },
  { from: 'PROVENANCE.md', to: 'PROVENANCE.md' },
  { from: 'CHANGELOG.md', to: 'CHANGELOG.md' },
]

/** Files that must never appear in the staged review package. */
const FORBIDDEN = [
  'scripts/install.sh',
  'scripts/install.ps1',
  'scripts/lint-skills.mjs',
  'patches/rea-mcp.yml',
  'cordis.patch.yml.orig',
]

/**
 * Resolve a repository-relative path and refuse anything outside the checkout.
 * @param {string} path - repository-relative path
 * @returns {string} absolute path
 */
function inside(path) {
  const absolute = resolve(ROOT, path)
  if (absolute !== ROOT && !absolute.startsWith(`${ROOT}${sep}`)) {
    throw new Error(`refusing to touch a path outside the checkout: ${absolute}`)
  }
  return absolute
}

/**
 * Locate the single vendored REA effect snapshot.
 * @returns {Promise<string>} repository-relative snapshot path
 */
async function snapshotPath() {
  const entries = (await readdir(REVIEW_DIR)).filter(entry => /^rea-\d+\.\d+\.\d+-surface\.json$/.test(entry))
  if (entries.length !== 1) throw new Error(`expected one vendored snapshot in review/, found ${entries.length}`)
  return `review/${entries[0]}`
}

/**
 * Recursively list regular files under a directory, sorted.
 * @param {string} dir - absolute directory
 * @returns {Promise<string[]>} absolute file paths
 */
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...await walk(path))
    else if (entry.isFile()) files.push(path)
  }
  return files
}

/**
 * Copy one repository path into the staging directory.
 * @param {{from: string, to: string}} copy - source and destination
 * @returns {Promise<void>}
 */
async function stage(copy) {
  const source = inside(copy.from)
  const destination = join(STAGE_DIR, copy.to)
  await stat(source) // fail loudly on a missing input
  await mkdir(dirname(destination), { recursive: true })
  await cp(source, destination, { recursive: true, dereference: true })
}

/**
 * Read and validate the staged manifest.
 * @returns {Promise<{version: string, manifest: object, files: string[]}>} manifest facts
 */
async function inspectStage() {
  const manifestPath = join(STAGE_DIR, 'package.json')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  if (manifest.private !== true) throw new Error('review package.json must be private: true')
  if (manifest.scripts !== undefined) throw new Error('review package.json must declare no scripts (no lifecycle hooks)')
  if (manifest.name !== 'dsh-rev-eng-review') throw new Error(`unexpected review package name: ${manifest.name}`)
  if (manifest.dsh?.bundle?.patch !== './cordis.patch.yml') throw new Error('review package must point dsh.bundle.patch at ./cordis.patch.yml')
  const files = (await walk(STAGE_DIR)).map(path => relative(STAGE_DIR, path).split(sep).join('/'))
  for (const forbidden of FORBIDDEN) {
    if (files.includes(forbidden)) throw new Error(`staged build contains a forbidden file: ${forbidden}`)
  }
  const skillDirs = files.filter(path => path.startsWith('skills/')).map(path => path.split('/')[1])
  const uniqueSkills = [...new Set(skillDirs)].sort()
  if (uniqueSkills.length !== 1 || uniqueSkills[0] !== 'reverse-engineer-anything') {
    throw new Error(`review build must ship exactly one skill, found: ${uniqueSkills.join(', ') || 'none'}`)
  }
  const surface = files.find(path => /^surface\/rea-\d+\.\d+\.\d+-surface\.json$/.test(path))
  if (surface === undefined) throw new Error('staged build is missing the REA surface snapshot')
  for (const required of ['docs/AUTHORIZATION.md', 'docs/rea-disclaimer.md', 'cordis.patch.yml']) {
    if (!files.includes(required)) throw new Error(`staged build is missing ${required}`)
  }
  return { version: manifest.version, manifest, files }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const extra = process.argv.slice(2).filter(argument => argument !== '--dry-run')
  if (extra.length > 0) throw new Error(`unknown argument: ${extra[0]}`)

  const snapshot = await snapshotPath()
  const copies = [...COPIES, { from: snapshot, to: `surface/${snapshot.split('/').pop()}` }]

  await rm(inside('.review-build'), { recursive: true, force: true })
  await mkdir(STAGE_DIR, { recursive: true })
  for (const copy of copies) await stage(copy)
  const { version, files } = await inspectStage()

  if (dryRun) {
    console.log(`would stage ${files.length} files for dsh-rev-eng-review@${version}:`)
    for (const file of files) console.log(`  ${file}`)
    return
  }

  await mkdir(DIST_DIR, { recursive: true })
  const { stdout, stderr } = await run('npm', ['pack', '--silent', '--pack-destination', DIST_DIR], {
    cwd: STAGE_DIR,
    // Keep npm away from the user's cache: the build writes only inside the
    // checkout, which also makes it usable in a read-only or sandboxed home.
    env: { ...process.env, npm_config_cache: join(BUILD_DIR, 'npm-cache'), npm_config_loglevel: 'warn' },
  })
  const tarball = stdout.trim().split('\n').filter(Boolean).pop()
  if (tarball === undefined) throw new Error(`npm pack produced no tarball name (${stderr.trim()})`)
  const path = join(DIST_DIR, tarball)
  const size = (await stat(path)).size
  console.log(`built ${relative(ROOT, path)} (${(size / 1024).toFixed(1)} KiB, ${files.length} files)`)
  console.log('install with: dsh plugin --profile <name> add ' + path)
}

main().catch(error => {
  console.error(`build-review-pack: ${error.message}`)
  process.exitCode = 1
})
