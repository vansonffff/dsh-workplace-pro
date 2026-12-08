import { readdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session } from '@deepseek-ai/dsh-session'
import type { SessionEvent, TurnEndReason } from '@deepseek-ai/dsh-session/types'
import { ReasoningEffortId, type UserMessage } from '@deepseek-ai/dsh-llm'
import type { WorkspaceRegistryFace } from './dirs-store.ts'
import { DirsStoreError } from './dirs-store.ts'
import { bindFolderSession, explicitlyRegisteredFolders, findProjectLead, listFolderSessions, projectMemberIds, projectEntries, projectFoldersWithRecords, projectIdentity, readProjectLead, readProjectRoleKeys, readProjectWork, reattachProject, registeredProjects, registerProjectFolder, saveProjectEntry, saveProjectLead, saveProjectWork, saveWorkspaceProjectMode, workspaceProjectMode } from './dirs-config.ts'
import { fencedProjectTarget, resolveWorkspaceFolder } from './project-fence.ts'
import { projectTaskSyncKey, WORKSPACE_ROOT_FOLDER } from './project-board-types.ts'
import type { ProjectActivity, ProjectBoardFolder, ProjectBoardSnapshot, ProjectCalendarEvent, ProjectFile, ProjectTask, ProjectTaskState, ProjectSyncResult, WorkspaceProjectSettings } from './project-board-types.ts'
import { ProjectCalendarSync } from './project-calendar-sync.ts'
import { folderSessionCreator } from './folder-session-host.ts'
import { ProjectDidaSync, DIDA_UNAVAILABLE } from './project-dida-sync.ts'
import { claimProjectCallback, listAllProjectLeads, queuedProjectCallbacks, readLocatedProjectWork, readProjectOrchestration, saveProjectOrchestration, takeQueuedProjectCallback } from './dirs-config.ts'
import type { ProjectLeadMode, ProjectModelRoute, ProjectOrchestration, ProjectOrchestrationChange } from './project-board-types.ts'
import { callbackContext, collectProjectArtifacts, delegationBrief, expectedProjectArtifacts, orchestrationPrompt, steerProjectAgent, type RuntimeCatalogSummary } from './project-orchestration.ts'
import { buildSessionHandoffPacket, handoffDraftPrompt, saveHandoffMarkdown } from './session-handoff.ts'
import type { HandoffMessageLike, SessionHandoffRequest, SessionHandoffResult } from './session-handoff.ts'

type Workspace = ReturnType<WorkspaceRegistryFace['list']>[number]
type Route = ProjectModelRoute
type LaunchRequest = {
  id: string; title: string; source: 'manual' | 'delegated'; route?: Route; brief?: string; targetSessionId?: string
  parentMainSessionId?: string; expectedArtifacts?: string[]
}
type TaskRecord = ProjectTask & Omit<LaunchRequest, 'id' | 'title'> & {
  delivered?: boolean; callbackRequestId?: string; callbackQueued?: boolean
}
type Record = TaskRecord | { id: string; kind: 'root'; sessionId: string } | { id: string; kind: 'acceptance'; revision: number } | { id: 'roles'; kind: 'roles'; keys?: string[] }
interface TeamTask { id: string; subject: string; revision: number; status: 'pending' | 'in_progress' | 'completed'; ownerId?: string }
interface Selection { provider?: string; model: string }
interface Projections { agentTeam?: { enabled: boolean; tasks: TeamTask[]; failure?: unknown }; modelSelection?: { next?: Selection | null } }
interface Observation { projections?: { values: Projections }; [Symbol.dispose](): void }
interface SessionController {
  create(input: { workspaceId: string; sessionId: string }): Promise<{ sessionId: string }>
  resolveAgent(id: string): Promise<{ agent: Agent } | { error: unknown }>
  rename(input: { sessionId: string; title: string }): Promise<unknown>
  selectModel(input: Route & { sessionId: string }): Promise<unknown>
  prompt(input: { sessionId: string; requestId: string; content: [{ type: 'text'; text: string }] }, signal: AbortSignal): Promise<unknown>
  modelCatalog(): Promise<{
    groups: {
      id: string
      name?: string
      models: {
        id: string
        name?: string
        reasoning?: { efforts?: { id: string; name?: string }[]; defaultEffort?: string }
      }[]
    }[]
  }>
}

async function projectDirectory(workspace: Workspace, path: string): Promise<{ path: string; folder: string }> {
  const target = await resolveWorkspaceFolder(workspace.path, path)
  if (target === undefined) throw new DirsStoreError('forbidden', '请选择主工作区根目录或其现有子文件夹')
  return target
}

function field(input: { [key: string]: unknown }, key: string, limit = 512): string {
  const value = input[key]
  if (typeof value !== 'string' || value.trim() === '' || value.length > limit) {
    throw new DirsStoreError('invalid', `无效的 ${key}`)
  }
  return value.trim()
}

function errorText(error: unknown): string { return error instanceof Error ? error.message : String(error) }
const acceptanceKey = (root: string, task: string) => `accept:${JSON.stringify([root, task])}`
const states = new Set(['todo', 'active', 'review', 'done'])
const dispatchRequestPrefix = 'workplace-delegate-'
const callbackReplyLimit = 24_000

function orchestrationChange(input: { [key: string]: unknown }): ProjectOrchestrationChange {
  const { leadMode, confirmBeforeDispatch, autoCallback, defaultRoutes } = input
  if (leadMode !== undefined && leadMode !== 'work' && leadMode !== 'lead') throw new DirsStoreError('invalid', '无效的主会话模式')
  if (confirmBeforeDispatch !== undefined && typeof confirmBeforeDispatch !== 'boolean') throw new DirsStoreError('invalid', '派发前确认须为布尔值')
  if (autoCallback !== undefined && typeof autoCallback !== 'boolean') throw new DirsStoreError('invalid', '自动回流须为布尔值')
  if (defaultRoutes === undefined || defaultRoutes === null) return { leadMode, confirmBeforeDispatch, autoCallback, defaultRoutes }
  if (typeof defaultRoutes !== 'object' || Array.isArray(defaultRoutes) || Object.keys(defaultRoutes).length > 20) {
    throw new DirsStoreError('invalid', '默认路由须为最多 20 项的对象')
  }
  const routes = Object.entries(defaultRoutes).map(([rawKind, value]) => {
    const kind = rawKind.trim()
    if (!kind || kind.length > 40 || /[\x00-\x1f\x7f]/.test(kind) || !value || typeof value !== 'object' || Array.isArray(value)) {
      throw new DirsStoreError('invalid', '无效的任务场景或分流规则')
    }
    const rawDispatch = (value as { dispatchMode?: unknown }).dispatchMode
    if (rawDispatch !== undefined && rawDispatch !== 'session' && rawDispatch !== 'subagent') {
      throw new DirsStoreError('invalid', '执行方式须为独立会话或子代理')
    }
    const dispatchMode: ProjectModelRoute['dispatchMode'] = rawDispatch
    return [kind, {
      provider: field(value as { [key: string]: unknown }, 'provider', 128),
      model: field(value as { [key: string]: unknown }, 'model', 128),
      reasoningEffort: optionalText(value as { [key: string]: unknown }, 'reasoningEffort', 128),
      ...(dispatchMode ? { dispatchMode } : {}),
    } satisfies ProjectModelRoute] as const
  })
  return { leadMode, confirmBeforeDispatch, autoCallback, defaultRoutes: Object.fromEntries(routes) }
}

function calendarDate(value: string): string {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value) : new Date(NaN)
  if (!Number.isFinite(time.getTime()) || time.toISOString().slice(0, 10) !== value) {
    throw new DirsStoreError('invalid', '请输入有效的日期')
  }
  return value
}

function optionalText(input: { [key: string]: unknown }, key: string, limit: number): string | undefined {
  return input[key] === undefined || input[key] === '' ? undefined : field(input, key, limit)
}

function itemId(input: { [key: string]: unknown }): string {
  const id = field(input, 'id', 95)
  if (!/^[a-zA-Z0-9_-]{8,95}$/.test(id)) throw new DirsStoreError('invalid', '无效的记录标识')
  return id
}

/**
 * 已在项目里的任务记录标识。
 *
 * 手动任务是 UUID，主会话交办的任务是 `launch:<key>`，两者都可能带冒号；这里只用于
 * 「按 id 定位已有记录」的窄口操作，新建记录的 `itemId` 仍保持严格字符集。
 */
function taskRecordId(input: { [key: string]: unknown }): string {
  const id = field(input, 'id', 95)
  if (!/^[a-zA-Z0-9_:-]{8,95}$/.test(id)) throw new DirsStoreError('invalid', '无效的任务标识')
  return id
}

function syncResult(projectId: string, item: string, method: 'calendar' | 'dida', target: string, result: { ok: boolean; message: string; targetLabel?: string }) {
  saveProjectEntry(projectId, 'sync-result', { id: JSON.stringify([item, method, target]), item, method, target, at: new Date().toISOString(), ...result })
}

function activity(projectId: string, kind: ProjectActivity['kind'], title: string, target?: string) {
  saveProjectEntry(projectId, 'activity', { id: crypto.randomUUID(), kind, title, at: new Date().toISOString(), target } satisfies ProjectActivity)
}

const providerAliases: { [key: string]: string } = {
  codex: 'codex-runtime',
  'codex-cli': 'codex-runtime',
  'openai-codex': 'codex-runtime',
  'codex-runtime': 'codex-runtime',
  agy: 'agy-runtime',
  antigravity: 'agy-runtime',
  'agy-cli': 'agy-runtime',
  'agy-runtime': 'agy-runtime',
  workbuddy: 'workbuddy-runtime',
  codebuddy: 'workbuddy-runtime',
  'workbuddy-cli': 'workbuddy-runtime',
  'workbuddy-runtime': 'workbuddy-runtime',
}

function normalizeProvider(raw: string, catalogProviders: string[]): string {
  const trimmed = raw.trim()
  if (catalogProviders.includes(trimmed)) return trimmed
  const lower = trimmed.toLowerCase()
  const exactInsensitive = catalogProviders.find(candidate => candidate.toLowerCase() === lower)
  if (exactInsensitive) return exactInsensitive
  const aliased = providerAliases[lower]
  if (aliased && (catalogProviders.length === 0 || catalogProviders.includes(aliased))) return aliased
  return aliased ?? trimmed
}

export class ProjectBoardHost {
  private launching = new Map<string, { fingerprint: string; pending: Promise<string> }>()
  private readonly delegatedTurns = new WeakMap<Session, { requests: Set<string>; reply: string }>()
  private readonly flushing = new Set<string>()
  private cachedRuntimes: RuntimeCatalogSummary[] = []
  private catalogRefreshAt = 0
  private catalogLoading?: Promise<void>
  private disposed = false
  private calendar: ProjectCalendarSync
  private dida: ProjectDidaSync

  constructor(
    private readonly ctx: Context,
    private readonly registry: WorkspaceRegistryFace,
    options?: { magpieGatewayEnabled?: () => boolean },
  ) {
    this.calendar = new ProjectCalendarSync(ctx)
    this.dida = new ProjectDidaSync(ctx, options?.magpieGatewayEnabled)
  }

  private controller(): SessionController | undefined { return this.ctx.get('sessionController') as SessionController | undefined }

  private refreshRuntimeCatalog(force = false): void {
    const controller = this.controller()
    if (typeof controller?.modelCatalog !== 'function') return
    const now = Date.now()
    if (!force && (this.catalogLoading || (this.cachedRuntimes.length > 0 && now - this.catalogRefreshAt < 30_000))) return
    this.catalogLoading = controller.modelCatalog().then(catalog => {
      if (this.disposed) return
      this.cachedRuntimes = (catalog?.groups ?? [])
        .map(group => ({ provider: group.id, models: group.models.map(item => item.id).filter(Boolean) }))
        .filter(group => group.provider && group.models.length > 0)
      this.catalogRefreshAt = Date.now()
    }).catch(() => {}).finally(() => { this.catalogLoading = undefined })
  }

  private roles(workspaceId: string): ProjectBoardSnapshot['roles'] {
    const roles = this.ctx.get('workplaceSubagentRoles') as { list(workspaceId: string): ProjectBoardSnapshot['roles'] } | undefined
    return roles?.list(workspaceId) ?? []
  }

  private workspace(workspaceId: string): Workspace {
    const workspace = this.registry.list().find(row => row.id === workspaceId)
    if (!workspace) throw new DirsStoreError('not-found', '找不到工作区')
    return workspace
  }

  dispose(): void { this.disposed = true }

  private activeLead(sessionId: string) {
    const lead = findProjectLead(sessionId)
    if (!lead) return undefined
    const workspace = this.registry.list().find(row => row.id === lead.workspaceId)
    return workspace?.sessionIds?.includes(sessionId) ? { ...lead, workspace } : undefined
  }

  setLeadMode(sessionId: string, leadMode: ProjectLeadMode): void {
    const lead = this.activeLead(sessionId)
    if (!lead) throw new DirsStoreError('forbidden', '请在项目主会话运行此命令。可先到项目总览设置主会话。')
    saveProjectOrchestration(lead.workspaceId, lead.folder, { leadMode })
    if (leadMode === 'lead') this.refreshRuntimeCatalog(true)
  }

  leadPrompt(sessionId: string): string {
    const lead = this.activeLead(sessionId)
    if (!lead) return ''
    const settings = readProjectOrchestration(lead.workspaceId, lead.folder)
    if (settings.leadMode === 'lead') this.refreshRuntimeCatalog(false)
    return orchestrationPrompt(settings, lead.strictRoles, this.cachedRuntimes)
  }

  /** 源会话的消息列表；宿主无会话服务或读取失败时安全回退为空列表。 */
  private sessionMessages(sessionId: string): HandoffMessageLike[] {
    interface SessionFace { deriveMessages(): unknown }
    try {
      const holder = this.ctx as unknown as {
        sessions?: { get(id: string): SessionFace | undefined }
        get?(name: string): unknown
      }
      const store = holder.sessions ?? (typeof holder.get === 'function'
        ? holder.get('sessions') as { get(id: string): SessionFace | undefined } | undefined
        : undefined)
      const derived = store?.get(sessionId)?.deriveMessages()
      return Array.isArray(derived) ? derived as HandoffMessageLike[] : []
    } catch { return [] }
  }

  /** 当前会话所在的项目文件夹（single 模式固定为根项目）。 */
  private async handoffTarget(agent: Agent): Promise<{ workspace: Workspace; folder: string; directory: string; project: string }> {
    const sessionId = agent.session.id
    const workspace = this.registry.list().find(row => row.sessionIds?.includes(sessionId))
    if (!workspace) throw new DirsStoreError('forbidden', '请在项目内的会话运行此命令。')
    const mode = workspaceProjectMode(workspace.id)
    const folder = mode === 'single' ? WORKSPACE_ROOT_FOLDER
      : [...explicitlyRegisteredFolders(workspace.id), ...projectFoldersWithRecords(workspace.id)]
        .filter(name => name !== WORKSPACE_ROOT_FOLDER)
        .find(name => listFolderSessions(workspace.id, name).includes(sessionId))
    if (folder === undefined) throw new DirsStoreError('forbidden', '当前会话未关联项目目录，请先到项目总览绑定。')
    const project = await resolveWorkspaceFolder(workspace.path, resolve(workspace.path, folder))
    if (!project || project.folder !== folder) throw new DirsStoreError('forbidden', '项目目录关联已变化，请先更新项目目录')
    const cwd = agent.session.header?.cwd
    const current = typeof cwd === 'string' ? await resolveWorkspaceFolder(workspace.path, cwd).catch(() => undefined) : undefined
    return { workspace, folder, project: project.path, directory: current?.path ?? project.path }
  }

  /**
   * 把源会话的核心内容交接给同项目的新会话：生成纪要、（可选）落盘、
   * 创建并重命名新会话、（可选）切模型与自动发送交接提示。
   */
  async handoffSession(input: SessionHandoffRequest): Promise<SessionHandoffResult> {
    const workspace = this.workspace(input.workspaceId)
    if (!workspace.sessionIds?.includes(input.sourceSessionId)) {
      throw new DirsStoreError('forbidden', '只能交接这个工作区的原生会话')
    }
    const project = await resolveWorkspaceFolder(workspace.path, resolve(workspace.path, input.folder))
    if (!project || project.folder !== input.folder) throw new DirsStoreError('forbidden', '项目目录关联已变化，请先更新项目目录')
    const target = await projectDirectory(workspace, input.directory)
    const controller = this.controller()
    const workingDirectory = this.ctx.get('workingDirectory') as { set(agent: Agent, path: string): Promise<string> } | undefined
    if (typeof controller?.create !== 'function' || typeof workingDirectory?.set !== 'function') {
      throw new DirsStoreError('invalid', '宿主未提供创建项目会话的接口')
    }
    const packet = await buildSessionHandoffPacket(this.sessionMessages(input.sourceSessionId), {
      projectPath: project.path,
      sessionId: input.sourceSessionId,
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.note === undefined ? {} : { note: input.note }),
    })
    const handoffFile = input.saveFile === false ? undefined : await saveHandoffMarkdown(project.path, packet.markdown)
    const draftPrompt = handoffDraftPrompt(handoffFile, packet.markdown, input.note)
    const title = `交接 · ${packet.title}`.slice(0, 120)
    const signal = new AbortController().signal
    const created = await controller.create({ workspaceId: workspace.id, sessionId: crypto.randomUUID() })
    const sessionId = created.sessionId
    const resolved = await controller.resolveAgent(sessionId)
    if ('error' in resolved) throw new DirsStoreError('conflict', '宿主无法打开交接后的新会话')
    await workingDirectory.set(resolved.agent, target.path)
    if (!(workspaceProjectMode(workspace.id) === 'single' && project.folder === WORKSPACE_ROOT_FOLDER)
      && !bindFolderSession(workspace.id, project.folder, sessionId)) {
      throw new DirsStoreError('conflict', '新会话已关联其他目录，请先解除原关联')
    }
    if (typeof controller.rename === 'function') await controller.rename({ sessionId, title }).catch(() => undefined)
    if (input.route !== undefined) {
      const route = await this.resolveDelegatedRoute(controller, input.route)
      await this.selectDelegatedModel(controller, resolved.agent, route, signal)
    }
    if (input.autoSend) {
      await controller.prompt({
        sessionId, requestId: 'workplace-handoff-' + crypto.randomUUID(),
        content: [{ type: 'text', text: draftPrompt }],
      }, signal)
    }
    activity(projectIdentity(workspace.id, project.folder), 'task', `交接会话 · ${title}`, sessionId)
    return { sessionId, title, draftPrompt, ...(handoffFile === undefined ? {} : { handoffFile }) }
  }

  /** `/handoff` 命令入口：按当前会话所在项目发起交接。 */
  async handoffFromAgent(agent: Agent, rawInput = ''): Promise<SessionHandoffResult> {
    const { workspace, folder, directory } = await this.handoffTarget(agent)
    const note = rawInput.trim()
    return this.handoffSession({
      workspaceId: workspace.id, folder, directory, sourceSessionId: agent.session.id,
      ...(note === '' ? {} : { note }), saveFile: true, autoSend: false,
    })
  }

  private delegatedRequest(message: UserMessage): string | undefined {
    const { source } = message
    if (source.kind === 'user' && 'rpcId' in source && typeof source.rpcId === 'string' && source.rpcId.startsWith(dispatchRequestPrefix)) {
      return source.rpcId
    }
  }

  claimDelegatedMessage(session: Session, message: UserMessage): void {
    const id = this.delegatedRequest(message)
    if (!id || this.disposed) return
    const turn = this.delegatedTurns.get(session) ?? { requests: new Set<string>(), reply: '' }
    turn.requests.add(id)
    this.delegatedTurns.set(session, turn)
  }

  async discardDelegatedMessage(session: Session, message: UserMessage): Promise<void> {
    const id = this.delegatedRequest(message)
    if (id && !this.disposed) await this.completeDelegation(session.id, id, '', { kind: 'aborted', reason: { kind: 'user' } })
  }

  async sessionEvent(session: Session, event: SessionEvent): Promise<void> {
    if (this.disposed) return
    if (event.type === 'turn/start') this.delegatedTurns.delete(session)
    if (event.type === 'user/message') {
      this.claimDelegatedMessage(session, event.data)
      return
    }
    const turn = this.delegatedTurns.get(session)
    if (!turn) return
    if (event.type === 'assistant/message') {
      const text = event.data.message.content.filter(block => block.type === 'text').map(block => block.text).join('\n').trim()
      if (text) turn.reply = text.length <= callbackReplyLimit ? text
        : text.slice(0, 4000) + '\n…\n' + text.slice(4000 - callbackReplyLimit)
    }
    if (event.type !== 'turn/end') return
    this.delegatedTurns.delete(session)
    await Promise.all([...turn.requests].map(id => this.completeDelegation(session.id, id, turn.reply, event.data.reason)))
  }

  private async completeDelegation(sessionId: string, requestId: string, reply: string, reason: TurnEndReason): Promise<void> {
    const success = reason.kind === 'completed'
    const diagnostic = success ? undefined : `独立会话结束（${reason.kind}）${reason.kind === 'error' ? '：' + reason.error.message.slice(0, 500) : ''}`
    const summary = reply.length > 1600 ? reply.slice(0, 1600) + '…' : reply || diagnostic || '本轮没有可回流的助手文本。'
    const claimed = claimProjectCallback<TaskRecord>(sessionId, requestId, summary)
    if (!claimed) return
    const workspace = this.registry.list().find(row => row.id === claimed.workspaceId)
    const target = workspace && await resolveWorkspaceFolder(workspace.path, resolve(workspace.path, claimed.folder)).catch(() => undefined)
    const files = target?.folder === claimed.folder ? await collectProjectArtifacts(target.path, reply, claimed.record.expectedArtifacts) : []
    // 派发答复与结束事件可能交错，文件检查后重读，保留用户已作的状态修改。
    const current = readLocatedProjectWork<TaskRecord>(claimed.rowId)
    if (!current || current.record.callbackRequestId !== requestId) return
    const task = current.record
    if (task.state === 'active') task.state = success ? 'review' : 'todo'
    task.error = diagnostic
    task.artifactsJson = current.folder === claimed.folder ? files : []
    const parent = task.parentMainSessionId
    const lead = parent && this.activeLead(parent)
    const eligible = lead && parent !== sessionId && lead.workspaceId === current.workspaceId && lead.folder === current.folder
      && projectMemberIds(lead.workspaceId, lead.folder, lead.workspace.sessionIds).includes(sessionId)
      && readProjectOrchestration(lead.workspaceId, lead.folder).autoCallback
    task.callbackQueued = eligible ? true : undefined
    saveProjectWork(current.workspaceId, current.folder, task)
    if (task.callbackQueued && parent && !this.disposed) {
      const resolved = await this.controller()?.resolveAgent(parent)
      if (resolved && 'agent' in resolved) await this.flushCallbacks(resolved.agent)
    }
  }

  async flushCallbacks(agent: Agent): Promise<void> {
    const parent = agent.session.id
    if (this.disposed || this.flushing.has(parent) || agent.status !== 'idle') return
    const lead = this.activeLead(parent)
    if (!lead || !readProjectOrchestration(lead.workspaceId, lead.folder).autoCallback) return
    const queued = queuedProjectCallbacks<TaskRecord>(parent)
      .filter(item => item.workspaceId === lead.workspaceId && item.folder === lead.folder)
    if (!queued.length) return
    this.flushing.add(parent)
    try {
      const target = await resolveWorkspaceFolder(lead.workspace.path, resolve(lead.workspace.path, lead.folder))
      if (!target || target.folder !== lead.folder) return
      const receipts = []
      for (const item of queued) {
        const task = item.record
        if (!task.sessionId || !projectMemberIds(lead.workspaceId, lead.folder, this.workspace(lead.workspaceId).sessionIds).includes(task.sessionId)) continue
        const files = await collectProjectArtifacts(target.path, '', task.artifactsJson)
        receipts.push({ item, text: callbackContext(task, target.path, files) })
      }
      const currentLead = this.activeLead(parent)
      if (this.disposed || agent.status !== 'idle' || currentLead?.workspaceId !== lead.workspaceId || currentLead.folder !== lead.folder
        || !readProjectOrchestration(lead.workspaceId, lead.folder).autoCallback
        || typeof agent.inject !== 'function' || typeof agent.steer !== 'function') return
      const accepted = receipts.filter(({ item }) => takeQueuedProjectCallback(item.rowId))
      if (!accepted.length) return
      try {
        steerProjectAgent(agent, accepted.map(receipt => receipt.text).join('\n\n'),
          '请向用户汇报已收到的项目任务回执，保留已验证的文件链接。仅作汇报及提出验收建议，不向任何会话或子代理追加派发。')
      } catch (error) {
        for (const { item } of accepted) {
          const current = readLocatedProjectWork<TaskRecord>(item.rowId)
          if (current) saveProjectWork(current.workspaceId, current.folder, { ...current.record, callbackQueued: true })
        }
        throw error
      }
    } finally {
      this.flushing.delete(parent)
    }
  }

  private async projections(id: string): Promise<Projections> {
    const query = this.ctx.get('sessionQuery') as { observeSession(id: string): Promise<Observation> } | undefined
    if (typeof query?.observeSession !== 'function') return {}
    const observation = await query.observeSession(id)
    try { return observation.projections?.values ?? {} }
    finally { observation[Symbol.dispose]() }
  }

  private model(id: string): Promise<string | undefined> {
    return this.projections(id).then(({ modelSelection }) => modelSelection?.next?.model, () => undefined)
  }

  private async folder(workspace: Workspace, folder: string, path: string, detail: boolean, archived = false): Promise<ProjectBoardFolder> {
    const configured = readProjectLead(workspace.id, folder)
    const records = readProjectWork<Record>(workspace.id, folder)
    const archivedIds = archived ? new Set([...listFolderSessions(workspace.id, folder),
      ...records.flatMap(record => ('kind' in record && record.kind !== 'root') || !record.sessionId ? [] : [record.sessionId])]) : undefined
    const members = archivedIds ? [...archivedIds].filter(id => workspace.sessionIds?.includes(id))
      : projectMemberIds(workspace.id, folder, workspace.sessionIds)
    const lead = configured && members.includes(configured.sessionId) ? configured.sessionId : undefined
    const tasks: ProjectTask[] = []
    const rootIds = new Set(lead ? [lead] : [])
    for (const record of records) {
      if ('kind' in record) {
        if (record.kind === 'root' && members.includes(record.sessionId)) rootIds.add(record.sessionId)
      } else {
        const { route: _route, brief: _brief, targetSessionId: _target, expectedArtifacts: _expected, delivered: _delivered,
          callbackRequestId: _request, callbackQueued: _queued, parentMainSessionId, sessionId, childSessionId, ...task } = record
        tasks.push({ ...task, ...(sessionId && members.includes(sessionId) ? { sessionId, childSessionId } : {}),
          ...(parentMainSessionId && members.includes(parentMainSessionId) ? { parentMainSessionId } : {}) })
      }
    }
    const recorded = new Set(tasks.map(task => task.sessionId))
    for (const id of members) {
      if (id !== lead && !recorded.has(id)) tasks.push({ id: `session:${id}`, title: '', source: 'manual', state: 'todo', sessionId: id, implicit: true, dispatchKind: 'manual', callbackPending: 0 })
    }
    let teamEnabled = false
    let teamError: string | undefined
    const subagents = this.ctx.get('subagents') as { listDescendants(id: string): Promise<{ id?: string; parentId: string; mode?: string }[]> } | undefined
    for (const root of rootIds) {
      try {
        const team = (await this.projections(root)).agentTeam
        if (!team) continue
        if (root === lead) teamEnabled = team.enabled
        if (team.failure !== undefined) teamError = '官方 Team 返回了任务读取异常，已显示最近有效的任务。'
        const children = detail && team.tasks.some(task => task.ownerId && task.ownerId !== root)
          && typeof subagents?.listDescendants === 'function' ? await subagents.listDescendants(root).catch(() => []) : []
        for (const item of team.tasks) {
          const child = children.find(entry => entry.id === item.ownerId && entry.mode === 'continuable')
          const accepted = records.some(record => 'kind' in record && record.kind === 'acceptance'
            && record.id === acceptanceKey(root, item.id) && record.revision === item.revision)
          tasks.push({ id: item.id, title: item.subject, source: 'team', teamRoot: root, revision: item.revision, dispatchKind: 'subagent', callbackPending: 0,
            state: item.status === 'completed' ? accepted ? 'done' : 'review' : item.status === 'in_progress' ? 'active' : 'todo',
            sessionId: item.ownerId, ...(child?.id ? { child: { parentSessionId: child.parentId, childSessionId: child.id, mode: 'continuable' } } : {}) })
        }
      } catch (error) { teamError = '读取官方 Team 任务失败：' + errorText(error) }
    }
    if (detail) {
      const namedTasks = tasks.filter(task => !task.implicit)
      // Bound simultaneous Session observations without capping the number of project sessions.
      for (let offset = 0; offset < namedTasks.length; offset += 12) {
        await Promise.all(namedTasks.slice(offset, offset + 12).map(async task => {
          if (task.sessionId) task.model = await this.model(task.sessionId) ?? task.model
        }))
      }
    }
    return { folder, path, members, lead, ...readProjectOrchestration(workspace.id, folder), strictRoles: lead !== undefined && configured?.strictRoles === true,
      roleKeys: readProjectRoleKeys(workspace.id, folder), tasks, teamEnabled, teamError }
  }

  leadsSummary(): { [sessionId: string]: ProjectLeadMode } {
    const byWorkspace = new Map(this.registry.list().map(workspace => [workspace.id, new Set(workspace.sessionIds ?? [])]))
    const result: { [sessionId: string]: ProjectLeadMode } = {}
    for (const row of listAllProjectLeads()) {
      if (byWorkspace.get(row.workspaceId)?.has(row.sessionId)) result[row.sessionId] = row.leadMode
    }
    return result
  }

  async read(workspaceId: string, selected?: string, includeModels = false): Promise<ProjectBoardSnapshot> {
    const workspace = this.workspace(workspaceId)
    const mode = workspaceProjectMode(workspaceId)
    const registered = new Map(registeredProjects(workspaceId).map(project => [project.folder, project.id]))
    const stored = new Set(projectFoldersWithRecords(workspaceId))
    const recognized = new Set([...stored, ...explicitlyRegisteredFolders(workspaceId)])
    const active = new Set(mode === 'single' ? [WORKSPACE_ROOT_FOLDER]
      : mode === 'multiple' ? [...recognized].filter(name => name !== WORKSPACE_ROOT_FOLDER) : [])
    const archived = [...recognized].filter(name => !active.has(name))
    const settings: WorkspaceProjectSettings = { mode, archived: [], candidates: [] }
    const folders: ProjectBoardFolder[] = []
    const directories = await readdir(workspace.path, { withFileTypes: true })
    settings.candidates = directories.filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && !active.has(entry.name))
      .map(entry => ({ folder: entry.name, path: resolve(workspace.path, entry.name) }))
      .sort((a, b) => a.folder.localeCompare(b.folder))
    for (const name of [...new Set([...active, ...archived])].sort((a, b) => a.localeCompare(b))) {
      const target = await projectDirectory(workspace, resolve(workspace.path, name)).catch(() => undefined)
      const projectId = registered.get(name) ?? projectIdentity(workspaceId, name)
      const data = await this.folder(workspace, name, target?.path ?? resolve(workspace.path, name), name === selected && active.has(name), !active.has(name))
      const result = { ...data, projectId, ...(!target ? { missing: true } : {}) }
      if (active.has(name)) folders.push(result)
      else settings.archived.push(result)
    }
    const controller = this.controller()
    const catalog = includeModels && typeof controller?.modelCatalog === 'function' ? await controller.modelCatalog().catch(() => undefined) : undefined
    return {
      folders,
      settings,
      models: (catalog?.groups ?? []).flatMap(group => group.models.map(model => ({
        provider: group.id,
        ...(group.name ? { providerLabel: group.name } : {}),
        model: model.id,
        label: model.name ?? model.id,
        ...(Array.isArray(model.reasoning?.efforts) && model.reasoning.efforts.length > 0
          ? { efforts: model.reasoning.efforts.map(item => ({ id: item.id, name: item.name ?? item.id })) }
          : {}),
        ...(model.reasoning?.defaultEffort ? { defaultEffort: model.reasoning.defaultEffort } : {}),
      }))),
      canCreate: typeof controller?.create === 'function',
      canRestrict: typeof (this.ctx.get('tools') as { guard?: unknown } | undefined)?.guard === 'function',
      roles: this.roles(workspaceId),
    }
  }

  async detail(workspaceId: string, projectId: string, directory?: string) {
    const workspace = this.workspace(workspaceId)
    const project = registeredProjects(workspaceId).find(row => row.id === projectId)
    if (!project) throw new DirsStoreError('not-found', '找不到项目')
    const target = await resolveWorkspaceFolder(workspace.path, resolve(workspace.path, project.folder))
    const path = target && (directory === undefined ? target.path : await fencedProjectTarget(directory, [target.path]))
    if (directory !== undefined && !path) throw new DirsStoreError('forbidden', '目录不在项目内')
    let files: ProjectFile[] = []
    let fileError: string | undefined
    try {
      if (!path) throw new Error('目录不可用')
      const entries = (await readdir(path, { withFileTypes: true }))
        .filter(entry => !entry.name.startsWith('.') && (entry.isFile() || entry.isDirectory()))
        .sort((left, right) => Number(right.isDirectory()) - Number(left.isDirectory()) || left.name.localeCompare(right.name))
      files = await Promise.all(entries.slice(0, 200).map(async entry => {
        const filename = resolve(path, entry.name)
        const info = entry.isFile() ? await stat(filename).catch(() => undefined) : undefined
        return { name: entry.name, path: filename, directory: entry.isDirectory(), modifiedAt: info?.mtime.toISOString() }
      }))
    } catch {
      fileError = '项目目录暂时无法读取'
    }
    return {
      ...readProjectOrchestration(workspace.id, project.folder),
      events: projectEntries<ProjectCalendarEvent>(projectId, 'event'),
      activity: projectEntries<ProjectActivity>(projectId, 'activity').sort((left, right) => right.at.localeCompare(left.at)).slice(0, 75),
      files, fileError, canSyncCalendar: this.calendar.available(),
      syncResults: projectEntries<ProjectSyncResult>(projectId, 'sync-result').sort((left, right) => right.at.localeCompare(left.at)),
      canSyncDida: this.dida.discoverable() && projectMemberIds(workspaceId, project.folder, workspace.sessionIds).length > 0,
    }
  }

  async calendarTargets(workspaceId?: string, projectId?: string) {
    if (workspaceId === undefined || projectId === undefined) return this.calendar.targets()
    const workspace = this.workspace(workspaceId)
    const project = registeredProjects(workspaceId).find(row => row.id === projectId)
    if (!project) throw new DirsStoreError('not-found', '找不到项目')
    return this.dida.targets(await this.didaAgent(workspace, project.folder))
  }

  private async didaAgent(workspace: Workspace, folder: string): Promise<Agent> {
    const members = projectMemberIds(workspace.id, folder, workspace.sessionIds)
    const lead = readProjectLead(workspace.id, folder)?.sessionId
    if (members.length === 0) throw new DirsStoreError('invalid', '项目没有可用于滴答清单的会话')
    if (!this.dida.discoverable()) throw new DirsStoreError('invalid', '宿主的滴答清单工具服务不可用')
    const controller = this.controller()
    if (typeof controller?.resolveAgent !== 'function') throw new DirsStoreError('invalid', '宿主无法打开项目会话')
    const ordered = lead && members.includes(lead) ? [lead, ...members.filter(id => id !== lead)] : members
    for (const id of ordered) {
      const result = await controller.resolveAgent(id).catch(() => undefined)
      if (result && 'agent' in result && this.dida.available(result.agent)) return result.agent
    }
    throw new DirsStoreError('invalid', DIDA_UNAVAILABLE)
  }

  async change(workspaceId: string, path: string, input: { [key: string]: unknown }): Promise<{ sessionId?: string; folder?: string; orchestration?: ProjectOrchestration }> {
    const workspace = this.workspace(workspaceId)
    const action = field(input, 'action')
    const mode = workspaceProjectMode(workspaceId)
    if (action === 'configure') {
      const target = await projectDirectory(workspace, path)
      if (target.folder !== WORKSPACE_ROOT_FOLDER) throw new DirsStoreError('forbidden', '请从原生工作区根目录设置项目模式')
      if (input.mode !== 'single' && input.mode !== 'multiple') throw new DirsStoreError('invalid', '请选择项目模式')
      saveWorkspaceProjectMode(workspaceId, input.mode)
      return {}
    }
    if (action === 'register-project') {
      const target = await projectDirectory(workspace, path)
      if (mode !== 'multiple' || target.folder === WORKSPACE_ROOT_FOLDER || dirname(target.folder) !== '.' || target.folder.startsWith('.')) {
        throw new DirsStoreError('invalid', '请选择多项目工作区的一级子文件夹')
      }
      registerProjectFolder(workspaceId, target.folder)
      return { folder: target.folder }
    }
    if (mode === null) throw new DirsStoreError('invalid', '请先选择工作区项目模式')
    if (action === 'reattach') {
      const projectId = field(input, 'projectId')
      const project = registeredProjects(workspaceId).find(row => row.id === projectId)
      if (!project || resolve(workspace.path, project.folder) !== path) throw new DirsStoreError('not-found', '找不到项目')
      if (await resolveWorkspaceFolder(workspace.path, path)) throw new DirsStoreError('conflict', '原目录仍可用')
      const destination = await projectDirectory(workspace, field(input, 'destination', 4096))
      if (mode !== 'multiple' || project.folder === WORKSPACE_ROOT_FOLDER || destination.folder === WORKSPACE_ROOT_FOLDER) {
        throw new DirsStoreError('forbidden', '当前模式不能重新关联该项目')
      }
      if (!reattachProject(workspaceId, projectId, project.folder, destination.folder)) {
        throw new DirsStoreError('conflict', '目标目录已经关联其他项目记录')
      }
      return { folder: destination.folder }
    }
    const captured = await projectDirectory(workspace, path)
    const target = mode === 'single' ? await projectDirectory(workspace, workspace.path) : captured
    const folder = target.folder
    if (mode === 'multiple' && (folder === WORKSPACE_ROOT_FOLDER
      || ![...projectFoldersWithRecords(workspaceId), ...explicitlyRegisteredFolders(workspaceId)].includes(folder))) {
      throw new DirsStoreError('forbidden', '此目录尚未设为项目')
    }
    const members = () => projectMemberIds(workspaceId, folder, this.workspace(workspaceId).sessionIds)
    const projectId = projectIdentity(workspaceId, folder)
    if (action === 'configure-orchestration') {
      return { orchestration: saveProjectOrchestration(workspaceId, folder, orchestrationChange(input)) }
    }
    if (action === 'new-session') {
      const create = folderSessionCreator(this.ctx)
      if (!create) throw new DirsStoreError('invalid', '当前宿主无法创建项目会话')
      const sessionId = await create(workspaceId, target.path)
      if (!this.workspace(workspaceId).sessionIds?.includes(sessionId) || (mode !== 'single' && !bindFolderSession(workspaceId, folder, sessionId))) {
        throw new DirsStoreError('conflict', '原生会话已创建，项目关联尚未完成')
      }
      return { sessionId }
    }
    if (action === 'save-task') {
      const id = itemId(input)
      const title = field(input, 'title', 200)
      const rawDue = optionalText(input, 'dueDate', 10)
      const dueDate = rawDue === undefined ? undefined : calendarDate(rawDue)
      const sessionId = optionalText(input, 'sessionId', 255)
      if (sessionId && !members().includes(sessionId)) {
        throw new DirsStoreError('forbidden', '请选择本项目的会话')
      }
      const existing = readProjectWork<Record>(workspaceId, folder).find(row => row.id === id)
      if (existing && ('kind' in existing || existing.source !== 'manual')) throw new DirsStoreError('conflict', '该任务由原工作流管理')
      const pendingSession = existing?.delivered !== true && existing?.error ? existing.sessionId : undefined
      if (pendingSession && sessionId !== undefined && pendingSession !== sessionId) throw new DirsStoreError('conflict', '请先恢复未完成的会话创建')
      saveProjectWork(workspaceId, folder, { ...existing, id, title, source: 'manual', state: existing?.state ?? 'todo', dueDate, sessionId: pendingSession ?? sessionId } satisfies TaskRecord)
      if (!existing || existing.title !== title || existing.dueDate !== dueDate || existing.sessionId !== sessionId) {
        activity(projectId, 'task', `${existing ? '更新任务' : '新建任务'} · ${title}`, id)
      }
      return {}
    }
    if (action === 'set-task-due') {
      // 只写到到期日：其余字段（source、state、sessionId、派发与回流字段）原样保留。
      const id = taskRecordId(input)
      const rawDue = optionalText(input, 'dueDate', 10)
      const dueDate = rawDue === undefined ? undefined : calendarDate(rawDue)
      const existing = readProjectWork<Record>(workspaceId, folder).find(row => row.id === id)
      if (!existing || 'kind' in existing) throw new DirsStoreError('not-found', '找不到项目任务')
      if (existing.dueDate === dueDate) return {}
      saveProjectWork(workspaceId, folder, { ...existing, dueDate } satisfies TaskRecord)
      activity(projectId, 'task', `${dueDate ? '设置到期日' : '清除到期日'} · ${existing.title}`, id)
      return {}
    }
    if (action === 'start-task') {
      const id = itemId(input)
      const task = readProjectWork<Record>(workspaceId, folder).find(row => row.id === id)
      if (!task || 'kind' in task || task.source !== 'manual') throw new DirsStoreError('not-found', '找不到可继续的手动任务')
      if (!task.error && task.sessionId && members().includes(task.sessionId)) {
        return { sessionId: task.sessionId }
      }
      const sessionId = await this.launch(workspace, target, { id: `task-${id}`, title: task.title, source: 'manual' }, undefined, id)
      return { sessionId }
    }
    if (action === 'save-event') {
      const id = itemId(input)
      const kind = input.kind
      if (kind !== 'event' && kind !== 'deadline') throw new DirsStoreError('invalid', '请选择事件或期限')
      const title = field(input, 'title', 200)
      const date = calendarDate(field(input, 'date', 10))
      const time = optionalText(input, 'time', 5)
      if (time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new DirsStoreError('invalid', '请输入有效的时间')
      const basis = optionalText(input, 'basis', 2000)
      const existing = projectEntries<ProjectCalendarEvent>(projectId, 'event').find(row => row.id === id)
      const event: ProjectCalendarEvent = { id, kind, title, date, time, basis }
      saveProjectEntry(projectId, 'event', event)
      if (JSON.stringify(existing) !== JSON.stringify(event)) activity(projectId, 'calendar', `${existing ? '更新日程' : '新建日程'} · ${title}`, id)
      return {}
    }
    if (action === 'record-review') {
      const id = itemId(input)
      const title = field(input, 'title', 500)
      if (!projectEntries<ProjectActivity>(projectId, 'activity').some(row => row.id === id)) {
        saveProjectEntry(projectId, 'activity', { id, kind: 'review', title, at: new Date().toISOString() } satisfies ProjectActivity)
      }
      return {}
    }
    if (action === 'sync-calendar' || action === 'sync-dida') {
      const id = field(input, 'id', 512)
      const event = input.item === 'task' ? undefined : projectEntries<ProjectCalendarEvent>(projectId, 'event').find(row => row.id === id)
      const task = input.item === 'task' ? (await this.folder(workspace, folder, target.path, false)).tasks
        .find(row => !row.implicit && row.id === id && row.teamRoot === input.teamRoot) : undefined
      // 会话行落库后标题可能为空：用界面显示的那一个名称兜底，避免把会话 id 写进外部系统。
      const fallbackTitle = optionalText(input, 'title', 200)
      const taskTitle = task?.title?.trim() || fallbackTitle
      const item = event ?? (task && taskTitle ? { id: projectTaskSyncKey(task), title: taskTitle, date: task.dueDate } : undefined)
      if (!item) throw new DirsStoreError('not-found', '找不到项目事项')
      const method = action === 'sync-calendar' ? 'calendar' : 'dida'
      const destination = field(input, method === 'calendar' ? 'calendarId' : 'listId')
      try {
        let targetLabel: string
        if (method === 'calendar') {
          if (!item.date) throw new DirsStoreError('invalid', 'Apple 日历需要日期')
          targetLabel = await this.calendar.sync(projectId, { kind: 'deadline', ...item, date: item.date }, destination)
        } else {
          targetLabel = await this.dida.sync(await this.didaAgent(workspace, folder), projectId, item, destination, task && !task.teamRoot ? id : undefined)
        }
        syncResult(projectId, item.id, method, destination, { ok: true, message: '已同步', targetLabel })
      } catch (error) {
        const targetLabel = projectEntries<ProjectSyncResult>(projectId, 'sync-result')
          .find(record => record.item === item.id && record.method === method && record.target === destination)?.targetLabel
        syncResult(projectId, item.id, method, destination, { ok: false, message: errorText(error), targetLabel })
        throw error
      }
      return {}
    }
    if (action === 'bind' || action === 'lead') {
      const id = field(input, 'sessionId')
      if (!workspace.sessionIds?.includes(id)) throw new DirsStoreError('forbidden', '只能选择本工作区的普通会话')
      if (action === 'bind') {
        if (mode !== 'single' && !bindFolderSession(workspaceId, folder, id)) throw new DirsStoreError('conflict', '会话已关联其他项目')
      } else {
        if (!members().includes(id)) throw new DirsStoreError('forbidden', '请选择本项目已关联的普通会话')
        if (input.strictRoles === true && typeof (this.ctx.get('tools') as { guard?: unknown } | undefined)?.guard !== 'function') {
          throw new DirsStoreError('invalid', '当前宿主无法执行角色限制')
        }
        let keys: string[] | undefined
        if (input.roleKeys !== undefined) {
          const choices = this.roles(workspaceId)
          if (!Array.isArray(input.roleKeys) || input.roleKeys.length === 0
              || !input.roleKeys.every(key => choices.some(role => role.key === key))) {
            throw new DirsStoreError('invalid', '请选择至少一个已启用的工作区 DSH 角色')
          }
          keys = [...new Set<string>(input.roleKeys)]
        }
        saveProjectLead(workspaceId, folder, id, input.strictRoles === true, keys)
      }
      return {}
    }
    if (action === 'enable-team') {
      const lead = readProjectLead(workspaceId, folder)?.sessionId
      if (!lead || !members().includes(lead)) {
        throw new DirsStoreError('invalid', '请先设置项目主会话')
      }
      const resolved = await this.controller()?.resolveAgent(lead)
      const teams = this.ctx.get('agentTeams') as { setEnabled(agent: Agent, enabled: boolean, signal: AbortSignal): Promise<unknown> } | undefined
      if (!resolved || 'error' in resolved || typeof teams?.setEnabled !== 'function') throw new DirsStoreError('invalid', '当前宿主无法启用官方 Team')
      await teams.setEnabled(resolved.agent, true, new AbortController().signal)
      return {}
    }
    if (action === 'create') {
      const id = field(input, 'id')
      const title = field(input, 'title', 200)
      const route = input.provider === undefined && input.model === undefined ? undefined : { provider: field(input, 'provider'), model: field(input, 'model') }
      return { sessionId: await this.launch(workspace, target, { id, title, route, source: 'manual' }) }
    }
    if (action !== 'state') throw new DirsStoreError('invalid', '未知的项目操作')
    const id = field(input, 'id')
    const state = field(input, 'state') as ProjectTaskState
    if (!states.has(state)) throw new DirsStoreError('invalid', '未知的任务状态')
    const current = (await this.folder(workspace, folder, target.path, false)).tasks.find(item => item.id === id && item.teamRoot === input.teamRoot)
    if (!current) throw new DirsStoreError('not-found', '找不到项目任务')
    if (current.source === 'team') {
      if (!current.teamRoot || current.revision === undefined || current.revision !== input.revision
          || !['review', 'done'].includes(current.state) || !['review', 'done'].includes(state)) {
        throw new DirsStoreError('conflict', 'Team 任务已更新或尚未完成，请刷新后再验收')
      }
      saveProjectWork(workspaceId, folder, { id: acceptanceKey(current.teamRoot, id), kind: 'acceptance', revision: state === 'done' ? current.revision : -1 } satisfies Record)
    } else {
      const stored = readProjectWork<TaskRecord>(workspaceId, folder).find(record => record.id === id)
      const { implicit: _implicit, ...task } = current
      // 会话完成事件可能在查询 Team 投影期间更新了这条任务，只覆盖用户明确选择的状态。
      saveProjectWork(workspaceId, folder, { ...task, ...stored, source: current.source, state } satisfies TaskRecord)
    }
    if (current.state !== state && current.title) {
      const label = { todo: '待开始', active: '进行中', review: '待验收', done: '已完成' }[state]
      activity(projectId, 'task', `${label} · ${current.title}`, id)
    }
    return {}
  }

  async delegate(agent: Agent, request: Omit<LaunchRequest, 'source'> & { brief: string }, signal: AbortSignal): Promise<string> {
    const result = await this.delegateWithRoute(agent, request, signal)
    return result.sessionId
  }

  async delegateWithRoute(agent: Agent, request: Omit<LaunchRequest, 'source'> & { brief: string }, signal: AbortSignal): Promise<{ sessionId: string; provider?: string; model?: string; reasoningEffort?: string }> {
    const lead = this.activeLead(agent.session.id)
    if (!lead) throw new DirsStoreError('forbidden', '请从已设置的项目主会话发起交办')
    const { workspace } = lead
    const target = await projectDirectory(workspace, resolve(workspace.path, lead.folder))
    if (target.folder !== lead.folder) throw new DirsStoreError('forbidden', '项目目录关联已变化，请先更新项目目录')
    if (request.targetSessionId !== undefined && (request.targetSessionId === agent.session.id || !workspace.sessionIds?.includes(request.targetSessionId)
        || !projectMemberIds(workspace.id, target.folder, workspace.sessionIds).includes(request.targetSessionId))) {
      throw new DirsStoreError('forbidden', '请选择当前项目内已关联的其他普通会话')
    }
    const expectedArtifacts = await expectedProjectArtifacts(target.path, request.expectedArtifacts)
    const sessionId = await this.launch(workspace, target, { ...request, expectedArtifacts, parentMainSessionId: agent.session.id, source: 'delegated' }, signal)
    const saved = readProjectWork<TaskRecord>(workspace.id, target.folder).find(task => task.id === `launch:${request.id}`)
    return {
      sessionId,
      ...(saved?.runtimeProvider ? { provider: saved.runtimeProvider } : {}),
      ...(saved?.runtimeModel ? { model: saved.runtimeModel } : {}),
      ...(saved?.runtimeEffort ? { reasoningEffort: saved.runtimeEffort } : {}),
    }
  }

  private launch(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal = new AbortController().signal, existingTask?: string): Promise<string> {
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(input.id)) throw new DirsStoreError('invalid', '无效的任务请求标识')
    const key = JSON.stringify([workspace.id, target.folder, input.id])
    const fingerprint = JSON.stringify([input.title, input.brief, input.source, input.route, input.targetSessionId, input.expectedArtifacts, input.parentMainSessionId])
    const running = this.launching.get(key)
    if (running) {
      if (running.fingerprint !== fingerprint) throw new DirsStoreError('conflict', '该请求标识已用于另一项任务')
      return running.pending
    }
    const result = this.launchOnce(workspace, target, input, signal, existingTask)
    this.launching.set(key, { fingerprint, pending: result })
    void result.finally(() => { this.launching.delete(key) }).catch(() => {})
    return result
  }

  private async resolveDelegatedRoute(controller: SessionController, route: Route): Promise<Route> {
    const catalog = typeof controller.modelCatalog === 'function'
      ? await controller.modelCatalog().catch(() => undefined)
      : undefined
    const groups = (catalog?.groups ?? [])
      .map(group => ({ provider: group.id, models: group.models.map(item => item.id).filter(Boolean) }))
      .filter(group => group.provider && group.models.length > 0)
    if (groups.length > 0) {
      this.cachedRuntimes = groups
      this.catalogRefreshAt = Date.now()
    }
    const provider = normalizeProvider(route.provider, groups.map(group => group.provider))
    const llm = this.ctx.get('llm') as Context['llm'] | undefined
    const llmModels = typeof llm?.listModels === 'function'
      ? await llm.listModels(provider).catch(() => [])
      : []
    const catalogModels = groups.find(group => group.provider === provider)?.models ?? []
    const available = [...new Set([...llmModels.map(candidate => candidate.id), ...catalogModels])].filter(Boolean)
    const requestedModel = route.model?.trim() ?? ''
    const isProviderEcho = requestedModel === '' || requestedModel.toLowerCase() === route.provider.trim().toLowerCase()
      || requestedModel.toLowerCase() === provider.toLowerCase()
    if (isProviderEcho) {
      if (available.length === 0) {
        const hint = groups.length > 0
          ? `当前可用执行器：${groups.map(group => `${group.provider}（${group.models[0]}）`).join('、')}`
          : '请检查对应 Runtime 插件是否已启用。'
        throw new Error(`未找到执行器 ${route.provider} 的可用模型。${hint}`)
      }
      return { provider, model: available[0]!, reasoningEffort: route.reasoningEffort }
    }
    if (available.length > 0) {
      const exact = available.find(candidate => candidate === requestedModel)
        ?? available.find(candidate => candidate.toLowerCase() === requestedModel.toLowerCase())
      if (!exact) {
        throw new Error(`执行器 ${provider} 未注册模型 ${requestedModel}（可用模型：${available.slice(0, 6).join('、')}）`)
      }
      return { provider, model: exact, reasoningEffort: route.reasoningEffort }
    }
    return { provider, model: requestedModel, reasoningEffort: route.reasoningEffort }
  }

  private async selectDelegatedModel(controller: SessionController, agent: Agent, route: Route, signal: AbortSignal): Promise<void> {
    const assertIdle = () => {
      if (agent.status === 'running') throw new Error('目标会话正在运行，暂不切换正在使用的模型')
    }
    assertIdle()
    // Desktop 的会话级选择会追加 model/selection；控制器入口还会改写新会话的全局默认模型。
    const model = (agent as Agent & { model?: { select(config: {
      provider: string; model: string; reasoningEffort?: ReturnType<typeof ReasoningEffortId>
    }): void } }).model
    const llm = this.ctx.get('llm') as Context['llm'] | undefined
    if (typeof model?.select === 'function' && typeof llm?.resolveCallConfig === 'function' && typeof llm.listModels === 'function') {
      const models = await llm.listModels(route.provider)
      if (!models.some(candidate => candidate.id === route.model)) throw new Error(`执行器 ${route.provider} 未注册模型 ${route.model}`)
      const selection = { ...route, reasoningEffort: route.reasoningEffort === undefined ? undefined : ReasoningEffortId(route.reasoningEffort) }
      await llm.resolveCallConfig(selection, signal)
      signal.throwIfAborted()
      assertIdle()
      model.select(selection)
    } else if (typeof controller.selectModel === 'function') {
      await controller.selectModel({ ...route, sessionId: agent.session.id })
    } else {
      throw new Error('宿主未提供会话模型选择接口')
    }
  }

  private async launchOnce(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal: AbortSignal, existingTask?: string): Promise<string> {
    const controller = this.controller()
    const workingDirectory = this.ctx.get('workingDirectory') as { set(agent: Agent, path: string): Promise<string> } | undefined
    if (typeof controller?.create !== 'function' || typeof workingDirectory?.set !== 'function') throw new DirsStoreError('invalid', '宿主未提供创建项目会话的接口')
    const recordId = existingTask ?? `launch:${input.id}`
    const prior = readProjectWork<Record>(workspace.id, target.folder).find(record => record.id === recordId)
    if (prior && ('kind' in prior || prior.title !== input.title || prior.brief !== input.brief || prior.source !== input.source
        || prior.route?.provider !== input.route?.provider || prior.route?.model !== input.route?.model
        || prior.route?.reasoningEffort !== input.route?.reasoningEffort || prior.targetSessionId !== input.targetSessionId
        || JSON.stringify(prior.expectedArtifacts) !== JSON.stringify(input.expectedArtifacts)
        || (prior.parentMainSessionId !== undefined && prior.parentMainSessionId !== input.parentMainSessionId))) {
      throw new DirsStoreError('conflict', '该请求标识已用于另一项任务')
    }
    const record: TaskRecord = prior ?? { ...input, id: recordId, state: 'todo', model: input.route?.model }
    if ((record.delivered || record.callbackSummary !== undefined) && record.sessionId && existingTask === undefined) return record.sessionId
    signal.throwIfAborted()
    const resolvedRoute = input.brief && input.route ? await this.resolveDelegatedRoute(controller, input.route) : undefined
    const save = (task = record) => saveProjectWork(workspace.id, target.folder, task)
    const latest = () => readProjectWork<TaskRecord>(workspace.id, target.folder).find(task => task.id === recordId) ?? record
    const wasReserved = record.sessionId !== undefined
    // Reserve a native id before the first await so a partial create can be recovered.
    record.sessionId ??= input.targetSessionId ?? crypto.randomUUID()
    save()
    try {
      if (!this.workspace(workspace.id).sessionIds?.includes(record.sessionId)) {
        if (input.targetSessionId !== undefined) throw new Error('该会话已离开工作区')
        const registry = this.registry as WorkspaceRegistryFace & { get?(id: string): { attachSession(id: string): Promise<void> } | undefined }
        const existing = wasReserved ? await controller.resolveAgent(record.sessionId) : undefined
        if (existing && 'agent' in existing) {
          const owner = registry.get?.(workspace.id)
          if (!owner || existing.agent.session.header.cwd !== workspace.path) throw new Error('已创建会话的归属待确认')
          await owner.attachSession(record.sessionId)
        } else {
          const created = await controller.create({ workspaceId: workspace.id, sessionId: record.sessionId })
          record.sessionId = created.sessionId
          save()
        }
      }
      const resolved = await controller.resolveAgent(record.sessionId)
      if ('error' in resolved) throw new Error('宿主无法打开任务会话')
      await workingDirectory.set(resolved.agent, target.path)
      if (!(workspaceProjectMode(workspace.id) === 'single' && target.folder === WORKSPACE_ROOT_FOLDER) && !bindFolderSession(workspace.id, target.folder, record.sessionId)) throw new Error('会话已关联其他项目')
      if (input.targetSessionId === undefined && typeof controller.rename === 'function') await controller.rename({ sessionId: record.sessionId, title: input.title })
      if (input.route && input.source === 'manual') await controller.selectModel({ ...input.route, sessionId: record.sessionId })
      if (input.brief) {
        if (resolvedRoute) {
          record.runtimeProvider = resolvedRoute.provider
          record.runtimeModel = resolvedRoute.model
          record.runtimeEffort = resolvedRoute.reasoningEffort
          record.model = resolvedRoute.model
          await this.selectDelegatedModel(controller, resolved.agent, resolvedRoute, signal)
          record.routeDiagnostic = undefined
        }
        signal.throwIfAborted()
        const lead = input.parentMainSessionId && this.activeLead(input.parentMainSessionId)
        if (!lead || lead.folder !== target.folder || lead.workspaceId !== workspace.id) {
          throw new Error('项目主会话已变更，请重新发起交办')
        }
        record.parentMainSessionId = input.parentMainSessionId
        record.childSessionId = record.sessionId
        record.dispatchKind = 'session'
        record.callbackRequestId ??= dispatchRequestPrefix + crypto.randomUUID()
        record.callbackPending = readProjectOrchestration(workspace.id, target.folder).autoCallback ? 1 : 0
        record.state = 'active'
        record.error = undefined
        // 先设待回流，再提交原生请求，覆盖模型在 prompt 返回前结束的情况。
        save()
        await controller.prompt({
          sessionId: record.sessionId, requestId: record.callbackRequestId,
          content: [{ type: 'text', text: delegationBrief(target.path, input.title, input.brief, input.expectedArtifacts) }],
        }, signal)
      }
      const settled = latest()
      settled.delivered = true
      if (!input.brief) settled.error = undefined
      save(settled)
      activity(projectIdentity(workspace.id, target.folder), 'task', `创建会话 · ${input.title}`, recordId)
      return record.sessionId
    } catch (error) {
      const failed = latest()
      if (failed.callbackPending || !failed.callbackSummary) {
        failed.callbackPending = 0
        if (input.brief && failed.state === 'active') failed.state = 'todo'
        failed.error = errorText(error)
        save(failed)
      }
      throw new DirsStoreError('conflict', errorText(error))
    }
  }
}
