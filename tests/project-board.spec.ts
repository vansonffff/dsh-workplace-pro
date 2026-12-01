import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, realpathSync, rmdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { bindFolderSession, closeDirsDb, findProjectLead } from '../src/dirs-config.ts'
import { ProjectBoardHost } from '../src/project-board-host.ts'
import { WORKSPACE_ROOT_FOLDER } from '../src/project-board-types.ts'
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
    await expect(board.change('ws', path, { action: 'lead', sessionId: 'outside' })).rejects.toMatchObject({ code: 'forbidden' })
    await expect(board.change('ws', tmp, { action: 'bind', sessionId: 'lead' })).rejects.toMatchObject({ code: 'forbidden' })
    const snapshot = await board.read('ws', 'A')
    expect(snapshot.folders.map(folder => folder.folder)).toEqual([WORKSPACE_ROOT_FOLDER, 'A', 'B'])
    expect(snapshot.folders.find(folder => folder.folder === 'A')?.tasks).toHaveLength(20)
    expect(snapshot.folders.find(folder => folder.folder === 'B')?.tasks).toHaveLength(1)
  })

  it('lists a root-only workspace and keeps its project lead and tasks independent of child folders', async () => {
    rmdirSync(path)
    rmdirSync(other)
    expect((await board.read('ws')).folders).toMatchObject([{ folder: WORKSPACE_ROOT_FOLDER, path: root, members: [], tasks: [] }])
    mkdirSync(path)
    const effectiveCwd = new Map<string, string>()
    services.sessionController = {
      async create({ sessionId }: { sessionId: string }) { members.push(sessionId); return { sessionId } },
      async resolveAgent(id: string) { return { agent: agent(id) } },
      async prompt() {},
    }
    services.workingDirectory = { async set(target: Agent, cwd: string) { effectiveCwd.set(target.session.id, cwd) } }
    await board.change('ws', root, { action: 'bind', sessionId: 'lead' })
    await board.change('ws', root, { action: 'lead', sessionId: 'lead' })
    await board.change('ws', path, { action: 'bind', sessionId: 'second' })
    await expect(board.change('ws', path, { action: 'bind', sessionId: 'lead' })).rejects.toMatchObject({ code: 'conflict' })
    await expect(board.change('ws', root, { action: 'lead', sessionId: 'second' })).rejects.toMatchObject({ code: 'forbidden' })
    const { sessionId: manual } = await board.change('ws', root, { action: 'create', id: 'root-task-1', title: '根目录整理' })
    const delegated = await board.delegate(agent('lead'), { id: 'root-follow-up', title: '根目录校验', brief: '核对项目记录' }, new AbortController().signal)
    expect(effectiveCwd.get(manual!)).toBe(root)
    expect(effectiveCwd.get(delegated)).toBe(root)
    closeDirsDb()
    const snapshot = await makeBoard().read('ws', WORKSPACE_ROOT_FOLDER)
    expect(snapshot.folders).toMatchObject([
      { folder: WORKSPACE_ROOT_FOLDER, lead: 'lead', members: ['lead', manual, delegated], tasks: [
        { sessionId: manual, state: 'todo' }, { sessionId: delegated, state: 'active' },
      ] },
      { folder: 'A', members: ['second'], tasks: [{ sessionId: 'second', source: 'manual' }] },
    ])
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
    services.workplaceSubagentRoles = { list: () => [{ key: 'reviewer', name: '评审员' }] }
    bindFolderSession('ws', 'A', 'lead')
    await expect(board.change('ws', path, { action: 'lead', sessionId: 'lead', strictRoles: true, roleKeys: ['unknown'] })).rejects.toMatchObject({ code: 'invalid' })
    expect(findProjectLead('lead')).toBeUndefined()
    await board.change('ws', path, { action: 'lead', sessionId: 'lead', strictRoles: true, roleKeys: ['reviewer'] })
    expect(findProjectLead('lead')).toMatchObject({ roleKeys: ['reviewer'] })
  })
})
