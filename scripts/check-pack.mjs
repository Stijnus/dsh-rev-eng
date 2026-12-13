#!/usr/bin/env node
/**
 * Assert that the npm tarball stays limited to the published surface.
 *
 * `package.json` `files` is an allowlist, but an explicit entry or a removed
 * field could still ship a development directory. This check runs
 * `npm pack --dry-run --json` and fails when a forbidden directory appears or
 * a required entry disappears.
 *
 * Usage:
 *   node scripts/check-pack.mjs
 */

import { execSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Directory prefixes that must never appear in the published tarball. */
export const FORBIDDEN_PREFIXES = Object.freeze([
  'vendor/',
  'notes/',
  'verification/',
  'probe/',
  'research/',
])

/** Entries the published tarball must contain. */
export const REQUIRED_FILES = Object.freeze([
  'package.json',
  'README.md',
  'cordis.patch.yml',
  'src/index.js',
])

/**
 * Return tarball entries that fall under a forbidden directory.
 * @param {string[]} paths - tarball-relative file paths
 * @returns {string[]} offending paths, sorted
 */
export function findForbidden(paths) {
  return paths
    .filter(path => FORBIDDEN_PREFIXES.some(prefix =>
      path === prefix.slice(0, -1) || path.startsWith(prefix),
    ))
    .sort()
}

/**
 * Return required entries that are missing from the tarball.
 * @param {string[]} paths - tarball-relative file paths
 * @returns {string[]} missing entries, in required order
 */
export function findMissing(paths) {
  return REQUIRED_FILES.filter(required => !paths.includes(required))
}

/**
 * Run `npm pack --dry-run --json` in the package root.
 * @returns {{files: {path: string}[], size: number}} pack report
 */
function readPackReport() {
  const raw = execSync('npm pack --dry-run --json', {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed) || parsed.length !== 1) {
    throw new Error(`expected one npm pack report, got ${Array.isArray(parsed) ? parsed.length : 'none'}`)
  }
  const report = parsed[0]
  if (!Array.isArray(report.files) || typeof report.size !== 'number') {
    throw new Error('npm pack report has no file list')
  }
  return report
}

function main() {
  const report = readPackReport()
  const paths = report.files.map(entry => entry.path)
  const forbidden = findForbidden(paths)
  const missing = findMissing(paths)
  const hasSkill = paths.some(path => /^skills\/[^/]+\/SKILL\.md$/.test(path))
  const problems = [
    ...forbidden.map(path => `forbidden entry: ${path}`),
    ...missing.map(path => `missing required entry: ${path}`),
    ...(hasSkill ? [] : ['missing any skills/*/SKILL.md entry']),
  ]

  if (problems.length > 0) {
    for (const problem of problems) console.error(`pack:check: ${problem}`)
    process.exitCode = 1
    return
  }

  console.log(`pack:check OK: ${paths.length} files, ${(report.size / 1024).toFixed(1)} KB, no dev-only entries`)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main()
  } catch (error) {
    console.error(`pack:check: ${error.message}`)
    process.exitCode = 1
  }
}
