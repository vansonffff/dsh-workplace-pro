import { readdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { WorkspaceRegistryFace } from './dirs-store.ts'
import { DirsStoreError } from './dirs-store.ts'
import { bindFolderSession, explicitlyRegisteredFolders, findProjectLead, listFolderSessions, projectMemberIds, projectEntries, projectFoldersWithRecords, projectIdentity, readProjectLead, readProjectRoleKeys, readProjectWork, reattachProject, registeredProjects, registerProjectFolder, saveProjectEntry, saveProjectLead, saveProjectWork, saveWorkspaceProjectMode, workspaceProjectMode } from './dirs-config.ts'
import { fencedProjectTarget, resolveWorkspaceFolder } from './project-fence.ts'
import { projectTaskSyncKey, WORKSPACE_ROOT_FOLDER } from './project-board-types.ts'
import type { ProjectActivity, ProjectBoardFolder, ProjectBoardSnapshot, ProjectCalendarEvent, ProjectFile, ProjectTask, ProjectTaskState, ProjectSyncResult, WorkspaceProjectSettings } from './project-board-types.ts'
import { ProjectCalendarSync } from './project-calendar-sync.ts'
import { folderSessionCreator } from './folder-session-host.ts'
import { ProjectDidaSync } from './project-dida-sync.ts'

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

function syncResult(projectId: string, item: string, method: 'calendar' | 'dida', target: string, result: { ok: boolean; message: string; targetLabel?: string }) {
  saveProjectEntry(projectId, 'sync-result', { id: JSON.stringify([item, method, target]), item, method, target, at: new Date().toISOString(), ...result })
}

function activity(projectId: string, kind: ProjectActivity['kind'], title: string, target?: string) {
  saveProjectEntry(projectId, 'activity', { id: crypto.randomUUID(), kind, title, at: new Date().toISOString(), target } satisfies ProjectActivity)
}

export class ProjectBoardHost {
  private launching = new Map<string, { fingerprint: string; pending: Promise<string> }>()
  private calendar: ProjectCalendarSync
  private dida: ProjectDidaSync

  constructor(private readonly ctx: Context, private readonly registry: WorkspaceRegistryFace) {
    this.calendar = new ProjectCalendarSync(ctx)
    this.dida = new ProjectDidaSync(ctx)
  }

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
        const { id, title, source, state, sessionId, model, error, dueDate } = record
        tasks.push({ id, title, source, state, ...(sessionId && members.includes(sessionId) ? { sessionId } : {}), model, error, dueDate })
      }
    }
    const recorded = new Set(tasks.map(task => task.sessionId))
    for (const id of members) {
      if (id !== lead && !recorded.has(id)) tasks.push({ id: `session:${id}`, title: '', source: 'manual', state: 'todo', sessionId: id, implicit: true })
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
      const namedTasks = tasks.filter(task => !task.implicit)
      // Bound simultaneous Session observations without capping the number of project sessions.
      for (let offset = 0; offset < namedTasks.length; offset += 12) {
        await Promise.all(namedTasks.slice(offset, offset + 12).map(async task => {
          if (task.sessionId) task.model = await this.model(task.sessionId) ?? task.model
        }))
      }
    }
    return { folder, path, members, lead, strictRoles: lead !== undefined && configured?.strictRoles === true,
      roleKeys: readProjectRoleKeys(workspace.id, folder), tasks, teamEnabled, teamError }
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
    return { folders, settings, models: (catalog?.groups ?? []).flatMap(group => group.models.map(model => ({ provider: group.id, model: model.id, label: model.name ?? model.id }))),
      canCreate: typeof controller?.create === 'function', canRestrict: typeof (this.ctx.get('tools') as { guard?: unknown } | undefined)?.guard === 'function',
      roles: this.roles(workspaceId) }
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
    throw new DirsStoreError('invalid', '项目会话缺少所需的滴答清单 MCP 工具')
  }

  async change(workspaceId: string, path: string, input: { [key: string]: unknown }): Promise<{ sessionId?: string; folder?: string }> {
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
      const item = event ?? (task?.title ? { id: projectTaskSyncKey(task), title: task.title, date: task.dueDate } : undefined)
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
      const stored = readProjectWork<Record>(workspaceId, folder).find(record => record.id === id)
      const { implicit: _implicit, ...task } = current
      saveProjectWork(workspaceId, folder, { ...stored, ...task, source: current.source, state } satisfies TaskRecord)
    }
    if (current.state !== state && current.title) {
      const label = { todo: '待开始', active: '进行中', review: '待验收', done: '已完成' }[state]
      activity(projectId, 'task', `${label} · ${current.title}`, id)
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
        || !projectMemberIds(workspace.id, target.folder, workspace.sessionIds).includes(request.targetSessionId))) {
      throw new DirsStoreError('forbidden', '请选择当前项目内已关联的其他普通会话')
    }
    if (request.targetSessionId !== undefined && request.route !== undefined) throw new DirsStoreError('invalid', '续派沿用该会话的模型配置')
    return this.launch(workspace, target, { ...request, source: 'delegated' }, signal)
  }

  private launch(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal = new AbortController().signal, existingTask?: string): Promise<string> {
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(input.id)) throw new DirsStoreError('invalid', '无效的任务请求标识')
    const key = JSON.stringify([workspace.id, target.folder, input.id])
    const fingerprint = JSON.stringify([input.title, input.brief, input.source, input.route?.provider, input.route?.model, input.targetSessionId])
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

  private async launchOnce(workspace: Workspace, target: { folder: string; path: string }, input: LaunchRequest, signal: AbortSignal, existingTask?: string): Promise<string> {
    const controller = this.controller()
    const workingDirectory = this.ctx.get('workingDirectory') as { set(agent: Agent, path: string): Promise<string> } | undefined
    if (typeof controller?.create !== 'function' || typeof workingDirectory?.set !== 'function') throw new DirsStoreError('invalid', '宿主未提供创建项目会话的接口')
    const recordId = existingTask ?? `launch:${input.id}`
    const prior = readProjectWork<Record>(workspace.id, target.folder).find(record => record.id === recordId)
    if (prior && ('kind' in prior || prior.title !== input.title || prior.brief !== input.brief || prior.source !== input.source
        || prior.route?.provider !== input.route?.provider || prior.route?.model !== input.route?.model || prior.targetSessionId !== input.targetSessionId)) {
      throw new DirsStoreError('conflict', '该请求标识已用于另一项任务')
    }
    const record: TaskRecord = prior ?? { ...input, id: recordId, state: 'todo', model: input.route?.model }
    if (record.delivered && record.sessionId && existingTask === undefined) return record.sessionId
    signal.throwIfAborted()
    const save = () => saveProjectWork(workspace.id, target.folder, record)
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
      if (input.route) await controller.selectModel({ ...input.route, sessionId: record.sessionId })
      if (input.brief) {
        await controller.prompt({ sessionId: record.sessionId, requestId: input.id, content: [{ type: 'text', text: input.brief }] }, signal)
        record.state = 'active'
      }
      record.delivered = true
      record.error = undefined
      save()
      activity(projectIdentity(workspace.id, target.folder), 'task', `创建会话 · ${input.title}`, recordId)
      return record.sessionId
    } catch (error) {
      record.error = errorText(error)
      save()
      throw new DirsStoreError('conflict', record.error)
    }
  }
}
