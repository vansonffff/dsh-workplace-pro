import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { bindFolderSession, closeDirsDb, findProjectLead, projectIdentity, registeredProjects, saveProjectEntry, saveProjectLead, saveProjectWork } from '../src/dirs-config.ts'
import { ProjectBoardHost } from '../src/project-board-host.ts'
import { DIDA_UNAVAILABLE } from '../src/project-dida-sync.ts'
import { localDateTime } from '../src/local-time.ts'
import { projectTaskSyncKey, WORKSPACE_ROOT_FOLDER } from '../src/project-board-types.ts'
import { seedDirs } from './helpers/dirs-test-db.ts'

describe('project board', () => {
  let tmp: string
  let root: string
  let path: string
  let other: string
  let members: string[]
  let services: { [key: string]: unknown }
  let board: ProjectBoardHost
  let makeBoard: () => ProjectBoardHost
  const agent = (id: string) => ({ session: { id } }) as unknown as Agent
  const prior = process.env.DSH_CODEX_PROJECT_CONFIG

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-board-test-')))
    root = join(tmp, 'workspace'); path = join(root, 'A'); other = join(root, 'B')
    mkdirSync(path, { recursive: true }); mkdirSync(other)
    seedDirs(join(tmp, 'dirs.db'), {})
    members = ['lead', 'second', 'outside', ...Array.from({ length: 20 }, (_, i) => `manual-${i}`)]
    services = { tools: { guard() {} } }
    const registry = { list: () => [{ id: 'ws', path: root, sessionIds: members }] }
    makeBoard = () => new ProjectBoardHost({ get: (name: string) => services[name] } as unknown as Context, registry)
    board = makeBoard()
  })
  afterEach(() => {
    closeDirsDb()
    if (prior === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
    else process.env.DSH_CODEX_PROJECT_CONFIG = prior
    rmSync(tmp, { recursive: true, force: true })
  })

  it('lists all native bindings and rejects a cross-folder lead or an out-of-root path', async () => {
    for (const id of members.slice(3)) bindFolderSession('ws', 'A', id)
    bindFolderSession('ws', 'B', 'outside')
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await expect(board.change('ws', path, { action: 'lead', sessionId: 'outside' })).rejects.toMatchObject({ code: 'forbidden' })
    await expect(board.change('ws', tmp, { action: 'bind', sessionId: 'lead' })).rejects.toMatchObject({ code: 'forbidden' })
    const snapshot = await board.read('ws', 'A')
    expect(snapshot.folders.map(folder => folder.folder)).toEqual(['A', 'B'])
    expect(snapshot.folders.find(folder => folder.folder === 'A')?.tasks).toHaveLength(20)
    expect(snapshot.folders.find(folder => folder.folder === 'B')?.tasks).toHaveLength(1)
  })

  it('binding a Session to a project also moves its native working directory, and rolls back the binding if that fails', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    const moved: Array<{ id: string; path: string }> = []
    let fail = true
    services.sessionController = { async resolveAgent(id: string) { return { agent: agent(id) } } }
    services.workingDirectory = { async set(agent: Agent, next: string) {
      moved.push({ id: agent.session.id, path: next })
      if (fail) throw new Error('directory sync failed')
    } }
    await expect(board.change('ws', path, { action: 'bind', sessionId: 'second' }))
      .rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('更新会话工作目录失败') })
    expect(moved).toEqual([{ id: 'second', path }])
    expect((await board.read('ws')).folders.find(folder => folder.folder === 'A')?.members).not.toContain('second')

    fail = false
    await board.change('ws', path, { action: 'bind', sessionId: 'second' })
    expect(moved.at(-1)).toEqual({ id: 'second', path })
    expect((await board.read('ws')).folders.find(folder => folder.folder === 'A')?.members).toContain('second')
  })

  it('requires an explicit mode and assigns native sessions to the root without changing old child bindings', async () => {
    const empty = projectIdentity('ws', 'B')
    const nested = join(path, '深层记录')
    mkdirSync(nested)
    await expect(board.change('ws', root, { action: 'save-task', id: 'root-task-old', title: '提前创建任务' }))
      .rejects.toMatchObject({ code: 'invalid' })
    const child = projectIdentity('ws', 'A')
    saveProjectEntry(child, 'event', { id: 'old-event-1', title: '只有日程的旧项目' })
    const deep = projectIdentity('ws', 'A/深层记录')
    saveProjectEntry(deep, 'activity', { id: 'old-review-1', title: '只有回顾的旧项目', at: '2026-12-01T10:00:00Z' })
    bindFolderSession('ws', 'A', 'second')
    saveProjectLead('ws', 'A', 'second', true, ['reviewer'])
    expect(await board.read('ws')).toMatchObject({ folders: [], settings: { mode: null } })
    expect(registeredProjects('ws')).toHaveLength(3)
    await expect(board.change('ws', other, { action: 'configure', mode: 'single' })).rejects.toMatchObject({ code: 'forbidden' })
    await board.change('ws', root, { action: 'configure', mode: 'single' })
    const first = await board.read('ws')
    expect(first.folders).toMatchObject([{ folder: WORKSPACE_ROOT_FOLDER, path: root, members }])
    expect(first.settings?.archived.map(project => project.projectId)).toEqual([child, deep])
    const rootId = first.folders[0]!.projectId!
    services.workplaceSubagentRoles = { list: () => [{ key: 'reviewer', name: '评审员' }] }
    await board.change('ws', nested, { action: 'lead', sessionId: 'second', strictRoles: true, roleKeys: ['reviewer'] })
    expect(findProjectLead('second')).toMatchObject({ folder: WORKSPACE_ROOT_FOLDER, strictRoles: true, roleKeys: ['reviewer'] })
    await board.change('ws', nested, { action: 'save-task', id: 'root-task-1', title: '根项目工作', sessionId: 'outside' })
    expect((await board.read('ws')).folders[0]?.tasks.filter(task => !task.implicit)).toMatchObject([{ id: 'root-task-1', sessionId: 'outside' }])
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    expect((await board.read('ws')).folders.map(project => project.projectId)).toEqual([child, deep])
    expect((await board.read('ws')).settings?.archived).toMatchObject([{ projectId: rootId, lead: 'second', tasks: [{ title: '根项目工作' }] }])
    expect(findProjectLead('second')).toMatchObject({ folder: 'A', roleKeys: ['reviewer'] })
    await expect(board.change('ws', root, { action: 'save-task', id: 'root-task-2', title: '根目录不能新增项目任务' }))
      .rejects.toMatchObject({ code: 'forbidden' })
    await expect(board.change('ws', nested, { action: 'register-project' })).rejects.toMatchObject({ code: 'invalid' })
    await board.change('ws', other, { action: 'register-project' })
    expect((await board.read('ws')).folders.find(project => project.folder === 'B')?.projectId).toBe(empty)
    closeDirsDb()
    const restarted = makeBoard()
    expect((await restarted.read('ws')).settings?.mode).toBe('multiple')
    await restarted.change('ws', root, { action: 'configure', mode: 'single' })
    expect((await restarted.read('ws')).folders[0]?.projectId).toBe(rootId)
    expect((await restarted.detail('ws', child)).events).toMatchObject([{ id: 'old-event-1' }])
  })

  it('tracks native Team tasks and only counts acceptance of the current revision after changing lead', async () => {
    let revision = 4
    let actions = 0
    services.sessionQuery = { async observeSession(id: string) {
      return { projections: { values: id === 'lead' ? { agentTeam: { enabled: true, tasks: [
        { id: 'task-1', status: 'completed', subject: '核对交付', revision, ownerId: 'child' },
        { id: 'task-2', status: 'pending', subject: '等待分派', revision: 1 },
      ] } } : {} }, [Symbol.dispose]() { actions++ } }
    } }
    services.subagents = { async listDescendants() { return [{ id: 'child', mode: 'continuable', parentId: 'lead' }] } }
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    bindFolderSession('ws', 'A', 'lead'); bindFolderSession('ws', 'A', 'second')
    await board.change('ws', path, { action: 'lead', sessionId: 'lead', strictRoles: true })
    expect(findProjectLead('lead')).toMatchObject({ strictRoles: true })
    const first = (await board.read('ws', 'A')).folders.find(folder => folder.folder === 'A')
    expect(first?.tasks.find(task => task.id === 'task-1')).toMatchObject({ state: 'review', child: { childSessionId: 'child' } })
    expect(first?.tasks.find(task => task.id === 'task-2')).toMatchObject({ state: 'todo' })
    await board.change('ws', path, { action: 'state', id: 'task-1', teamRoot: 'lead', revision, state: 'done' })
    await board.change('ws', path, { action: 'lead', sessionId: 'second' })
    closeDirsDb()
    board = makeBoard()
    expect((await board.read('ws', 'A')).folders.find(folder => folder.folder === 'A')?.tasks.find(task => task.id === 'task-1')?.state).toBe('done')
    revision++
    await expect(board.change('ws', path, { action: 'state', id: 'task-1', teamRoot: 'lead', revision: 4, state: 'done' })).rejects.toMatchObject({ code: 'conflict' })
    expect((await board.read('ws', 'A')).folders.find(folder => folder.folder === 'A')?.tasks.find(task => task.id === 'task-1')?.state).toBe('review')
    expect(actions).toBeGreaterThan(0)
  })

  it('resumes a partially created long-lived task without creating a duplicate session', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    let creates = 0
    let sends = 0
    let failDirectory = true
    services.sessionController = {
      async create({ sessionId }: { sessionId: string }) { creates++; members.push(sessionId); return { sessionId } },
      async resolveAgent(id: string) { return { agent: agent(id) } },
      async prompt() { sends++ },
    }
    services.workingDirectory = { async set() { if (failDirectory) throw new Error('directory error') } }
    const request = { id: 'long-task-1', title: '材料复核', brief: '请核对 `材料.md` 并提交缺件清单。' }
    bindFolderSession('ws', 'A', 'lead')
    await expect(board.delegate(agent('outside'), request, new AbortController().signal)).rejects.toMatchObject({ code: 'forbidden' })
    await board.change('ws', path, { action: 'lead', sessionId: 'lead' })
    await expect(board.delegate(agent('lead'), request, new AbortController().signal)).rejects.toThrow('directory error')
    failDirectory = false
    const sessionId = await board.delegate(agent('lead'), request, new AbortController().signal)
    await expect(makeBoard().delegate(agent('lead'), request, new AbortController().signal)).resolves.toBe(sessionId)
    await expect(board.delegate(agent('lead'), { ...request, id: 'long-follow-up-2', targetSessionId: sessionId }, new AbortController().signal)).resolves.toBe(sessionId)
    await expect(board.delegate(agent('lead'), { ...request, id: 'foreign-follow-up', targetSessionId: 'outside' }, new AbortController().signal)).rejects.toMatchObject({ code: 'forbidden' })
    expect({ creates, sends }).toEqual({ creates: 1, sends: 2 })
  })

  it('validates the role allowlist against enabled DSH roles before changing the designated lead', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    services.workplaceSubagentRoles = { list: () => [{ key: 'reviewer', name: '评审员' }] }
    bindFolderSession('ws', 'A', 'lead')
    await expect(board.change('ws', path, { action: 'lead', sessionId: 'lead', strictRoles: true, roleKeys: ['unknown'] })).rejects.toMatchObject({ code: 'invalid' })
    expect(findProjectLead('lead')).toBeUndefined()
    await board.change('ws', path, { action: 'lead', sessionId: 'lead', strictRoles: true, roleKeys: ['reviewer'] })
    expect(findProjectLead('lead')).toMatchObject({ roleKeys: ['reviewer'] })
  })

  it('keeps independent tasks, events and review history with the project after a directory move', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    bindFolderSession('ws', 'A', 'lead')
    bindFolderSession('ws', 'A', 'second')
    await board.change('ws', path, { action: 'lead', sessionId: 'lead' })
    await board.change('ws', path, { action: 'save-task', id: 'todo-first', title: '核对材料', dueDate: '2026-12-09' })
    await expect(board.change('ws', path, { action: 'save-event', id: 'event-first', kind: 'deadline',
      title: '查日期', date: '2026-02-31' })).rejects.toMatchObject({ code: 'invalid' })
    await board.change('ws', path, { action: 'save-event', id: 'event-first', kind: 'deadline',
      title: '提交说明', date: '2026-12-10', basis: '测试通知' })
    await board.change('ws', path, { action: 'record-review', id: 'note-first', title: '已核对第一批材料' })
    expect((await board.read('ws', 'A')).folders.find(folder => folder.folder === 'A')?.tasks)
      .toMatchObject([{ id: 'todo-first', dueDate: '2026-12-09' }, { id: 'session:second', implicit: true }])
    const original = (await board.read('ws', 'A')).folders.find(folder => folder.folder === 'A')!
    writeFileSync(join(path, '材料.txt'), '测试材料')
    const next = join(root, 'A-新目录')
    renameSync(path, next)
    const before = (await board.read('ws', 'A')).folders
    expect(before.find(folder => folder.folder === 'A')).toMatchObject({ projectId: original.projectId, missing: true })
    await expect(board.change('ws', path, { action: 'reattach', projectId: original.projectId, destination: tmp }))
      .rejects.toMatchObject({ code: 'forbidden' })
    await board.change('ws', path, { action: 'reattach', projectId: original.projectId, destination: next })
    closeDirsDb()
    board = makeBoard()
    const current = (await board.read('ws', 'A-新目录')).folders.find(folder => folder.folder === 'A-新目录')!
    expect(current).toMatchObject({ projectId: original.projectId, lead: 'lead', tasks: [{ id: 'todo-first' }, { implicit: true }] })
    const detail = await board.detail('ws', current.projectId!)
    expect(detail).toMatchObject({ events: [{ id: 'event-first' }], files: [{ name: '材料.txt' }] })
    expect(detail.activity.map(entry => entry.title)).toContain('已核对第一批材料')
    await expect(board.detail('ws', current.projectId!, other)).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('creates a native session on demand for an independent task and reuses it', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    let created = 0
    services.sessionController = {
      async create({ sessionId }: { sessionId: string }) { created++; members.push(sessionId); return { sessionId } },
      async resolveAgent(id: string) { return { agent: agent(id) } },
    }
    services.workingDirectory = { async set() {} }
    await board.change('ws', path, { action: 'save-task', id: 'test-item-1', title: '先记任务' })
    expect(created).toBe(0)
    const session = await board.change('ws', path, { action: 'start-task', id: 'test-item-1' })
    expect(session.sessionId).toBeTruthy()
    expect(await board.change('ws', path, { action: 'start-task', id: 'test-item-1' })).toEqual(session)
    expect(created).toBe(1)
    expect((await board.read('ws', 'A')).folders.find(folder => folder.folder === 'A')?.tasks)
      .toMatchObject([{ id: 'test-item-1', sessionId: session.sessionId }])
  })

  it('reads back an uncertain Apple Calendar creation before updating it', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    let created = 0
    let updated = 0
    let saved: { id: string; start: string; notes: string } | undefined
    services.appleCalendar = {
      async listCalendars() { return { groups: [{ source: { title: '测试' }, calendars: [{ id: 'cal', title: '工作', allowsContentModifications: true }] }] } },
      async queryEvents() { return { events: saved ? [saved] : [] } },
      async getEvent() { return { event: saved } },
      async createEvent(args: { start: string; notes: string }) {
        created++
        saved = { id: 'calendar-entry', start: args.start, notes: args.notes }
        throw new Error('测试响应丢失')
      },
      async updateEvent(args: { id: string }) { expect(args.id).toBe('calendar-entry'); updated++; return { event: saved } },
    }
    await board.change('ws', path, { action: 'save-event', id: 'sync-event', kind: 'event', title: '项目会议', date: '2026-12-07' })
    expect(await board.calendarTargets()).toEqual([{ id: 'cal', label: '工作 · 测试' }])
    const sync = { action: 'sync-calendar', id: 'sync-event', calendarId: 'cal' }
    await expect(board.change('ws', path, sync)).rejects.toThrow('测试响应丢失')
    await makeBoard().change('ws', path, sync)
    await board.change('ws', path, sync)
    expect({ created, updated }).toEqual({ created: 1, updated: 2 })
  })

  it('offers a saved legacy task with a date to Apple Calendar and records the outcome', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    const id = 'launch:old-task'
    saveProjectWork('ws', 'A', { id, source: 'manual', state: 'todo', title: '旧任务', dueDate: '2026-12-07' })
    const { projectId } = (await board.read('ws')).folders[0]!
    const sync = { action: 'sync-calendar', item: 'task', calendarId: 'cal', id }
    await expect(board.change('ws', path, sync)).rejects.toThrow('Apple 日历连接不可用')
    const at = projectTaskSyncKey({ id })
    expect((await board.detail('ws', projectId!)).syncResults).toMatchObject([{ item: at, ok: false }])
    services.appleCalendar = {
      async listCalendars() { return { groups: [{ source: { title: 'iCloud' }, calendars: [{ id: 'cal', title: '工作', allowsContentModifications: true }] }] } },
      async queryEvents() { return { events: [] } },
      async getEvent() { throw new Error('首次同步不查询 ID') },
      async createEvent(args: { start: string; notes: string }) {
        expect(args.start).toBe(localDateTime('2026-12-07').iso)
        return { event: { id: 'saved', start: args.start, notes: args.notes } }
      },
      async updateEvent() { throw new Error('首次同步不更新记录') },
    }
    await board.change('ws', path, sync)
    expect((await board.detail('ws', projectId!)).syncResults).toMatchObject([{ item: at, method: 'calendar', target: 'cal', ok: true }])
  })

  it('uses the project agent permission scope for manual Dida export and updates the same external task', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    const seen: { name: string; args: { task_id?: string; task?: { title: string; dueDate: string } } }[] = []
    const result = (data: unknown) => ({ results: [{ result: { isError: false, content: [], value: { structuredContent: data } } }] })
    services.sessionController = { async resolveAgent(id: string) { return { agent: agent(id) } } }
    services.tools = {
      executable: (_name: string, target: Agent) => target.session.id === 'lead' ? {} : undefined,
      async execute(input: { agent: Agent; calls: { name: string; arguments: string }[] }) {
        expect(input.agent.session.id).toBe('lead')
        const call = input.calls[0]
        if (!call) throw new Error('缺少待执行的同步调用')
        seen.push({ name: call.name, args: JSON.parse(call.arguments) })
        return call.name.endsWith('list_projects')
          ? result({ result: [{ id: 'target', name: '测试清单', permission: 'write' }, { id: 'readonly', name: '只读', permission: 'read' }] })
          : result({ id: 'external-task' })
      },
    }
    bindFolderSession('ws', 'A', 'lead')
    const action = { action: 'sync-dida', item: 'task', id: 'sync-todo', listId: 'target' }
    await board.change('ws', path, { action: 'save-task', id: action.id, title: '测试待办', dueDate: '2026-12-07' })
    expect(seen).toHaveLength(0)
    await expect(board.change('ws', path, { ...action, listId: 'readonly' })).rejects.toMatchObject({ code: 'forbidden' })
    await board.change('ws', path, action)
    await makeBoard().change('ws', path, action)
    const writes = seen.filter(call => !call.name.endsWith('list_projects'))
    expect(writes.map(call => call.name)).toEqual(['mcp__magpie__dida365__create_task', 'mcp__magpie__dida365__update_task'])
    expect(writes[1]?.args).toMatchObject({ task_id: 'external-task', task: { title: '测试待办', dueDate: localDateTime('2026-12-07').iso } })
  })

  it('syncs Dida through the Magpie gateway when the host only registers call_tool', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    const seen: { name?: string; arguments?: { task?: { title?: string; dueDate?: string }; project_id?: string } }[] = []
    const text = (body: string) => ({ results: [{ result: { isError: false, content: [{ type: 'text', text: body }] } }] })
    services.sessionController = { async resolveAgent(id: string) { return { agent: agent(id) } } }
    services.tools = {
      executable: (name: string, target: Agent) => name === 'mcp__magpie__call_tool' && target.session.id === 'lead' ? {} : undefined,
      async execute(input: { agent: Agent; calls: { name: string; arguments: string }[] }) {
        expect(input.agent.session.id).toBe('lead')
        const call = input.calls[0]
        if (!call) throw new Error('缺少待执行的同步调用')
        expect(call.name).toBe('mcp__magpie__call_tool')
        seen.push(JSON.parse(call.arguments))
        // 网关注把列表结果逐条 JSON 化后换行拼接，不是数组；单对象工具是一个完整 JSON 值。
        return call.arguments.includes('list_projects')
          ? text('{\n  "id": "target",\n  "name": "测试清单",\n  "permission": null,\n  "kind": "TASK"\n}\n{\n  "id": "readonly",\n  "name": "只读",\n  "permission": "read",\n  "kind": "TASK"\n}')
          : text('{\n  "id": "external-task"\n}')
      },
    }
    bindFolderSession('ws', 'A', 'lead')
    await board.change('ws', path, { action: 'save-task', id: 'gateway-todo', title: '网关待办', dueDate: '2026-12-07' })
    const action = { action: 'sync-dida', item: 'task', id: 'gateway-todo', listId: 'target' }
    await board.change('ws', path, action)
    await board.change('ws', path, action)
    expect(seen.map(call => call.name)).toEqual([
      'dida365__list_projects', 'dida365__create_task', 'dida365__list_projects', 'dida365__update_task',
    ])
    expect(seen[3]?.arguments).toMatchObject({ task_id: 'external-task', task: { title: '网关待办', dueDate: localDateTime('2026-12-07').iso } })
    const targets = await board.calendarTargets('ws', (await board.read('ws')).folders.find(folder => folder.folder === 'A')?.projectId)
    expect(targets).toEqual([{ id: 'target', label: '测试清单' }])
  })

  it('reports an actionable reason when no Dida tool path is reachable', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    services.sessionController = { async resolveAgent(id: string) { return { agent: agent(id) } } }
    services.tools = { executable: () => undefined, async execute() { throw new Error('不应发起滴答调用') } }
    bindFolderSession('ws', 'A', 'lead')
    const projectId = (await board.read('ws')).folders.find(folder => folder.folder === 'A')?.projectId
    await expect(board.calendarTargets('ws', projectId)).rejects.toMatchObject({ code: 'invalid', message: DIDA_UNAVAILABLE })
  })

  it('changes only the due date of a delegated task and leaves its dispatch record intact', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    bindFolderSession('ws', 'A', 'lead')
    saveProjectWork('ws', 'A', {
      id: 'launch:due-scope-1', title: '交办任务', source: 'delegated', state: 'active', sessionId: 'lead',
      dispatchKind: 'session', runtimeProvider: 'codex-runtime', runtimeModel: 'pro', runtimeEffort: 'high',
      artifactsJson: ['Agents/输出.md'], callbackPending: 1, callbackSummary: '已交付',
    })
    const folder = async () => (await board.read('ws', 'A')).folders.find(row => row.folder === 'A')!
    const task = async () => (await folder()).tasks.find(row => row.id === 'launch:due-scope-1')!
    const before = await task()
    expect(before).toMatchObject({ source: 'delegated', sessionId: 'lead', state: 'active', callbackPending: 1, artifactsJson: ['Agents/输出.md'] })
    await board.change('ws', path, { action: 'set-task-due', id: 'launch:due-scope-1', dueDate: '2026-12-09' })
    expect(await task()).toEqual({ ...before, dueDate: '2026-12-09' })
    await board.change('ws', path, { action: 'set-task-due', id: 'launch:due-scope-1', dueDate: '' })
    expect(await task()).toEqual(before)
    await expect(board.change('ws', path, { action: 'set-task-due', id: 'launch:missing-1', dueDate: '2026-12-09' }))
      .rejects.toMatchObject({ code: 'not-found' })
  })

  it('syncs a session row that has no task title using the displayed name', async () => {
    await board.change('ws', root, { action: 'configure', mode: 'multiple' })
    await board.change('ws', path, { action: 'register-project' })
    bindFolderSession('ws', 'A', 'lead')
    saveProjectWork('ws', 'A', { id: 'session:lead', title: '', source: 'manual', state: 'active', sessionId: 'lead' })
    const seen: { name: string; args: { task?: { title?: string } } }[] = []
    const result = (data: unknown) => ({ results: [{ result: { isError: false, content: [], value: { structuredContent: data } } }] })
    services.sessionController = { async resolveAgent(id: string) { return { agent: agent(id) } } }
    services.tools = {
      executable: (_name: string, target: Agent) => target.session.id === 'lead' ? {} : undefined,
      async execute(input: { agent: Agent; calls: { name: string; arguments: string }[] }) {
        const call = input.calls[0]
        if (!call) throw new Error('缺少待执行的同步调用')
        seen.push({ name: call.name, args: JSON.parse(call.arguments) })
        return call.name.endsWith('list_projects')
          ? result({ result: [{ id: 'target', name: '测试清单' }] })
          : result({ id: 'external-task' })
      },
    }
    await expect(board.change('ws', path, { action: 'sync-dida', item: 'task', id: 'session:lead', listId: 'target' }))
      .rejects.toMatchObject({ code: 'not-found' })
    await board.change('ws', path, { action: 'sync-dida', item: 'task', id: 'session:lead', listId: 'target', title: '主办会话' })
    expect(seen.find(call => call.name.endsWith('create_task'))?.args.task).toMatchObject({ title: '主办会话' })
    const stored = (await board.read('ws', 'A')).folders.find(row => row.folder === 'A')!.tasks.find(task => task.id === 'session:lead')!
    expect(stored.title).toBe('')
    expect(stored.dueDate).toBeUndefined()
  })
})
