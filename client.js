/**
 * Browser half of dsh-rev-eng.
 *
 * The bundle ships the REA and BAMA skill packs and has no user-configurable
 * plugin settings. This module adds the two My Plugins surfaces:
 * - `plugins.bundle.config`: a concise, read-only overview of what the bundle
 *   provides, so the Settings tab explains the plugin instead of inventing
 *   switches that nothing would save.
 * - `plugins.bundle.settings`: the right-hand Version information rail card
 *   ("Latest release") with Check again. DSH declares no slot inside that rail,
 *   so the card is mounted as the rail's last child through a react-dom portal.
 *
 * The card only renders in the rail; the main column never duplicates it.
 */

window.__ModuleLoader__.load({
  id: 'dsh-rev-eng',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ReactDOM = require('react-dom')

    const NS = 'rev-eng'
    const PACKAGE_NAME = 'dsh-rev-eng'
    const VERSION_ENDPOINT = '/rev-eng/version'
    const REPOSITORY_URL = 'https://github.com/Stijnus/dsh-rev-eng'
    const README_URL = `${REPOSITORY_URL}#readme`

    const DICTIONARIES = {
      en: {
        summary: 'REA and BAMA skill packs for reverse engineering and native Mac apps; no plugin settings.',
        aboutTitle: 'What this plugin provides',
        aboutBody: 'dsh-rev-eng serves the packaged REA and BAMA skills to every session as bundled skills. It has no plugin-level settings: the bundle row takes no options.',
        skillsTitle: 'Skills in this bundle',
        skillsBody: '23 skills ship in the package: REA’s reverse-engineering workflow, BAMA’s 21-skill Mac-app pipeline, and the rev-eng router. Type /rev-eng to route between the packs or /bama to start the Mac-app pipeline.',
        reaTitle: 'Optional REA MCP server',
        reaBody: 'The 274 REA analysis tools are a separate opt-in row. Add them with REA’s rea setup --client dsh or the packaged patches/rea-mcp.yml overlay in your profile’s cordis.patch.yml. This page does not edit that profile patch.',
        readmeLink: 'Open the plugin README',
        versionTitle: 'Version information',
        versionRailTitle: 'Latest release',
        versionCheck: 'Check again',
        versionChecking: 'Checking…',
        versionUpToDate: 'Up to date',
        versionAvailable: 'Update available: {version}',
        versionAhead: 'Ahead of npm',
        versionAheadDetail: 'This local copy ({current}) is newer than the latest release ({latest}).',
        versionUnpublished: 'Not published on npm',
        versionUnpublishedDetail: 'There is no release to compare with this build.',
        versionUnreachable: 'Couldn’t check for updates',
        versionUnreachableDetail: 'The npm registry could not be reached. Try again later.',
        versionUnknown: 'Couldn’t compare versions',
        versionUnknownDetail: 'Installed {current}, latest {latest}.',
        versionLastChecked: 'Last checked at {time}',
        versionCurrent: 'Current version',
        versionLatest: 'Latest version',
        versionRelease: 'View release',
        versionLinkedNote: 'This copy is linked from a local folder. Update its git checkout or reinstall the package to pick up a new release.',
      },
      zh: {
        summary: 'REA 与 BAMA 技能包：逆向工程与原生 Mac 应用；没有可配置的插件设置。',
        aboutTitle: '本插件提供的内容',
        aboutBody: 'dsh-rev-eng 将随包附带的 REA 与 BAMA 技能作为内置技能提供给每个会话。它没有插件级设置：bundle 行不接受任何选项。',
        skillsTitle: '包内技能',
        skillsBody: '包内共 23 个技能：REA 的逆向工程工作流、BAMA 的 21 技能 Mac 应用流水线，以及 rev-eng 路由。输入 /rev-eng 在两条路线间切换，或输入 /bama 开始 Mac 应用流水线。',
        reaTitle: '可选的 REA MCP 服务',
        reaBody: '274 个 REA 分析工具是单独的可选接入行。请在配置档的 cordis.patch.yml 中使用 REA 的 rea setup --client dsh 或随包提供的 patches/rea-mcp.yml 叠加层启用；本页不会修改该配置。',
        readmeLink: '打开插件 README',
        versionTitle: '版本信息',
        versionRailTitle: '最新发布',
        versionCheck: '重新检查',
        versionChecking: '正在检查…',
        versionUpToDate: '已是最新版本',
        versionAvailable: '有新版本：{version}',
        versionAhead: '领先于 npm 版本',
        versionAheadDetail: '本地副本（{current}）比最新发布版本（{latest}）更新。',
        versionUnpublished: '尚未发布到 npm',
        versionUnpublishedDetail: '没有可与此构建比较的发布版本。',
        versionUnreachable: '无法检查更新',
        versionUnreachableDetail: '无法连接 npm registry，请稍后重试。',
        versionUnknown: '无法比较版本',
        versionUnknownDetail: '已安装 {current}，最新 {latest}。',
        versionLastChecked: '上次检查于 {time}',
        versionCurrent: '当前版本',
        versionLatest: '最新版本',
        versionRelease: '查看发布',
        versionLinkedNote: '此副本从本地文件夹链接。请更新其 git 检出或重新安装此包以获取新版本。',
      },
    }

    const OVERVIEW_CSS = [
      '.rev-overview{display:grid;gap:12px;max-width:720px;padding:16px 0}',
      '.rev-overview__section{display:grid;gap:4px}',
      '.rev-overview__title{margin:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.rev-overview__body{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.rev-overview__link{justify-self:start;font-size:12px;line-height:18px;color:var(--dsw-alias-brand-primary);text-decoration:none}',
      '@media (hover:hover){.rev-overview__link:hover{text-decoration:underline}}',
    ].join('')

    const VERSION_CSS = [
      '.rev-version{display:flex;flex-direction:column;gap:12px;min-width:0;max-width:720px;margin-top:24px;padding-top:20px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.rev-version__head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.rev-version__title{margin:0;font-size:13px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.rev-version__check{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;padding:4px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.rev-version__check:disabled{opacity:.5;cursor:default}',
      '.rev-version__check:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.rev-version__panel{display:flex;align-items:center;gap:12px;padding:12px 14px;border:.5px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}',
      '.rev-version__glyph{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:28px;height:28px;border-radius:50%;background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);color:var(--dsw-alias-state-success-primary)}',
      '.rev-version__glyph[data-tone="info"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent);color:var(--dsw-alias-brand-primary)}',
      '.rev-version__glyph[data-tone="warn"]{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 16%,transparent);color:var(--dsw-alias-state-warn-primary)}',
      '.rev-version__glyph[data-tone="error"]{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);color:var(--dsw-alias-state-error-primary)}',
      '.rev-version__text{display:grid;gap:2px;min-width:0}',
      '.rev-version__status{font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.rev-version__sub{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.rev-version__facts{display:flex;flex-wrap:wrap;gap:12px 40px;margin:0}',
      '.rev-version__fact{display:grid;gap:2px}',
      '.rev-version__fact dt{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
      '.rev-version__fact dd{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
      '.rev-version__footer{display:grid;gap:6px}',
      '.rev-version__link{justify-self:start;font-size:12px;line-height:18px;color:var(--dsw-alias-brand-primary);text-decoration:none}',
      '.rev-version__note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.rev-version__spinner{box-sizing:border-box;width:14px;height:14px;border:2px solid var(--dsw-alias-state-idle-primary,var(--dsw-alias-border-l2));border-top-color:var(--dsw-alias-label-primary);border-radius:50%;animation:rev-version-spin .8s linear infinite}',
      '@keyframes rev-version-spin{to{transform:rotate(360deg)}}',
      '@media (hover:hover){.rev-version__check:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}.rev-version__link:hover{text-decoration:underline}}',
      '@media (prefers-reduced-motion:reduce){.rev-version__spinner{animation:none}}',
      '.rev-version--rail{max-width:none;margin-top:0;padding-top:0;border-top:0;gap:10px}',
    ].join('')

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    /** Local wall-clock time of a check, as 24-hour HH:MM. */
    function formatCheckedAt(milliseconds) {
      const date = new Date(milliseconds)
      return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
    }

    /** Fill `{name}` placeholders in one localized message. */
    function localized(t, key, values) {
      let message = t(key)
      for (const name of Object.keys(values ?? {})) message = message.replace(`{${name}}`, String(values[name]))
      return message
    }

    /** Inline refresh glyph; built when rendered so the module factory never calls h at load time. */
    function RefreshGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 13, height: 13, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: 'M13 8a5 5 0 1 1-1.5-3.6' }),
        h('path', { d: 'M13.4 2.8v3h-3' }),
      )
    }

    const VERSION_GLYPH_PATHS = {
      ok: [['path', { key: 'check', d: 'M3.2 8.4l3 3 6.6-6.8' }]],
      info: [
        ['path', { key: 'shaft', d: 'M8 2.6v8.2' }],
        ['path', { key: 'head', d: 'M4.8 7.6L8 10.8l3.2-3.2' }],
        ['path', { key: 'base', d: 'M3 13.4h10' }],
      ],
      warn: [
        ['path', { key: 'triangle', d: 'M8 2.4l6 10.4H2z' }],
        ['path', { key: 'mark', d: 'M8 6.2v3.4' }],
        ['circle', { key: 'dot', cx: 8, cy: 11.6, r: 0.6, fill: 'currentColor', stroke: 'none' }],
      ],
      error: [
        ['circle', { key: 'circle', cx: 8, cy: 8, r: 5.6 }],
        ['path', { key: 'x1', d: 'M5.8 5.8l4.4 4.4' }],
        ['path', { key: 'x2', d: 'M10.2 5.8l-4.4 4.4' }],
      ],
    }

    function VersionGlyph({ tone }) {
      const paths = VERSION_GLYPH_PATHS[tone] ?? VERSION_GLYPH_PATHS.warn
      return h('span', { className: 'rev-version__glyph', 'data-tone': tone, 'aria-hidden': 'true' },
        h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
          ...paths.map(([type, props]) => h(type, props))),
      )
    }

    /**
     * Latest-release status from the plugin's host route. The Host asks npm for
     * the latest release; this card compares it with the running package and
     * lets the user ask again. A linked local copy is never replaced here.
     */
    function VersionInformation({ t, variant }) {
      const rail = variant === 'rail'
      const [result, setResult] = React.useState(null)
      const [failed, setFailed] = React.useState(false)
      const [busy, setBusy] = React.useState(true)
      const sequence = React.useRef(0)

      async function load(refresh) {
        const current = ++sequence.current
        setBusy(true)
        setFailed(false)
        try {
          const response = await fetch(VERSION_ENDPOINT + (refresh ? '?refresh=1' : ''), { headers: { accept: 'application/json' } })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const value = await response.json()
          if (current !== sequence.current) return
          setResult(value)
        } catch {
          if (current !== sequence.current) return
          setFailed(true)
        } finally {
          if (current === sequence.current) setBusy(false)
        }
      }

      React.useEffect(() => {
        void load(false)
        return () => { sequence.current += 1 }
      }, [])

      let tone = 'ok'
      let title = t('versionChecking')
      let sub = null
      const checkedAt = result !== null && typeof result === 'object' && Number.isFinite(result.checkedAt)
        ? formatCheckedAt(result.checkedAt)
        : null
      if (failed) {
        tone = 'error'
        title = t('versionUnreachable')
        sub = t('versionUnreachableDetail')
      } else if (result !== null && typeof result === 'object') {
        if (result.status === 'update-available') {
          tone = 'info'
          title = localized(t, 'versionAvailable', { version: result.latest })
          sub = checkedAt === null ? null : localized(t, 'versionLastChecked', { time: checkedAt })
        } else if (result.status === 'ahead') {
          tone = 'info'
          title = t('versionAhead')
          sub = localized(t, 'versionAheadDetail', { current: result.current, latest: result.latest })
        } else if (result.status === 'unpublished') {
          tone = 'warn'
          title = t('versionUnpublished')
          sub = t('versionUnpublishedDetail')
        } else if (result.status === 'unknown') {
          tone = 'warn'
          title = t('versionUnknown')
          sub = localized(t, 'versionUnknownDetail', { current: result.current, latest: result.latest })
        } else if (result.status === 'unreachable') {
          tone = 'error'
          title = t('versionUnreachable')
          sub = t('versionUnreachableDetail')
        } else {
          title = t('versionUpToDate')
          sub = checkedAt === null ? null : localized(t, 'versionLastChecked', { time: checkedAt })
        }
      }

      const facts = result !== null && typeof result === 'object'
        && (rail ? typeof result.latest === 'string' : typeof result.current === 'string')
        ? h('dl', { className: 'rev-version__facts' },
          rail ? null : h('div', { className: 'rev-version__fact' }, h('dt', null, t('versionCurrent')), h('dd', null, result.current)),
          typeof result.latest === 'string'
            ? h('div', { className: 'rev-version__fact' }, h('dt', null, t('versionLatest')), h('dd', null, result.latest))
            : null,
          )
        : null
      const footer = result !== null && typeof result === 'object' && result.status === 'update-available'
        ? h('div', { className: 'rev-version__footer' },
          typeof result.releaseUrl === 'string'
            ? h('a', { className: 'rev-version__link', href: result.releaseUrl, target: '_blank', rel: 'noopener noreferrer' }, t('versionRelease'))
            : null,
          h('p', { className: 'rev-version__note' }, t('versionLinkedNote')),
          )
        : null

      return h('div', {
        className: rail ? 'rev-version rev-version--rail' : 'rev-version',
        'data-plugin-version-check': busy && result === null ? 'checking' : failed ? 'error' : (result?.status ?? 'unknown'),
      },
        h('style', null, VERSION_CSS),
        h('div', { className: 'rev-version__head' },
          h('h4', { className: 'rev-version__title' }, t(rail ? 'versionRailTitle' : 'versionTitle')),
          h('button', { type: 'button', className: 'rev-version__check', disabled: busy, onClick: () => { void load(true) } },
            h(RefreshGlyph),
            h('span', null, busy ? t('versionChecking') : t('versionCheck')),
          ),
        ),
        h('div', { className: 'rev-version__panel', role: 'status', 'aria-live': 'polite' },
          busy && result === null
            ? h('span', { className: 'rev-version__spinner', 'aria-hidden': 'true' })
            : h(VersionGlyph, { tone }),
          h('div', { className: 'rev-version__text' },
            h('span', { className: 'rev-version__status' }, title),
            sub === null ? null : h('span', { className: 'rev-version__sub' }, sub),
          ),
        ),
        facts,
        footer,
      )
    }

    const VERSION_RAIL_SELECTOR = `[data-plugin-detail="${PACKAGE_NAME}"] [data-package-info]`

    /**
     * The plugin page owns the right-hand version rail but declares no slot inside
     * it. Mount the status card as the rail's last child, after the native version
     * facts, so it stays beside the settings instead of scrolling below the form.
     */
    function VersionRail({ t }) {
      const [mount, setMount] = React.useState(null)
      React.useEffect(() => {
        if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return undefined
        const aside = document.querySelector(VERSION_RAIL_SELECTOR)
        if (aside === null || typeof aside.append !== 'function') return undefined
        const container = document.createElement('div')
        container.className = 'rev-version-rail'
        container.setAttribute('data-plugin-version-rail', '')
        aside.append(container)
        setMount(container)
        return () => { container.remove() }
      }, [])
      if (mount === null) return null
      return ReactDOM.createPortal(h(VersionInformation, { t, variant: 'rail' }), mount)
    }

    /**
     * Read-only Settings overview. The bundle has no user-configurable plugin
     * settings (the optional REA MCP row lives in the profile patch), so this
     * explains what ships instead of showing a form that could not save.
     */
    function RevEngOverview({ t }) {
      return h('div', { className: 'rev-overview', 'data-rev-eng-overview': '' },
        h('style', null, OVERVIEW_CSS),
        h('div', { className: 'rev-overview__section' },
          h('h4', { className: 'rev-overview__title' }, t('aboutTitle')),
          h('p', { className: 'rev-overview__body' }, t('aboutBody')),
        ),
        h('div', { className: 'rev-overview__section' },
          h('h4', { className: 'rev-overview__title' }, t('skillsTitle')),
          h('p', { className: 'rev-overview__body' }, t('skillsBody')),
        ),
        h('div', { className: 'rev-overview__section' },
          h('h4', { className: 'rev-overview__title' }, t('reaTitle')),
          h('p', { className: 'rev-overview__body' }, t('reaBody')),
        ),
        h('a', { className: 'rev-overview__link', href: README_URL, target: '_blank', rel: 'noopener noreferrer' }, t('readmeLink')),
      )
    }

    return {
      inject: ['slots', 'locale'],
      __testing: { formatCheckedAt, localized },
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, DICTIONARIES))
        // Settings tab of My Plugins -> Reverse engineer & Mac apps. The bundle has
        // no configurable plugin settings; the page explains the plugin instead.
        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register(
          { name: 'plugins.bundle.config', key: PACKAGE_NAME },
          (props) => props?.view === 'summary' ? h('span', null, t('summary')) : h(RevEngOverview, { t }),
        ))
        // Latest release card beside the native version facts for this bundle.
        ctx.slots.inject('plugins.bundle.settings', () => ctx.slots.register(
          { name: 'plugins.bundle.settings', id: 'rev-eng-version', order: 60, label: () => t('versionTitle') },
          (props) => props?.subject?.pkg?.name === PACKAGE_NAME ? h(VersionRail, { t }) : null,
        ))
      },
    }
  },
})
