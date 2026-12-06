import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { version as pluginVersion } from '../../package.json'
import type { CliInspection, EnvironmentSnapshot } from '../environment-probe.ts'
import { fetchEnvironment } from './api.ts'
import { ModuleSettings, type ModuleConfigForm } from './module-settings.tsx'

const MODEL_GUIDANCE = '请先在 DSH「设置 → 模型」添加至少一个原生模型'
const BLOCKED = '需要完成基础配置后才能使用'
const REFRESH_ERROR = '暂时无法读取运行环境状态，不影响模块开关保存。'
const PLATFORM_NAMES: Record<string, string> = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }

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

function cliReady(cli: CliInspection): boolean {
  return cli.localStatus === 'found' && cli.bridgeStatus === 'registered' && cli.bridgeModelCount > 0
}

function CliRow({ cli }: { cli: CliInspection }) {
  const local = cli.localStatus === 'found' ? cli.version ?? '已安装 · 未识别到版本号'
    : cli.localStatus === 'timeout' ? (cli.localError ?? '版本检测超时')
    : cli.localStatus === 'error' ? '无法执行' : '未检测到可执行文件'
  const bridge = cli.bridgeStatus === 'registered'
  const detected = !!cli.executablePath
  const note = cliReady(cli) ? '已就绪'
    : cli.localStatus === 'error' ? cli.localError
    : cli.localStatus === 'timeout' ? (detected ? '已找到文件，请稍后重新检测。' : '请稍后重新检测。')
    : detected && !bridge ? '已安装，未桥接。需在 DSH 安装并启用 CLI 桥接插件。'
    : detected ? '已注册提供方，模型目录当前没有可用模型。'
    : bridge ? '已桥接，未在当前 PATH 或补充目录找到命令。请检查桥接插件的自定义路径。'
    : `未安装（可选）。使用外部编排时，请安装并配置 ${cli.binaryNames.join(' / ')} 命令。`
  const path = cli.executablePath
  const shortPath = path && path.length > 44 ? `${path.slice(0, 15)}…${path.slice(-25)}` : path
  return <tr>
    <th scope="row">{cli.displayName}</th>
    <td>{local}
      {path && <><span className="dsh-cxp-settings-path" title={path}>{shortPath}</span>
        <span className="dsh-cxp-settings-meta">{cli.pathSource === 'PATH' ? 'PATH' : '补充目录'}</span></>}
    </td>
    <td>{bridge ? `已注册 · ${cli.bridgeModelCount} 个模型` : '未注册'}
      {cli.subagentRegistered && <span className="dsh-cxp-settings-meta">已注册子代理</span>}
    </td>
    <td>{note}</td>
  </tr>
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
      status: 'blocked', title: BLOCKED,
      detail: bothOff ? '全部功能模块已停用，请在下方重新开启。'
        : failed || !snapshot ? '' : modelBlockReason(snapshot.host),
    }
  }
  if (!snapshot) return { status: 'loading', title: '正在检测运行环境…', detail: '' }
  const cliCount = snapshot.clis.filter(cliReady).length
  const didaReady = snapshot.integrations.dida.status === 'direct'
  const calendar = snapshot.integrations.appleCalendar
  const calendarReady = calendar.status === 'ready'
  const missing = snapshot.clis.length - cliCount + Number(!didaReady) + Number(!calendarReady)
  if (profile && multiProject && snapshot.host.nativeModelCount > 0 && cliCount > 0
      && didaReady && (calendarReady || !calendar.supportedPlatform)) {
    return {
      status: 'ready',
      title: `已就绪 · ${snapshot.host.providerCount} 个模型提供方 · ${cliCount} 路外部 CLI · 集成已连接`,
      detail: '',
    }
  }
  if (snapshot.host.nativeModelCount === 0) {
    return { status: 'partial', title: '已检测到外部执行器模型', detail: `${MODEL_GUIDANCE}，以使用原生模型编排。` }
  }
  return {
    status: 'partial',
    title: missing ? `核心功能已就绪 · ${missing} 项可选集成未启用` : '核心功能已就绪',
    detail: !profile || !multiProject ? '可在下方启用其余功能模块。' : '可按需补齐外部 CLI 或日程与任务同步。',
  }
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="dsh-cxp-settings-group">
    <h3>{title}</h3>
    {children}
  </section>
}

function SettingRow({ title, children }: { title: string; children: ReactNode }) {
  return <div className="dsh-cxp-settings-row"><h4>{title}</h4><div>{children}</div></div>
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

  return <div className="dsh-cxp-plugin-settings">
    <div className="dsh-cxp-settings-overview">
      <div className="dsh-cxp-settings-summary" data-status={summary.status} role="status" aria-busy={busy}>
        <strong>{summary.title}</strong>
        {summary.detail && <p>{summary.detail}</p>}
        <span className="dsh-cxp-settings-meta">{checkedAt}</span>
      </div>
      <button className="dsh-cxp-settings-refresh" type="button" disabled={busy}
        onClick={() => { void load(true) }}>{busy ? '检测中…' : failed ? '重试' : '重新检测'}</button>
    </div>
    {failed && <p className="dsh-cxp-settings-notice" role="alert">{REFRESH_ERROR}</p>}

    <Group title="运行环境">
      <div className="dsh-cxp-settings-surface">
        {!snapshot ? <div className="dsh-cxp-settings-row">{busy ? '正在读取模型目录和本机命令…' : '暂无检测结果'}</div> : <>
          <SettingRow title="DSH 宿主模型目录"><ModelStatus host={snapshot.host} /></SettingRow>
          <SettingRow title="子代理调度通道"><SubagentStatus host={snapshot.host} /></SettingRow>
          <div className="dsh-cxp-settings-row">
            <table className="dsh-cxp-settings-cli" aria-label="本机 CLI Runtime">
              <thead><tr><th scope="col">执行器</th><th scope="col">本机 CLI</th><th scope="col">DSH 桥接</th><th scope="col">说明</th></tr></thead>
              <tbody>{snapshot.clis.map(cli => <CliRow key={cli.id} cli={cli} />)}</tbody>
            </table>
          </div>
        </>}
      </div>
    </Group>

    <Group title="连接与集成">
      <div className="dsh-cxp-settings-surface">
        <SettingRow title="滴答清单（MCP）">{snapshot ? <DidaStatus dida={snapshot.integrations.dida} /> : '—'}</SettingRow>
        <SettingRow title="Apple 日历">{snapshot ? <CalendarStatus calendar={snapshot.integrations.appleCalendar} /> : '—'}</SettingRow>
      </div>
    </Group>

    <Group title="模块开关">
      <ModuleSettings form={form} />
      {!profile && !multiProject && <p>重新开启模块即可恢复工作区入口。</p>}
    </Group>

    <Group title="关于与引导">
      <div className="dsh-cxp-settings-surface">
        <SettingRow title="插件版本与运行平台">
          v{version}{platform && ` · ${PLATFORM_NAMES[platform.os] ?? platform.os} (${platform.arch}) · Node ${platform.nodeVersion}`}
        </SettingRow>
        <SettingRow title="本地数据与配置入口">
          {snapshot?.dataPathOverridden ? '本地数据库位置由环境配置覆盖。' : <>默认数据库位置 <code>~/.dsh-codex-project/dirs.db</code>。</>}
          <p>在左栏工作区「… → 管理工作区」配置项目模式、附加目录、规则与编排。从「工作区总览」打开项目工作台。停用模块会保留已保存数据。</p>
        </SettingRow>
      </div>
    </Group>
  </div>
}
