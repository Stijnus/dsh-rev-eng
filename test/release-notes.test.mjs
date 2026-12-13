/**
 * Tests for the GitHub Release body builder.
 * Run: npm test
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { extractChangelogSection, renderReleaseNotes } from '../scripts/release-notes.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const CHANGELOG = [
  '# Changelog',
  '',
  '## [0.2.5] - 2026-12-13',
  '',
  'Documentation-only release.',
  '',
  '### Changed',
  '',
  '- Documentation only: vendor wording.',
  '',
  '## [0.2.4] - 2026-12-12',
  '',
  'Older release.',
  '',
].join('\n')

test('extracts exactly the named changelog section', () => {
  assert.equal(
    extractChangelogSection(CHANGELOG, '0.2.5'),
    'Documentation-only release.\n\n### Changed\n\n- Documentation only: vendor wording.',
  )
  assert.equal(extractChangelogSection(CHANGELOG, '0.2.4'), 'Older release.')
})

test('matches the whole version, not a prefix', () => {
  assert.equal(extractChangelogSection(CHANGELOG, '0.2'), undefined)
  assert.equal(extractChangelogSection(CHANGELOG, '0.2.50'), undefined)
  assert.equal(extractChangelogSection(CHANGELOG, '9.9.9'), undefined)
})

test('extracts prerelease sections', () => {
  const changelog = '## [0.3.0-rc.1] - 2027-01-01\n\nPrerelease.\n'
  assert.equal(extractChangelogSection(changelog, '0.3.0-rc.1'), 'Prerelease.')
})

test('renders a What\'s Changed body with the compare link', () => {
  const notes = renderReleaseNotes({
    changelog: CHANGELOG,
    version: '0.2.5',
    previousTag: 'v0.2.4',
    repository: 'Stijnus/dsh-rev-eng',
  })
  assert.match(notes, /^## What's Changed\n\nDocumentation-only release\./)
  assert.match(notes, /### Changed\n\n- Documentation only: vendor wording\./)
  assert.match(notes, /\*\*Full Changelog\*\*: https:\/\/github\.com\/Stijnus\/dsh-rev-eng\/compare\/v0\.2\.4\.\.\.v0\.2\.5\n$/)
  assert.ok(notes.endsWith('\n'))
})

test('omits the compare link for a first release', () => {
  const notes = renderReleaseNotes({
    changelog: CHANGELOG,
    version: '0.2.5',
    repository: 'Stijnus/dsh-rev-eng',
  })
  assert.doesNotMatch(notes, /Full Changelog/)
  assert.match(notes, /### Changed/)
})

test('refuses a version the changelog does not describe', () => {
  assert.throws(
    () => renderReleaseNotes({ changelog: CHANGELOG, version: '9.9.9', repository: 'Stijnus/dsh-rev-eng' }),
    /CHANGELOG\.md has no section for 9\.9\.9/,
  )
})

test('the CLI renders the packaged changelog section', () => {
  const result = spawnSync(process.execPath, [
    join(ROOT, 'scripts', 'release-notes.mjs'),
    '--version', '0.2.5',
    '--previous-tag', 'v0.2.4',
    '--repository', 'Stijnus/dsh-rev-eng',
  ], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /^## What's Changed/)
  assert.match(result.stdout, /vendor/)
  assert.match(result.stdout, /compare\/v0\.2\.4\.\.\.v0\.2\.5/)
})

test('the CLI fails clearly for a version without a section', () => {
  const result = spawnSync(process.execPath, [
    join(ROOT, 'scripts', 'release-notes.mjs'),
    '--version', '9.9.9',
    '--repository', 'Stijnus/dsh-rev-eng',
  ], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /release-notes: CHANGELOG\.md has no section for 9\.9\.9/)
})
