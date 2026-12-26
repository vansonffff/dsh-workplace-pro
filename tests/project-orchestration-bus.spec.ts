/**
 * 编排双向通信总线回归检查。
 *
 * 覆盖三件事：`dsh-orch` 协议块的解析契约（纯函数、绝不抛错）、宿主侧
 * ask / reply / send / delegate 的实际落库与唤醒行为，以及律师在工作台用
 * `reply-question` 代答时没有会话身份也能打通的那条入口。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Session } from '@deepseek-ai/dsh-session'
import type { SessionEvent, TurnEndReason } from '@deepseek-ai/dsh-session/types'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import { ProjectBoardHost } from '../src/project-board-host.ts'
import { closeDirsDb, readProjectWork } from '../src/dirs-config.ts'
import { dirsApi } from '../src/dirs-api.ts'
import { DirsStore } from '../src/dirs-store.ts'
import { orchDirectiveLimit, parseOrchDirectives, readDispatchLogs } from '../src/project-orchestration-bus.ts'
import type { ProjectTask } from '../src/project-board-types.ts'

/** 一段完整的 `dsh-orch` 协议块。 */
const block = (value: unknown) => '```dsh-orch\n' + JSON.stringify(value) + '\n```'
const content = (message: UserMessage) => message.content.map(item => item.type === 'text' ? item.text : '').join('\n')

describe('dsh-orch 协议块解析', () => {
  it('单个对象与数组两种形态都能解析', () => {
    expect(parseOrchDirectives(`核验完成。\n${block({ action: 'ask', question: '租金按哪份文件？', options: ['合同', '补充协议'] })}`))
      .toEqual([{ action: 'ask', question: '租金按哪份文件？', options: ['合同', '补充协议'] }])
    expect(parseOrchDirectives(`先说一句\n${block([
      { action: 'reply', answer: '按合同附件一', askId: 'ask-1' },
      { action: 'send', task_key: 'task-key-01', message: '把补充协议第八条也核一遍' },
      {
        action: 'delegate', task_key: 'task-key-02', title: '起草核验备忘',
        task: '把核验结论整理成一页备忘。', provider: 'codex-runtime', model: 'gpt-5', run_id: 'run-20260101-0930',
      },
    ])}`)).toEqual([
      { action: 'reply', answer: '按合同附件一', askId: 'ask-1' },
      { action: 'send', task_key: 'task-key-01', message: '把补充协议第八条也核一遍' },
      {
        action: 'delegate', task_key: 'task-key-02', title: '起草核验备忘',
        task: '把核验结论整理成一页备忘。', provider: 'codex-runtime', model: 'gpt-5', run_id: 'run-20260101-0930',
      },
    ])
  })

  it('一次回复最多取 5 条动作，后续静默丢弃', () => {
    const many = Array.from({ length: 7 }, (_, index) => ({ action: 'ask', question: `第 ${index + 1} 个问题` }))
    expect(orchDirectiveLimit).toBe(5)
    expect(parseOrchDirectives(block(many))).toHaveLength(5)
    // 跨多个块累计同样封顶。
    expect(parseOrchDirectives(`${block(many)}\n${block(many)}`)).toHaveLength(5)
  })

  it('非法 JSON、未知动作与越界字段一律跳过，绝不抛错', () => {
    expect(parseOrchDirectives('```dsh-orch\n{ 这不是 JSON }\n```')).toEqual([])
    expect(parseOrchDirectives(block({ action: 'erase', question: '删库' }))).toEqual([])
    expect(parseOrchDirectives(block({ action: 'ask' }))).toEqual([])
    expect(parseOrchDirectives(block({ action: 'reply', answer: '   ' }))).toEqual([])
    // 派发缺任务键就没有幂等键，宁可不派也不能猜。
    expect(parseOrchDirectives(block({ action: 'delegate', title: '缺任务键', task: '自己编个键' }))).toEqual([])
    expect(parseOrchDirectives(block([null, 42, 'ask', { action: 'ask', question: '这一条有效' }])))
      .toEqual([{ action: 'ask', question: '这一条有效' }])
    expect(parseOrchDirectives('一轮没有任何协议块的普通回复')).toEqual([])
    expect(parseOrchDirectives('')).toEqual([])
  })
})

describe('双向通信总线（宿主侧）', () => {
  let tmp: string
  let root: string
  let previousDb: string | undefined
  let board: ProjectBoardHost
  let registry: { list: () => { id: string; path: string; sessionIds: string[] }[] }
  let services: { [key: string]: unknown }
  let members: string[]
  let agents: Map<string, Agent>
  let wakes: Map<string, {
    inject: ReturnType<typeof vi.fn<(message: UserMessage) => void>>
    steer: ReturnType<typeof vi.fn<(message: UserMessage) => void>>
  }>
  let statuses: Map<string, 'idle' | 'running'>
  let prompts: { sessionId: string; requestId: string; text: string }[]
  let promptIds: Map<string, string>
  let modelSelect: ReturnType<typeof vi.fn>
  let turn: number

  const makeBoard = () => new ProjectBoardHost({ get: (name: string) => services[name] } as unknown as Context, registry)

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-orch-bus-')))
    root = join(tmp, '项目')
    mkdirSync(root)
    previousDb = process.env.DSH_CODEX_PROJECT_CONFIG
    process.env.DSH_CODEX_PROJECT_CONFIG = join(tmp, 'dirs.db')
    members = ['lead', 'child']
    registry = { list: () => [{ id: 'workspace', path: root, sessionIds: members }] }
    agents = new Map()
    wakes = new Map()
    statuses = new Map()
    prompts = []
    promptIds = new Map()
    modelSelect = vi.fn()
    turn = 0
    const addAgent = (id: string) => {
      const inject = vi.fn<(message: UserMessage) => void>()
      const steer = vi.fn<(message: UserMessage) => void>()
      const agent = {
        session: { id },
        get status() { return statuses.get(id) ?? 'idle' },
        inject, steer, model: { select: modelSelect },
      } as unknown as Agent
      agents.set(id, agent)
      wakes.set(id, { inject, steer })
      return agent
    }
    addAgent('lead')
    addAgent('child')
    services = {
      llm: { listModels: async () => [{ id: 'test-model' }], resolveCallConfig: vi.fn() },
      workingDirectory: { set: vi.fn() },
      sessionController: {
        async create({ sessionId }: { sessionId: string }) {
          members.push(sessionId)
          addAgent(sessionId)
          return { sessionId }
        },
        async resolveAgent(id: string) {
          const agent = agents.get(id)
          return agent ? { agent } : { error: '会话不可用' }
        },
        async prompt(request: { sessionId: string; requestId: string; content: unknown }) {
          promptIds.set(request.sessionId, request.requestId)
          prompts.push({
            sessionId: request.sessionId, requestId: request.requestId,
            text: (request.content as { type: string; text: string }[]).map(item => item.text).join('\n'),
          })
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

  const lead = () => agents.get('lead')!
  const child = () => agents.get('child')!
  const record = (key: string) => readProjectWork<ProjectTask>('workspace', '.').find(task => task.id === `launch:${key}`)
  const logs = () => readDispatchLogs('workspace', '.')

  async function designate() {
    await board.change('workspace', root, { action: 'configure', mode: 'single' })
    await board.change('workspace', root, { action: 'lead', sessionId: 'lead' })
  }

  /** 主会话把一笔任务派给项目内已有的普通会话 `child`。 */
  function dispatch(key: string, overrides: { runId?: string } = {}) {
    return board.delegateWithRoute(lead(), {
      id: key, title: '核对租赁材料', brief: '核对项目内的租赁材料并写出核验结论。', targetSessionId: 'child', ...overrides,
    }, new AbortController().signal)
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

  it('派发时落编排批次 runId，并写一条带批次的 delegate 日志', async () => {
    await designate()
    const first = await dispatch('batch-task')
    expect(first.runId).toMatch(/^run-\d{8}-\d{4}$/)
    expect(record('batch-task')).toMatchObject({
      runId: first.runId, state: 'active', sessionId: 'child', lastDispatchId: expect.any(String),
    })
    expect(logs()[0]).toMatchObject({
      kind: 'delegate', taskId: 'launch:batch-task', runId: first.runId, fromSessionId: 'lead', toSessionId: 'child',
    })
    // 显式批次原样透传：同一回合的多笔派发共用一个批次标识。
    const explicit = await dispatch('batch-task-2', { runId: 'run-20260101-0930' })
    expect(explicit.runId).toBe('run-20260101-0930')
    expect(record('batch-task-2')?.runId).toBe('run-20260101-0930')
  })

  it('sendToTask 在原会话追问，不新开任务会话', async () => {
    await designate()
    const first = await dispatch('send-task')
    const sent = await board.sendToTask(lead(), { taskKey: 'send-task', message: '补充：把补充协议第八条也核一遍。' })
    expect(sent).toMatchObject({ taskId: 'launch:send-task', taskKey: 'send-task', sessionId: first.sessionId })
    expect(sent.sessionId).toBe('child')
    // 追问复用原会话：没有创建任何新会话。
    expect(members).toEqual(['lead', 'child'])
    // 同一笔任务沿用同一批次，便于工作台把派发与追问归到一栏。
    expect(sent.runId).toBe(first.runId)
    const last = prompts.at(-1)!
    expect(last.sessionId).toBe('child')
    expect(last.text).toContain('追加要求')
    expect(last.text).toContain('把补充协议第八条也核一遍')
    expect(last.text).toContain('不要另开新任务')
    expect(record('send-task')).toMatchObject({ state: 'active', runId: first.runId, callbackPending: 1 })
    expect(logs()[0]).toMatchObject({ kind: 'send', fromSessionId: 'lead', toSessionId: 'child', runId: first.runId })
  })

  it('子会话提问把任务置为待答复并唤醒主会话', async () => {
    await designate()
    await dispatch('ask-task')
    const ask = await board.askLead(child(), {
      question: '租金口径按合同还是补充协议？', options: ['合同', '补充协议'],
    })
    expect(ask).toMatchObject({ taskId: 'launch:ask-task', taskKey: 'ask-task', leadSessionId: 'lead', woken: true })
    expect(record('ask-task')).toMatchObject({
      state: 'waiting',
      pendingQuestion: { id: ask.askId, text: '租金口径按合同还是补充协议？', options: ['合同', '补充协议'] },
    })
    expect(content(wakes.get('lead')!.inject.mock.calls[0]![0])).toContain('子会话提问（需要你答复）')
    expect(content(wakes.get('lead')!.steer.mock.calls[0]![0])).toContain('project_reply')
    expect(logs()[0]).toMatchObject({ kind: 'ask', fromSessionId: 'child', toSessionId: 'lead', taskId: 'launch:ask-task' })
    // 主会话正在跑时只注入上下文、不追加指令，避免打断用户手上的对话。
    statuses.set('lead', 'running')
    expect((await board.askLead(child(), { question: '第二问：是否追加保证金项？' })).woken).toBe(true)
    expect(wakes.get('lead')!.inject).toHaveBeenCalledTimes(2)
    expect(wakes.get('lead')!.steer).toHaveBeenCalledTimes(1)
    // 子会话不能自己答复自己。
    await expect(board.replyQuestion(child(), { taskKey: 'ask-task', answer: '自己答复自己' }))
      .rejects.toMatchObject({ code: 'forbidden' })
  })

  it('replyQuestion 清空待答复并唤醒子会话；过期 askId 被拒', async () => {
    await designate()
    await dispatch('reply-task')
    const ask = await board.askLead(child(), { question: '要不要把附件也一并核验？' })
    const reply = await board.replyQuestion(lead(), { taskKey: 'reply-task', askId: ask.askId, answer: '要，附件一到五都核。' })
    expect(reply).toMatchObject({ taskId: 'launch:reply-task', taskKey: 'reply-task', sessionId: 'child', woken: true })
    expect(record('reply-task')?.pendingQuestion).toBeUndefined()
    expect(record('reply-task')?.state).toBe('active')
    expect(content(wakes.get('child')!.inject.mock.calls[0]![0])).toContain('主会话答复（请继续执行）')
    expect(content(wakes.get('child')!.steer.mock.calls[0]![0])).toContain('请按答复继续完成本任务')
    expect(logs()[0]).toMatchObject({ kind: 'reply', fromSessionId: 'lead', toSessionId: 'child' })
    // 新一轮提问会替换旧问题：拿旧 askId 答复必须被拒，且不能清掉当前问题。
    await board.askLead(child(), { question: '第二问：是否出具正式意见书？' })
    await expect(board.replyQuestion(lead(), { taskKey: 'reply-task', askId: ask.askId, answer: '按第一问的答复' }))
      .rejects.toMatchObject({ code: 'conflict' })
    expect(record('reply-task')?.pendingQuestion?.text).toContain('第二问')
  })

  it('双 CLI 只用 dsh-orch 协议块就能走通 ask → reply 闭环', async () => {
    await designate()
    const launch = await dispatch('cli-task')
    await begin('child', promptIds.get('child')!)
    await end('child', `合同与补充协议的租金口径不一致。\n${block({
      action: 'ask', question: '以哪份文件的租金口径为准？', options: ['合同', '补充协议'],
    })}`)
    const waiting = record('cli-task')!
    expect(waiting.state).toBe('waiting')
    expect(waiting.pendingQuestion?.text).toContain('以哪份文件的租金口径为准')
    // 提问本身就是本轮的产出：不再额外回流一条普通完工回执。
    expect(wakes.get('lead')!.inject).toHaveBeenCalledTimes(1)
    expect(wakes.get('lead')!.steer).toHaveBeenCalledTimes(1)
    // 主会话同样只用协议块答复（律师拍板后由主会话代写）。
    await begin('lead')
    await end('lead', `按合同附件一。\n${block({ action: 'reply', task_key: 'cli-task', answer: '以合同附件一的租金口径为准。' })}`)
    expect(record('cli-task')?.pendingQuestion).toBeUndefined()
    expect(record('cli-task')?.state).toBe('active')
    expect(content(wakes.get('child')!.inject.mock.calls.at(-1)![0])).toContain('以合同附件一的租金口径为准。')
    expect(logs().map(log => log.kind)).toEqual(['reply', 'ask', 'delegate'])
    expect(logs().every(log => log.runId === launch.runId)).toBe(true)
    // 同一个 turn/end 被重复投递时，协议动作只执行一次。
    await event('lead', 'turn/end', { turn, reason: { kind: 'completed' } })
    expect(logs().filter(log => log.kind === 'reply')).toHaveLength(1)
  })

  it('CLI 交办只接受一次性授权，拒绝和取消都不建会话', async () => {
    await designate()
    const request = vi.fn().mockResolvedValueOnce('rejected').mockResolvedValueOnce('cancelled').mockResolvedValueOnce('allowed-once')
    services.approval = { request }
    for (let index = 0; index < 3; index++) {
      await begin('lead')
      await end('lead', block({ action: 'delegate', task_key: 'confirm-task', title: '校对', task: '核对说明文档中的链接' }))
      expect(prompts).toHaveLength(index === 2 ? 1 : 0)
    }
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('子会话越权发 delegate / reply 被拒，任务状态不受影响', async () => {
    await designate()
    await dispatch('guard-task')
    const ask = await board.askLead(child(), { question: '是否把附件一并入核验范围？' })
    const dispatchedRun = record('guard-task')!.runId
    // 工具入口：子会话没有交办、追问、答复权，主会话也不能向自己提问。
    await expect(board.delegateWithRoute(child(), {
      id: 'child-own-task', title: '自己开新任务', brief: '子会话不该能开新任务。',
    }, new AbortController().signal)).rejects.toMatchObject({ code: 'forbidden' })
    await expect(board.sendToTask(child(), { taskKey: 'guard-task', message: '自己给自己追加指令' }))
      .rejects.toMatchObject({ code: 'forbidden' })
    await expect(board.replyQuestion(child(), { taskKey: 'guard-task', answer: '自己答复自己' }))
      .rejects.toMatchObject({ code: 'forbidden' })
    await expect(board.askLead(lead(), { question: '主会话不能向自己提问' })).rejects.toMatchObject({ code: 'forbidden' })
    // CLI 入口：子会话本轮只认 ask，delegate / reply 一律忽略。
    await begin('child', promptIds.get('child')!)
    await end('child', `说明现状。\n${block([
      { action: 'delegate', task_key: 'child-own-task', title: '自己开新任务', task: '子会话不该能开新任务。' },
      { action: 'reply', answer: '自己答复自己' },
    ])}`)
    expect(members).toEqual(['lead', 'child'])
    expect(record('guard-task')).toMatchObject({ state: 'waiting', runId: dispatchedRun, pendingQuestion: { id: ask.askId } })
    expect(logs().filter(log => log.kind === 'delegate')).toHaveLength(1)
    expect(logs().filter(log => log.kind === 'reply')).toHaveLength(0)
  })

  it('工作台 reply-question 让律师在无会话身份时代答子会话提问', async () => {
    await designate()
    await dispatch('lawyer-task')
    const ask = await board.askLead(child(), { question: '押金是否计入核验范围？', options: ['计入', '不计入'] })
    const store = new DirsStore()
    const post = (body: { [key: string]: unknown }) => dirsApi(store, registry, 'POST', '/workplace-pro/api/project/project-board', {
      workspaceId: 'workspace', path: root, action: 'reply-question', ...body,
    }, { projectBoard: board })
    expect((await post({ id: 'launch:lawyer-task', askId: ask.askId, answer: '计入，押金也按合同附件一核。' })).status).toBe(200)
    expect(record('lawyer-task')?.pendingQuestion).toBeUndefined()
    expect(record('lawyer-task')?.state).toBe('active')
    // 律师没有会话身份：日志的 fromSessionId 落 `lawyer`，但子会话照样被唤醒。
    expect(logs()[0]).toMatchObject({ kind: 'reply', fromSessionId: 'lawyer', taskId: 'launch:lawyer-task', toSessionId: 'child' })
    expect(content(wakes.get('child')!.inject.mock.calls.at(-1)![0])).toContain('押金也按合同附件一核。')
    // 空答复在接口侧同样被拒（前端「直接回复」在空白时禁用按钮）。
    expect((await post({ id: 'launch:lawyer-task', answer: '   ' })).status).toBe(400)
  })
})
