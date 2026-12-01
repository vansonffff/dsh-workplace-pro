import { readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { WorkspaceRegistryFace } from './dirs-store.ts'
import { DirsStoreError } from './dirs-store.ts'
import { bindFolderSession, findProjectLead, listFolderSessions, projectFoldersWithRecords, readProjectLead, readProjectRoleKeys, readProjectWork, saveProjectLead, saveProjectWork } from './dirs-config.ts'
import { resolveWorkspaceFolder } from './project-fence.ts'
import { WORKSPACE_ROOT_FOLDER } from './project-board-types.ts'
import type { ProjectBoardFolder, ProjectBoardSnapshot, ProjectTask, ProjectTaskState } from './project-board-types.ts'

type Workspace = ReturnType<WorkspaceRegistryFace['list']>[number]
type Route = { provider: string; model: string }
type LaunchRequest = { id: string; title: string; source: 'manual' | 'delegated'; route?: Route; brief?: string; targetSessionId?: string }
type TaskRecord = Omit<ProjectTask, 'source'> & Pick<LaunchRequest, 'source' | 'route' | 'brief' | 'targetSessionId'> & { delivered?: boolean }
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
  modelCatalog(): Promise<{ groups: { id: string; models: { id: string; name?: string }[] }[] }>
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

export class ProjectBoardHost {
  private launching = new Map<string, { fingerprint: string; pending: Promise<string> }>()

  constructor(private readonly ctx: Context, private readonly registry: WorkspaceRegistryFace) {}

  private controller(): SessionController | undefined { return this.ctx.get('sessionController') as SessionController | undefined }

  private roles(workspaceId: string): ProjectBoardSnapshot['roles'] {
    const roles = this.ctx.get('workplaceSubagentRoles') as { list(workspaceId: string): ProjectBoardSnapshot['roles'] } | undefined
    return roles?.list(workspaceId) ?? []
  }

  private workspace(workspaceId: string): Workspace {
    const workspace = this.registry.list().find(row => row.id === workspaceId)
    if (!workspace) throw new DirsStoreError('not-found', '找不到工作区')
    return workspace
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

  private async folder(workspace: Workspace, folder: string, path: string, detail: boolean): Promise<ProjectBoardFolder> {
    const members = listFolderSessions(workspace.id, folder).filter(id => workspace.sessionIds?.includes(id))
    const configured = readProjectLead(workspace.id, folder)
    const lead = configured && members.includes(configured.sessionId) ? configured.sessionId : undefined
    const records = readProjectWork<Record>(workspace.id, folder)
    const tasks: ProjectTask[] = []
    const rootIds = new Set(lead ? [lead] : [])
    for (const record of records) {
      if ('kind' in record) {
        if (record.kind === 'root' && members.includes(record.sessionId)) rootIds.add(record.sessionId)
      } else {
        const { id, title, source, state, sessionId, model, error } = record
        tasks.push({ id, title, source, state, ...(sessionId && members.includes(sessionId) ? { sessionId } : {}), model, error })
      }
    }
    const recorded = new Set(tasks.map(task => task.sessionId))
    for (const id of members) {
      if (id !== lead && !recorded.has(id)) tasks.push({ id: `session:${id}`, title: '', source: 'manual', state: 'todo', sessionId: id })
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
          tasks.push({ id: item.id, title: item.subject, source: 'team', teamRoot: root, revision: item.revision,
            state: item.status === 'completed' ? accepted ? 'done' : 'review' : item.status === 'in_progress' ? 'active' : 'todo',
            sessionId: item.ownerId, ...(child?.id ? { child: { parentSessionId: child.parentId, childSessionId: child.id, mode: 'continuable' } } : {}) })
        }
      } catch (error) { teamError = '读取官方 Team 任务失败：' + errorText(error) }
    }
    if (detail) {
      // Bound simultaneous Session observations without capping the number of project sessions.
      for (let offset = 0; offset < tasks.length; offset += 12) {
        await Promise.all(tasks.slice(offset, offset + 12).map(async task => {
          if (task.sessionId) task.model = await this.model(task.sessionId) ?? task.model
        }))
      }
    }
    return { folder, path, members, lead, strictRoles: lead !== undefined && configured?.strictRoles === true,
      roleKeys: readProjectRoleKeys(workspace.id, folder), tasks, teamEnabled, teamError }
  }

  async read(workspaceId: string, selected?: string, includeModels = false): Promise<ProjectBoardSnapshot> {
    const workspace = this.workspace(workspaceId)
    const directories = await readdir(workspace.path, { withFileTypes: true })
    const names = new Set(directories.filter(entry => entry.isDirectory() && !entry.name.startsWith('.')).map(entry => entry.name))
    for (const folder of projectFoldersWithRecords(workspaceId)) names.add(folder)
    names.delete(WORKSPACE_ROOT_FOLDER)
    const folders: ProjectBoardFolder[] = []
    for (const name of [WORKSPACE_ROOT_FOLDER, ...[...names].sort((a, b) => a.localeCompare(b))]) {
      const target = await projectDirectory(workspace, resolve(workspace.path, name)).catch(() => undefined)
      if (target && !folders.some(item => item.folder === target.folder)) {
        folders.push(await this.folder(workspace, target.folder, target.path, target.folder === selected))
      }
    }
    const controller = this.controller()
    const catalog = includeModels && typeof controller?.modelCatalog === 'function' ? await controller.modelCatalog().catch(() => undefined) : undefined
    return { folders, models: (catalog?.groups ?? []).flatMap(group => group.models.map(model => ({ provider: group.id, model: model.id, label: model.name ?? model.id }))),
      canCreate: typeof controller?.create === 'function', canRestrict: typeof (this.ctx.get('tools') as { guard?: unknown } | undefined)?.guard === 'function',
      roles: this.roles(workspaceId) }
  }

  async change(workspaceId: string, path: string, input: { [key: string]: unknown }): Promise<{ sessionId?: string }> {
    const workspace = this.workspace(workspaceId)
    const target = await projectDirectory(workspace, path)
    const folder = target.folder
    const action = field(input, 'action')
    if (action === 'bind' || action === 'lead') {
      const id = field(input, 'sessionId')
      if (!workspace.sessionIds?.includes(id)) throw new DirsStoreError('forbidden', '只能选择本工作区的普通会话')
      if (action === 'bind') {
        if (!bindFolderSession(workspaceId, folder, id)) throw new DirsStoreError('conflict', '会话已关联其他项目')
      } else {
        if (!listFolderSessions(workspaceId, folder).includes(id)) throw new DirsStoreError('forbidden', '请选择本项目已关联的普通会话')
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
      if (!lead || !workspace.sessionIds?.includes(lead) || !listFolderSessions(workspaceId, folder).includes(lead)) {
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
      const stored = readProjectWork<Record>(workspaceId, folder).find(record => record.id === id)
      saveProjectWork(workspaceId, folder, { ...stored, ...current, source: current.source, state } satisfies TaskRecord)
    }
    return {}
  }

  async delegate(agent: Agent, request: Omit<LaunchRequest, 'source'> & { brief: string }, signal: AbortSignal): Promise<string> {
    const lead = findProjectLead(agent.session.id)
    if (!lead) throw new DirsStoreError('forbidden', '请从已设置的项目主会话发起交办')
    const workspace = this.workspace(lead.workspaceId)
    if (!workspace.sessionIds?.includes(agent.session.id)) throw new DirsStoreError('forbidden', '主会话已离开该工作区')
    const target = await projectDirectory(workspace, resolve(workspace.path, lead.folder))
    if (request.targetSessionId !== undefined && (request.targetSessionId === agent.session.id || !workspace.sessionIds?.includes(request.targetSessionId)
        || !listFolderSessions(workspace.id, target.folder).includes(request.targetSessionId))) {
      throw new DirsStoreError('forbidden', '请选择当前项目内已关联的其他普通会话')
    }
    if (request.targetSessionId !== undefined && request.route !== undefined) throw new DirsStoreError('invalid', '续派沿用该会话的模型配置')
    return this.launch(workspace, target, { ...request, source: 'delegated' }, signal)
  }

  private launch(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal = new AbortController().signal): Promise<string> {
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(input.id)) throw new DirsStoreError('invalid', '无效的任务请求标识')
    const key = JSON.stringify([workspace.id, target.folder, input.id])
    const fingerprint = JSON.stringify([input.title, input.brief, input.source, input.route?.provider, input.route?.model, input.targetSessionId])
    const running = this.launching.get(key)
    if (running) {
      if (running.fingerprint !== fingerprint) throw new DirsStoreError('conflict', '该请求标识已用于另一项任务')
      return running.pending
    }
    const result = this.launchOnce(workspace, target, input, signal)
    this.launching.set(key, { fingerprint, pending: result })
    void result.finally(() => { this.launching.delete(key) }).catch(() => {})
    return result
  }

  private async launchOnce(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal: AbortSignal): Promise<string> {
    const controller = this.controller()
    const workingDirectory = this.ctx.get('workingDirectory') as { set(agent: Agent, path: string): Promise<string> } | undefined
    if (typeof controller?.create !== 'function' || typeof workingDirectory?.set !== 'function') throw new DirsStoreError('invalid', '宿主未提供创建项目会话的接口')
    const recordId = `launch:${input.id}`
    const prior = readProjectWork<Record>(workspace.id, target.folder).find(record => record.id === recordId)
    if (prior && ('kind' in prior || prior.title !== input.title || prior.brief !== input.brief || prior.source !== input.source
        || prior.route?.provider !== input.route?.provider || prior.route?.model !== input.route?.model || prior.targetSessionId !== input.targetSessionId)) {
      throw new DirsStoreError('conflict', '该请求标识已用于另一项任务')
    }
    const record: TaskRecord = prior ?? { ...input, id: recordId, state: 'todo', model: input.route?.model }
    if (record.delivered && record.sessionId) return record.sessionId
    signal.throwIfAborted()
    const save = () => saveProjectWork(workspace.id, target.folder, record)
    // Reserve a native id before the first await so a partial create can be recovered.
    record.sessionId ??= input.targetSessionId ?? crypto.randomUUID()
    save()
    try {
      if (!this.workspace(workspace.id).sessionIds?.includes(record.sessionId)) {
        if (input.targetSessionId !== undefined) throw new Error('该会话已离开工作区')
        const registry = this.registry as WorkspaceRegistryFace & { get?(id: string): { attachSession(id: string): Promise<void> } | undefined }
        const existing = prior === undefined ? undefined : await controller.resolveAgent(record.sessionId)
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
      if (!bindFolderSession(workspace.id, target.folder, record.sessionId)) throw new Error('会话已关联其他项目')
      if (input.targetSessionId === undefined && typeof controller.rename === 'function') await controller.rename({ sessionId: record.sessionId, title: input.title })
      if (input.route) await controller.selectModel({ ...input.route, sessionId: record.sessionId })
      if (input.brief) {
        await controller.prompt({ sessionId: record.sessionId, requestId: input.id, content: [{ type: 'text', text: input.brief }] }, signal)
        record.state = 'active'
      }
      record.delivered = true
      record.error = undefined
      save()
      return record.sessionId
    } catch (error) {
      record.error = errorText(error)
      save()
      throw new DirsStoreError('conflict', record.error)
    }
  }
}
