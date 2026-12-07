import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { version as pluginVersion } from '../../package.json'
import type { CliInspection, EnvironmentSnapshot } from '../environment-probe.ts'
import { fetchEnvironment } from './api.ts'
import { ModuleSettings, type ModuleConfigForm } from './module-settings.tsx'
import { RuntimeIcon } from './runtime-icon.tsx'

const MODEL_GUIDANCE = '请先在 DSH「设置 → 模型」添加至少一个原生模型'
const BLOCKED = '需要完成基础配置后才能使用'
const REFRESH_ERROR = '暂时无法读取运行环境状态，不影响下方模块开关保存。'
const FIRST_LOAD_ERROR = '无法读取本机运行环境，接口可能暂时不可达。'
const PLATFORM_NAMES: Record<string, string> = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }
/** 骨架与真实内容同构：运行环境 = 模型 + 子代理 + 3 路 CLI；集成 = 滴答 + 日历。 */
const RUN_SKELETON_ROWS = 5
const INTEGRATION_SKELETON_ROWS = 2

function WarnIcon() {
  return <svg className="dsh-cxp-ps-warn" viewBox="0 0 16 16" role="img" aria-label="注意"
    fill="none" stroke="currentColor" strokeWidth="1.2">
    <path d="M8 2.4 14.2 13H1.8L8 2.4Z" strokeLinejoin="round" />
    <path d="M8 6.4v3.2M8 11.2v.4" strokeLinecap="round" />
  </svg>
}

function ModelStatus({ host }: { host: EnvironmentSnapshot['host'] }) {
  if (host.modelStatus === 'missing') return <>宿主未提供模型服务</>
  if (!host.modelsAvailable && host.modelStatus === 'error') return <>读取宿主模型目录失败，请重新检测</>
  if (!host.modelsAvailable) return <>未配置模型 · {MODEL_GUIDANCE}</>
  return <>
    <span title={host.providers.filter(provider => provider.modelCount > 0).map(provider => provider.name).join('、')}>
      可用 · {host.providerCount} 个提供方（{host.modelCount} 个模型）
    </span>
    {host.modelStatus === 'error' && <p>部分模型目录读取失败，请重新检测。</p>}
  </>
}

function modelBlockReason(host: EnvironmentSnapshot['host']): string {
  if (host.modelStatus === 'missing') return '宿主未提供模型服务。'
  if (host.modelStatus === 'error') return '读取宿主模型目录失败，请重新检测。'
  return `尚未检测到可用模型，${MODEL_GUIDANCE}。`
}

function SubagentStatus({ host }: { host: EnvironmentSnapshot['host'] }) {
  if (host.subagentStatus === 'error') return <>读取子代理服务状态失败</>
  if (!host.subagentsAvailable) return <>宿主未挂载子代理服务（不影响独立会话派发）</>
  const providers = host.subagentProviders.join('、')
  return <>{host.spawnProvider ? '可用' : '未启用原生子代理后端'}{providers && `（已注册：${providers}）`}</>
}

type BadgeTone = 'ready' | 'pending' | 'muted' | 'warn'

/** 状态徽标：实心点 = 就绪，空心环 = 待补齐，纯文字 = 无需关注，警示图标 = 失败。 */
function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className="dsh-cxp-ps-badge" data-tone={tone}>
    {(tone === 'ready' || tone === 'pending') && <i aria-hidden="true" />}
    {tone === 'warn' && <WarnIcon />}
    {children}
  </span>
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
      {path && <span className="dsh-cxp-ps-pathline">
        <span className="dsh-cxp-ps-path" tabIndex={0} title={path} aria-label={`完整路径：${path}`}>
          {shortPath(path)}
        </span>
        <em className="dsh-cxp-ps-source">· 来自{cli.pathSource === 'PATH' ? ' PATH' : '补充目录'}</em>
      </span>}
      <p>{state.note}{cli.subagentRegistered && <span> · 已注册子代理</span>}</p>
    </div>
  </div>
}

function DidaStatus({ dida }: { dida: EnvironmentSnapshot['integrations']['dida'] }) {
  const labels: Record<typeof dida.status, string> = {
    direct: `已连接（直连模式 · ${dida.directToolsPresent}/${dida.directToolsRequired} 工具就绪）`,
    'gateway-unverified': '已检测到 Magpie 网关',
    'missing-mcp': '未检测到滴答工具（已挂载其他 MCP）',
    none: '未配置（可选）',
    'no-runtime': '宿主未挂载工具运行时',
    error: '读取滴答工具注册状态失败',
  }
  return <>{labels[dida.status]}
    {dida.status === 'direct' && <p>以宿主全局工具表为准，受限会话可能不可用。</p>}
    {dida.status === 'gateway-unverified' && <p>dida365 连通性及授权将在实际同步时验证。</p>}
    {dida.guidance && <p>{dida.guidance}。</p>}
    {dida.otherDidaTools && !dida.route && <p>检测到非 Magpie 命名的滴答工具，当前同步使用 Magpie 通道。</p>}
  </>
}

/** 桥接生命周期只有四种取值，界面不回显原始英文枚举。 */
const BRIDGE_STATES: Record<string, string> = { ready: '运行中', starting: '启动中', stopped: '未启动', failed: '启动失败' }

function CalendarStatus({ calendar }: { calendar: EnvironmentSnapshot['integrations']['appleCalendar'] }) {
  const labels: Record<typeof calendar.status, string> = {
    'unsupported-os': '当前系统不支持（仅限 macOS）',
    'not-installed': '未安装插件（可选）',
    incomplete: '日历服务接口不完整',
    ready: BRIDGE_STATES[calendar.bridgeState ?? ''] === '运行中' ? '插件已就绪' : '插件已安装',
    error: '读取日历服务状态失败',
  }
  const bridge = calendar.bridgeState ? BRIDGE_STATES[calendar.bridgeState] : undefined
  return <>{labels[calendar.status]}
    {calendar.status === 'unsupported-os' && <p>仍可在项目工作台管理本地日程或同步至滴答清单。</p>}
    {(calendar.status === 'not-installed' || calendar.status === 'incomplete') &&
      <p>如需同步，请安装并启用 macOS Apple 日历扩展插件。</p>}
    {calendar.status === 'ready' && (bridge && bridge !== '运行中'
      ? <p>桥接{bridge} · 首次同步或测试连接时自动启动。</p>
      : <p>{bridge && `桥接${bridge} · `}请在项目工作台同步时验证权限。</p>)}
  </>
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
  const didaReady = snapshot.integrations.dida.status === 'direct'
  const calendar = snapshot.integrations.appleCalendar
  const calendarReady = calendar.status === 'ready'
  const missing = snapshot.clis.length - cliCount + Number(!didaReady) + Number(!calendarReady)
  if (profile && multiProject && snapshot.host.nativeModelCount > 0 && cliCount > 0
      && didaReady && (calendarReady || !calendar.supportedPlatform)) {
    return {
      status: 'ready' as const,
      title: `已就绪 · ${snapshot.host.providerCount} 个模型提供方 · ${cliCount} 路外部 CLI · 集成已连接`,
      detail: '',
    }
  }
  if (snapshot.host.nativeModelCount === 0) {
    return { status: 'partial' as const, title: '已检测到外部执行器模型', detail: `${MODEL_GUIDANCE}，以使用原生模型编排。` }
  }
  return {
    status: 'partial' as const,
    title: missing ? `核心功能已就绪 · ${missing} 项可选集成未启用` : '核心功能已就绪',
    detail: !profile || !multiProject ? '可在下方启用其余功能模块。' : '可按需补齐外部 CLI 或日程与任务同步。',
  }
}

/** 概览三态：A 阻断提示面、B 轻卡、C 单行摘要。 */
function Overview({ summary, busy, failed, checkedAt, onRefresh }: {
  summary: ReturnType<typeof overview>
  busy: boolean
  failed: boolean
  checkedAt: string
  onRefresh: () => void
}) {
  const action = <button type="button" className="dsh-cxp-ps-action dsh-cxp-ps-refresh" disabled={busy}
    onClick={onRefresh}>{busy ? '检测中…' : failed ? '重试' : '重新检测'}</button>
  if (summary.status === 'ready') {
    return <div className="dsh-cxp-ps-meta-bar" data-status="ready" role="status">
      <span>{summary.title}</span>
      <span className="dsh-cxp-ps-meta">{checkedAt}</span>
      {action}
    </div>
  }
  const loading = summary.status === 'loading'
  return <div className={summary.status === 'blocked' ? 'dsh-cxp-ps-banner-blocked' : 'dsh-cxp-ps-banner'}
    data-status={summary.status} role="status" aria-busy={busy || loading}>
    {loading ? <div className="dsh-cxp-ps-skeleton" aria-hidden="true">
      <span style={{ width: '42%' }} /><span style={{ width: '64%' }} />
    </div> : summary.status === 'blocked' ? <WarnIcon /> : <i className="dsh-cxp-ps-dot" aria-hidden="true" />}
    <div className="dsh-cxp-ps-summary">
      <strong>{summary.title}</strong>
      {summary.detail && <p>{summary.detail}</p>}
      {summary.status !== 'blocked' && <span className="dsh-cxp-ps-meta">{checkedAt}</span>}
    </div>
    {action}
  </div>
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="dsh-cxp-ps-group">
    <div className="dsh-cxp-ps-group-head"><h3>{title}</h3></div>
    {children}
  </section>
}

function SettingRow({ title, children }: { title: string; children: ReactNode }) {
  return <div className="dsh-cxp-ps-row"><h4>{title}</h4><div>{children}</div></div>
}

/** 骨架条与真实行同高，数量与真实内容一致，数据到达直接替换。 */
function SkeletonRows({ lines }: { lines: number }) {
  return <div className="dsh-cxp-ps-skeleton" aria-hidden="true" data-lines={lines}>
    {Array.from({ length: lines }, (_, index) => <div className="dsh-cxp-ps-skeleton-row" key={index}>
      <i style={{ width: index % 2 === 0 ? '88%' : '64%' }} />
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

  const profile = value?.features?.profile !== false
  const multiProject = value?.features?.multiProject !== false
  const summary = overview(snapshot, profile, multiProject, failed && !snapshot)
  const checkedAt = snapshot
    ? `检测于 ${new Date(snapshot.checkedAt).toLocaleTimeString('zh-CN', { hour12: false })}` : '—'
  const platform = snapshot?.platform
  const version = snapshot?.pluginVersion ?? pluginVersion
  const retry = () => { void load(true) }

  return <div className="dsh-cxp-plugin-settings">
    <Overview summary={summary} busy={busy} failed={failed} checkedAt={checkedAt} onRefresh={retry} />
    {failed && <p className="dsh-cxp-ps-notice" role="alert">{REFRESH_ERROR}</p>}

    <Group title="运行环境">
      <div className="dsh-cxp-ps-card" aria-busy={busy}>
        {!snapshot ? (busy ? <SkeletonRows lines={RUN_SKELETON_ROWS} /> : <FailureRow onRetry={retry} />) : <>
          <SettingRow title="DSH 宿主模型目录"><ModelStatus host={snapshot.host} /></SettingRow>
          <SettingRow title="子代理调度通道"><SubagentStatus host={snapshot.host} /></SettingRow>
          <div className="dsh-cxp-ps-subtitle">可选外部 CLI 执行器</div>
          <div className="dsh-cxp-ps-cli" role="group" aria-label="本机 CLI Runtime">
            {snapshot.clis.map(cli => <CliRow key={cli.id} cli={cli} onRetry={retry} />)}
          </div>
        </>}
      </div>
    </Group>

    <Group title="连接与集成">
      <div className="dsh-cxp-ps-card" aria-busy={busy}>
        {!snapshot ? (busy ? <SkeletonRows lines={INTEGRATION_SKELETON_ROWS} /> : <FailureRow onRetry={retry} />) : <>
          <SettingRow title="滴答清单（MCP）">{<DidaStatus dida={snapshot.integrations.dida} />}</SettingRow>
          <SettingRow title="Apple 日历">{<CalendarStatus calendar={snapshot.integrations.appleCalendar} />}</SettingRow>
        </>}
      </div>
    </Group>

    <Group title="模块开关">
      <ModuleSettings form={form} embedded />
      {!profile && !multiProject && <p>重新开启模块即可恢复工作区入口。</p>}
    </Group>

    <Group title="关于与引导">
      <div className="dsh-cxp-ps-card">
        <SettingRow title="插件版本与运行平台">
          v{version}{platform && ` · ${PLATFORM_NAMES[platform.os] ?? platform.os} (${platform.arch}) · Node ${platform.nodeVersion}`}
          {platform?.timeZone && ` · 时区 ${platform.timeZone}`}
        </SettingRow>
        <SettingRow title="本地数据与配置入口">
          {snapshot?.dataPathOverridden ? '本地数据库位置由环境配置覆盖。' : <>默认数据库位置 <code>~/.dsh-codex-project/dirs.db</code>。</>}
          <p>在左栏工作区「… → 管理工作区」配置项目模式、附加目录、规则与编排。从「工作区总览」打开项目工作台。停用模块会保留已保存数据。</p>
        </SettingRow>
      </div>
    </Group>
  </div>
}
