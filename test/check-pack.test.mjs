/**
 * Tests for the pack assertion.
 *
 * The path filters are pure, so the interesting cases are the directory
 * boundaries: `vendor/` must match but `src/vendor.js` and
 * `skills/research/` must not.
 *
 * Run: npm test
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { findForbidden, findMissing } from '../scripts/check-pack.mjs'

test('findForbidden flags every dev-only directory', () => {
  const paths = [
    'vendor/sentinel.txt',
    'vendor',
    'notes/bama-adaptations.md',
    'verification/verify.sh',
    'probe/tv-8001-api.json',
    'research/REPORT.md',
    'package.json',
    'src/index.js',
    'src/vendor.js',
    'docs/research/notes.md',
    'skills/research/SKILL.md',
  ]

  assert.deepEqual(findForbidden(paths), [
    'notes/bama-adaptations.md',
    'probe/tv-8001-api.json',
    'research/REPORT.md',
    'vendor',
    'vendor/sentinel.txt',
    'verification/verify.sh',
  ])
})

test('findForbidden accepts a clean pack list', () => {
  assert.deepEqual(findForbidden([
    'package.json',
    'README.md',
    'src/index.js',
    'skills/rev-eng/SKILL.md',
    'docs/adaptation.md',
  ]), [])
})

test('findMissing reports absent required entries in order', () => {
  assert.deepEqual(findMissing(['package.json', 'README.md', 'cordis.patch.yml', 'src/index.js']), [])
  assert.deepEqual(findMissing(['package.json']), ['README.md', 'cordis.patch.yml', 'src/index.js'])
})
