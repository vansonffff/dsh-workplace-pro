/**
 * 右上角会话面板「新建与接续」分栏（方案 2A）。
 *
 * 顶部 28px 分段控制选择「空白对话 / 接续当前会话」（默认空白，接续须显式切换）；下方按
 * 「内置与当前模型」「外部 CLI 运行时」两组列出快捷执行器，行结构复用宿主
 * `[data-session-panel-row]` 的原生行样式；外部 CLI 可点 `›` 原地展开模型子项。
 * 底部是「高级接续选项…」（共享 HandoffModal，渲染到 body Portal）与「双列对照」。
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ProjectBoardFolder, ProjectBoardSnapshot, ProjectModelRoute } from '../project-board-types.ts'
import type { createProjectBoardApi, createSpacesApi } from './api.ts'
import type { ClientSlotRegistration, ClientSlotsService, ClientWorkspaceView } from './context.ts'
import { guarded } from './guarded.tsx'
import { HandoffModal, errorMessage, type HandoffSessionInput } from './handoff-modal.tsx'
import { isPathInside, samePath } from './paths.ts'
import { RuntimeIcon } from './runtime-icon.tsx'

export const SESSION_HANDOFF_SECTION_ID = 'dsh-workplace-pro.session-handoff'
export const SESSION_HANDOFF_SECTION_ORDER = 20
export const SESSION_HANDOFF_SECTION_LABEL = '新建与接续'

/** 外部 CLI 分组顺序与展示名。 */
const CLI_GROUPS = [
  { id: 'agy-runtime', runtimeId: 'agy', name: 'Antigravity CLI' },
  { id: 'codex-runtime', runtimeId: 'codex', name: 'Codex CLI' },
  { id: 'workbuddy-runtime', runtimeId: undefined, name: 'WorkBuddy CLI' },
] as const
const CLI_PROVIDERS = new Set<string>(CLI_GROUPS.map(group => group.id))

/** 运行时额度快照最小结构（来自可选 `remote.runtimeBridge` 服务）。 */
export interface RuntimeQuotaWindowLite {
  remainingPercent?: number | null
  windowDurationMins?: number
}
export interface RuntimeQuotaSnapshotLite {
  runtimeId?: string
  status?: string
  windows?: readonly RuntimeQuotaWindowLite[]
}
export interface RuntimeQuotaRemote {
  quota(runtimeId: string, forceRefresh?: boolean): Promise<unknown>
}
export interface RuntimeQuotaSource {
  getSnapshot(): RuntimeQuotaRemote | undefined
  subscribe(listener: () => void): () => void
}

/** 工作区列表源（`ctx.workspaces.list`）。 */
export interface ClientWorkspaceListSource {
  getSnapshot(): { items: readonly ClientWorkspaceView[] }
  subscribe(listener: () => void): () => void
}

/** 会话列表源（`ctx.sessions.list`）；`projectionsBySession` 只在部分宿主里带完整投影。 */
export interface SessionListSource {
  getSnapshot(): {
    byId: Record<string, { displayTitle?: string; cwd?: string } | undefined>
    projectionsBySession?: Record<string, {
      values?: { modelSelection?: { next?: { provider?: string; model?: string } | null } }
    } | undefined>
  }
  subscribe(listener: () => void): () => void
}

/** 会话面板分栏可用的客户端服务。 */
export interface SessionPanelHandoffServices {
  api: ReturnType<typeof createProjectBoardApi>
  changeFolderSession: ReturnType<typeof createSpacesApi>['changeFolderSession']
  workspaces: ClientWorkspaceListSource
  sessions?: SessionListSource
  openSession(id: string): void
  fillDraftPrompt(sessionId: string, prompt: string): boolean
  openSplit?(workspaceId: string, path: string, sessions: { id: string; title: string }[], currentId: string): void
  openWorkspace?(sessionId: string): void
  runtimeQuota?: RuntimeQuotaSource
}

/** 宿主会话面板传给 section body 的 owner props + 注入的 `sessionId`。 */
export interface SessionPanelHandoffSlotProps {
  sessionId: string
  presentation?: 'docked' | 'overlay'
  dismissOverlay?: () => void
}

const EMPTY_SESSION_SNAPSHOT = { byId: {}, projectionsBySession: {} } as const
const EMPTY_SESSION_STORE: SessionListSource = {
  getSnapshot: () => EMPTY_SESSION_SNAPSHOT,
  subscribe: () => () => {},
}
const EMPTY_QUOTA_STORE: RuntimeQuotaSource = {
  getSnapshot: () => undefined,
  subscribe: () => () => {},
}

function unwrapQuotaResponse(raw: unknown): readonly RuntimeQuotaSnapshotLite[] {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === 'object' && 'ok' in raw) {
    const envelope = raw as { ok?: unknown; value?: unknown }
    if (envelope.ok !== true) return []
    if (Array.isArray(envelope.value)) return envelope.value
  }
  return []
}

function pickMinPercentWindow(
  windows: readonly RuntimeQuotaWindowLite[],
  predicate: (window: RuntimeQuotaWindowLite) => boolean,
): { window: RuntimeQuotaWindowLite; pct: number } | undefined {
  let best: { window: RuntimeQuotaWindowLite; pct: number } | undefined
  for (const item of windows) {
    if (!item || !predicate(item)) continue
    const pct = typeof item.remainingPercent === 'number' && Number.isFinite(item.remainingPercent)
      ? item.remainingPercent
      : undefined
    if (pct === undefined) continue
    if (best === undefined || pct < best.pct) best = { window: item, pct }
  }
  return best
}

/** 将额度快照压缩为无重置时间的轻量单行提示（5h + 周）。 */
export function formatInlineQuota(
  snapshot?: RuntimeQuotaSnapshotLite,
): { text: string; tone: 'normal' | 'low' | 'critical' } | undefined {
  if (snapshot?.status !== 'ok' || !Array.isArray(snapshot.windows)) return undefined
  const short = pickMinPercentWindow(snapshot.windows, item => item.windowDurationMins === 300)
    ?? pickMinPercentWindow(snapshot.windows, item => item.windowDurationMins !== 10080)
  const weekly = pickMinPercentWindow(
    snapshot.windows,
    item => item.windowDurationMins === 10080 && item !== short?.window,
  )
  if (short === undefined && weekly === undefined) return undefined
  const parts: string[] = []
  const values: number[] = []
  if (short !== undefined) {
    const prefix = short.window.windowDurationMins === 300 ? '5h ' : ''
    parts.push(`${prefix}${Math.round(short.pct)}%`)
    values.push(short.pct)
  }
  if (weekly !== undefined) {
    parts.push(`周 ${Math.round(weekly.pct)}%`)
    values.push(weekly.pct)
  }
  const minPct = Math.min(...values)
  const tone = minPct < 20 ? 'critical' : minPct <= 50 ? 'low' : 'normal'
  return { text: parts.join(' · '), tone }
}

function routeOf(model: ProjectBoardSnapshot['models'][number]): ProjectModelRoute {
  return {
    provider: model.provider,
    model: model.model,
    ...(model.defaultEffort ? { reasoningEffort: model.defaultEffort } : {}),
  }
}

interface HandoffModalRequest {
  api: ReturnType<typeof createProjectBoardApi>
  workspaceId: string
  folder: string
  path: string
  source: { id: string; title: string }
  handoff: (workspaceId: string, path: string, input: HandoffSessionInput) => Promise<{
    sessionId: string; title?: string; draftPrompt?: string; handoffFile?: string
  }>
}

function createHandoffModalHost(): { open(req: HandoffModalRequest): void; close(): void; dispose(): void } {
  let host: HTMLDivElement | undefined
  let root: Root | undefined
  let onKeyDown: ((event: KeyboardEvent) => void) | undefined

  const close = (): void => {
    if (onKeyDown !== undefined && typeof document !== 'undefined') {
      document.removeEventListener('keydown', onKeyDown)
      onKeyDown = undefined
    }
    root?.unmount()
    root = undefined
    host?.remove()
    host = undefined
  }

  const open = (req: HandoffModalRequest): void => {
    if (typeof document === 'undefined') return
    close()
    const container = document.createElement('div')
    container.dataset.dshWorkplaceHandoffModal = ''
    document.body.appendChild(container)
    host = container
    const nextRoot = createRoot(container)
    root = nextRoot
    onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    nextRoot.render(
      <div
        className="dsh-wp-sp-modal-backdrop"
        onClick={event => { if (event.target === event.currentTarget) close() }}
      >
        <HandoffModal
          key={`${req.folder}:${req.source.id}`}
          api={req.api}
          workspaceId={req.workspaceId}
          folder={req.folder}
          path={req.path}
          source={req.source}
          handoff={req.handoff}
          close={close}
          done={close}
        />
      </div>,
    )
  }

  return { open, close, dispose: close }
}

let sharedFallbackModalHost: ReturnType<typeof createHandoffModalHost> | undefined
function fallbackModalHost(): ReturnType<typeof createHandoffModalHost> {
  if (sharedFallbackModalHost === undefined) sharedFallbackModalHost = createHandoffModalHost()
  return sharedFallbackModalHost
}

/** 分栏组件本体（导出以便单测直接渲染；正常经 `mountSessionPanelHandoff` 挂载）。 */
export function SessionPanelHandoffView({
  sessionId,
  presentation,
  dismissOverlay,
  services,
  openHandoffModal,
}: SessionPanelHandoffSlotProps & {
  services: SessionPanelHandoffServices
  openHandoffModal?: (req: HandoffModalRequest) => void
}): ReactNode {
  const wsSource = services.workspaces
  const wsSnap = useSyncExternalStore(
    useCallback((listener: () => void) => wsSource.subscribe(listener), [wsSource]),
    () => wsSource.getSnapshot(),
  )
  const sessionSource = services.sessions ?? EMPTY_SESSION_STORE
  const sessionSnap = useSyncExternalStore(
    useCallback((listener: () => void) => sessionSource.subscribe(listener), [sessionSource]),
    () => sessionSource.getSnapshot(),
  )
  const workspace = wsSnap.items.find(item => item.sessionIds?.includes(sessionId))
  const workspaceId = workspace?.workspaceId
  const sessionRow = sessionSnap.byId?.[sessionId]
  const cwd = sessionRow?.cwd
  const sessionTitle = sessionRow?.displayTitle?.trim() || '当前会话'
  const currentSelection = sessionSnap.projectionsBySession?.[sessionId]?.values?.modelSelection?.next
  const quotaSource = services.runtimeQuota ?? EMPTY_QUOTA_STORE
  const quotaRemote = useSyncExternalStore(
    useCallback((listener: () => void) => quotaSource.subscribe(listener), [quotaSource]),
    () => quotaSource.getSnapshot(),
  )

  // 新会话默认是空白对话；只有用户明确切到「接续当前会话」才走交接（生成「交接 · 原会话标题」）。
  const [mode, setMode] = useState<'blank' | 'handoff'>('blank')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [error, setError] = useState<string>()
  const [snapshot, setSnapshot] = useState<ProjectBoardSnapshot>()
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string>()
  const [reload, setReload] = useState(0)
  const [quotaByRuntime, setQuotaByRuntime] = useState<Record<string, RuntimeQuotaSnapshotLite>>({})

  useEffect(() => {
    if (quotaRemote === undefined) {
      setQuotaByRuntime({})
      return
    }
    let active = true
    void Promise.resolve(quotaRemote.quota('all', false)).then(raw => {
      if (!active) return
      const mapped: Record<string, RuntimeQuotaSnapshotLite> = {}
      for (const item of unwrapQuotaResponse(raw)) {
        if (item && typeof item.runtimeId === 'string') mapped[item.runtimeId] = item
      }
      setQuotaByRuntime(mapped)
    }, () => {})
    return () => { active = false }
  }, [quotaRemote])

  useEffect(() => {
    if (workspaceId === undefined) {
      setSnapshot(undefined)
      setLoading(false)
      setLoadError(undefined)
      return
    }
    let active = true
    setLoading(true)
    setLoadError(undefined)
    void services.api.read(workspaceId, '', true).then(next => {
      if (!active) return
      setSnapshot(next)
      setLoading(false)
    }, reason => {
      if (!active) return
      setSnapshot(undefined)
      setLoadError(errorMessage(reason))
      setLoading(false)
    })
    return () => { active = false }
  }, [workspaceId, services.api, reload])

  const folder: ProjectBoardFolder | undefined = snapshot === undefined
    ? undefined
    : snapshot.settings?.mode === 'single'
      ? snapshot.folders.find(candidate => candidate.folder === '.') ?? snapshot.folders[0]
      : snapshot.folders.find(candidate => candidate.members.includes(sessionId))
        ?? (cwd === undefined ? undefined : [...snapshot.folders]
          .filter(candidate => samePath(candidate.path, cwd) || isPathInside(candidate.path, cwd))
          .sort((left, right) => right.path.length - left.path.length)[0])

  const ready = workspace !== undefined && folder !== undefined && snapshot !== undefined && !loading && loadError === undefined
  const models = snapshot?.models ?? []
  const currentModel = currentSelection?.model === undefined
    ? undefined
    : models.find(item => item.provider === currentSelection.provider && item.model === currentSelection.model)?.label
      ?? currentSelection.model
  const builtinModels = models.filter(model => !CLI_PROVIDERS.has(model.provider))
  const cliGroups = CLI_GROUPS.map(group => ({
    ...group,
    models: models.filter(model => model.provider === group.id),
  }))

  const closeOverlay = (): void => { dismissOverlay?.() }

  const run = async (route?: ProjectModelRoute): Promise<void> => {
    if (busyRef.current || workspace === undefined || folder === undefined) return
    busyRef.current = true
    setBusy(true)
    setError(undefined)
    try {
      closeOverlay()
      if (mode === 'handoff') {
        const sourceTitle = sessionRow?.displayTitle?.trim()
        const created = await services.changeFolderSession(workspace.workspaceId, folder.path, {
          action: 'handoff-session', sourceSessionId: sessionId,
          ...(sourceTitle ? { title: sourceTitle } : {}),
          ...(route === undefined ? {} : { route }),
          saveFile: false, autoSend: false,
        })
        if (!created.sessionId) throw new Error('原生会话已创建，但未能返回会话标识')
        if (created.draftPrompt) services.fillDraftPrompt(created.sessionId, created.draftPrompt)
        services.openSession(created.sessionId)
      } else {
        const created = await services.api.change(workspace.workspaceId, folder.path, {
          action: 'new-session', ...(route === undefined ? {} : { route }),
        })
        if (!created.sessionId) throw new Error('原生会话已创建，但未能返回会话标识')
        services.openSession(created.sessionId)
      }
      setExpanded(null)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const handleHandoff = async (workspaceKey: string, path: string, input: HandoffSessionInput) => {
    const created = await services.changeFolderSession(workspaceKey, path, { action: 'handoff-session', ...input })
    if (!created.sessionId) throw new Error('原生会话已创建，但未能返回会话标识')
    if (!input.autoSend && created.draftPrompt) services.fillDraftPrompt(created.sessionId, created.draftPrompt)
    services.openSession(created.sessionId)
    return {
      sessionId: created.sessionId,
      ...(created.title === undefined ? {} : { title: created.title }),
      ...(created.draftPrompt === undefined ? {} : { draftPrompt: created.draftPrompt }),
      ...(created.handoffFile === undefined ? {} : { handoffFile: created.handoffFile }),
    }
  }

  const degrade = (): ReactNode => (
    <div className="dsh-wp-sp-note" role="note">
      <span>当前会话未关联项目目录，点击管理工作区</span>
      <button type="button" className="dsh-wp-sp-link" onClick={() => services.openWorkspace?.(sessionId)}>打开工作区</button>
    </div>
  )

  if (workspace === undefined) return <div className="dsh-wp-sp-root" aria-label={SESSION_HANDOFF_SECTION_LABEL}>{degrade()}</div>
  if (loading && snapshot === undefined) return <div className="dsh-wp-sp-root" aria-label={SESSION_HANDOFF_SECTION_LABEL}>
    <div className="dsh-wp-sp-note" role="status">正在读取项目…</div>
  </div>
  if (loadError !== undefined) return <div className="dsh-wp-sp-root" aria-label={SESSION_HANDOFF_SECTION_LABEL}>
    <div className="dsh-wp-sp-note" role="alert">
      <span>{loadError}</span>
      <button type="button" className="dsh-wp-sp-link" onClick={() => setReload(value => value + 1)}>重试</button>
    </div>
  </div>
  if (snapshot === undefined || folder === undefined) return <div className="dsh-wp-sp-root" aria-label={SESSION_HANDOFF_SECTION_LABEL}>{degrade()}</div>

  const selectMode = (next: 'blank' | 'handoff'): void => {
    if (busy) return
    setMode(next)
    setExpanded(null)
    setError(undefined)
  }

  return (
    <div className="dsh-wp-sp-root" aria-label={SESSION_HANDOFF_SECTION_LABEL}
      data-presentation={presentation ?? 'docked'}>
      <div className="dsh-wp-sp-segment" role="group" aria-label="新建方式">
        <button type="button" className="dsh-wp-sp-seg-btn" aria-pressed={mode === 'blank'} disabled={busy}
          onClick={() => selectMode('blank')}>空白对话</button>
        <button type="button" className="dsh-wp-sp-seg-btn" aria-pressed={mode === 'handoff'} disabled={busy}
          onClick={() => selectMode('handoff')}>
          接续当前会话
          <Tooltip label="提取最近核心对话与已核验项目文件，预填到同项目新会话">
            <span className="dsh-wp-sp-info" aria-hidden="true">ⓘ</span>
          </Tooltip>
        </button>
      </div>

      <div className="dsh-wp-sp-group">内置与当前模型</div>
      <div className="dsh-wp-sp-row" data-session-panel-row="">
        <button type="button" data-row-part="body" className="dsh-wp-sp-body" disabled={busy || !ready}
          onClick={() => void run()}>
          <span data-row-part="icon" aria-hidden="true">◈</span>
          <span data-row-part="content">沿用当前模型</span>
        </button>
        {currentModel !== undefined && <span data-row-part="trailing" className="dsh-wp-sp-trailing">
          <span className="dsh-wp-sp-trailing-text" title={currentModel}>{currentModel}</span>
        </span>}
      </div>
      <div className="dsh-wp-sp-row" data-session-panel-row="">
        <button type="button" data-row-part="body" className="dsh-wp-sp-body"
          disabled={busy || !ready || builtinModels.length === 0}
          aria-expanded={expanded === 'builtin'}
          onClick={() => setExpanded(expanded === 'builtin' ? null : 'builtin')}>
          <span data-row-part="icon" aria-hidden="true">◫</span>
          <span data-row-part="content">选择其他内置模型…</span>
          <span className="dsh-wp-sp-chevron" aria-hidden="true">›</span>
        </button>
      </div>
      {expanded === 'builtin' && <div className="dsh-wp-sp-models" role="group" aria-label="内置模型">
        {builtinModels.map(model => (
          <button type="button" key={`${model.provider}:${model.model}`} className="dsh-wp-sp-model" disabled={busy}
            onClick={() => void run(routeOf(model))}>{model.label}</button>
        ))}
      </div>}

      <div className="dsh-wp-sp-group">外部 CLI 运行时</div>
      {cliGroups.map(group => {
        const available = group.models.length > 0
        const defaultModel = group.models[0]
        const isExpanded = expanded === group.id
        const quotaHint = available && group.runtimeId !== undefined
          ? formatInlineQuota(quotaByRuntime[group.runtimeId])
          : undefined
        return <div key={group.id}>
          <div className={`dsh-wp-sp-row${available ? '' : ' dsh-wp-sp-disabled'}`} data-session-panel-row="">
            <button type="button" data-row-part="body" className="dsh-wp-sp-body"
              disabled={!available || busy || !ready}
              aria-label={available ? group.name : `${group.name} 未启用`}
              onClick={() => { if (defaultModel) void run(routeOf(defaultModel)) }}>
              <span data-row-part="icon"><RuntimeIcon provider={group.id} /></span>
              {quotaHint !== undefined
                ? <span data-row-part="lines">
                    <span data-row-part="content">{group.name}</span>
                    <span data-row-part="detail" className="dsh-wp-sp-quota" data-tone={quotaHint.tone}>{quotaHint.text}</span>
                  </span>
                : <span data-row-part="content">{group.name}</span>}
            </button>
            <span data-row-part="trailing" className="dsh-wp-sp-trailing">
              <span className="dsh-wp-sp-trailing-text" title={available ? defaultModel!.label : '未启用'}>
                {available ? defaultModel!.label : '未启用'}
              </span>
            </span>
            {available && group.models.length > 1 && <button type="button" className="dsh-wp-sp-expand"
              aria-label={`展开 ${group.name} 的模型`} aria-expanded={isExpanded}
              onClick={() => setExpanded(isExpanded ? null : group.id)}>›</button>}
          </div>
          {available && isExpanded && <div className="dsh-wp-sp-models" role="group" aria-label={`${group.name} 模型`}>
            {group.models.map(model => (
              <button type="button" key={`${model.provider}:${model.model}`} className="dsh-wp-sp-model" disabled={busy}
                onClick={() => void run(routeOf(model))}>{model.label}</button>
            ))}
          </div>}
        </div>
      })}

      {error !== undefined && <p role="alert" className="dsh-wp-sp-error">{error}</p>}

      <div className="dsh-wp-sp-footer">
        <button type="button" disabled={busy || !ready} onClick={() => {
          closeOverlay()
          const req: HandoffModalRequest = {
            api: services.api,
            workspaceId: workspace.workspaceId,
            folder: folder.folder,
            path: folder.path,
            source: { id: sessionId, title: sessionTitle },
            handoff: handleHandoff,
          }
          if (openHandoffModal !== undefined) openHandoffModal(req)
          else fallbackModalHost().open(req)
        }}>
          高级接续选项…
        </button>
        <button type="button" disabled={busy || !ready || services.openSplit === undefined} onClick={() => {
          closeOverlay()
          const records = (workspace.sessionIds ?? []).map(id => ({
            id, title: sessionSnap.byId?.[id]?.displayTitle?.trim() || '新对话',
          }))
          services.openSplit?.(workspace.workspaceId, folder.path, records, sessionId)
        }}>双列对照</button>
      </div>
    </div>
  )
}

/**
 * 注册会话面板分栏；关闭 multiProject 时由上层 disposer 完整卸载。
 */
export function mountSessionPanelHandoff(
  slots: ClientSlotsService,
  services: SessionPanelHandoffServices,
): () => void {
  const modalHost = createHandoffModalHost()
  const offSlot = slots.inject('conversation.session.panel.section', () => {
    const options = {
      name: 'conversation.session.panel.section',
      id: SESSION_HANDOFF_SECTION_ID,
      order: SESSION_HANDOFF_SECTION_ORDER,
      label: () => SESSION_HANDOFF_SECTION_LABEL,
      inject: (sessionId: string) => ({ sessionId }),
    } as unknown as ClientSlotRegistration
    return slots.register<SessionPanelHandoffSlotProps>(options,
      props => guarded(SESSION_HANDOFF_SECTION_LABEL,
        <SessionPanelHandoffView {...props} services={services} openHandoffModal={modalHost.open} />))
  })
  return () => {
    offSlot()
    modalHost.dispose()
  }
}
