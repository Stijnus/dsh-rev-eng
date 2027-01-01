import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const PACKAGE_NAME = 'dsh-rev-eng'
const VERSION_PATH = '/rev-eng/version'
const SUBJECT = { kind: 'bundle', pkg: { name: PACKAGE_NAME } }
const RAIL_SELECTOR = '[data-plugin-detail="' + PACKAGE_NAME + '"] [data-package-info]'

const CHECKED_AT = Date.UTC(2027, 0, 1, 14, 2)
const UP_TO_DATE = {
  name: PACKAGE_NAME,
  current: '0.2.6',
  latest: '0.2.6',
  status: 'up-to-date',
  registry: 'https://registry.npmjs.org',
  npmUrl: 'https://www.npmjs.com/package/dsh-rev-eng',
  releaseUrl: 'https://github.com/Stijnus/dsh-rev-eng/releases/latest',
  checkedAt: CHECKED_AT,
}
const UPDATE = {
  ...UP_TO_DATE,
  latest: '0.2.7',
  status: 'update-available',
  releaseUrl: 'https://github.com/Stijnus/dsh-rev-eng/releases/tag/v0.2.7',
}

/** Load client.js with a tiny hook runtime, a fake rail, and slot capture. */
async function mount({ version = UP_TO_DATE, versionFail = false } = {}) {
  let definition
  let module
  const registrations = new Map()
  const localeRegistrations = []
  const requests = []
  const portals = []
  const created = []
  const effects = []
  const cleanups = []
  const state = []
  const refs = []
  const effectStates = []
  let index = 0
  let refIndex = 0
  let effectIndex = 0

  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (initial) => {
      const at = index++
      if (!(at in state)) state[at] = typeof initial === 'function' ? initial() : initial
      return [state[at], (value) => {
        state[at] = typeof value === 'function' ? value(state[at]) : value
      }]
    },
    useEffect: (fn, deps) => {
      const at = effectIndex++
      const previous = effectStates[at]
      const same = previous !== undefined && deps !== undefined && previous.deps !== undefined
        && previous.deps.length === deps.length
        && deps.every((dep, position) => Object.is(dep, previous.deps[position]))
      if (same) return
      effectStates[at] = { deps }
      effects.push(fn)
    },
    useRef: () => {
      const at = refIndex++
      if (!(at in refs)) refs[at] = { current: null }
      return refs[at]
    },
  }

  const aside = {
    children: [],
    append(node) { node.parent = this; this.children.push(node) },
  }
  const document = {
    querySelector: (selector) => selector === RAIL_SELECTOR ? aside : null,
    createElement: (tag) => {
      const node = {
        tagName: tag.toUpperCase(),
        className: '',
        attrs: {},
        setAttribute(name, value) { this.attrs[name] = value },
        append(child) { (this.children ??= []).push(child) },
        remove() {
          const at = this.parent?.children.indexOf(this) ?? -1
          if (at >= 0) this.parent.children.splice(at, 1)
        },
      }
      created.push(node)
      return node
    },
  }
  const reactDom = {
    createPortal: (children, container) => {
      const portal = { type: 'portal', props: {}, children, container }
      portals.push(portal)
      return portal
    },
  }

  const fetch = async (path) => {
    requests.push(path)
    if (path.startsWith(VERSION_PATH)) {
      if (versionFail) throw new Error('offline')
      return Response.json(version)
    }
    throw new Error('Unexpected request to ' + path)
  }

  const window = {
    __ModuleLoader__: { load: (value) => { definition = value } },
  }
  vm.runInNewContext(source, {
    window,
    document,
    fetch,
    Response,
    setTimeout: () => 0,
    clearTimeout() {},
  })
  module = definition.factory((id) => {
    if (id === 'react') return react
    if (id === 'react-dom') return reactDom
    throw new Error('unexpected require: ' + id)
  })
  module.apply({
    locale: {
      bind: () => (key) => key,
      register: (namespace, dictionaries) => {
        localeRegistrations.push({ namespace, dictionaries })
        return () => {}
      },
    },
    effect: (fn) => fn(),
    slots: {
      inject: (_name, fn) => fn(),
      register: (spec, component) => {
        registrations.set(spec.name, { spec, component })
        return () => {}
      },
    },
  })

  function expand(node) {
    if (node === null || node === undefined || typeof node !== 'object') return node
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node.type === 'function') return expand(node.type(node.props))
    return {
      ...node,
      children: node.children === undefined
        ? node.children
        : Array.isArray(node.children) ? node.children.map(expand) : expand(node.children),
    }
  }
  function render(name, props) {
    index = 0
    refIndex = 0
    effectIndex = 0
    effects.length = 0
    const { component } = registrations.get(name)
    const element = component(props)
    if (element === null || element === undefined) return null
    return expand(element)
  }
  function runEffects() {
    for (const fn of [...effects]) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
    }
    effects.length = 0
  }
  return { definition, module, registrations, localeRegistrations, requests, portals, created, aside, render, runEffects, cleanups }
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve))
}

function textOf(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object') {
    if (node.type === 'style') return ''
    return textOf(node.children)
  }
  return ''
}

function findNode(node, predicate) {
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findNode(child, predicate)
      if (hit !== null) return hit
    }
    return null
  }
  if (predicate(node)) return node
  return findNode(node.children, predicate)
}

/** Render the bundle-settings slot, attach the rail card, and settle its first check. */
async function mountRail(view) {
  assert.equal(view.render('plugins.bundle.settings', { subject: SUBJECT }), null)
  view.runEffects()
  assert.equal(view.aside.children.length, 1, 'one rail container is appended')
  const container = view.aside.children[0]
  assert.equal(container.className, 'rev-version-rail')
  assert.equal(container.attrs['data-plugin-version-rail'], '')
  const loading = view.render('plugins.bundle.settings', { subject: SUBJECT })
  assert.match(textOf(loading), /versionRailTitle/)
  assert.match(textOf(loading), /versionChecking/)
  view.runEffects()
  await flush()
  const tree = view.render('plugins.bundle.settings', { subject: SUBJECT })
  return { container, tree }
}

test('client half registers the bundle settings slots and both locale dictionaries', async () => {
  const view = await mount()
  assert.equal(view.definition.id, 'dsh-rev-eng')
  assert.equal(typeof view.definition.factory, 'function')
  assert.deepEqual([...view.module.inject], ['slots', 'locale'])
  assert.deepEqual([...view.registrations.keys()].sort(), ['plugins.bundle.config', 'plugins.bundle.settings'])
  assert.equal(view.registrations.get('plugins.bundle.config').spec.key, PACKAGE_NAME)
  assert.equal(view.registrations.get('plugins.bundle.settings').spec.id, 'rev-eng-version')
  assert.equal(view.registrations.get('plugins.bundle.settings').spec.order, 60)
  assert.equal(view.registrations.get('plugins.bundle.settings').spec.label(), 'versionTitle')
  assert.equal(view.localeRegistrations.length, 1)
  assert.equal(view.localeRegistrations[0].namespace, 'rev-eng')
  const keys = [
    'summary', 'aboutTitle', 'aboutBody', 'skillsTitle', 'skillsBody', 'reaTitle', 'reaBody', 'readmeLink',
    'versionTitle', 'versionRailTitle', 'versionCheck', 'versionChecking', 'versionUpToDate',
    'versionAvailable', 'versionAhead', 'versionAheadDetail', 'versionUnpublished', 'versionUnpublishedDetail',
    'versionUnreachable', 'versionUnreachableDetail', 'versionUnknown', 'versionUnknownDetail',
    'versionLastChecked', 'versionCurrent', 'versionLatest', 'versionRelease', 'versionLinkedNote',
  ]
  for (const profile of ['en', 'zh']) {
    for (const key of keys) {
      assert.equal(typeof view.localeRegistrations[0].dictionaries[profile][key], 'string', profile + ' missing ' + key)
    }
  }
})

test('the bundle config slot renders the read-only overview and a summary', async () => {
  const view = await mount()
  const summary = view.render('plugins.bundle.config', { view: 'summary' })
  assert.equal(textOf(summary), 'summary')
  const tree = view.render('plugins.bundle.config', { view: 'page' })
  const text = textOf(tree)
  assert.match(text, /aboutTitle/)
  assert.match(text, /aboutBody/)
  assert.match(text, /skillsTitle/)
  assert.match(text, /skillsBody/)
  assert.match(text, /reaTitle/)
  assert.match(text, /reaBody/)
  assert.match(text, /readmeLink/)
  const link = findNode(tree, (node) => node.type === 'a' && node.props?.className === 'rev-overview__link')
  assert.ok(link, 'the overview links to the README')
  assert.equal(link.props.href, 'https://github.com/Stijnus/dsh-rev-eng#readme')
  assert.equal(findNode(tree, (node) => node.props?.className === 'rev-version'), null, 'no version card in the main column')
  assert.equal(findNode(tree, (node) => node.props?.['data-plugin-version-check'] !== undefined), null)
  assert.doesNotMatch(text, /versionRailTitle|versionUpToDate|versionCheck/)
  assert.equal(view.portals.length, 0, 'the main column never opens a rail portal')
})

test('version information mounts in the right rail below the native version facts', async () => {
  const view = await mount()
  const { container, tree } = await mountRail(view)
  assert.ok(view.portals.length >= 1, 'the rail card is rendered through a portal')
  assert.ok(view.portals.every((portal) => portal.container === container))
  assert.equal(view.portals.at(-1).container, container)
  assert.equal(view.aside.children.length, 1)
  const text = textOf(tree)
  assert.match(text, /versionRailTitle/)
  assert.doesNotMatch(text, /versionTitle/)
  assert.match(text, /versionUpToDate/)
  assert.match(text, /versionLatest/)
  assert.doesNotMatch(text, /versionCurrent/)
  assert.match(text, /versionLastChecked/)
  assert.equal(view.requests.filter((path) => path.startsWith(VERSION_PATH)).length, 1)
  assert.equal(view.requests.at(-1), VERSION_PATH)
  const root = findNode(tree, (node) => node.props?.className === 'rev-version rev-version--rail')
  assert.ok(root, 'the rail variant is rendered')
  assert.equal(root.props['data-plugin-version-check'], 'up-to-date')
  const button = findNode(tree, (node) => node.type === 'button' && node.props?.className === 'rev-version__check')
  assert.ok(button, 'Check again button is rendered')
  button.props.onClick()
  await flush()
  await flush()
  view.render('plugins.bundle.settings', { subject: SUBJECT })
  const checks = view.requests.filter((path) => path.startsWith(VERSION_PATH))
  assert.equal(checks.length, 2)
  assert.equal(checks[1], VERSION_PATH + '?refresh=1')
})

test('the rail card offers the release link when a newer version exists', async () => {
  const view = await mount({ version: UPDATE })
  const { tree } = await mountRail(view)
  const text = textOf(tree)
  assert.match(text, /versionAvailable/)
  assert.match(text, /0\.2\.7/)
  assert.match(text, /versionLinkedNote/)
  const link = findNode(tree, (node) => node.type === 'a' && node.props?.className === 'rev-version__link')
  assert.ok(link, 'release link is rendered')
  assert.equal(link.props.href, UPDATE.releaseUrl)
  assert.match(textOf(link), /versionRelease/)
})

test('the rail card reports ahead, unpublished and unknown statuses', async () => {
  const ahead = await mount({ version: { ...UP_TO_DATE, latest: '0.2.5', status: 'ahead' } })
  const aheadText = textOf((await mountRail(ahead)).tree)
  assert.match(aheadText, /versionAhead/)
  assert.match(aheadText, /versionAheadDetail/)
  const unpublished = await mount({ version: { ...UP_TO_DATE, latest: null, status: 'unpublished' } })
  const unpublishedText = textOf((await mountRail(unpublished)).tree)
  assert.match(unpublishedText, /versionUnpublished/)
  assert.match(unpublishedText, /versionUnpublishedDetail/)
  const unknown = await mount({ version: { ...UP_TO_DATE, latest: 'nightly', status: 'unknown' } })
  const unknownText = textOf((await mountRail(unknown)).tree)
  assert.match(unknownText, /versionUnknown/)
  assert.match(unknownText, /versionUnknownDetail/)
})

test('the rail card reports an unreachable registry with a retryable button', async () => {
  const view = await mount({ versionFail: true })
  const { tree } = await mountRail(view)
  assert.match(textOf(tree), /versionUnreachable/)
  assert.match(textOf(tree), /versionUnreachableDetail/)
  const button = findNode(tree, (node) => node.type === 'button' && node.props?.className === 'rev-version__check')
  assert.equal(button.props.disabled, false)
  const root = findNode(tree, (node) => node.props?.className === 'rev-version rev-version--rail')
  assert.equal(root.props['data-plugin-version-check'], 'error')
})

test('the rail card renders only for its own bundle and does not touch the rail otherwise', async () => {
  const view = await mount()
  const other = view.render('plugins.bundle.settings', { subject: { kind: 'bundle', pkg: { name: 'other-plugin' } } })
  assert.equal(other, null)
  assert.equal(view.aside.children.length, 0)
  assert.equal(view.created.length, 0)
  assert.equal(view.portals.length, 0)
})

test('unmounting the rail card removes its portal container', async () => {
  const view = await mount()
  const { container } = await mountRail(view)
  assert.equal(view.aside.children.length, 1)
  assert.equal(container.className, 'rev-version-rail')
  for (const cleanup of [...view.cleanups]) cleanup()
  assert.equal(view.aside.children.length, 0)
})

test('formatCheckedAt and localized handle the card placeholders', async () => {
  const view = await mount()
  const date = new Date(CHECKED_AT)
  const expected = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
  assert.equal(view.module.__testing.formatCheckedAt(CHECKED_AT), expected)
  assert.equal(view.module.__testing.localized((key) => key + ':{version}', 'versionAvailable', { version: '1.2.3' }), 'versionAvailable:1.2.3')
})
