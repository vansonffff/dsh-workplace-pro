/**
 * Phase 3 可靠性回归：任务 DAG 的六项核心行为。
 *
 * 覆盖 `dependsOn` 前置排队与自动放行、`decisionGate` 法律决策门的批准/驳回、
 * `maxConcurrency` 并发排队与出队、`cancel-task` 的中止与放行、同一任务键连续
 * 失败后的熔断，以及宿主重启后对遗留 `active` 的核对与人工续跑。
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
import { registerProjectBoardTools } from '../src/project-board-tools.ts'
import { ProjectBoardHost } from '../src/project-board-host.ts'
import { closeDirsDb, readProjectWork } from '../src/dirs-config.ts'
import { readDispatchLogs } from '../src/project-orchestration-bus.ts'
import type { ProjectTask } from '../src/project-board-types.ts'

/** 放行/出队由宿主异步触发：给足微任务与一次宏任务，再做「没有发生」的断言。 */
const settle = async (times = 3) => {
  for (let index = 0; index < times; index += 1) await new Promise(resolve => setTimeout(resolve, 0))
}

describe('任务 DAG 可靠性（Phase 3）', () => {
  let tmp: string
  let root: string
  let previousDb: string | undefined
  let board: ProjectBoardHost
  let registry: { list: () => { id: string; path: string; sessionIds: string[] }[] }
  let services: { [key: string]: unknown }
  let members: string[]
  let agents: Map<string, Agent>
  let statuses: Map<string, 'idle' | 'running'>
  let prompts: { sessionId: string; requestId: string; text: string }[]
  let promptIds: Map<string, string>
  let aborts: string[]
  let turn: number

  const makeBoard = () => new ProjectBoardHost({ get: (name: string) => services[name] } as unknown as Context, registry)

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-dag-')))
    root = join(tmp, '项目')
    mkdirSync(root)
    previousDb = process.env.DSH_CODEX_PROJECT_CONFIG
    process.env.DSH_CODEX_PROJECT_CONFIG = join(tmp, 'dirs.db')
    members = ['lead']
    registry = { list: () => [{ id: 'workspace', path: root, sessionIds: members }] }
    agents = new Map()
    statuses = new Map()
    prompts = []
    promptIds = new Map()
    aborts = []
    turn = 0
    const addAgent = (id: string) => {
      const agent = {
        session: { id },
        get status() { return statuses.get(id) ?? 'idle' },
        inject: vi.fn(), steer: vi.fn(), model: { select: vi.fn() },
      } as unknown as Agent
      agents.set(id, agent)
      return agent
    }
    addAgent('lead')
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
        cancel({ sessionId }: { sessionId: string }) { aborts.push(sessionId); return { accepted: true } },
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
  const record = (key: string) => readProjectWork<ProjectTask>('workspace', '.').find(task => task.id === `launch:${key}`)
  const logs = () => readDispatchLogs('workspace', '.')

  async function designate() {
    await board.change('workspace', root, { action: 'configure', mode: 'single' })
    await board.change('workspace', root, { action: 'lead', sessionId: 'lead' })
  }

  /** 主会话交办一笔任务（未指定目标会话时由宿主新建独立会话）。 */
  function dispatch(key: string, overrides: { dependsOn?: string[]; decisionGate?: boolean; acceptanceCriteria?: string; runId?: string } = {}) {
    return board.delegateWithRoute(lead(), {
      id: key, title: `任务 ${key}`, brief: `完成 ${key} 的核对并写出结论。`, ...overrides,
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

  const interrupted = { kind: 'error' as const, error: { message: '执行器崩溃', code: 'UNKNOWN' } }

  it('dependsOn：下游先落库为 blocked 不下派，前置完成后自动放行启动', async () => {
    await designate()
    const up = await dispatch('dag-upstream-01')
    expect(record('dag-upstream-01')).toMatchObject({ state: 'active', sessionId: up.sessionId })
    const sent = prompts.length

    const queued = await dispatch('dag-downstream-01', { dependsOn: ['dag-upstream-01'] })
    expect(queued.sessionId).toBe('launch:dag-downstream-01')
    expect(record('dag-downstream-01')).toMatchObject({
      state: 'blocked', dependsOn: ['dag-upstream-01'], callbackPending: 0,
    })
    expect(record('dag-downstream-01')?.sessionId).toBeUndefined()
    await settle()
    // 等待前置时既不建会话也不下派任何指令。
    expect(prompts).toHaveLength(sent)
    expect(members).toEqual(['lead', up.sessionId])

    await begin(up.sessionId, promptIds.get(up.sessionId)!)
    await end(up.sessionId, '前置材料的核验已完成。')
    expect(record('dag-upstream-01')?.state).toBe('review')
    await board.change('workspace', root, { action: 'state', id: 'launch:dag-upstream-01', state: 'done' })
    expect(record('dag-upstream-01')?.state).toBe('done')

    await vi.waitFor(() => expect(record('dag-downstream-01')?.state).toBe('active'))
    const down = record('dag-downstream-01')!
    expect(down.sessionId).toBeDefined()
    expect(down.dependsOn).toEqual(['dag-upstream-01'])
    const last = prompts.at(-1)!
    expect(last.sessionId).toBe(down.sessionId)
    expect(last.text).toContain('完成 dag-downstream-01 的核对')
    expect(prompts).toHaveLength(sent + 1)
  })

  it('decisionGate：待批准停在 review 不放行下游，approve 后转 done 并放行；reject 置 rejected', async () => {
    await designate()
    const up = await dispatch('dag-gate-up-01', { decisionGate: true })
    expect(record('dag-gate-up-01')?.decisionGate).toEqual({ required: true, status: 'pending' })
    await dispatch('dag-gate-down-01', { dependsOn: ['dag-gate-up-01'] })
    expect(record('dag-gate-down-01')?.state).toBe('blocked')
    const sent = prompts.length

    await begin(up.sessionId, promptIds.get(up.sessionId)!)
    await end(up.sessionId, '核验完成，等法律决策门批准后再放行下游。')
    expect(record('dag-gate-up-01')).toMatchObject({
      state: 'review', decisionGate: { required: true, status: 'pending' },
    })
    await settle()
    // 门未批准：任务停在待验收，下游不得启动。
    expect(record('dag-gate-down-01')?.state).toBe('blocked')
    expect(prompts).toHaveLength(sent)

    await board.change('workspace', root, { action: 'approve-gate', revision: 1, id: 'launch:dag-gate-up-01', note: '租金口径已确认' })
    expect(record('dag-gate-up-01')).toMatchObject({
      state: 'done', decisionGate: { required: true, status: 'approved', note: '租金口径已确认' },
    })
    await vi.waitFor(() => expect(record('dag-gate-down-01')?.state).toBe('active'))
    expect(prompts).toHaveLength(sent + 1)
    expect(prompts.at(-1)!.sessionId).toBe(record('dag-gate-down-01')!.sessionId)

    // 驳回：门置 rejected，任务停在待验收，绝不放行下游。
    const second = await dispatch('dag-gate-up-02', { decisionGate: true })
    await dispatch('dag-gate-down-02', { dependsOn: ['dag-gate-up-02'] })
    await begin(second.sessionId, promptIds.get(second.sessionId)!)
    await end(second.sessionId, '核验完成，等决策门。')
    expect(record('dag-gate-up-02')?.state).toBe('review')
    await board.change('workspace', root, { action: 'reject-gate', revision: 1, id: 'launch:dag-gate-up-02', note: '口径需重核' })
    expect(record('dag-gate-up-02')).toMatchObject({
      state: 'active', decisionGate: { required: true, status: 'pending', note: '口径需重核' },
    })
    await settle()
    expect(record('dag-gate-down-02')?.state).toBe('blocked')
  })

  it('版本确认：不能预批、普通通过或沿用旧批准，退回只投递一次', async () => {
    await designate()
    const key = 'review-v-test'
    const id = 'launch:' + key
    const up = await dispatch(key, { decisionGate: true })
    const approve = (revision: number) => board.change('workspace', root, { action: 'approve-gate', id, revision })
    const reject = () => board.change('workspace', root, { action: 'reject-gate', id, revision: 2, note: '请补充来源' })
    const deliver = async (text: string) => {
      await begin(up.sessionId, promptIds.get(up.sessionId)!)
      await end(up.sessionId, text)
    }
    await expect(approve(0)).rejects.toMatchObject({ code: 'conflict' })
    await deliver('第一版')
    await expect(board.change('workspace', root, { action: 'state', id, state: 'done' })).rejects.toMatchObject({ code: 'conflict' })
    await approve(1)
    await board.sendToTask(lead(), { taskKey: key, message: '核对新材料' })
    await deliver('第二版')
    expect(record(key)).toMatchObject({ revision: 2, state: 'review', decisionGate: { status: 'pending' } })
    await expect(approve(1)).rejects.toMatchObject({ code: 'conflict' })
    const returned = await Promise.allSettled([reject(), reject()])
    expect(returned.filter(row => row.status === 'fulfilled')).toHaveLength(1)
    expect(prompts).toHaveLength(3)
    expect(prompts.at(-1)).toMatchObject({ sessionId: up.sessionId, text: expect.stringContaining('请补充来源') })
    await deliver('第三版')
    await expect(approve(2)).rejects.toMatchObject({ code: 'conflict' })
    await approve(3)
    expect(record(key)?.state).toBe('done')
  })

  it('关闭通知仍可验收，退回投递失败保留原版，之后可重试', async () => {
    await designate()
    await board.change('workspace', root, { action: 'configure-orchestration', autoCallback: false })
    const key = 'review-no-notify'
    const up = await dispatch(key, { decisionGate: true })
    await begin(up.sessionId, promptIds.get(up.sessionId)!)
    await end(up.sessionId, '可验收')
    expect(lead().steer).not.toHaveBeenCalled()
    const decision = { action: 'reject-gate', id: 'launch:' + key, revision: 1, note: '补充附件' }
    vi.spyOn(services.sessionController as { prompt(): Promise<void> }, 'prompt').mockRejectedValueOnce(new Error('不可用'))
    await expect(board.change('workspace', root, decision)).rejects.toThrow('不可用')
    expect(record(key)).toMatchObject({ state: 'review', revision: 1, callbackSummary: '可验收' })
    await board.change('workspace', root, decision)
    expect(record(key)?.state).toBe('active')
    expect(prompts).toHaveLength(2)
  })

  it('交办键相同则复用原批次，改变审批、依赖或验收条件均拒绝', async () => {
    await designate()
    const key = 'stable-test-key'
    await dispatch(key, { runId: 'first' })
    for (const change of [{ decisionGate: true }, { dependsOn: ['other-key'] }, { acceptanceCriteria: '附来源' }]) {
      await expect(dispatch(key, change)).rejects.toMatchObject({ code: 'conflict' })
    }
    expect((await dispatch(key, { runId: 'second' })).runId).toBe('first')
    expect(logs().filter(row => row.kind === 'delegate')).toHaveLength(1)
    expect(prompts).toHaveLength(1)
  })

  it('主会话派发走原生确认，严格角色同时限制三种外部工具', async () => {
    await designate()
    let check!: (exec: any) => string | undefined
    let before!: (exec: any, next: () => Promise<any>) => Promise<any>
    const tools = { register: () => () => {}, guard(fn: typeof check) { check = fn; return () => {} } }
    services.tools = tools
    const stop = registerProjectBoardTools({
      tools, workspaceRegistry: registry,
      on(event: string, fn: typeof before) { expect(event).toBe('tools/pre-execute'); before = fn; return () => {} },
    } as unknown as Context, board)
    const allow = async () => ({ kind: 'allow' })
    for (const name of ['workspace_project_delegate', 'workspace_subagent', 'subagent', 'subagent_fork', 'subagent_codex', 'subagent_workbuddy', 'subagent_agy']) {
      const exec = { agent: lead(), name, arguments: { description: '核对标题' } }
      expect(check(exec)).toBeTruthy()
      expect((await before(exec, allow)).kind).toBe('ask')
      expect(check(exec)).toBeUndefined()
      expect((await before(exec, async () => ({ kind: 'deny', reason: 'policy' }))).kind).toBe('deny')
    }
    await board.change('workspace', root, { action: 'configure-orchestration', confirmBeforeDispatch: false })
    expect((await before({ agent: lead(), name: 'subagent' }, allow)).kind).toBe('allow')
    await board.change('workspace', root, { action: 'lead', sessionId: 'lead', strictRoles: true })
    for (const name of ['subagent', 'subagent_fork', 'subagent_codex', 'subagent_workbuddy', 'subagent_agy']) {
      expect(check({ agent: lead(), name })).toBeTruthy()
    }
    expect(check({ agent: lead(), name: 'workspace_subagent' })).toBeUndefined()
    expect(check({ agent: lead(), name: 'read' })).toBeUndefined()
    stop()
  })

  it('maxConcurrency：上限 1 时第 2 个任务排队 blocked，第 1 个完成后自动出队', async () => {
    await designate()
    const settings = await board.change('workspace', root, { action: 'configure-orchestration', maxConcurrency: 1 })
    expect(settings.orchestration?.maxConcurrency).toBe(1)

    const first = await dispatch('dag-slot-01')
    expect(record('dag-slot-01')).toMatchObject({ state: 'active', sessionId: first.sessionId })
    const sent = prompts.length

    const second = await dispatch('dag-slot-02')
    expect(second.sessionId).toBe('launch:dag-slot-02')
    expect(record('dag-slot-02')).toMatchObject({ state: 'blocked', callbackPending: 0 })
    await settle()
    // 名额已满：第 2 个只落库排队，没有会话也没有指令。
    expect(prompts).toHaveLength(sent)
    expect(record('dag-slot-01')?.state).toBe('active')

    await board.change('workspace', root, { action: 'state', id: 'launch:dag-slot-01', state: 'done' })
    await vi.waitFor(() => expect(record('dag-slot-02')?.state).toBe('active'))
    const out = record('dag-slot-02')!
    expect(out.sessionId).toBeDefined()
    expect(out.sessionId).not.toBe(first.sessionId)
    expect(prompts).toHaveLength(sent + 1)
    expect(prompts.at(-1)!.sessionId).toBe(out.sessionId)
    expect(prompts.at(-1)!.text).toContain('dag-slot-02')
  })

  it('cancel-task：中止子会话、清待回流、置 cancelled 并放行排队任务', async () => {
    await designate()
    await board.change('workspace', root, { action: 'configure-orchestration', maxConcurrency: 1 })
    const running = await dispatch('dag-cancel-01')
    await dispatch('dag-cancel-02')
    expect(record('dag-cancel-01')).toMatchObject({ state: 'active', callbackPending: 1 })
    expect(record('dag-cancel-02')).toMatchObject({ state: 'blocked', callbackPending: 0 })

    expect(await board.change('workspace', root, { action: 'cancel-task', id: 'launch:dag-cancel-01' }))
      .toEqual({ sessionId: running.sessionId })
    expect(aborts).toEqual([running.sessionId])
    expect(record('dag-cancel-01')).toMatchObject({ state: 'cancelled', callbackPending: 0 })
    expect(record('dag-cancel-01')?.pendingQuestion).toBeUndefined()
    expect(logs()[0]).toMatchObject({
      kind: 'cancel', taskId: 'launch:dag-cancel-01', toSessionId: running.sessionId,
    })

    // 名额腾出后队首自动出队。
    await vi.waitFor(() => expect(record('dag-cancel-02')?.state).toBe('active'))
    expect(prompts.at(-1)!.sessionId).toBe(record('dag-cancel-02')!.sessionId)
    expect(prompts.at(-1)!.text).toContain('dag-cancel-02')
  })

  it('重试熔断：同一任务键连续失败两次后阻止自动重派', async () => {
    await designate()
    const task = await dispatch('dag-retry-01')
    await begin(task.sessionId, promptIds.get(task.sessionId)!)
    await end(task.sessionId, '', interrupted)
    expect(record('dag-retry-01')).toMatchObject({ state: 'todo', failureCount: 1 })
    expect(record('dag-retry-01')?.error).not.toContain('熔断')

    // 主会话追问再跑一轮仍失败：达到阈值即熔断。
    await board.sendToTask(lead(), { taskKey: 'dag-retry-01', message: '再按原要求跑一遍。' })
    expect(record('dag-retry-01')).toMatchObject({ state: 'active', callbackPending: 1, failureCount: 1 })
    await begin(task.sessionId, promptIds.get(task.sessionId)!)
    await end(task.sessionId, '', interrupted)
    expect(record('dag-retry-01')).toMatchObject({ state: 'todo', failureCount: 2 })
    expect(record('dag-retry-01')?.error).toContain('熔断')

    const sent = prompts.length
    await expect(dispatch('dag-retry-01')).rejects.toMatchObject({ code: 'conflict' })
    await settle()
    // 拦在派发前：没有新指令下发，失败计数保持原样。
    expect(prompts).toHaveLength(sent)
    expect(record('dag-retry-01')?.failureCount).toBe(2)
  })

  it('重启后核对：遗留 active 标为 interrupted，resume-task 清零失败计数并续跑原会话', async () => {
    await designate()
    const task = await dispatch('dag-resume-01')
    // 先失败一次，让恢复能体现失败计数被清零。
    await begin(task.sessionId, promptIds.get(task.sessionId)!)
    await end(task.sessionId, '', interrupted)
    expect(record('dag-resume-01')).toMatchObject({ state: 'todo', failureCount: 1 })
    await board.sendToTask(lead(), { taskKey: 'dag-resume-01', message: '按原要求再来一遍。' })
    expect(record('dag-resume-01')).toMatchObject({ state: 'active', failureCount: 1 })

    // 模拟宿主重启：换一个实例，并让宿主暴露 agents 服务。
    services.agents = { get: (id: string) => agents.get(id) }
    board = makeBoard()
    statuses.set(task.sessionId, 'running')
    await board.read('workspace')
    // 会话仍在跑：不能误标为中断。
    expect(record('dag-resume-01')?.state).toBe('active')

    statuses.set(task.sessionId, 'idle')
    const snapshot = await board.read('workspace')
    expect(record('dag-resume-01')?.state).toBe('interrupted')
    expect(snapshot.folders[0]?.tasks.find(item => item.id === 'launch:dag-resume-01')?.state).toBe('interrupted')

    const sent = prompts.length
    await board.change('workspace', root, {
      action: 'resume-task', id: 'launch:dag-resume-01', note: '断点前的核验结论保留。',
    })
    expect(record('dag-resume-01')).toMatchObject({ state: 'active', failureCount: 0, callbackPending: 1 })
    expect(record('dag-resume-01')?.error).toBeUndefined()
    expect(prompts).toHaveLength(sent + 1)
    const resumed = prompts.at(-1)!
    expect(resumed.sessionId).toBe(task.sessionId)
    expect(resumed.text).toContain('项目任务续跑')
    expect(resumed.text).toContain('断点前的核验结论保留。')
    expect(logs()[0]).toMatchObject({
      kind: 'send', toSessionId: task.sessionId, summary: expect.stringContaining('人工恢复'),
    })
  })
})
