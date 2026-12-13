#!/usr/bin/env node
/**
 * Render the GitHub Release body for a version tag from CHANGELOG.md.
 *
 * `gh release create --generate-notes` lists only merged pull requests, and this
 * repository releases direct commits, so it produced just a compare link. This
 * script turns the tag's changelog section into a "What's Changed" body and
 * appends the compare link, so the Releases page matches the package changelog.
 *
 * Usage:
 *   node scripts/release-notes.mjs --version 0.2.5 --previous-tag v0.2.4 \
 *     --repository Stijnus/dsh-rev-eng [--changelog CHANGELOG.md] [--output file]
 *
 * The workflow passes --output and falls back to --generate-notes when the
 * changelog has no section for the tag.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

/**
 * Return the version named by a level-two changelog heading.
 * @param {string} line - one line of the changelog
 * @returns {string | undefined} the heading version, or undefined for other lines
 */
function headingVersion(line) {
  return /^## \[([^\]]+)\]/.exec(line)?.[1]
}

/**
 * Extract the body of one version's changelog section.
 * @param {string} changelog - complete CHANGELOG.md text
 * @param {string} version - version without the leading v
 * @returns {string | undefined} trimmed section body, or undefined when absent
 */
export function extractChangelogSection(changelog, version) {
  const lines = changelog.split(/\r?\n/)
  const start = lines.findIndex(line => headingVersion(line) === version)
  if (start === -1) return undefined
  let end = lines.length
  for (let index = start + 1; index < lines.length; index++) {
    if (headingVersion(lines[index]) !== undefined) {
      end = index
      break
    }
  }
  const body = lines.slice(start + 1, end).join('\n').trim()
  return body === '' ? undefined : body
}

/**
 * Render the complete release body.
 * @param {{changelog: string, version: string, previousTag?: string, repository: string}} input - notes inputs
 * @returns {string} markdown release body, ending with one newline
 * @throws {Error} when the changelog has no section for the version
 */
export function renderReleaseNotes({ changelog, version, previousTag, repository }) {
  const section = extractChangelogSection(changelog, version)
  if (section === undefined) throw new Error(`CHANGELOG.md has no section for ${version}`)
  const body = ["## What's Changed", '', section]
  if (previousTag !== undefined && previousTag !== '') {
    body.push('', `**Full Changelog**: https://github.com/${repository}/compare/${previousTag}...v${version}`)
  }
  return `${body.join('\n')}\n`
}

function usage() {
  return [
    'Usage: node scripts/release-notes.mjs --version <version> [options]',
    '',
    '  --version <version>     release version, with or without a leading v (required)',
    '  --previous-tag <tag>    previous release tag for the compare link (optional)',
    '  --repository <owner/repo>  GitHub repository (default: $GITHUB_REPOSITORY)',
    '  --changelog <path>      changelog to read (default: CHANGELOG.md)',
    '  --output <path>         write the body to a file instead of stdout',
    '  --help                  show this text',
  ].join('\n')
}

/**
 * Run the command line interface.
 * @param {string[]} args - process arguments after the script path
 * @returns {Promise<void>} resolves when the body is written
 */
async function main(args) {
  const { values } = parseArgs({
    args,
    allowPositionals: false,
    options: {
      version: { type: 'string' },
      'previous-tag': { type: 'string' },
      repository: { type: 'string' },
      changelog: { type: 'string', default: 'CHANGELOG.md' },
      output: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help) {
    process.stdout.write(`${usage()}\n`)
    return
  }
  const version = values.version?.replace(/^v/, '')
  if (version === undefined || !VERSION.test(version)) {
    throw new Error('--version must be a semantic version, for example 0.2.5')
  }
  const repository = values.repository ?? process.env.GITHUB_REPOSITORY
  if (repository === undefined || !REPOSITORY.test(repository)) {
    throw new Error('--repository or GITHUB_REPOSITORY must name owner/repo')
  }
  const notes = renderReleaseNotes({
    changelog: await readFile(values.changelog, 'utf8'),
    version,
    previousTag: values['previous-tag'],
    repository,
  })
  if (values.output === undefined) {
    process.stdout.write(notes)
  } else {
    await writeFile(values.output, notes)
  }
}

// Importing this module for its pure functions must not run the CLI.
const invokedDirectly = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href
if (invokedDirectly) {
  try {
    await main(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`release-notes: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  }
}
