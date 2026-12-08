import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { CommandInvocation } from '@deepseek-ai/dsh-commands'
import type { Session } from '@deepseek-ai/dsh-session'
import type { SessionEvent, TurnEndReason } from '@deepseek-ai/dsh-session/types'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import { ProjectBoardHost } from '../src/project-board-host.ts'
import { closeDirsDb, readProjectWork } from '../src/dirs-config.ts'
import { dirsApi } from '../src/dirs-api.ts'
import { DirsStore } from '../src/dirs-store.ts'
import { callbackContext, collectProjectArtifacts, projectModeCommands } from '../src/project-orchestration.ts'
import type { ProjectTask } from '../src/project-board-types.ts'

const signal = new AbortController().signal
const defaults = { leadMode: 'work', confirmBeforeDispatch: true, autoCallback: true }
const content = (message: UserMessage) => message.content.map(block => block.type === 'text' ? block.text : '').join('\n')

describe('项目主会话编排', () => {
  let tmp: string
  let root: string
  let dbPath: string
  let previousDb: string | undefined
  let board: ProjectBoardHost
  let registry: { list: () => { id: string; path: string; sessionIds: string[] }[] }
  let services: { [key: string]: unknown }
  let leadStatus: 'idle' | 'running'
  let available: boolean
  let lead: Agent
  let send: ReturnType<typeof vi.fn<(message: UserMessage) => void>>
  let inject: ReturnType<typeof vi.fn<(message: UserMessage) => void>>
  let modelSelect: ReturnType<typeof vi.fn>
  let validateModel: ReturnType<typeof vi.fn>
  let admit: ReturnType<typeof vi.fn<(request: { sessionId: string; requestId: string; content: unknown }) => Promise<void> | void>>
  let members: string[]
  let agents: Map<string, Agent>
  let promptIds: Map<string, string>
  let turn: number

  const makeBoard = () => new ProjectBoardHost({ get: (name: string) => services[name] } as unknown as Context, registry)

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-orchestration-')))
    root = join(tmp, '项目')
    mkdirSync(root)
    dbPath = join(tmp, 'dirs.db')
    previousDb = process.env.DSH_CODEX_PROJECT_CONFIG
    process.env.DSH_CODEX_PROJECT_CONFIG = dbPath
    members = ['lead', 'child', 'replacement']
    registry = { list: () => [{ id: 'workspace', path: root, sessionIds: members }] }
    leadStatus = 'idle'
    available = true
    send = vi.fn()
    inject = vi.fn()
    lead = { session: { id: 'lead' }, get status() { return leadStatus }, steer: send, inject } as unknown as Agent
    modelSelect = vi.fn()
    validateModel = vi.fn()
    admit = vi.fn()
    agents = new Map([[lead.session.id, lead]])
    promptIds = new Map()
    turn = 0
    const addAgent = (id: string) => {
      const agent = { session: { id }, model: { select: modelSelect } } as unknown as Agent
      agents.set(id, agent)
      return agent
    }
    addAgent('child')
    services = {
      llm: { listModels: async () => [{ id: 'test-model' }], resolveCallConfig: validateModel },
      workingDirectory: { set: vi.fn() },
      sessionController: {
        async create({ sessionId }: { sessionId: string }) {
          members.push(sessionId)
          addAgent(sessionId)
          return { sessionId }
        },
        async resolveAgent(id: string) {
          const agent = id !== 'lead' || available ? agents.get(id) : undefined
          return agent ? { agent } : { error: '会话不可用' }
        },
        async prompt(request: { sessionId: string; requestId: string; content: unknown }) {
          promptIds.set(request.sessionId, request.requestId)
          await admit(request)
        },
      },
    }
    board = makeBoard()
  })

  afterEach(() => {
    closeDirsDb()
    if (previousDb === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
    else process.env.DSH_CODEX_PROJECT_CONFIG = previousDb
    rmSync(tmp, { recursive: true, force: true })
  })

  async function designate() {
    await board.change('workspace', root, { action: 'configure', mode: 'single' })
    await board.change('workspace', root, { action: 'lead', sessionId: 'lead' })
  }

  const record = (id = 'dispatch-test') => readProjectWork<ProjectTask>('workspace', '.').find(task => task.id === `launch:${id}`)
  async function dispatch(overrides: Partial<Parameters<ProjectBoardHost['delegate']>[1]> = {}) {
    return board.delegate(lead, {
      id: 'dispatch-test', title: '核对材料', brief: '核对项目内的材料并写出核验结果。', targetSessionId: 'child', ...overrides,
    }, signal)
  }

  function event(id: string, type: string, data: unknown) {
    return board.sessionEvent(agents.get(id)!.session as Session, { type, data } as SessionEvent)
  }

  async function begin(id: string, requestId?: string) {
    await event(id, 'turn/start', { turn: ++turn })
    if (requestId) await event(id, 'user/message', { source: { kind: 'user', rpcId: requestId } })
  }

  async function end(id: string, reply: string, reason: TurnEndReason = { kind: 'completed' }) {
    await event(id, 'assistant/message', {
      turn, message: { content: [{ type: 'thinking', thinking: '仅供内部推理' }, { type: 'text', text: reply }] },
    })
    await event(id, 'turn/end', { turn, reason })
  }

  it('幂等迁移旧表并通过项目总览、工作台和 POST 回读编排设置', async () => {
    const db = new DatabaseSync(dbPath)
    db.exec(`
      CREATE TABLE project_identities (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, folder TEXT NOT NULL, UNIQUE(workspace_id, folder)) STRICT;
      CREATE TABLE project_work (workspace_id TEXT NOT NULL, folder TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(workspace_id, folder, id)) STRICT;
      INSERT INTO project_identities VALUES ('old-project', 'workspace', '.');
      INSERT INTO project_work VALUES ('workspace', '.', 'legacy', '{"id":"legacy","title":"旧任务","source":"delegated","state":"active","sessionId":"child"}');
    `)
    db.close()
    await designate()
    const store = new DirsStore()
    const url = '/workplace-pro/api/project/project-board'
    const api = (method: string, query = '', body?: unknown) => dirsApi(store, registry, method, url + query, body, { projectBoard: board })
    expect((await api('GET', '?workspaceId=workspace')).body).toMatchObject({
      folders: [{ ...defaults, tasks: expect.arrayContaining([{ id: 'legacy', dispatchKind: 'session', callbackPending: 0,
        childSessionId: undefined, sessionId: 'child', source: 'delegated', state: 'active', title: '旧任务' }]) }],
    })
    const defaultRoutes = { longTask: { provider: 'agy-runtime', model: 'gemini', reasoningEffort: 'high' } }
    expect((await api('POST', '', { workspaceId: 'workspace', path: root, action: 'configure-orchestration',
      leadMode: 'lead', confirmBeforeDispatch: false, autoCallback: false, defaultRoutes })).body).toEqual({
      orchestration: { leadMode: 'lead', confirmBeforeDispatch: false, autoCallback: false, maxConcurrency: 2, defaultRoutes },
    })
    expect((await api('POST', '', { workspaceId: 'workspace', path: root, action: 'configure-orchestration', autoCallback: 'false' })).status).toBe(400)
    closeDirsDb()
    board = makeBoard()
    expect((await api('GET', '?workspaceId=workspace&projectId=old-project')).body).toMatchObject({
      leadMode: 'lead', confirmBeforeDispatch: false, autoCallback: false, defaultRoutes,
    })
    expect((await board.change('workspace', root, { action: 'configure-orchestration', defaultRoutes: null })).orchestration)
      .toEqual({ leadMode: 'lead', confirmBeforeDispatch: false, autoCallback: false, maxConcurrency: 2 })
  })

  it('主会话可切模式与立即拆解，子会话没有编排协议', async () => {
    await designate()
    const [work, leadCommand] = projectModeCommands(board)
    const invoke = (command: typeof work, rawInput = '', agent = lead) => command!.handler({ agent, rawInput, signal } as CommandInvocation)
    expect(board.leadPrompt('lead')).toBe('')
    expect(await invoke(leadCommand, '', agents.get('child'))).toMatchObject({ kind: 'error', text: expect.stringContaining('项目主会话') })
    expect(await invoke(leadCommand)).toMatchObject({ kind: 'success' })
    expect(send).not.toHaveBeenCalled()
    expect(board.leadPrompt('lead')).toContain('必须等待用户明确确认')
    expect(board.leadPrompt('lead')).toContain('直接派发')
    expect(board.leadPrompt('child')).toBe('')
    await board.change('workspace', root, { action: 'configure-orchestration', confirmBeforeDispatch: false,
      defaultRoutes: { quickReview: { provider: 'workbuddy-runtime', model: 'review' } } })
    expect(await invoke(leadCommand, '  核对项目材料  ')).toMatchObject({ kind: 'success' })
    expect(content(send.mock.calls[0]![0])).toBe('核对项目材料')
    expect(inject).toHaveBeenCalledTimes(1)
    expect(board.leadPrompt('lead')).toContain('已关闭派发前确认')
    expect(board.leadPrompt('lead')).toContain('workbuddy-runtime')
    expect(await invoke(work)).toMatchObject({ kind: 'success' })
    expect(board.leadPrompt('lead')).toBe('')
    closeDirsDb()
    expect((await makeBoard().read('workspace')).folders[0]?.leadMode).toBe('work')
  })

  it.each(['agy-runtime', 'codex-runtime', 'workbuddy-runtime'])('通过原生会话模型接口派发到 %s', async provider => {
    await designate()
    const route = { provider, model: 'test-model', reasoningEffort: 'high' }
    const child = await dispatch({ targetSessionId: undefined, route, expectedArtifacts: ['过程稿/初稿.md'] })
    expect(modelSelect).toHaveBeenCalledWith(route)
    expect(validateModel.mock.invocationCallOrder[0]).toBeLessThan(modelSelect.mock.invocationCallOrder[0]!)
    expect(admit.mock.invocationCallOrder[0]).toBeGreaterThan(modelSelect.mock.invocationCallOrder[0]!)
    expect(JSON.stringify(admit.mock.calls[0])).toContain('过程稿/初稿.md')
    expect(JSON.stringify(admit.mock.calls[0])).toContain(root)
    expect(JSON.stringify(admit.mock.calls[0])).toContain('在回复末尾用 Markdown')
    expect(record()).toMatchObject({ dispatchKind: 'session', parentMainSessionId: 'lead', childSessionId: child, callbackPending: 1,
      runtimeProvider: provider, runtimeModel: 'test-model', runtimeEffort: 'high' })
  })

  it('支持仅传 Runtime 别名自动选中默认模型，模型校验失败时严禁静默回退', async () => {
    await designate()
    await board.change('workspace', root, { action: 'configure-orchestration', autoCallback: false })
    const aliasResult = await board.delegateWithRoute(lead, {
      id: 'alias-dispatch', title: 'Codex 别名派发', brief: '在项目目录执行核对并输出说明文档。',
      route: { provider: 'codex', model: '' },
    }, signal)
    expect(aliasResult).toMatchObject({ provider: 'codex-runtime', model: 'test-model' })
    expect(modelSelect).toHaveBeenCalledWith({ provider: 'codex-runtime', model: 'test-model', reasoningEffort: undefined })
    expect(record('alias-dispatch')).toMatchObject({ runtimeProvider: 'codex-runtime', runtimeModel: 'test-model', callbackPending: 0 })
    await begin(aliasResult.sessionId, promptIds.get(aliasResult.sessionId))
    await end(aliasResult.sessionId, '完成')
    expect(record('alias-dispatch')?.state).toBe('active')
    expect(send).not.toHaveBeenCalled()

    modelSelect.mockClear()
    admit.mockClear()
    validateModel.mockRejectedValueOnce(new Error('模型未注册'))
    await expect(dispatch({ route: { provider: 'codex-runtime', model: 'test-model' } })).rejects.toThrow('模型未注册')
    expect(modelSelect).not.toHaveBeenCalled()
    expect(admit).not.toHaveBeenCalled()
  })

  it('仅消费派发轮次，校验真实文件和符号链接并对重复结束防重', async () => {
    await designate()
    const inside = join(root, '产出 文件.md')
    writeFileSync(inside, '正确的交付物')
    writeFileSync(join(root, '第二项.md'), '已约定的交付物')
    const third = join(root, '第三项.md')
    writeFileSync(third, '链接指向的项目内交付物')
    writeFileSync(join(tmp, '外部.md'), '项目外文件')
    symlinkSync(join(tmp, '外部.md'), join(root, '越界.md'))
    await expect(dispatch({ expectedArtifacts: ['../外部.md'] })).rejects.toMatchObject({ code: 'invalid' })
    await expect(dispatch({ expectedArtifacts: ['越界.md'] })).rejects.toMatchObject({ code: 'invalid' })
    await dispatch({ expectedArtifacts: ['第二项.md', '缺失.md'] })
    await begin('child', 'another-user-request')
    await end('child', '上一轮的回答')
    expect(record()?.callbackPending).toBe(1)
    await begin('child', promptIds.get('child'))
    await event('child', 'assistant/message', { turn, message: { content: [{ type: 'text',
      text: `已完成核对\n- [交付](产出%20文件.md)\n- [第三项](<${pathToFileURL(third).href}>)\n- \`越界.md\`\n- \`../外部.md\`\n- \`/etc/hosts\`\n- \`缺失.md\`` }] } })
    await Promise.all([event('child', 'turn/end', { turn, reason: { kind: 'completed' } }), event('child', 'turn/end', { turn, reason: { kind: 'completed' } })])
    expect(record()).toMatchObject({ state: 'review', callbackPending: 0, artifactsJson: ['第二项.md', '产出 文件.md', '第三项.md'], callbackSummary: expect.stringContaining('已完成核对') })
    // 0.3 回执裸路径：链接是 `- [relPath](</abs/path>)`，不再是 `file:` URL——
    // 模型复述回执时不会在对话框里贴出点不开的 file:// 链接。
    const receipt = content(inject.mock.calls[0]![0])
    // 子会话回报正文会被引用（那里可能有 file: URL），只对「已验证产出」段做断言。
    const artifacts = receipt.split('已验证产出：')[1] ?? ''
    expect(artifacts).not.toContain('file:')
    expect(artifacts).toContain(`- [产出 文件.md](<${join(root, '产出 文件.md')}>)`)
    expect(artifacts).toContain(`- [第三项.md](<${join(root, '第三项.md')}>)`)
    expect(artifacts).not.toContain('越界')
    expect(content(send.mock.calls[0]![0])).toContain('不向任何会话或子代理追加派发')
    await begin('child')
    await end('child', '用户追问后的答复')
    await board.flushCallbacks(lead)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('回流到忙碌主会话时落库排队，重开后仍可接收并只投递一次', async () => {
    await designate()
    leadStatus = 'running'
    await dispatch()
    await begin('child', promptIds.get('child'))
    await end('child', '任务已完成')
    expect(record()?.callbackPending).toBe(0)
    expect(send).not.toHaveBeenCalled()
    closeDirsDb()
    board = makeBoard()
    leadStatus = 'idle'
    await Promise.all([board.flushCallbacks(lead), board.flushCallbacks(lead)])
    await board.flushCallbacks(lead)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it.each([
    { kind: 'aborted', reason: { kind: 'user' } },
    { kind: 'error', error: { message: '调用失败', code: 'UNKNOWN' } },
  ] satisfies TurnEndReason[])('独立会话 $kind 后记录诊断并保留待办', async reason => {
    await designate()
    available = false
    await dispatch()
    await begin('child', promptIds.get('child'))
    await end('child', '', reason)
    expect(record()).toMatchObject({ state: 'todo', callbackPending: 0, error: expect.stringContaining(reason.kind) })
    expect(send).not.toHaveBeenCalled()
    available = true
    await board.flushCallbacks(lead)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('退回未进入模型的派发，且回执不会发给已换任的主会话', async () => {
    await designate()
    await dispatch()
    await board.change('workspace', root, { action: 'lead', sessionId: 'replacement' })
    await board.discardDelegatedMessage(agents.get('child')!.session, {
      source: { kind: 'user', rpcId: promptIds.get('child') },
    } as unknown as UserMessage)
    expect(record()).toMatchObject({ state: 'todo', callbackPending: 0, error: expect.stringContaining('aborted') })
    expect(send).not.toHaveBeenCalled()
  })

  it('模型早于 prompt 确认完成时保留验收状态，并支持原任务键重试', async () => {
    await designate()
    admit.mockImplementationOnce(async () => {
      await begin('child', promptIds.get('child'))
      await end('child', '立即完成')
    })
    await dispatch()
    expect(record()).toMatchObject({ state: 'review', callbackPending: 0, callbackSummary: '立即完成' })
    await dispatch()
    expect(admit).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('人工验收与回流并发时保留已经消费的待回流标记', async () => {
    await designate()
    await dispatch()
    let startObservation!: () => void
    let finishObservation!: () => void
    const started = new Promise<void>(resolve => { startObservation = resolve })
    const release = new Promise<void>(resolve => { finishObservation = resolve })
    services.sessionQuery = {
      async observeSession() {
        startObservation()
        await release
        return { [Symbol.dispose]() {} }
      },
    }
    const accept = board.change('workspace', root, { action: 'state', id: 'launch:dispatch-test', state: 'done' })
    await started
    await begin('child', promptIds.get('child'))
    await end('child', '验收材料已提交')
    finishObservation()
    await accept
    expect(record()).toMatchObject({ state: 'done', callbackPending: 0, callbackSummary: '验收材料已提交' })
  })
})

describe('回执产出路径（Phase 0.3：裸绝对路径）', () => {
  let root: string
  beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-receipt-'))) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('回执写裸绝对路径，且 collectProjectArtifacts 同时兼容裸路径与 file: URL', async () => {
    writeFileSync(join(root, '甲 文件.md'), 'a')
    writeFileSync(join(root, '乙.md'), 'b')
    writeFileSync(join(root, '丙.md'), 'c')
    const task = { id: 'receipt-1', title: '核对租金', source: 'delegated', state: 'review', sessionId: 'child' } as ProjectTask
    const receipt = callbackContext(task, root, ['丙.md'])
    // 链接形状为 `- [relPath](</abs/path>)`，绝不含 `file:`。
    expect(receipt).toContain(`- [丙.md](<${join(root, '丙.md')}>)`)
    expect(receipt).not.toContain('file:')
    // 三种历史/现行写法都要能解析回相对路径。
    const reply = [
      `- [甲 文件.md](<${join(root, '甲 文件.md')}>)`,
      `- [乙.md](<${pathToFileURL(join(root, '乙.md')).href}>)`,
      '- `丙.md`',
    ].join('\n')
    expect(await collectProjectArtifacts(root, reply)).toEqual(['甲 文件.md', '乙.md', '丙.md'])
  })
})
