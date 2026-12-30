import { randomUUID } from 'node:crypto'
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
import type { ProjectActivity, ProjectBoardFolder, ProjectBoardSnapshot, ProjectCalendarEvent, ProjectDispatchLog, ProjectFile, ProjectTask, ProjectTaskState, ProjectSyncResult, WorkspaceProjectSettings } from './project-board-types.ts'
import { ProjectCalendarSync } from './project-calendar-sync.ts'
import { folderSessionCreator } from './folder-session-host.ts'
import { ProjectDidaSync, DIDA_UNAVAILABLE } from './project-dida-sync.ts'
import { claimProjectCallback, listAllProjectLeads, queuedProjectCallbacks, readLocatedProjectWork, readProjectOrchestration, saveProjectOrchestration, takeQueuedProjectCallback } from './dirs-config.ts'
import type { ProjectLeadMode, ProjectModelRoute, ProjectOrchestration, ProjectOrchestrationChange } from './project-board-types.ts'
import { callbackContext, collectProjectArtifacts, delegationBrief, expectedProjectArtifacts, orchestrationPrompt, steerProjectAgent, wakeProjectAgent, type RuntimeCatalogSummary } from './project-orchestration.ts'
import { appendDispatchLog, askContext, dispatchLogKind, newRunId, parseOrchDirectives, readDispatchLogs, replyContext, sendBrief } from './project-orchestration-bus.ts'
import { buildSessionHandoffPacket, handoffDraftPrompt, saveHandoffMarkdown } from './session-handoff.ts'
import type { HandoffMessageLike, SessionHandoffRequest, SessionHandoffResult } from './session-handoff.ts'
import {
  archiveCallbackReply, capCallbackText, INLINE_FULL_LIMIT, mergeAssistantText, summarizeCallbackReply,
} from './callback-archive.ts'

type Workspace = ReturnType<WorkspaceRegistryFace['list']>[number]
type Route = ProjectModelRoute
type LaunchRequest = {
  id: string; title: string; source: 'manual' | 'delegated'; route?: Route; brief?: string; targetSessionId?: string
  parentMainSessionId?: string; expectedArtifacts?: string[]; runId?: string
  /** 前置任务键（`task_key` 或 `launch:<task_key>`）：全部 done 且放行后才派发。 */
  dependsOn?: string[]
  /** 派发时是否设人工批准（落库为 `decisionGate: { required, status: 'pending' }`）。 */
  decisionGate?: boolean
  /** 验收标准：随完工回执一并送回主会话。 */
  acceptanceCriteria?: string
}
type TaskRecord = ProjectTask & Omit<LaunchRequest, 'id' | 'title' | 'decisionGate'> & {
  delivered?: boolean; callbackRequestId?: string; callbackQueued?: boolean
}

// 旧版允许退回后仅把状态改为 done。按待审呈现，不批量改写用户旧记录。
function awaitingApproval(task: TaskRecord): boolean {
  return task.decisionGate?.required === true && (task.state === 'review'
    || (task.revision === undefined && task.state === 'done' && task.decisionGate.status !== 'approved' && !!task.callbackSummary))
}

// 并发请求和落库重试共用同一套比较。批次号属于首次派发，重试不得改写。
function launchFingerprint(task: LaunchRequest | TaskRecord): string {
  const gate = typeof task.decisionGate === 'object' ? task.decisionGate.required : task.decisionGate
  return JSON.stringify([task.title, task.brief, task.source, task.route?.provider, task.route?.model,
    task.route?.reasoningEffort, task.targetSessionId, task.expectedArtifacts, task.parentMainSessionId,
    [...new Set(task.dependsOn)].sort(), gate === true, task.acceptanceCriteria])
}

type Record = TaskRecord | { id: string; kind: 'root'; sessionId: string } | { id: string; kind: 'acceptance'; revision: number } | { id: 'roles'; kind: 'roles'; keys?: string[] }
interface TeamTask { id: string; subject: string; revision: number; status: 'pending' | 'in_progress' | 'completed'; ownerId?: string }
interface Selection { provider?: string; model: string }
/** 只有项目路径、没有会话身份的调用方（用户在工作台代答）。 */
export interface ProjectScope { workspaceId: string; folder: string }

/** 双向通信的调用方：项目会话的 Agent、会话 id、项目作用域，或未传。 */
export type OrchestrationActor = Agent | string | ProjectScope | undefined

/** 子会话向主会话提问的结果。 */
export interface ProjectAskResult {
  taskId: string
  taskKey: string
  askId: string
  leadSessionId: string
  woken: boolean
  message: string
}

/** 主会话（或用户）答复子会话提问的结果。 */
export interface ProjectReplyResult {
  taskId: string
  taskKey: string
  sessionId?: string
  woken: boolean
  message: string
}

/** 向已有独立任务会话追加指令的结果。 */
export interface ProjectSendResult {
  taskId: string
  taskKey: string
  sessionId: string
  runId: string
  message: string
}

/** 取消一个项目任务的结果。 */
export interface ProjectCancelResult {
  taskId: string
  taskKey: string
  sessionId?: string
  state: ProjectTaskState
  message: string
}

/** 一次编排状态快照（`project_status` / `dsh-orch` 状态查询的返回体）。 */
export interface ProjectOrchestrationStatus {
  workspaceId: string
  folder: string
  runId?: string
  leadSessionId?: string
  tasks: {
    taskId: string; taskKey: string; title: string; state: ProjectTaskState
    sessionId?: string; route?: string; runId?: string; waiting?: string
  }[]
  logs: ProjectDispatchLog[]
  text: string
}

interface Projections { agentTeam?: { enabled: boolean; tasks: TeamTask[]; failure?: unknown }; modelSelection?: { next?: Selection | null } }
interface Observation { projections?: { values: Projections }; [Symbol.dispose](): void }
interface SessionController {
  create(input: { workspaceId: string; sessionId: string }): Promise<{ sessionId: string }>
  resolveAgent(id: string): Promise<{ agent: Agent } | { error: unknown }>
  rename(input: { sessionId: string; title: string }): Promise<unknown>
  selectModel(input: Route & { sessionId: string }): Promise<unknown>
  prompt(input: {
    sessionId: string
    requestId: string
    mode?: 'queue' | 'steer'
    content: [{ type: 'text'; text: string }]
  }, signal: AbortSignal): Promise<unknown>
  cancel?(input: { sessionId: string }): unknown
}

interface ModelController {
  catalog(): Promise<{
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
/** 单项目同时运行的受托任务上限缺省值（设置缺失时的回退）。 */
const defaultMaxConcurrency = 2
/** 连续失败达到该次数即熔断，派发前直接拦下，必须由人恢复。 */
const failureBreakerLimit = 2
/** 答复正文上限：工作台代答入口与 `replyQuestion` 共用同一口径。 */
const replyAnswerLimit = 16_000

/** 调用方的会话 id：Agent 取其会话、字符串即 id、项目作用域与未传都没有会话身份。 */
function actorSessionId(actor: OrchestrationActor): string | undefined {
  if (typeof actor === 'string') return actor
  if (actor === undefined || !('session' in actor)) return undefined
  return actor.session.id
}

/** 调用方携带的项目作用域：只有作用域调用方带 workspaceId + folder。 */
function actorScope(actor: OrchestrationActor): ProjectScope | undefined {
  return actor !== undefined && typeof actor === 'object' && !('session' in actor)
    ? { workspaceId: actor.workspaceId, folder: actor.folder }
    : undefined
}

/** 编排往来日志与任务同表存放：读任务列表或找任务时一律过滤掉。 */
function isDispatchLog(record: unknown): boolean {
  return typeof record === 'object' && record !== null && (record as { kind?: unknown }).kind === dispatchLogKind
}

/** 任务键：`launch:<key>` / `session:<id>` 的前缀之外就是记录 id 本身。 */
function taskKeyOf(record: { id: string }): string {
  const prefix = record.id.startsWith('launch:') ? 'launch:' : record.id.startsWith('session:') ? 'session:' : ''
  return prefix === '' ? record.id : record.id.slice(prefix.length)
}

function orchestrationChange(input: { [key: string]: unknown }): ProjectOrchestrationChange {
  const { leadMode, confirmBeforeDispatch, autoCallback, defaultRoutes, maxConcurrency } = input
  if (leadMode !== undefined && leadMode !== 'work' && leadMode !== 'lead') throw new DirsStoreError('invalid', '无效的主会话模式')
  if (confirmBeforeDispatch !== undefined && typeof confirmBeforeDispatch !== 'boolean') throw new DirsStoreError('invalid', '派发前确认须为布尔值')
  if (autoCallback !== undefined && typeof autoCallback !== 'boolean') throw new DirsStoreError('invalid', '自动回流须为布尔值')
  if (maxConcurrency !== undefined && (typeof maxConcurrency !== 'number' || !Number.isInteger(maxConcurrency)
      || maxConcurrency < 1 || maxConcurrency > 5)) {
    throw new DirsStoreError('invalid', '并发上限须为 1 到 5 的整数')
  }
  if (defaultRoutes === undefined || defaultRoutes === null) return { leadMode, confirmBeforeDispatch, autoCallback, maxConcurrency, defaultRoutes }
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
  return { leadMode, confirmBeforeDispatch, autoCallback, maxConcurrency, defaultRoutes: Object.fromEntries(routes) }
}

function calendarDate(value: string): string {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value) : new Date(NaN)
  if (!Number.isFinite(time.getTime()) || time.toISOString().slice(0, 10) !== value) {
    throw new DirsStoreError('invalid', '请输入有效的日期')
  }
  return value
}

function optionalText(input: { [key: string]: unknown }, key: string, limit = 512): string | undefined {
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
  const id = field(input, 'id', 107)
  if (!/^[a-zA-Z0-9_:-]{8,107}$/.test(id)) throw new DirsStoreError('invalid', '无效的任务标识')
  return id
}

function syncResult(projectId: string, item: string, method: 'calendar' | 'dida', target: string, result: { ok: boolean; message: string; targetLabel?: string }) {
  saveProjectEntry(projectId, 'sync-result', { id: JSON.stringify([item, method, target]), item, method, target, at: new Date().toISOString(), ...result })
}

function activity(projectId: string, kind: ProjectActivity['kind'], title: string, target?: string) {
  saveProjectEntry(projectId, 'activity', { id: crypto.randomUUID(), kind, title, at: new Date().toISOString(), target } satisfies ProjectActivity)
}

/** 人工恢复任务时下发给独立会话的续跑提示。 */
function resumeBrief(task: TaskRecord, note: string | undefined): string {
  return [
    `# 项目任务续跑 · ${task.title || '未命名任务'}`,
    `任务键：${taskKeyOf(task)}${task.runId ? ` · 批次：${task.runId}` : ''}`,
    '',
    '本任务上一轮异常中断，现已人工恢复。请从中断处继续完成原定要求，不要另开新任务。',
    ...(note ? ['', '## 补充要求', note] : []),
    ...(task.acceptanceCriteria ? ['', '## 验收条件', task.acceptanceCriteria] : []),
    '',
    '完成后在回复末尾用 Markdown 列出所有新增或修改文件相对于项目目录的路径，每行一项并用反引号包裹。没有文件时请说明。',
  ].join('\n')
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
  /** 未被派发认领的轮次（主会话）也要保留助手正文：`dsh-orch` 协议块在 turn/end 解析。 */
  private readonly turnText = new WeakMap<Session, string>()
  /** 本轮最后一条助手消息的完整文本：`dsh-orch` 协议块只解析这一段，不重放先前的动作。 */
  private readonly lastTurnText = new WeakMap<Session, string>()
  /** 答复唤醒后的下一轮仍算同一笔派发：`sessionId -> callbackRequestId`。 */
  private readonly rearmedDelegations = new Map<string, string>()
  /** `sessionId#turn` 去重集合：重复的 turn/end 不允许二次执行 `dsh-orch` 动作。 */
  private readonly orchTurns = new Set<string>()
  private readonly flushing = new Set<string>()
  private cachedRuntimes: RuntimeCatalogSummary[] = []
  /** `/lead <cli>` 只切执行器不派任务时，当前主会话的手动首选执行器。 */
  private readonly leadPreferredProvider = new Map<string, string>()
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

  private modelController(): ModelController | undefined {
    return this.ctx.get('modelController') as ModelController | undefined
  }

  private refreshRuntimeCatalog(force = false): void {
    const controller = this.modelController()
    if (typeof controller?.catalog !== 'function') return
    const now = Date.now()
    if (!force && (this.catalogLoading || (this.cachedRuntimes.length > 0 && now - this.catalogRefreshAt < 30_000))) return
    this.catalogLoading = controller.catalog().then(catalog => {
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
    if (!workspace) throw new DirsStoreError('not-found', '工作区不可用，请核对是否已变更项目主目录。')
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
    if (leadMode !== 'lead') this.leadPreferredProvider.delete(sessionId)
    if (leadMode === 'lead') this.refreshRuntimeCatalog(true)
  }

  /** 记录或清除当前主会话的手动首选执行器（`/lead <cli>` / `/lead auto`）。 */
  setLeadPreferredProvider(sessionId: string, provider?: string): void {
    if (provider === undefined) this.leadPreferredProvider.delete(sessionId)
    else this.leadPreferredProvider.set(sessionId, provider)
  }

  leadPrompt(sessionId: string): string {
    const lead = this.activeLead(sessionId)
    if (!lead) return ''
    const settings = readProjectOrchestration(lead.workspaceId, lead.folder)
    if (settings.leadMode === 'lead') this.refreshRuntimeCatalog(false)
    return orchestrationPrompt(settings, lead.strictRoles, this.cachedRuntimes, this.leadPreferredProvider.get(sessionId))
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

  /** 读取源会话的可见标题；宿主无会话服务或未记录标题时返回 undefined。 */
  private sessionTitle(sessionId: string): string | undefined {
    interface SessionFace {
      title?: unknown
      events?: Iterable<{ type?: unknown; data?: { title?: unknown } }>
      log?: Iterable<{ type?: unknown; data?: { title?: unknown } }>
    }
    try {
      const holder = this.ctx as unknown as {
        sessions?: { get(id: string): SessionFace | undefined }
        get?(name: string): unknown
      }
      const store = holder.sessions ?? (typeof holder.get === 'function'
        ? holder.get('sessions') as { get(id: string): SessionFace | undefined } | undefined
        : undefined)
      const session = store?.get(sessionId)
      if (!session) return undefined
      if (typeof session.title === 'string' && session.title.trim()) return session.title.trim()
      const entries = session.events ?? session.log
      if (entries !== undefined && typeof entries[Symbol.iterator] === 'function') {
        let latest: string | undefined
        for (const event of entries) {
          if (event?.type === 'session/title' && typeof event.data?.title === 'string' && event.data.title.trim()) {
            latest = event.data.title.trim()
          }
        }
        return latest
      }
      return undefined
    } catch { return undefined }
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
    const resolvedTitle = input.title?.trim() || this.sessionTitle(input.sourceSessionId)
    const packet = await buildSessionHandoffPacket(this.sessionMessages(input.sourceSessionId), {
      projectPath: project.path,
      sessionId: input.sourceSessionId,
      ...(resolvedTitle === undefined ? {} : { title: resolvedTitle }),
      ...(input.note === undefined ? {} : { note: input.note }),
    })
    const handoffFile = input.saveFile === false ? undefined : await saveHandoffMarkdown(project.path, packet.markdown)
    const draftPrompt = handoffDraftPrompt(handoffFile, packet.markdown, input.note, input.sourceSessionId)
    const title = (/^交接\s*·/.test(packet.title) ? packet.title : `交接 · ${packet.title}`).slice(0, 120)
    const signal = new AbortController().signal
    const created = await controller.create({ workspaceId: workspace.id, sessionId: `session-${crypto.randomUUID()}` })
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
      const route = await this.resolveDelegatedRoute(input.route)
      await this.selectDelegatedModel(controller, resolved.agent, route, signal)
    }
    if (input.autoSend) {
      await controller.prompt({
        sessionId, requestId: 'workplace-handoff-' + crypto.randomUUID(),
        mode: 'steer',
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
    if (event.type === 'turn/start') {
      this.delegatedTurns.delete(session)
      this.turnText.delete(session)
      this.lastTurnText.delete(session)
      const rearmed = this.rearmedDelegations.get(session.id)
      if (rearmed !== undefined) {
        // 答复唤醒后的这一轮仍是同一笔派发：只有它的结束才会回流完工回执。
        this.rearmedDelegations.delete(session.id)
        this.delegatedTurns.set(session, { requests: new Set([rearmed]), reply: '' })
      }
      return
    }
    if (event.type === 'user/message') {
      this.claimDelegatedMessage(session, event.data)
      return
    }
    const turn = this.delegatedTurns.get(session)
    if (event.type === 'assistant/message') {
      const text = event.data.message.content.filter(block => block.type === 'text').map(block => block.text).join('\n').trim()
      if (!text) return
      // 多步工具轮次不能覆盖前段分析：同一轮内累积，重复或前缀包容的片段只留一次。
      const merged = capCallbackText(mergeAssistantText(this.turnText.get(session) ?? '', text))
      this.turnText.set(session, merged)
      this.lastTurnText.set(session, text)
      if (turn) turn.reply = merged
      return
    }
    if (event.type !== 'turn/end') return
    // 同一个 turn/end 可能被重复投递：`dsh-orch` 动作只执行一次。
    const turnId = (event.data as { turn?: unknown }).turn
    const dedupeKey = typeof turnId === 'number' || typeof turnId === 'string' ? `${session.id}#${turnId}` : undefined
    if (dedupeKey !== undefined) {
      if (this.orchTurns.has(dedupeKey)) return
      this.orchTurns.add(dedupeKey)
      if (this.orchTurns.size > 400) {
        const oldest = this.orchTurns.values().next().value
        if (oldest !== undefined) this.orchTurns.delete(oldest)
      }
    }
    const reply = this.turnText.get(session) ?? turn?.reply ?? ''
    const directiveText = this.lastTurnText.get(session) ?? reply
    this.turnText.delete(session)
    this.lastTurnText.delete(session)
    if (turn) this.delegatedTurns.delete(session)
    // 子会话提问本身就是本轮的产出：它不该再触发一条普通完工回执。
    if (await this.handleOrchDirectives(session, directiveText)) return
    if (!turn) return
    await Promise.all([...turn.requests].map(id => this.completeDelegation(session.id, id, reply, event.data.reason)))
  }

  /**
   * 处理一条回复末尾的 `dsh-orch` 协议块。
   *
   * 独立项目会话（子会话）只允许 `ask`：提问唤醒主会话，或按普通完工回执处理；其余动作在
   * 子会话里一律忽略。主会话允许 `reply` / `send` / `delegate`，并在「派发前确认」开启时
   * 拦截未经用户确认的 `delegate`。任何一条动作失败都只影响它自己，不能拖垮这一轮对话。
   * @param session - 结束本轮的会话。
   * @param reply - 本轮助手正文。
   * @returns 是否已把本轮当作提问处理（是则跳过普通完工回执）。
   */
  private async handleOrchDirectives(session: Session, reply: string): Promise<boolean> {
    const directives = parseOrchDirectives(reply)
    if (directives.length === 0) return false
    if (!this.activeLead(session.id)) {
      const agent = await this.agentOf(session.id)
      if (!agent) return false
      let asked = false
      for (const directive of directives) {
        if (directive.action !== 'ask') continue
        try {
          await this.askLead(agent, {
            question: directive.question,
            ...(directive.options ? { options: directive.options } : {}),
            ...(directive.task_key ? { taskKey: directive.task_key } : {}),
          })
          asked = true
        } catch { /* 提问失败只影响这一条动作 */ }
      }
      return asked
    }
    const lead = this.activeLead(session.id)!
    const agent = await this.agentOf(session.id)
    if (!agent) return false
    for (const directive of directives) {
      try {
        if (directive.action === 'reply') {
          await this.replyQuestion(agent, {
            answer: directive.answer,
            ...(directive.askId ? { askId: directive.askId } : {}),
            ...(directive.task_key ? { taskKey: directive.task_key } : {}),
          })
        } else if (directive.action === 'send') {
          await this.sendToTask(agent, {
            message: directive.message,
            ...(directive.task_key ? { taskKey: directive.task_key } : {}),
            ...(directive.session_id ? { sessionId: directive.session_id } : {}),
            ...(directive.expectedArtifacts ? { expectedArtifacts: directive.expectedArtifacts } : {}),
          }, new AbortController().signal)
        } else if (directive.action === 'delegate') {
          // CLI 协议块不走工具管线，单独向宿主申请一次授权。
          if (readProjectOrchestration(lead.workspaceId, lead.folder).confirmBeforeDispatch) {
            const approval = this.ctx.get('approval')
            const outcome = await approval?.request({
              agent, toolName: 'workspace_project_delegate', signal: AbortSignal.timeout(300000),
              reason: ['确认本次项目派发？', directive.provider, directive.model, directive.title, directive.task]
                .filter(Boolean).join(' · ').slice(0, 500),
            })
            if (outcome !== 'allowed-once') {
              activity(projectIdentity(lead.workspaceId, lead.folder), 'task',
                `未确认派发 · ${directive.title}`, `launch:${directive.task_key}`)
              continue
            }
          }
          const current = this.activeLead(session.id)
          if (this.disposed || current?.workspaceId !== lead.workspaceId || current.folder !== lead.folder) return false
          await this.delegateWithRoute(agent, {
            id: directive.task_key, title: directive.title, brief: directive.task,
            ...(directive.provider ? { route: { provider: directive.provider, model: directive.model ?? '', reasoningEffort: directive.reasoningEffort } } : {}),
            ...(directive.expectedArtifacts ? { expectedArtifacts: directive.expectedArtifacts } : {}),
            ...(directive.run_id ? { runId: directive.run_id } : {}),
          }, new AbortController().signal)
        }
      } catch { /* 单个动作失败不影响其余动作 */ }
    }
    return false
  }

  /** 宿主能否打开某个会话；打不开时返回 undefined。 */
  private async agentOf(sessionId: string): Promise<Agent | undefined> {
    const pending = this.controller()?.resolveAgent(sessionId)
    if (!pending) return undefined
    const resolved = await pending.catch(() => undefined)
    return resolved && 'agent' in resolved ? resolved.agent : undefined
  }

  /** 本会话作为独立任务会话时，它所在的项目与任务记录。 */
  private locateTask(sessionId: string): { workspace: Workspace; folder: string; record: TaskRecord } | undefined {
    for (const workspace of this.registry.list()) {
      if (workspace.sessionIds && !workspace.sessionIds.includes(sessionId)) continue
      const folders = new Set([...projectFoldersWithRecords(workspace.id), ...explicitlyRegisteredFolders(workspace.id)])
      for (const folder of folders) {
        const record = readProjectWork<TaskRecord>(workspace.id, folder)
          .filter(row => !isDispatchLog(row))
          .find(row => row.sessionId === sessionId || row.childSessionId === sessionId)
        if (record) return { workspace, folder, record }
      }
    }
    return undefined
  }

  /** 按任务记录 id、任务键或会话 id 定位项目内的一条任务记录（不含编排日志）。 */
  private locateStoredTask(workspaceId: string, folder: string, key: string): TaskRecord | undefined {
    const records = readProjectWork<TaskRecord>(workspaceId, folder).filter(record => !isDispatchLog(record))
    return records.find(record => record.id === key)
      ?? records.find(record => record.id === `launch:${key}` || record.id === `session:${key}`)
      ?? records.find(record => record.sessionId === key)
      ?? records.find(record => taskKeyOf(record) === key)
  }

  /**
   * 取消一条任务：尽力中断它的原生会话，清掉待回流与待答复，落库为已取消。
   * @param workspaceId - 工作区 id。
   * @param folder - 项目文件夹键。
   * @param stored - 已定位到的任务记录。
   */
  private async cancelStoredTask(workspaceId: string, folder: string, stored: TaskRecord): Promise<TaskRecord> {
    const sessionId = stored.sessionId
    if (sessionId !== undefined) {
      const controller = this.controller()
      if (typeof controller?.cancel === 'function') {
        try { await controller.cancel({ sessionId }) } catch { /* 宿主中断失败不影响落库 */ }
      } else {
        const agent = await this.agentOf(sessionId).catch(() => undefined)
        const agentAbort = (agent as unknown as { abort?(): unknown } | undefined)?.abort
        if (typeof agentAbort === 'function') {
          try { await agentAbort.call(agent) } catch { /* Agent 中断尽力而为 */ }
        }
      }
    }
    const cancelled: TaskRecord = {
      ...stored, state: 'cancelled', callbackPending: 0, pendingQuestion: undefined,
    }
    saveProjectWork(workspaceId, folder, cancelled)
    appendDispatchLog(workspaceId, folder, {
      id: crypto.randomUUID(), ...(stored.runId ? { runId: stored.runId } : {}), taskId: stored.id, kind: 'cancel',
      fromSessionId: stored.parentMainSessionId ?? 'lawyer',
      ...(sessionId !== undefined ? { toSessionId: sessionId } : {}),
      summary: `取消任务 · ${stored.title || taskKeyOf(stored)}`, createdAt: new Date().toISOString(),
    })
    activity(projectIdentity(workspaceId, folder), 'task', `取消任务 · ${stored.title || taskKeyOf(stored)}`, stored.id)
    void this.releaseReadyTasks(workspaceId, folder).catch(() => {})
    return cancelled
  }

  /**
   * 按调用方身份取消一个项目任务（`project_cancel` 工具入口）。
   * @param actor - 项目会话、会话 id 或项目作用域。
   * @param input - 目标任务（任务键或记录 id）。
   */
  async cancelTask(actor: OrchestrationActor, input: { id?: string; taskKey?: string }): Promise<ProjectCancelResult> {
    const key = input.id ?? input.taskKey
    if (key === undefined) throw new DirsStoreError('invalid', '请指定要取消的任务（task_key 或 id）')
    const scope = actorScope(actor)
    let workspaceId: string | undefined
    let folder: string | undefined
    if (scope) {
      workspaceId = scope.workspaceId
      folder = scope.folder
    } else {
      const actorId = actorSessionId(actor)
      if (actorId === undefined) throw new DirsStoreError('invalid', '请指定要取消的任务所在项目')
      const lead = this.activeLead(actorId)
      const located = lead ? undefined : this.locateTask(actorId)
      workspaceId = lead?.workspaceId ?? located?.workspace.id
      folder = lead?.folder ?? located?.folder
    }
    if (workspaceId === undefined || folder === undefined) throw new DirsStoreError('forbidden', '当前会话不属于任何项目')
    const stored = this.locateStoredTask(workspaceId, folder, key)
    if (!stored) throw new DirsStoreError('not-found', '找不到要取消的项目任务')
    const cancelled = await this.cancelStoredTask(workspaceId, folder, stored)
    return {
      taskId: cancelled.id, taskKey: taskKeyOf(cancelled), state: cancelled.state,
      ...(cancelled.sessionId !== undefined ? { sessionId: cancelled.sessionId } : {}),
      message: `任务 ${taskKeyOf(cancelled)} 已取消${cancelled.sessionId ? `（会话 ${cancelled.sessionId} 已请求中断）` : ''}。`,
    }
  }

  /** 单项目并发上限（设置里越界或缺失时回退到 2）。 */
  private concurrencyLimit(workspaceId: string, folder: string): number {
    const configured = readProjectOrchestration(workspaceId, folder).maxConcurrency ?? defaultMaxConcurrency
    return Math.min(5, Math.max(1, Math.round(configured)))
  }

  /** 当前项目正在运行的受托任务数（`state === 'active'`）。 */
  private activeDelegatedCount(workspaceId: string, folder: string, excludeId?: string): number {
    return readProjectWork<TaskRecord>(workspaceId, folder)
      .filter(record => !isDispatchLog(record) && record.source === 'delegated'
        && record.state === 'active' && record.id !== excludeId)
      .length
  }

  /**
   * 前置任务是否全部放行。
   *
   * 前置键支持任务键本身、`launch:<task_key>` 与 `session:<id>`；每条前置必须已完成，
   * 且自身设了决策门时门必须已批准 —— 待批准或已驳回都不放行下游。
   */
  private dependenciesReady(workspaceId: string, folder: string, dependsOn: string[] | undefined): boolean {
    if (dependsOn === undefined || dependsOn.length === 0) return true
    const records = readProjectWork<TaskRecord>(workspaceId, folder).filter(record => !isDispatchLog(record))
    for (const key of dependsOn) {
      const found = records.find(record => record.id === key)
        ?? records.find(record => record.id === `launch:${key}` || record.id === `session:${key}`)
        ?? records.find(record => taskKeyOf(record) === key)
      if (!found || found.state !== 'done') return false
      if (found.decisionGate?.required === true && found.decisionGate.status !== 'approved') return false
    }
    return true
  }

  /** 落库为等待前置/等待并发名额；不创建原生会话，也不下派任何指令。 */
  private blockTask(workspaceId: string, folder: string, recordId: string, record: TaskRecord, input: LaunchRequest): TaskRecord {
    const blocked: TaskRecord = {
      ...record,
      id: recordId,
      state: 'blocked',
      callbackPending: 0,
      ...(input.brief !== undefined ? { brief: input.brief } : {}),
      ...(input.route !== undefined ? { route: input.route } : {}),
      ...(input.parentMainSessionId !== undefined ? { parentMainSessionId: input.parentMainSessionId } : {}),
      ...(input.expectedArtifacts !== undefined ? { expectedArtifacts: input.expectedArtifacts } : {}),
      ...(input.dependsOn !== undefined ? { dependsOn: input.dependsOn } : {}),
      ...(input.acceptanceCriteria !== undefined ? { acceptanceCriteria: input.acceptanceCriteria } : {}),
      // 已有门（可能已批准或已驳回）不能因为重新排队被退回 pending。
      ...(input.decisionGate === true && record.decisionGate === undefined
        ? { decisionGate: { required: true, status: 'pending' as const } }
        : {}),
    }
    saveProjectWork(workspaceId, folder, blocked)
    if (blocked.title) activity(projectIdentity(workspaceId, folder), 'task', `等待前置或并发名额 · ${blocked.title}`, recordId)
    return blocked
  }

  /** 把一条已落库的任务记录还原成可重新派发的请求；缺交办正文时无法重新派发。 */
  private relaunchRequest(task: TaskRecord): LaunchRequest | undefined {
    if (task.brief === undefined) return undefined
    return {
      id: taskKeyOf(task), title: task.title, source: 'delegated', brief: task.brief,
      ...(task.route ? { route: task.route } : {}),
      ...(task.targetSessionId ? { targetSessionId: task.targetSessionId } : {}),
      ...(task.parentMainSessionId ? { parentMainSessionId: task.parentMainSessionId } : {}),
      ...(task.expectedArtifacts ? { expectedArtifacts: task.expectedArtifacts } : {}),
      ...(task.runId ? { runId: task.runId } : {}),
      ...(task.dependsOn ? { dependsOn: task.dependsOn } : {}),
      ...(task.decisionGate?.required === true ? { decisionGate: true } : {}),
      ...(task.acceptanceCriteria ? { acceptanceCriteria: task.acceptanceCriteria } : {}),
    }
  }

  /**
   * 释放所有已就绪的等待任务（先入先出）：
   * 依赖全部放行、且活跃受托任务数未达并发上限时，按落库顺序逐个正式启动。
   * @param workspaceId - 工作区 id。
   * @param folder - 项目文件夹键。
   */
  private async releaseReadyTasks(workspaceId: string, folder: string): Promise<void> {
    if (this.disposed) return
    const workspace = this.registry.list().find(row => row.id === workspaceId)
    if (!workspace) return
    const target = await projectDirectory(workspace, resolve(workspace.path, folder)).catch(() => undefined)
    if (!target || target.folder !== folder) return
    const attempted = new Set<string>()
    for (;;) {
      const blocked = readProjectWork<TaskRecord>(workspaceId, folder)
        .filter(record => !isDispatchLog(record) && record.source === 'delegated'
          && record.state === 'blocked' && !attempted.has(record.id))
      if (blocked.length === 0) return
      const ready = blocked.find(task => this.dependenciesReady(workspaceId, folder, task.dependsOn) && this.relaunchRequest(task) !== undefined)
      if (!ready) return
      if (this.activeDelegatedCount(workspaceId, folder, ready.id) >= this.concurrencyLimit(workspaceId, folder)) return
      attempted.add(ready.id)
      const request = this.relaunchRequest(ready)!
      try {
        await this.launch(workspace, target, request, new AbortController().signal, ready.id)
      } catch { /* 启动失败保持等待：下一次释放或人工恢复再试 */ }
    }
  }

  /**
   * 把已经没有人跑的活跃任务标成中断。
   *
   * 只有「本轮不在这笔派发里、且会话本身也没在运行」才算中断：仍在本轮流式执行
   * （`delegatedTurns`）或 Agent 状态为 running 的任务保留原样。
   *
   * 判断的前提是宿主真有 `agents` 服务。没有这套服务（无 agent 插件、或极简测试桩）时
   * 「会话是否还在跑」根本无从得知，此时一律不标注 —— 否则每次 `read()` 都会把仍在
   * 运行的派发误标成 interrupted。
   * @param workspaceId - 工作区 id。
   * @param folder - 项目文件夹键。
   */
  private reconcileInterruptedTasks(workspaceId: string, folder: string): void {
    const agents = this.ctx.get('agents') as { get?(id: string): Agent | undefined } | undefined
    if (agents === undefined || typeof agents.get !== 'function') return
    for (const record of readProjectWork<TaskRecord>(workspaceId, folder)) {
      if (isDispatchLog(record) || record.source !== 'delegated' || record.state !== 'active' || record.sessionId === undefined) continue
      // 正在派发中的任务还没进入 turn，别把它当异常结束。
      if (record.id.startsWith('launch:') && this.launching.has(JSON.stringify([workspaceId, folder, taskKeyOf(record)]))) continue
      const agent = agents.get(record.sessionId)
      // 本轮还在流式执行：Agent 状态 running，或这笔派发仍挂在 delegatedTurns 上。
      if (agent?.status === 'running') continue
      if (agent !== undefined && this.delegatedTurns.has(agent.session)) continue
      saveProjectWork(workspaceId, folder, { ...record, state: 'interrupted' })
    }
  }

  private async completeDelegation(sessionId: string, requestId: string, reply: string, reason: TurnEndReason): Promise<void> {
    const success = reason.kind === 'completed'
    const diagnostic = success ? undefined : `独立会话结束（${reason.kind}）${reason.kind === 'error' ? '：' + reason.error.message.slice(0, 500) : ''}`
    const fallback = reply || diagnostic || '本轮没有可回流的助手文本。'
    // 先换回落库锁并占位；真正的分层摘要拿到项目路径后再写入。
    const claimed = claimProjectCallback<TaskRecord>(sessionId, requestId,
      fallback.length > INLINE_FULL_LIMIT ? summarizeCallbackReply(fallback) : fallback)
    if (!claimed) return
    const workspace = this.registry.list().find(row => row.id === claimed.workspaceId)
    const target = workspace && await resolveWorkspaceFolder(workspace.path, resolve(workspace.path, claimed.folder)).catch(() => undefined)
    let summary = fallback
    let callbackFullPath: string | undefined
    if (reply && reply.length > INLINE_FULL_LIMIT) {
      if (target?.folder === claimed.folder) {
        try {
          const archived = await archiveCallbackReply(target.path, taskKeyOf(claimed.record), reply)
          summary = archived.summary
          callbackFullPath = archived.archiveRelPath
        } catch {
          // 项目路径围栏拒绝或落盘失败：仍给主会话一份带标题纲要与头尾重点的摘要，不伪装已落盘。
          summary = summarizeCallbackReply(reply)
        }
      } else {
        summary = summarizeCallbackReply(reply)
      }
    } else if (reply) summary = reply
    const files = target?.folder === claimed.folder ? await collectProjectArtifacts(target.path, reply, claimed.record.expectedArtifacts) : []
    // 派发答复与结束事件可能交错，文件检查后重读，保留用户已作的状态修改。
    const current = readLocatedProjectWork<TaskRecord>(claimed.rowId)
    if (!current || current.record.callbackRequestId !== requestId) return
    const task = current.record
    if (success) {
      task.failureCount = 0
      task.error = diagnostic
      if (task.state === 'active') task.state = 'review'
      // 只在本次交付成功后推进版本，旧版本的批准不得自动继承。
      if (task.decisionGate?.required && task.state === 'review') {
        task.revision = (task.revision ?? 0) + 1
        task.decisionGate = { required: true, status: 'pending' }
      }
    } else {
      task.failureCount = (task.failureCount ?? 0) + 1
      const base = diagnostic ?? '独立会话未正常完成'
      task.error = task.failureCount >= failureBreakerLimit
        ? `${base}（连续失败已熔断，请人工核查后手动重试）`
        : base
      if (task.state === 'active') task.state = task.decisionGate?.required ? 'interrupted' : 'todo'
    }
    task.artifactsJson = current.folder === claimed.folder ? files : []
    task.callbackSummary = summary
    task.callbackFullPath = callbackFullPath
    const parent = task.parentMainSessionId
    const lead = parent && this.activeLead(parent)
    const eligible = lead && parent !== sessionId && lead.workspaceId === current.workspaceId && lead.folder === current.folder
      && projectMemberIds(lead.workspaceId, lead.folder, lead.workspace.sessionIds).includes(sessionId)
      && readProjectOrchestration(lead.workspaceId, lead.folder).autoCallback
    task.callbackQueued = eligible ? true : undefined
    saveProjectWork(current.workspaceId, current.folder, task)
    void this.releaseReadyTasks(current.workspaceId, current.folder).catch(() => {})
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
          '请向用户汇报已收到的项目任务回执，保留已验证的文件链接。如内联摘要未包含关键细节、数据、条款或论证依据，请先直接读取上述完整回报文件后再向用户综合汇报，不得基于节选臆测或遗漏要点。仅作汇报及提出验收建议，不向任何会话或子代理追加派发。')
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
    // 编排往来日志与任务同表存放，但绝不能被当成任务出现在 tasks 列表里。
    const records = readProjectWork<Record>(workspace.id, folder).filter(record => !isDispatchLog(record))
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
        tasks.push({ ...task, ...(awaitingApproval(record) ? { state: 'review' as const } : {}), ...(sessionId && members.includes(sessionId) ? { sessionId, childSessionId } : {}),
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
      // 读任务前先收敛「没人跑的活跃任务」，避免界面一直显示进行中。
      this.reconcileInterruptedTasks(workspaceId, name)
      const target = await projectDirectory(workspace, resolve(workspace.path, name)).catch(() => undefined)
      const projectId = registered.get(name) ?? projectIdentity(workspaceId, name)
      const data = await this.folder(workspace, name, target?.path ?? resolve(workspace.path, name), name === selected && active.has(name), !active.has(name))
      const result = { ...data, projectId, ...(!target ? { missing: true } : {}) }
      if (active.has(name)) folders.push(result)
      else settings.archived.push(result)
    }
    const controller = this.controller()
    const models = this.modelController()
    const catalog = includeModels ? await models?.catalog().catch(() => undefined) : undefined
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
    if (action === 'reply-question') {
      // 用户在工作台代答子会话提问：没有会话身份，完全按项目路径定位任务。
      const askId = optionalText(input, 'askId')
      await this.replyQuestion({ workspaceId, folder: target.folder }, {
        taskId: field(input, 'id'), answer: field(input, 'answer', replyAnswerLimit),
        ...(askId ? { askId } : {}),
      })
      return {}
    }
    if (action === 'new-session') {
      const create = folderSessionCreator(this.ctx)
      if (!create) throw new DirsStoreError('invalid', '当前宿主无法创建项目会话')
      const sessionId = await create(workspaceId, target.path)
      if (!this.workspace(workspaceId).sessionIds?.includes(sessionId) || (mode !== 'single' && !bindFolderSession(workspaceId, folder, sessionId))) {
        throw new DirsStoreError('conflict', '原生会话已创建，项目关联尚未完成')
      }
      if (input.route !== undefined) {
        const route = input.route
        if (!route || typeof route !== 'object' || Array.isArray(route)) {
          throw new DirsStoreError('invalid', '无效的模型路由')
        }
        const controller = this.controller()
        if (typeof controller?.selectModel !== 'function') throw new DirsStoreError('invalid', '宿主未提供会话模型选择接口')
        await controller.selectModel({
          provider: field(route as { [key: string]: unknown }, 'provider'),
          model: field(route as { [key: string]: unknown }, 'model'),
          ...(typeof (route as { reasoningEffort?: unknown }).reasoningEffort === 'string'
              && (route as { reasoningEffort: string }).reasoningEffort.trim() !== ''
            ? { reasoningEffort: (route as { reasoningEffort: string }).reasoningEffort.trim() }
            : {}),
          sessionId,
        })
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
        const previousLead = readProjectLead(workspaceId, folder)?.sessionId
        if (previousLead !== undefined && previousLead !== id) this.leadPreferredProvider.delete(previousLead)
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
    if (action === 'approve-gate' || action === 'reject-gate') {
      const id = taskRecordId(input)
      const stored = readProjectWork<Record>(workspaceId, folder).find(row => row.id === id)
      if (!stored || 'kind' in stored) throw new DirsStoreError('not-found', '找不到项目任务')
      const revision = stored.revision ?? 0
      if (!awaitingApproval(stored) || revision !== input.revision) {
        throw new DirsStoreError('conflict', '交付版本已变化或尚未提交，请刷新后再处理')
      }
      if (action === 'reject-gate') {
        const note = field(input, 'note', 2000)
        const lead = readProjectLead(workspaceId, folder)
        const agent = lead && await this.agentOf(lead.sessionId)
        if (!agent || lead?.sessionId !== stored.parentMainSessionId || !stored.sessionId) {
          throw new DirsStoreError('conflict', '原主会话或任务会话不可用，请核对项目归属')
        }
        await this.sendToTask(agent, { taskKey: id, message: '请按以下意见修改后重新提交：' + note },
          new AbortController().signal, { revision, note, workspaceId, folder })
      } else {
        const note = optionalText(input, 'note', 2000)
        saveProjectWork(workspaceId, folder, {
          ...stored, state: 'done', decisionGate: { required: true, status: 'approved', ...(note ? { note } : {}) },
        } satisfies TaskRecord)
        void this.releaseReadyTasks(workspaceId, folder).catch(() => {})
      }
      activity(projectId, 'review', `${action === 'approve-gate' ? '批准放行' : '退回修改'}${revision ? ' · 第 ' + revision + ' 版' : ''} · ${stored.title || taskKeyOf(stored)}`, id)
      return {}
    }
    if (action === 'cancel-task') {
      const id = taskRecordId(input)
      const stored = readProjectWork<Record>(workspaceId, folder).find(row => row.id === id)
      if (!stored || 'kind' in stored) throw new DirsStoreError('not-found', '找不到项目任务')
      const cancelled = await this.cancelStoredTask(workspaceId, folder, stored)
      return cancelled.sessionId === undefined ? {} : { sessionId: cancelled.sessionId }
    }
    if (action === 'resume-task') {
      const id = taskRecordId(input)
      const stored = readProjectWork<Record>(workspaceId, folder).find(row => row.id === id)
      if (!stored || 'kind' in stored) throw new DirsStoreError('not-found', '找不到项目任务')
      if (stored.decisionGate?.required && stored.state !== 'interrupted') throw new DirsStoreError('conflict', '只能恢复已中断的审批任务')
      const note = optionalText(input, 'note', 4000)
      const reset: TaskRecord = {
        ...stored, state: 'active', failureCount: 0, error: undefined, callbackPending: 1,
      }
      saveProjectWork(workspaceId, folder, reset)
      const controller = this.controller()
      if (reset.sessionId !== undefined && typeof controller?.prompt === 'function') {
        const requestId = reset.callbackRequestId ?? dispatchRequestPrefix + crypto.randomUUID()
        const logId = crypto.randomUUID()
        saveProjectWork(workspaceId, folder, { ...reset, callbackRequestId: requestId, lastDispatchId: logId })
        try {
          await controller.prompt({
            sessionId: reset.sessionId, requestId, mode: 'steer',
            content: [{ type: 'text', text: resumeBrief(reset, note) }],
          }, new AbortController().signal)
        } catch (error) {
          const failed = readProjectWork<TaskRecord>(workspaceId, folder).find(row => row.id === reset.id) ?? reset
          saveProjectWork(workspaceId, folder, { ...failed, callbackPending: 0, state: 'interrupted', error: errorText(error) })
          throw new DirsStoreError('conflict', errorText(error))
        }
        appendDispatchLog(workspaceId, folder, {
          id: logId, ...(reset.runId ? { runId: reset.runId } : {}), taskId: reset.id, kind: 'send',
          fromSessionId: reset.parentMainSessionId ?? 'lawyer', toSessionId: reset.sessionId,
          summary: '人工恢复：续跑提示已下发', createdAt: new Date().toISOString(),
        })
        activity(projectId, 'task', `恢复任务 · ${reset.title || taskKeyOf(reset)}`, reset.id)
        return { sessionId: reset.sessionId }
      }
      // 没有会话（或宿主不能追加指令）：按原交办重新派发一次。
      const request = this.relaunchRequest(reset)
      if (!request) throw new DirsStoreError('invalid', '该任务缺少交办说明，无法重新派发')
      const sessionId = await this.launch(workspace, target, request, new AbortController().signal, reset.id, true)
      activity(projectId, 'task', `恢复任务 · ${reset.title || taskKeyOf(reset)}`, reset.id)
      return { sessionId }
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
      if (stored?.decisionGate?.required) throw new DirsStoreError('conflict', '请在指挥台按交付版本批准或退回')
      const { implicit: _implicit, ...task } = current
      // 会话完成事件可能在查询 Team 投影期间更新了这条任务，只覆盖用户明确选择的状态。
      saveProjectWork(workspaceId, folder, { ...task, ...stored, source: current.source, state } satisfies TaskRecord)
    }
    if (current.state !== state && current.title) {
      const label = {
        todo: '待开始', active: '进行中', waiting: '待答复', review: '待验收',
        done: '已完成', blocked: '等待前置', interrupted: '已中断', cancelled: '已取消',
      }[state]
      activity(projectId, 'task', `${label} · ${current.title}`, id)
    }
    // 任务收尾（完成或取消）都可能腾出并发名额、放行下游。
    if (state === 'done' || state === 'cancelled') {
      void this.releaseReadyTasks(workspaceId, folder).catch(() => {})
    }
    return {}
  }

  /**
   * 独立任务会话向主会话提问：任务置为等待答复，并把问题唤醒到主会话。
   * @param childAgent - 提问的独立任务会话。
   * @param input - 问题、可选建议答案与可选任务键（用于校验会话归属）。
   */
  async askLead(childAgent: Agent, input: { question: string; options?: string[]; taskKey?: string }): Promise<ProjectAskResult> {
    const located = this.locateTask(childAgent.session.id)
    if (!located) throw new DirsStoreError('forbidden', '只有项目内已派发的独立任务会话可以向主会话提问')
    const { workspace, folder, record } = located
    const parent = record.parentMainSessionId
    if (!parent) throw new DirsStoreError('forbidden', '当前任务没有可提问的项目主会话')
    const question = input.question.trim()
    if (!question || question.length > 4000) throw new DirsStoreError('invalid', '请提供有效的提问内容')
    const options = input.options?.map(option => option.trim()).filter(option => option !== '').slice(0, 12)
    if (input.taskKey !== undefined && taskKeyOf(record) !== input.taskKey) {
      throw new DirsStoreError('conflict', '提问的任务键与当前会话不符')
    }
    const askId = `ask-${crypto.randomUUID()}`
    const logId = crypto.randomUUID()
    const current = readProjectWork<TaskRecord>(workspace.id, folder).find(row => row.id === record.id) ?? record
    const task: TaskRecord = {
      ...current, state: 'waiting', lastDispatchId: logId,
      pendingQuestion: {
        id: askId, text: question, askedAt: new Date().toISOString(),
        ...(options?.length ? { options } : {}),
      },
    }
    saveProjectWork(workspace.id, folder, task)
    appendDispatchLog(workspace.id, folder, {
      id: logId, ...(task.runId ? { runId: task.runId } : {}), taskId: task.id, kind: 'ask',
      fromSessionId: childAgent.session.id, toSessionId: parent,
      summary: question.length > 400 ? question.slice(0, 400) + '…' : question,
      createdAt: new Date().toISOString(),
    })
    const leadAgent = await this.agentOf(parent)
    const woken = leadAgent !== undefined && wakeProjectAgent(leadAgent, askContext(task, question, options),
      '请先答复上一条子会话提问：可直接用 project_reply 工具，或在回复末尾给一个 dsh-orch 的 reply 块；需要用户拍板时先转请用户确认。')
    activity(projectIdentity(workspace.id, folder), 'task', `子会话提问 · ${task.title || taskKeyOf(task)}`, task.id)
    return {
      taskId: task.id, taskKey: taskKeyOf(task), askId, leadSessionId: parent, woken,
      message: woken
        ? `已把提问唤醒到项目主会话 ${parent}，任务进入等待答复。`
        : `提问已记录（任务 ${taskKeyOf(task)}），但项目主会话 ${parent} 当前未就绪；可稍后查看状态或直接代答。`,
    }
  }

  /**
   * 答复子会话的提问：清空待答复、唤醒子会话继续执行。
   *
   * 调用方可以是主会话（Agent）、某个会话 id，或项目作用域（用户在工作台代答）；
   * 只有主会话与项目作用域能答复，独立任务会话不能代自己答复。
   * @param actor - 答复方。
   * @param input - 目标任务、可选 askId（幂等校验）与答复正文。
   */
  async replyQuestion(actor: OrchestrationActor, input: {
    id?: string; taskId?: string; taskKey?: string; askId?: string; answer: string; workspaceId?: string; folder?: string
  }): Promise<ProjectReplyResult> {
    const answer = input.answer.trim()
    if (!answer || answer.length > replyAnswerLimit) throw new DirsStoreError('invalid', '请提供有效的答复内容')
    const { workspaceId, folder, record } = await this.replyTarget(actor, input)
    const pending = record.pendingQuestion
    if (input.askId !== undefined && pending !== undefined && pending.id !== input.askId) {
      throw new DirsStoreError('conflict', '该提问已被答复或被新的提问替换')
    }
    const actorId = actorSessionId(actor)
    const logId = crypto.randomUUID()
    const current = readProjectWork<TaskRecord>(workspaceId, folder).find(row => row.id === record.id) ?? record
    const { pendingQuestion: _question, ...rest } = current
    const task: TaskRecord = {
      ...rest, lastDispatchId: logId,
      ...(current.state === 'waiting' ? { state: 'active' as ProjectTaskState } : {}),
    }
    saveProjectWork(workspaceId, folder, task)
    appendDispatchLog(workspaceId, folder, {
      id: logId, ...(task.runId ? { runId: task.runId } : {}), taskId: task.id, kind: 'reply',
      fromSessionId: actorId ?? 'lawyer', toSessionId: task.sessionId,
      summary: answer.length > 400 ? answer.slice(0, 400) + '…' : answer,
      createdAt: new Date().toISOString(),
    })
    const childAgent = task.sessionId ? await this.agentOf(task.sessionId) : undefined
    const woken = childAgent !== undefined && wakeProjectAgent(childAgent, replyContext(task, answer),
      '主会话已答复你上一条提问，请按答复继续完成本任务；完成后照常列出产出文件。')
    if (woken && childAgent && !this.disposed && task.callbackRequestId !== undefined && task.callbackPending === 1) {
      // 答复唤醒出来的这一轮仍算同一笔派发：它的结束才会给主会话回流完工回执。
      this.rearmedDelegations.set(childAgent.session.id, task.callbackRequestId)
    }
    activity(projectIdentity(workspaceId, folder), 'task', `答复子会话提问 · ${task.title || taskKeyOf(task)}`, task.id)
    return {
      taskId: task.id, taskKey: taskKeyOf(task), ...(task.sessionId ? { sessionId: task.sessionId } : {}), woken,
      message: woken
        ? `已答复任务 ${taskKeyOf(task)} 并唤醒其会话继续执行。`
        : `答复已记录，但任务 ${taskKeyOf(task)} 的会话暂未唤醒。`,
    }
  }

  /**
   * 向已有独立任务会话原地追加指令（不新建会话）。
   * @param leadAgent - 项目主会话。
   * @param input - 目标任务（任务键或会话 id）与追加指令。
   * @param signal - 取消信号。
   */
  async sendToTask(leadAgent: Agent, input: {
    taskKey?: string; sessionId?: string; message: string; expectedArtifacts?: string[]; runId?: string
  }, signal: AbortSignal = new AbortController().signal,
  revisionRequest?: ProjectScope & { revision: number; note: string }): Promise<ProjectSendResult> {
    const lead = this.activeLead(leadAgent.session.id)
    if (!lead) throw new DirsStoreError('forbidden', '请从已设置的项目主会话发起任务追问')
    const workspace = lead.workspace
    const target = await projectDirectory(workspace, resolve(workspace.path, lead.folder))
    if (target.folder !== lead.folder) throw new DirsStoreError('forbidden', '项目目录关联已变化，请先更新项目目录')
    const message = input.message.trim()
    if (message === '' || message.length > 64 * 1024) throw new DirsStoreError('invalid', '请提供有效的追问内容')
    const key = input.taskKey ?? input.sessionId
    if (key === undefined) throw new DirsStoreError('invalid', '请指定要追问的任务键或会话')
    const members = projectMemberIds(workspace.id, target.folder, workspace.sessionIds)
    let stored = this.locateStoredTask(workspace.id, target.folder, key)
    const sessionId = stored?.sessionId ?? (members.includes(key) ? key : undefined)
    if (sessionId === undefined) throw new DirsStoreError('not-found', '找不到可追问的项目任务会话')
    if (!members.includes(sessionId)) throw new DirsStoreError('forbidden', '该任务会话已不在当前项目')
    const controller = this.controller()
    if (typeof controller?.prompt !== 'function') throw new DirsStoreError('invalid', '宿主未提供向会话追加指令的接口')
    const resolved = await controller.resolveAgent(sessionId).catch(() => undefined)
    if (!resolved || 'error' in resolved) throw new DirsStoreError('not-found', '宿主无法打开该任务的会话')
    const expectedArtifacts = await expectedProjectArtifacts(target.path, input.expectedArtifacts)
    // 目录、会话和文件校验跨越多个 await。落库前重读，避免双击或并发批准重复发出修改请求。
    if (revisionRequest) {
      const current = this.locateStoredTask(workspace.id, target.folder, key)
      const currentLead = this.activeLead(leadAgent.session.id)
      if (workspace.id !== revisionRequest.workspaceId || target.folder !== revisionRequest.folder
        || !current || current.id !== key || !awaitingApproval(current)
        || current.sessionId !== sessionId || current.parentMainSessionId !== leadAgent.session.id
        || (current.revision ?? 0) !== revisionRequest.revision || currentLead?.workspaceId !== workspace.id || currentLead.folder !== target.folder) {
        throw new DirsStoreError('conflict', '该版本已处理或归属已改变，请刷新')
      }
      stored = current
    }
    const runId = input.runId ?? stored?.runId ?? newRunId()
    const logId = crypto.randomUUID()
    const requestId = dispatchRequestPrefix + crypto.randomUUID()
    const base = stored ?? {
      id: `session:${sessionId}`, title: '', source: 'manual' as const, state: 'todo' as ProjectTaskState, sessionId,
    }
    const task: TaskRecord = {
      ...base, sessionId, childSessionId: sessionId, parentMainSessionId: leadAgent.session.id,
      dispatchKind: 'session', state: 'active', error: undefined, runId, lastDispatchId: logId,
      callbackRequestId: requestId, callbackQueued: undefined,
      ...(base.decisionGate?.required ? {
        decisionGate: { required: true, status: 'pending' as const, ...(revisionRequest ? { note: revisionRequest.note } : {}) },
        callbackSummary: undefined, callbackFullPath: undefined, artifactsJson: undefined,
      } : {}),
      callbackPending: base.decisionGate?.required || readProjectOrchestration(workspace.id, target.folder).autoCallback ? 1 : 0,
      delivered: true,
      ...(expectedArtifacts ? { expectedArtifacts } : {}),
    }
    signal.throwIfAborted()
    saveProjectWork(workspace.id, target.folder, task)
    try {
      await controller.prompt({
        sessionId, requestId, mode: 'steer',
        content: [{ type: 'text', text: sendBrief(task, message) }],
      }, signal)
    } catch (error) {
      const failed = readProjectWork<TaskRecord>(workspace.id, target.folder).find(row => row.id === task.id) ?? task
      if (failed.callbackRequestId !== requestId || failed.state !== 'active') throw error
      saveProjectWork(workspace.id, target.folder, revisionRequest && stored ? stored : {
        ...failed, callbackPending: 0,
        ...(failed.state === 'active' ? { state: 'todo' as ProjectTaskState } : {}),
        error: errorText(error),
      })
      throw new DirsStoreError('conflict', errorText(error))
    }
    appendDispatchLog(workspace.id, target.folder, {
      id: logId, runId, taskId: task.id, kind: 'send',
      fromSessionId: leadAgent.session.id, toSessionId: sessionId,
      summary: message.length > 400 ? message.slice(0, 400) + '…' : message,
      createdAt: new Date().toISOString(),
    })
    activity(projectIdentity(workspace.id, target.folder), 'task', `追问任务 · ${task.title || taskKeyOf(task)}`, task.id)
    return {
      taskId: task.id, taskKey: taskKeyOf(task), sessionId, runId,
      message: `已向任务 ${taskKeyOf(task)} 的会话 ${sessionId} 追加指令（批次 ${runId}）。`,
    }
  }

  /**
   * 读取一条编排状态快照：任务、待答复问题与最近往来日志。
   * @param sessionId - 任意项目会话（主会话看整个项目，子会话看自己所在项目）。
   * @param runId - 可选批次过滤（`run-YYYYMMDD-HHmm`）。
   */
  async orchestrationStatus(sessionId: string, runId?: string): Promise<ProjectOrchestrationStatus> {
    const lead = this.activeLead(sessionId)
    const located = lead ? undefined : this.locateTask(sessionId)
    const workspaceId = lead?.workspaceId ?? located?.workspace.id
    const folder = lead?.folder ?? located?.folder
    if (workspaceId === undefined || folder === undefined) {
      throw new DirsStoreError('forbidden', '当前会话不属于任何项目')
    }
    const leadSessionId = readProjectLead(workspaceId, folder)?.sessionId
    const tasks = readProjectWork<TaskRecord>(workspaceId, folder)
      .filter(record => !isDispatchLog(record))
      .filter(record => runId === undefined || record.runId === runId)
      .map(record => ({
        taskId: record.id, taskKey: taskKeyOf(record), title: record.title || '', state: record.state,
        ...(record.sessionId ? { sessionId: record.sessionId } : {}),
        ...(record.runtimeProvider || record.runtimeModel
          ? { route: [record.runtimeProvider, record.runtimeModel, record.runtimeEffort].filter(Boolean).join(' / ') }
          : {}),
        ...(record.runId ? { runId: record.runId } : {}),
        ...(record.pendingQuestion ? { waiting: record.pendingQuestion.text } : {}),
      }))
    const logs = readDispatchLogs(workspaceId, folder).filter(log => runId === undefined || log.runId === runId)
    const labels: { [key: string]: string } = {
      todo: '待开始', active: '进行中', waiting: '等待答复', review: '待验收', done: '已完成',
      blocked: '受阻', interrupted: '已中断', cancelled: '已取消',
    }
    const lines = tasks.map(task => {
      const parts = [labels[task.state] ?? task.state, task.title || '(未命名任务)', `任务键 ${task.taskKey}`]
      if (task.sessionId) parts.push(`会话 ${task.sessionId}`)
      if (task.route) parts.push(`执行 ${task.route}`)
      if (task.runId) parts.push(`批次 ${task.runId}`)
      const line = `- ${parts.join(' · ')}`
      return task.waiting ? `${line}\n  ↳ 等待答复：${task.waiting.split('\n').join(' ')}` : line
    })
    const recent = logs.slice(0, 8).map(log => `- ${log.kind} · ${log.summary}（${log.createdAt.slice(11, 19)}）`)
    const text = [
      `## 项目编排状态 · ${folder}`,
      ...(runId ? [`批次：${runId}`] : []),
      ...(leadSessionId ? [`项目主会话：${leadSessionId}`] : []),
      '',
      ...(lines.length ? lines : ['当前没有项目任务。']),
      ...(recent.length ? ['', '最近往来：', ...recent] : []),
    ].join('\n')
    return {
      workspaceId, folder, ...(runId ? { runId } : {}), ...(leadSessionId ? { leadSessionId } : {}),
      tasks, logs, text,
    }
  }

  /**
   * 答复时定位目标任务。
   *
   * 项目作用域（用户在工作台代答）按传入的 workspaceId + folder 定位；其余调用方必须是
   * 项目主会话 —— 独立任务会话不能答复自己的提问（它只能向主会话提问）。
   */
  private async replyTarget(actor: OrchestrationActor, input: { id?: string; taskId?: string; taskKey?: string; workspaceId?: string; folder?: string }):
    Promise<{ workspaceId: string; folder: string; record: TaskRecord }> {
    const key = input.id ?? input.taskId ?? input.taskKey
    const scope = actorScope(actor) ?? (input.workspaceId !== undefined && input.folder !== undefined
      ? { workspaceId: input.workspaceId, folder: input.folder }
      : undefined)
    if (scope) {
      if (key === undefined) throw new DirsStoreError('invalid', '请指定要答复的任务')
      const record = this.locateStoredTask(scope.workspaceId, scope.folder, key)
      if (!record) throw new DirsStoreError('not-found', '找不到要答复的项目任务')
      return { workspaceId: scope.workspaceId, folder: scope.folder, record }
    }
    const actorId = actorSessionId(actor)
    if (actorId === undefined) throw new DirsStoreError('invalid', '请指定要答复的任务所在项目')
    const lead = this.activeLead(actorId)
    if (!lead) throw new DirsStoreError('forbidden', '请从项目主会话答复子会话提问')
    if (key !== undefined) {
      const record = this.locateStoredTask(lead.workspaceId, lead.folder, key)
      if (!record) throw new DirsStoreError('not-found', '找不到要答复的项目任务')
      return { workspaceId: lead.workspaceId, folder: lead.folder, record }
    }
    // 省略任务键时唯一能确定对象的情形：项目里刚好只有一个待答复提问。
    const waiting = readProjectWork<TaskRecord>(lead.workspaceId, lead.folder)
      .filter(record => !isDispatchLog(record) && record.pendingQuestion !== undefined)
    if (waiting.length !== 1) throw new DirsStoreError('invalid', '请指定要答复的任务键')
    return { workspaceId: lead.workspaceId, folder: lead.folder, record: waiting[0]! }
  }

  async delegate(agent: Agent, request: Omit<LaunchRequest, 'source'> & { brief: string }, signal: AbortSignal): Promise<string> {
    const result = await this.delegateWithRoute(agent, request, signal)
    return result.sessionId
  }

  async delegateWithRoute(agent: Agent, request: Omit<LaunchRequest, 'source'> & { brief: string }, signal: AbortSignal): Promise<{ sessionId: string; provider?: string; model?: string; reasoningEffort?: string; runId: string }> {
    const lead = this.activeLead(agent.session.id)
    if (!lead) throw new DirsStoreError('forbidden', '请从已设置的项目主会话发起交办')
    const { workspace } = lead
    const target = await projectDirectory(workspace, resolve(workspace.path, lead.folder))
    if (target.folder !== lead.folder) throw new DirsStoreError('forbidden', '项目目录关联已变化，请先更新项目目录')
    if (request.targetSessionId !== undefined && (request.targetSessionId === agent.session.id || !workspace.sessionIds?.includes(request.targetSessionId)
        || !projectMemberIds(workspace.id, target.folder, workspace.sessionIds).includes(request.targetSessionId))) {
      throw new DirsStoreError('forbidden', '请选择当前项目内已关联的其他普通会话')
    }
    const requestedRun = request.runId ?? newRunId()
    const expectedArtifacts = await expectedProjectArtifacts(target.path, request.expectedArtifacts)
    const sessionId = await this.launch(workspace, target, { ...request, runId: requestedRun, expectedArtifacts, parentMainSessionId: agent.session.id, source: 'delegated' }, signal)
    const saved = readProjectWork<TaskRecord>(workspace.id, target.folder).find(task => task.id === `launch:${request.id}`)
    const runId = saved?.runId ?? requestedRun
    if (saved && !saved.lastDispatchId) {
      const logId = crypto.randomUUID()
      saveProjectWork(workspace.id, target.folder, { ...saved, runId, lastDispatchId: logId })
      appendDispatchLog(workspace.id, target.folder, {
        id: logId, runId, taskId: saved.id, kind: 'delegate',
        fromSessionId: agent.session.id, toSessionId: sessionId,
        summary: request.title, createdAt: new Date().toISOString(),
      })
    }
    return {
      sessionId, runId,
      ...(saved?.runtimeProvider ? { provider: saved.runtimeProvider } : {}),
      ...(saved?.runtimeModel ? { model: saved.runtimeModel } : {}),
      ...(saved?.runtimeEffort ? { reasoningEffort: saved.runtimeEffort } : {}),
    }
  }

  private launch(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal = new AbortController().signal, existingTask?: string, resume = false): Promise<string> {
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(input.id)) throw new DirsStoreError('invalid', '无效的任务请求标识')
    const key = JSON.stringify([workspace.id, target.folder, input.id])
    const fingerprint = launchFingerprint(input)
    const running = this.launching.get(key)
    if (running) {
      if (running.fingerprint !== fingerprint) throw new DirsStoreError('conflict', '该请求标识已用于另一项任务')
      return running.pending
    }
    const result = this.launchOnce(workspace, target, input, signal, existingTask, resume)
    this.launching.set(key, { fingerprint, pending: result })
    void result.finally(() => { this.launching.delete(key) }).catch(() => {})
    return result
  }

  private async resolveDelegatedRoute(route: Route): Promise<Route> {
    const catalog = await this.modelController()?.catalog().catch(() => undefined)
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

  private async launchOnce(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal: AbortSignal, existingTask?: string, resume = false): Promise<string> {
    const controller = this.controller()
    const workingDirectory = this.ctx.get('workingDirectory') as { set(agent: Agent, path: string): Promise<string> } | undefined
    if (typeof controller?.create !== 'function' || typeof workingDirectory?.set !== 'function') throw new DirsStoreError('invalid', '宿主未提供创建项目会话的接口')
    const recordId = existingTask ?? `launch:${input.id}`
    const prior = readProjectWork<Record>(workspace.id, target.folder).find(record => record.id === recordId)
    if (prior && ('kind' in prior || launchFingerprint(prior) !== launchFingerprint(input))) {
      throw new DirsStoreError('conflict', '该请求标识已用于另一项任务')
    }
    // 熔断：同一任务连续失败到阈值后不再自动派发，必须人工核查后手动恢复。
    if (prior && !('kind' in prior) && (prior.failureCount ?? 0) >= failureBreakerLimit && !resume) {
      throw new DirsStoreError('conflict', '连续失败已熔断，请人工核查后手动重试')
    }
    // `decisionGate` 在请求里是布尔开关，落库后是门对象，故先摘掉再按需重建。
    const { decisionGate: gateRequired, ...launchInput } = input
    const record: TaskRecord = prior ?? {
      ...launchInput, id: recordId, state: 'todo', model: input.route?.model,
      ...(gateRequired === true ? { decisionGate: { required: true, status: 'pending' as const } } : {}),
    }
    if (prior?.state === 'blocked' && !existingTask) return prior.sessionId ?? recordId
    if ((record.delivered || record.callbackSummary !== undefined) && record.sessionId && existingTask === undefined) return record.sessionId
    // 依赖与并发检查：未就绪就落库为等待，既不建原生会话也不下派任何指令。
    if (!resume && record.source === 'delegated' && input.brief !== undefined) {
      const ready = this.dependenciesReady(workspace.id, target.folder, record.dependsOn)
        && this.activeDelegatedCount(workspace.id, target.folder, recordId) < this.concurrencyLimit(workspace.id, target.folder)
      if (!ready) {
        const blocked = this.blockTask(workspace.id, target.folder, recordId, record, input)
        return blocked.sessionId ?? recordId
      }
    }
    signal.throwIfAborted()
    const resolvedRoute = input.brief && input.route ? await this.resolveDelegatedRoute(input.route) : undefined
    const save = (task = record) => saveProjectWork(workspace.id, target.folder, task)
    const latest = () => readProjectWork<TaskRecord>(workspace.id, target.folder).find(task => task.id === recordId) ?? record
    const wasReserved = record.sessionId !== undefined
    // Reserve a native id before the first await so a partial create can be recovered.
    record.sessionId ??= input.targetSessionId ?? crypto.randomUUID()
    if (input.runId !== undefined) record.runId ??= input.runId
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
        record.callbackPending = record.decisionGate?.required || readProjectOrchestration(workspace.id, target.folder).autoCallback ? 1 : 0
        record.state = 'active'
        record.error = undefined
        // 先设待回流，再提交原生请求，覆盖模型在 prompt 返回前结束的情况。
        save()
        await controller.prompt({
          sessionId: record.sessionId, requestId: record.callbackRequestId, mode: 'steer',
          content: [{ type: 'text', text: delegationBrief(target.path, input.title, input.brief, input.expectedArtifacts, {
            taskKey: input.id, ...(record.runId ? { runId: record.runId } : {}),
          }) }],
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
