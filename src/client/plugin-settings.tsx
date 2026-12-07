import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { version as pluginVersion } from '../../package.json'
import type { CliInspection, EnvironmentSnapshot } from '../environment-probe.ts'
import { fetchEnvironment } from './api.ts'
import { ModuleSettings, type ModuleConfigForm } from './module-settings.tsx'
import { RuntimeIcon } from './runtime-icon.tsx'

const MODEL_GUIDANCE = '请先在 DSH「设置 → 模型」添加至少一个原生模型'
const BLOCKED = '需要完成基础配置后才能使用'
const REFRESH_ERROR = '暂时无法读取运行环境状态，不影响模块开关保存。'
const FIRST_LOAD_ERROR = '无法读取本机运行环境，接口可能暂时不可达。'
const PLATFORM_NAMES: Record<string, string> = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }
/** 骨架与真实内容同构：宿主能力 2 行、外部 CLI 3 行、日程与任务集成 2 行。 */
const HOST_SKELETON_ROWS = 2
const CLI_SKELETON_ROWS = 3
const INTEGRATION_SKELETON_ROWS = 2

type SettingsTabId = 'general' | 'environment' | 'about'

const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: 'general', label: '通用' },
  { id: 'environment', label: '运行环境' },
  { id: 'about', label: '关于' },
]

function WarnIcon() {
  return <svg className="dsh-cxp-ps-warn" viewBox="0 0 16 16" role="img" aria-label="注意"
    fill="none" stroke="currentColor" strokeWidth="1.2">
    <path d="M8 2.4 14.2 13H1.8L8 2.4Z" strokeLinejoin="round" />
    <path d="M8 6.4v3.2M8 11.2v.4" strokeLinecap="round" />
  </svg>
}

type BadgeTone = 'ready' | 'pending' | 'muted' | 'warn'

/** 状态徽标：实心点 = 就绪，空心环 = 待补齐/待验证，纯文字 = 无需关注，警示图标 = 失败。 */
function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className="dsh-cxp-ps-badge" data-tone={tone}>
    {(tone === 'ready' || tone === 'pending') && <i aria-hidden="true" />}
    {tone === 'warn' && <WarnIcon />}
    {children}
  </span>
}

function modelBlockReason(host: EnvironmentSnapshot['host']): string {
  if (host.modelStatus === 'missing') return '宿主未提供模型服务。'
  if (host.modelStatus === 'error') return '读取宿主模型目录失败，请重新检测。'
  return `尚未检测到可用模型，${MODEL_GUIDANCE}。`
}

function modelRowState(host: EnvironmentSnapshot['host']): {
  tone: BadgeTone; label: string; copy: ReactNode
} {
  if (host.modelStatus === 'missing') {
    return { tone: 'warn', label: '未挂载', copy: '宿主未提供模型服务。' }
  }
  if (!host.modelsAvailable && host.modelStatus === 'error') {
    return { tone: 'warn', label: '读取失败', copy: '读取宿主模型目录失败，请重新检测。' }
  }
  if (!host.modelsAvailable) {
    return { tone: 'warn', label: '未配置', copy: MODEL_GUIDANCE }
  }
  const providerList = host.providers.filter(provider => provider.modelCount > 0).map(provider => provider.name).join('、')
  return {
    tone: host.modelStatus === 'error' ? 'pending' : 'ready',
    label: host.modelStatus === 'error' ? '部分可用' : '可用',
    copy: <>
      <span title={providerList}>{host.providerCount} 个提供方，共 {host.modelCount} 个模型</span>
      {host.modelStatus === 'error' && <span> · 部分目录读取失败，请重新检测</span>}
    </>,
  }
}

function subagentRowState(host: EnvironmentSnapshot['host']): {
  tone: BadgeTone; label: string; copy: string
} {
  if (host.subagentStatus === 'error') {
    return { tone: 'warn', label: '读取失败', copy: '读取子代理服务状态失败，请重新检测。' }
  }
  if (!host.subagentsAvailable) {
    return { tone: 'muted', label: '未挂载', copy: '宿主未挂载子代理服务（不影响独立会话派发）。' }
  }
  const providers = host.subagentProviders.join('、')
  return {
    tone: host.spawnProvider ? 'ready' : 'pending',
    label: host.spawnProvider ? '可用' : '未启用原生',
    copy: providers ? `已注册：${providers}` : '当前尚未注册子代理执行器。',
  }
}

function cliReady(cli: CliInspection): boolean {
  return cli.localStatus === 'found' && cli.bridgeStatus === 'registered' && cli.bridgeModelCount > 0
}

/** 一眼可读的状态；具体原因写在辅行，避免一列长句。 */
function cliState(cli: CliInspection): { tone: BadgeTone; label: string; note: string } {
  const detected = !!cli.executablePath
  const bridge = cli.bridgeStatus === 'registered'
  if (cliReady(cli)) return { tone: 'ready', label: '已就绪', note: `DSH 已注册 ${cli.bridgeModelCount} 个模型` }
  if (cli.localStatus === 'timeout') {
    return { tone: 'warn', label: '版本检测超时', note: detected ? '已找到命令，请稍后重新检测。' : '请稍后重新检测。' }
  }
  if (cli.localStatus === 'error') {
    return { tone: 'warn', label: '无法执行', note: cli.localError ?? '命令执行失败，请检查权限或包装脚本。' }
  }
  if (detected && !bridge) {
    return { tone: 'pending', label: '已安装，未桥接', note: '需在 DSH 安装并启用 CLI 桥接插件后才能由工作台派发。' }
  }
  if (detected) return { tone: 'pending', label: '已桥接', note: 'DSH 已注册提供方，模型目录当前没有可用模型。' }
  if (bridge) return { tone: 'pending', label: '已桥接（自定义路径）', note: 'DSH 已注册该执行器，但未在 PATH 或补充目录检出命令。' }
  return {
    tone: 'muted',
    label: '未安装（可选）',
    note: `未检出 ${cli.binaryNames.join(' / ')} 命令，不影响 DSH 原生模型编排。`,
  }
}

/** 文件名过长时截中段、保扩展名，尾部可见。 */
function clipName(name: string, max = 26): string {
  if (name.length <= max) return name
  const dot = name.lastIndexOf('.')
  const suffix = dot > 0 && name.length - dot <= 8 ? name.slice(dot) : ''
  return `${name.slice(0, Math.max(8, max - suffix.length - 1))}…${suffix}`
}

/** 路径中段截断：保留家目录缩写/盘符前缀与末尾两段；完整路径走 title 与键盘聚焦展开。 */
export function shortPath(path: string): string {
  const home = /^(\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)[\\/]/.exec(path)
  const rest = home ? path.slice(home[0].length) : path
  const parts = rest.split(/[\\/]/).filter(Boolean)
  const windows = !home && /^[A-Za-z]:\\/.test(path)
  const sep = windows ? '\\' : '/'
  const prefix = home ? '~/' : windows ? path.slice(0, 3) : path.startsWith('/') ? '/' : ''
  if (parts.length === 0) return prefix
  if (parts.length <= 2) return `${prefix}${parts.map(part => clipName(part)).join(sep)}`
  const tail = [parts[parts.length - 1] ?? '']
  if (parts.length > 1) tail.unshift(clipName(parts[parts.length - 2] ?? '', 18))
  return `${prefix}…${sep}${tail.map((part, index) => index === tail.length - 1 ? clipName(part) : part).join(sep)}`
}

function StatusRow({ title, tone, badge, copy, action }: {
  title: ReactNode
  tone: BadgeTone
  badge: string
  copy: ReactNode
  action?: ReactNode
}) {
  return <div className="dsh-cxp-ps-status-row">
    <div className="dsh-cxp-ps-status-main">
      <div className="dsh-cxp-ps-status-title">{title}</div>
      <div className="dsh-cxp-ps-status-copy">{copy}</div>
    </div>
    <div className="dsh-cxp-ps-status-aside">
      <Badge tone={tone}>{badge}</Badge>
      {action}
    </div>
  </div>
}

function CliRow({ cli, onRetry }: { cli: CliInspection; onRetry?: () => void }) {
  const state = cliState(cli)
  const path = cli.executablePath
  return <div className="dsh-cxp-ps-cli-row">
    <div className="dsh-cxp-ps-cli-main">
      <span className="dsh-cxp-ps-cli-name">
        <RuntimeIcon provider={cli.providerId} />
        {cli.displayName}
        {cli.version && <em>{cli.version}</em>}
      </span>
      <span className="dsh-cxp-ps-cli-state">
        <Badge tone={state.tone}>{state.label}</Badge>
        {state.tone === 'warn' && onRetry && <button type="button" className="dsh-cxp-ps-action"
          onClick={onRetry}>重试</button>}
      </span>
    </div>
    <div className="dsh-cxp-ps-row-copy">
      <span className="dsh-cxp-ps-cli-note">
        {state.note}{cli.subagentRegistered && ' · 已注册子代理'}
      </span>
      {path && <span className="dsh-cxp-ps-pathline">
        <code className="dsh-cxp-ps-path" tabIndex={0} title={path} aria-label={`完整路径：${path}`}>
          {shortPath(path)}
        </code>
        <em className="dsh-cxp-ps-source">来自{cli.pathSource === 'PATH' ? ' PATH' : '补充目录'}</em>
      </span>}
    </div>
  </div>
}

function didaRowState(dida: EnvironmentSnapshot['integrations']['dida']): {
  tone: BadgeTone; label: string; copy: ReactNode
} {
  const notes: string[] = []
  if (dida.status === 'direct') {
    notes.push(`直连模式 · ${dida.directToolsPresent}/${dida.directToolsRequired} 工具就绪，以宿主全局工具表为准，受限会话可能不可用。`)
  } else if (dida.status === 'gateway-unverified') {
    notes.push('已检测到 Magpie 网关，dida365 连通性及授权将在实际同步时验证。')
  } else if (dida.status === 'missing-mcp') {
    notes.push('已挂载其他 MCP，但未检测到滴答清单工具。')
  } else if (dida.status === 'none') {
    notes.push('可选集成，接入后可在项目工作台同步任务至滴答清单。')
  } else if (dida.status === 'no-runtime') {
    notes.push('宿主未挂载工具运行时。')
  } else {
    notes.push('读取滴答工具注册状态失败，请重新检测。')
  }
  if (dida.guidance) notes.push(`${dida.guidance}。`)
  if (dida.otherDidaTools && !dida.route) notes.push('检测到非 Magpie 命名的滴答工具，当前同步使用 Magpie 通道。')

  const badges: Record<typeof dida.status, { tone: BadgeTone; label: string }> = {
    direct: { tone: 'ready', label: '已连接' },
    'gateway-unverified': { tone: 'ready', label: '已接入网关' },
    'missing-mcp': { tone: 'pending', label: '未检测到工具' },
    none: { tone: 'muted', label: '未配置（可选）' },
    'no-runtime': { tone: 'warn', label: '运行时不可用' },
    error: { tone: 'warn', label: '读取失败' },
  }
  return { ...badges[dida.status], copy: notes.join(' ') }
}

/** 桥接生命周期只有四种取值，界面不回显原始英文枚举。 */
const BRIDGE_STATES: Record<string, string> = { ready: '运行中', starting: '启动中', stopped: '未启动', failed: '启动失败' }

function calendarRowState(calendar: EnvironmentSnapshot['integrations']['appleCalendar']): {
  tone: BadgeTone; label: string; copy: string
} {
  const bridge = calendar.bridgeState ? BRIDGE_STATES[calendar.bridgeState] : undefined
  if (calendar.status === 'unsupported-os') {
    return { tone: 'muted', label: '仅限 macOS', copy: '当前系统不支持，仍可在项目工作台管理本地日程或同步至滴答清单。' }
  }
  if (calendar.status === 'not-installed') {
    return { tone: 'muted', label: '未安装（可选）', copy: '如需同步，请安装并启用 macOS Apple 日历扩展插件。' }
  }
  if (calendar.status === 'incomplete') {
    return { tone: 'warn', label: '接口不完整', copy: '日历服务接口不完整，请检查 macOS Apple 日历扩展插件版本。' }
  }
  if (calendar.status === 'error') {
    return { tone: 'warn', label: '读取失败', copy: '读取日历服务状态失败，请重新检测。' }
  }
  const running = bridge === '运行中'
  return {
    tone: 'ready',
    label: running ? '已就绪' : '插件已安装',
    copy: bridge && !running
      ? `桥接${bridge} · 首次同步或测试连接时自动启动。`
      : `${bridge ? `桥接${bridge} · ` : ''}请在项目工作台同步时验证权限。`,
  }
}

function overview(snapshot: EnvironmentSnapshot | undefined, profile: boolean, multiProject: boolean, failed: boolean) {
  const bothOff = !profile && !multiProject
  if (failed || bothOff || (snapshot && !snapshot.host.modelsAvailable)) {
    return {
      status: 'blocked' as const, title: BLOCKED,
      detail: bothOff ? '全部功能模块已停用，请在下方重新开启。'
        : failed || !snapshot ? '' : modelBlockReason(snapshot.host),
    }
  }
  if (!snapshot) return { status: 'loading' as const, title: '正在检测运行环境…', detail: '' }
  const cliCount = snapshot.clis.filter(cliReady).length
  const didaAvailable = snapshot.integrations.dida.status === 'direct'
    || snapshot.integrations.dida.status === 'gateway-unverified'
  const calendar = snapshot.integrations.appleCalendar
  const calendarAvailable = calendar.status === 'ready' || !calendar.supportedPlatform
  const missing = (snapshot.clis.length - cliCount) + Number(!didaAvailable) + Number(!calendarAvailable)
  if (profile && multiProject && snapshot.host.nativeModelCount > 0 && cliCount > 0
      && didaAvailable && calendarAvailable) {
    return {
      status: 'ready' as const,
      title: `运行环境已就绪 · ${snapshot.host.providerCount} 个模型提供方 · ${cliCount} 路外部 CLI`,
      detail: '',
    }
  }
  if (snapshot.host.nativeModelCount === 0) {
    return { status: 'partial' as const, title: '已检测到外部执行器模型', detail: `${MODEL_GUIDANCE}，以使用原生模型编排。` }
  }
  return {
    status: 'partial' as const,
    title: missing ? `核心功能已就绪 · ${missing} 项可选能力未启用` : '核心功能已就绪',
    detail: !profile || !multiProject ? '可在下方启用其余功能模块。' : '可在「运行环境」查看外部 CLI 或日程与任务集成状态。',
  }
}

/** 概览三态：A 阻断提示面、B 轻卡、C 单行摘要。 */
function Overview({ summary, busy, failed, checkedAt, onRefresh, onInspect }: {
  summary: ReturnType<typeof overview>
  busy: boolean
  failed: boolean
  checkedAt: string
  onRefresh: () => void
  onInspect: () => void
}) {
  const refreshBtn = <button type="button" className="dsh-cxp-ps-action dsh-cxp-ps-refresh" disabled={busy}
    onClick={onRefresh}>{busy ? '检测中…' : failed ? '重试' : '重新检测'}</button>
  if (summary.status === 'ready') {
    return <div className="dsh-cxp-ps-meta-bar" data-status="ready" role="status">
      <span className="dsh-cxp-ps-meta-bar-main">
        <i className="dsh-cxp-ps-dot" data-tone="ready" aria-hidden="true" />
        <span>{summary.title}</span>
      </span>
      <span className="dsh-cxp-ps-meta-bar-actions">
        <span className="dsh-cxp-ps-meta">{checkedAt}</span>
        <button type="button" className="dsh-cxp-ps-link" onClick={onInspect}>查看环境</button>
        {refreshBtn}
      </span>
    </div>
  }
  const loading = summary.status === 'loading'
  return <div className={summary.status === 'blocked' ? 'dsh-cxp-ps-banner-blocked' : 'dsh-cxp-ps-banner'}
    data-status={summary.status} role="status" aria-busy={busy || loading}>
    {loading ? <div className="dsh-cxp-ps-skeleton" aria-hidden="true">
      <span style={{ width: '42%' }} /><span style={{ width: '64%' }} />
    </div> : summary.status === 'blocked'
      ? <WarnIcon />
      : <i className="dsh-cxp-ps-dot" data-tone="pending" aria-hidden="true" />}
    <div className="dsh-cxp-ps-summary">
      <strong>{summary.title}</strong>
      {summary.detail && <p>{summary.detail}</p>}
      {summary.status !== 'blocked' && <span className="dsh-cxp-ps-meta">{checkedAt}</span>}
    </div>
    <span className="dsh-cxp-ps-banner-actions">
      {!loading && summary.status !== 'blocked' && <button type="button" className="dsh-cxp-ps-link" onClick={onInspect}>查看环境</button>}
      {refreshBtn}
    </span>
  </div>
}

function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="dsh-cxp-ps-group">
    <div className="dsh-cxp-ps-group-head">
      <h3>{title}</h3>
      {aside && <div className="dsh-cxp-ps-group-aside">{aside}</div>}
    </div>
    {children}
  </section>
}

function SettingRow({ title, children }: { title: string; children: ReactNode }) {
  return <div className="dsh-cxp-ps-row">
    <h4>{title}</h4>
    <div className="dsh-cxp-ps-row-value">{children}</div>
  </div>
}

/** 骨架条与真实行同高，数量与真实内容一致，数据到达直接替换。 */
function SkeletonRows({ lines }: { lines: number }) {
  return <div className="dsh-cxp-ps-skeleton" aria-hidden="true" data-lines={lines}>
    {Array.from({ length: lines }, (_, index) => <div className="dsh-cxp-ps-skeleton-row" key={index}>
      <i style={{ width: index % 2 === 0 ? '84%' : '60%' }} />
    </div>)}
  </div>
}

/** 首次读取失败与「真实空态」分开：失败给线框警示 + 就地重试。 */
function FailureRow({ onRetry }: { onRetry: () => void }) {
  return <div className="dsh-cxp-ps-fail" role="alert">
    <WarnIcon />
    <span>{FIRST_LOAD_ERROR}</span>
    <button type="button" className="dsh-cxp-ps-action" onClick={onRetry}>重试</button>
  </div>
}

/** 宿主模块表单与诊断独立，接口失败时仍可保存开关。 */
export function PluginSettingsPage({ form, api = fetchEnvironment }: {
  form: ModuleConfigForm
  api?: typeof fetchEnvironment
}) {
  const { value } = useSyncExternalStore(callback => form.subscribe(callback), () => form.getSnapshot())
  const [activeTab, setActiveTab] = useState<SettingsTabId>('general')
  const [snapshot, setSnapshot] = useState<EnvironmentSnapshot>()
  const [busy, setBusy] = useState(true)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)
  const load = useCallback(async (refresh: boolean) => {
    const request = ++generation.current
    setBusy(true)
    setFailed(false)
    try {
      const result = await api(refresh)
      if (request === generation.current) setSnapshot(result)
    } catch {
      if (request === generation.current) setFailed(true)
    } finally {
      if (request === generation.current) setBusy(false)
    }
  }, [api])
  useEffect(() => {
    void load(false)
    return () => { generation.current++ }
  }, [load])

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? SETTINGS_TABS.length - 1
      : event.key === 'ArrowRight' ? (index + 1) % SETTINGS_TABS.length
      : event.key === 'ArrowLeft' ? (index + SETTINGS_TABS.length - 1) % SETTINGS_TABS.length
      : undefined
    if (next === undefined) return
    event.preventDefault()
    setActiveTab(SETTINGS_TABS[next]!.id)
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    buttons?.[next]?.focus()
  }

  const profile = value?.features?.profile !== false
  const multiProject = value?.features?.multiProject !== false
  const summary = overview(snapshot, profile, multiProject, failed && !snapshot)
  const checkedAt = snapshot
    ? `检测于 ${new Date(snapshot.checkedAt).toLocaleTimeString('zh-CN', { hour12: false })}` : '—'
  const platform = snapshot?.platform
  const version = snapshot?.pluginVersion ?? pluginVersion
  const retry = () => { void load(true) }
  const modelState = snapshot ? modelRowState(snapshot.host) : undefined
  const subagentState = snapshot ? subagentRowState(snapshot.host) : undefined
  const didaState = snapshot ? didaRowState(snapshot.integrations.dida) : undefined
  const calendarState = snapshot ? calendarRowState(snapshot.integrations.appleCalendar) : undefined

  return <div className="dsh-cxp-plugin-settings" data-ps-settings-page="true">
    <header className="dsh-cxp-ps-header">
      <div className="dsh-cxp-ps-title-group">
        <h1>插件设置</h1>
        <p>配置工作区规则、项目工作台与运行环境</p>
      </div>
      <div className="dsh-cxp-ps-tabs" role="tablist" aria-label="插件设置分区">
        {SETTINGS_TABS.map((tab, index) => <button
          key={tab.id}
          id={`dsh-cxp-ps-tab-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-controls={`dsh-cxp-ps-panel-${tab.id}`}
          tabIndex={activeTab === tab.id ? 0 : -1}
          onClick={() => setActiveTab(tab.id)}
          onKeyDown={event => onTabKeyDown(event, index)}
        >{tab.label}</button>)}
      </div>
    </header>

    <div id="dsh-cxp-ps-panel-general" role="tabpanel" aria-labelledby="dsh-cxp-ps-tab-general"
      className="dsh-cxp-ps-panel" hidden={activeTab !== 'general'}>
      <Overview summary={summary} busy={busy} failed={failed} checkedAt={checkedAt}
        onRefresh={retry} onInspect={() => setActiveTab('environment')} />
      {failed && <p className="dsh-cxp-ps-notice" role="alert">{REFRESH_ERROR}</p>}

      <Group title="功能模块">
        <ModuleSettings form={form} embedded />
        {!profile && !multiProject && <p className="dsh-cxp-ps-hint">重新开启模块即可恢复工作区入口。</p>}
      </Group>

      <Group title="配置入口">
        <div className="dsh-cxp-ps-card">
          <SettingRow title="工作区管理">
            在左栏工作区「… → 管理工作区」配置项目模式、附加目录、规则与编排。
          </SettingRow>
          <SettingRow title="项目工作台">
            从左栏「工作区总览」打开指挥台、会话、文件与日程任务。停用模块会保留已保存数据。
          </SettingRow>
        </div>
      </Group>
    </div>

    <div id="dsh-cxp-ps-panel-environment" role="tabpanel" aria-labelledby="dsh-cxp-ps-tab-environment"
      className="dsh-cxp-ps-panel" hidden={activeTab !== 'environment'}>
      {failed && <p className="dsh-cxp-ps-notice" role="alert">{REFRESH_ERROR}</p>}

      <Group title="宿主能力" aside={<>
        <span className="dsh-cxp-ps-meta">{checkedAt}</span>
        <button type="button" className="dsh-cxp-ps-action" disabled={busy} onClick={retry}>
          {busy ? '检测中…' : failed ? '重试' : '重新检测'}
        </button>
      </>}>
        <div className="dsh-cxp-ps-card" aria-busy={busy}>
          {!snapshot ? (busy ? <SkeletonRows lines={HOST_SKELETON_ROWS} /> : <FailureRow onRetry={retry} />) : <>
            <StatusRow title="DSH 宿主模型目录" tone={modelState!.tone} badge={modelState!.label} copy={modelState!.copy} />
            <StatusRow title="子代理调度通道" tone={subagentState!.tone} badge={subagentState!.label} copy={subagentState!.copy} />
          </>}
        </div>
      </Group>

      <Group title="外部 CLI 执行器" aside={<span className="dsh-cxp-ps-meta">可选</span>}>
        <div className="dsh-cxp-ps-card" aria-busy={busy}>
          {!snapshot ? (busy ? <SkeletonRows lines={CLI_SKELETON_ROWS} /> : <FailureRow onRetry={retry} />) : (
            <div className="dsh-cxp-ps-cli" role="group" aria-label="本机 CLI Runtime">
              {snapshot.clis.map(cli => <CliRow key={cli.id} cli={cli} onRetry={retry} />)}
            </div>
          )}
        </div>
      </Group>

      <Group title="日程与任务集成" aside={<span className="dsh-cxp-ps-meta">可选</span>}>
        <div className="dsh-cxp-ps-card" aria-busy={busy}>
          {!snapshot ? (busy ? <SkeletonRows lines={INTEGRATION_SKELETON_ROWS} /> : <FailureRow onRetry={retry} />) : <>
            <StatusRow title="滴答清单（MCP）" tone={didaState!.tone} badge={didaState!.label} copy={didaState!.copy} />
            <StatusRow title="Apple 日历" tone={calendarState!.tone} badge={calendarState!.label} copy={calendarState!.copy} />
          </>}
        </div>
      </Group>
    </div>

    <div id="dsh-cxp-ps-panel-about" role="tabpanel" aria-labelledby="dsh-cxp-ps-tab-about"
      className="dsh-cxp-ps-panel" hidden={activeTab !== 'about'}>
      <Group title="版本与运行平台">
        <div className="dsh-cxp-ps-card">
          <SettingRow title="插件版本">v{version}</SettingRow>
          <SettingRow title="运行平台">
            {platform ? `${PLATFORM_NAMES[platform.os] ?? platform.os} (${platform.arch}) · Node ${platform.nodeVersion}` : '—'}
          </SettingRow>
          <SettingRow title="系统时区">{platform?.timeZone ?? '—'}</SettingRow>
        </div>
      </Group>
    </div>
  </div>
}
