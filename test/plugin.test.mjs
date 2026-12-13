/**
 * Tests for the dsh-rev-eng skill provider and the packaged skill tree.
 * Run: npm test
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { ALLOWED_FRONTMATTER_KEYS, parseFrontmatter } from '../src/frontmatter.js'
import { apply, createProvider, inject, name } from '../src/index.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SKILLS_DIR = join(ROOT, 'skills')
const SCAFFOLD_SKIP = process.platform !== 'darwin'
  ? 'new-app.sh builds macOS projects'
  : spawnSync('zsh', ['-c', 'command -v rsync'], { encoding: 'utf8' }).status === 0
    ? false
    : 'new-app.sh needs zsh and rsync'

/**
 * Build a minimal fake Cordis context and capture the registered provider.
 * @returns {{ ctx: object, warnings: string[], provider: () => object }}
 */
function fakeContext() {
  /** @type {string[]} */
  const warnings = []
  /** @type {(() => object) | undefined} */
  let factory
  const ctx = {
    logger: { warn: message => warnings.push(message) },
    skills: {
      registerProvider: candidate => {
        factory = candidate
        return () => {}
      },
    },
  }
  return {
    ctx,
    warnings,
    provider: () => {
      assert.ok(factory, 'apply() must register a provider')
      return factory()
    },
  }
}

test('plugin exports the contract dsh expects', () => {
  assert.equal(name, 'rev-eng-skills')
  assert.deepEqual(inject, ['skills'])
  assert.equal(typeof apply, 'function')
})

test('apply() registers exactly one provider', async () => {
  const { ctx, provider } = fakeContext()
  apply(ctx)
  assert.equal(provider().name, 'rev-eng-skills')
})

test('provider lists every packaged skill without warnings', async () => {
  const { ctx, warnings, provider } = fakeContext()
  apply(ctx)
  const listed = await provider().list({ cwd: ROOT })
  assert.deepEqual(warnings, [], 'no skill may be ignored by the provider')
  const directories = (await readdir(SKILLS_DIR, { withFileTypes: true }))
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
  assert.deepEqual(listed.map(candidate => candidate.name).sort(), directories)
  for (const candidate of listed) {
    assert.match(candidate.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    assert.ok(candidate.description.length > 0)
    assert.ok(candidate.description.length <= 500, `${candidate.name} description too long`)
    assert.equal(candidate.provider, 'rev-eng-skills')
    assert.equal(candidate.source, 'bundled')
    assert.equal(candidate.rank, 400)
    assert.equal(candidate.resourceBase.kind, 'directory')
    assert.equal(candidate.resourceBase.path, join(SKILLS_DIR, candidate.name))
    assert.ok(await stat(join(candidate.resourceBase.path, 'SKILL.md')))
  }
})

test('provider loads every skill body and repeats stable metadata', async () => {
  const { ctx, provider } = fakeContext()
  apply(ctx)
  const service = provider()
  const listed = await service.list({ cwd: ROOT })
  for (const candidate of listed) {
    const definition = await service.get(candidate, { cwd: ROOT })
    assert.equal(definition.name, candidate.name)
    assert.equal(definition.provider, 'rev-eng-skills')
    assert.ok(definition.content.trim().length > 0)
    assert.deepEqual(definition.invocation, candidate.invocation)
    assert.equal(definition.invocation.userInvocable, true)
  }
})

test('provider reports a vanished skill as absent', async () => {
  const { ctx, provider } = fakeContext()
  apply(ctx)
  // The registry contract reserves undefined for "no longer loadable"; throwing
  // must not be how a provider answers after a directory disappears.
  assert.equal(await provider().get({ name: 'not-a-skill' }, { cwd: ROOT }), undefined)
})

test('user-invoked routers stay out of the model catalog', async () => {
  const { ctx, provider } = fakeContext()
  apply(ctx)
  const listed = await provider().list({ cwd: ROOT })
  const bama = listed.find(candidate => candidate.name === 'bama')
  assert.ok(bama, 'bama router must ship')
  assert.equal(bama.invocation.modelInvocable, false)
  assert.equal(bama.invocation.userInvocable, true)
})

test('pack ships the router and the entry skill of both upstream packs', async () => {
  const { ctx, provider } = fakeContext()
  apply(ctx)
  const names = new Set((await provider().list({ cwd: ROOT })).map(candidate => candidate.name))
  for (const expected of ['rev-eng', 'reverse-engineer-anything', 'bama', 'app-brief', 'mac-design', 'test-mac-app']) {
    assert.ok(names.has(expected), `missing skill ${expected}`)
  }
})

test('skill frontmatter parses with the flat subset', async () => {
  const { readFile } = await import('node:fs/promises')
  for (const entry of await readdir(SKILLS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const parsed = parseFrontmatter(await readFile(join(SKILLS_DIR, entry.name, 'SKILL.md'), 'utf8'))
    assert.ok(parsed, `${entry.name} must have frontmatter`)
    for (const key of Object.keys(parsed.fields)) {
      assert.ok(ALLOWED_FRONTMATTER_KEYS.includes(key), `${entry.name}: unexpected key ${key}`)
    }
  }
})

test('parseFrontmatter rejects nested mappings and duplicates', () => {
  assert.throws(() => parseFrontmatter('---\nname: x\nmetadata:\n  version: "1"\n---\nbody\n'), /unparseable|metadata/)
  assert.throws(() => parseFrontmatter('---\nname: x\nname: y\n---\nbody\n'), /duplicate/)
  assert.throws(() => parseFrontmatter('---\nname: x\n'), /not closed/)
  assert.equal(parseFrontmatter('no frontmatter'), undefined)
})

test('skill tree passes the lint script', () => {
  const result = spawnSync(process.execPath, [join(ROOT, 'scripts', 'lint-skills.mjs')], {
    cwd: ROOT,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
})

test('the new-app template ships its .gitignore under a name npm keeps', async () => {
  const template = join(SKILLS_DIR, 'new-mac-app', 'template')
  // npm-packlist drops every file named .gitignore, nested ones included, so
  // the packaged template must not rely on that name.
  await assert.rejects(stat(join(template, '.gitignore')), 'the template may not ship a file named .gitignore')
  const shipped = await readFile(join(template, '.gitignore.template'), 'utf8')
  assert.match(shipped, /^\.build\/$/m)
  const script = await readFile(join(SKILLS_DIR, 'new-mac-app', 'scripts', 'new-app.sh'), 'utf8')
  assert.match(script, /template_gitignore/, 'new-app.sh must install the shipped ignore file')
})

test('new-app.sh writes the template .gitignore into a fresh scaffold', { skip: SCAFFOLD_SKIP }, async t => {
  const parent = await mkdtemp(join(tmpdir(), 'dsh-rev-eng-scaffold-'))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const script = join(SKILLS_DIR, 'new-mac-app', 'scripts', 'new-app.sh')
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'dsh-rev-eng test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'dsh-rev-eng test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  }
  const result = spawnSync('zsh', [script, 'SmokeTest', 'com.example.smoketest', parent], { encoding: 'utf8', env })
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`)
  const expected = await readFile(join(SKILLS_DIR, 'new-mac-app', 'template', '.gitignore.template'), 'utf8')
  assert.equal(await readFile(join(parent, 'SmokeTest', '.gitignore'), 'utf8'), expected)
  await assert.rejects(stat(join(parent, 'SmokeTest', '.gitignore.template')), 'the rename helper must not leak into the app')

  // A folder that already holds a brief and its own .gitignore keeps its lines
  // and gains only the template lines it lacks, even without a final newline.
  const kept = join(parent, 'KeptTest')
  await mkdir(join(kept, 'docs'), { recursive: true })
  await writeFile(join(kept, 'docs', 'BRIEF.md'), '# brief\n')
  await writeFile(join(kept, '.gitignore'), 'custom/\n.DS_Store')
  const merged = spawnSync('zsh', [script, 'KeptTest', 'com.example.kepttest', parent], { encoding: 'utf8', env })
  assert.equal(merged.status, 0, `${merged.stdout}\n${merged.stderr}`)
  const ignore = await readFile(join(kept, '.gitignore'), 'utf8')
  assert.match(ignore, /^custom\/$/m)
  assert.equal(ignore.match(/^\.DS_Store$/gm)?.length, 1, 'an existing line must not be duplicated')
  assert.match(ignore, /^\.build\/$/m)
})
