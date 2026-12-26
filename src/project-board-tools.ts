import { defineTool } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { findProjectLead, readProjectOrchestration } from './dirs-config.ts'
import type { ProjectBoardHost } from './project-board-host.ts'
import { assessDelegationBrief } from './profile/delegation-brief.js'

const freeDelegation = new Set(['subagent', 'subagent_fork', 'spawn_teammate', 'workflow',
  'subagent_agy', 'subagent_codex', 'subagent_workbuddy'])
const dispatchTools = new Set([...freeDelegation, 'workspace_subagent', 'workspace_project_delegate'])

function dispatchPolicy(ctx: Context, id: string, name: string) {
  if (!dispatchTools.has(name)) return
  const lead = findProjectLead(id)
  if (!lead || !ctx.workspaceRegistry.list().some(w => w.id === lead.workspaceId && w.sessionIds?.includes(id))) return
  if (lead.strictRoles && freeDelegation.has(name)) return 'restricted'
  if (readProjectOrchestration(lead.workspaceId, lead.folder).confirmBeforeDispatch) return 'confirm'
}

/** 双向通信工具都要求调用方是某个项目会话；没有会话身份时直接拒绝。 */
function callingAgent(exec: { agent?: Agent }, where: string): Agent {
  if (!exec.agent) throw new Error(where)
  return exec.agent
}

export function registerProjectBoardTools(ctx: Context, board: ProjectBoardHost): () => void {
  const unregister = ctx.tools.register(defineTool({
    name: 'workspace_project_delegate',
    description: 'Primary task-delegation tool for a designated project lead (especially in /lead mode). Creates an independent persistent DSH conversation in this project (or continues an existing project conversation via session_id), directly switches that conversation to the requested Runtime/provider and model (supports exact provider IDs such as codex-runtime, agy-runtime, workbuddy-runtime or aliases codex, agy, workbuddy; omits model to use that provider\'s default model), sends its task, and automatically reports results and produced files back to this lead session when done. Always pass provider when the user requests a specific runtime/model; never omit provider and tell the new session in prose to call codex/agy CLI or subagents. Reuse task_key verbatim when retrying the same request. Pass depends_on to make this task wait for prerequisite tasks, decision_gate when the user must approve before downstream tasks run, and acceptance_criteria to have the criteria echoed back with the receipt.',
    parameters: {
      task_key: { type: 'string', required: true, description: 'A stable ASCII request key of 8–100 letters, digits, underscores or hyphens.' },
      title: { type: 'string', required: true, description: 'Title of the new project task and conversation.' },
      task: { type: 'string', required: true, description: 'Self-contained instructions with scope, project-relative materials, requirements and expected deliverable.' },
      provider: { type: 'string', description: 'Target runtime/model provider (e.g. codex-runtime, agy-runtime, workbuddy-runtime, or alias codex / agy / workbuddy). May be supplied alone to use that provider\'s default model.' },
      model: { type: 'string', description: 'Optional model id under the chosen provider. Omit to automatically pick the provider\'s default registered model.' },
      reasoningEffort: { type: 'string', description: 'Optional reasoning effort accepted by the chosen provider and model.' },
      expectedArtifacts: { type: 'array', items: { type: 'string' }, description: 'Expected project-relative deliverable paths. Use one path per entry.' },
      session_id: { type: 'string', description: 'Optional Session id of another ordinary conversation already bound to this project. Omit to create a fresh conversation. When no provider is supplied, retain its current model.' },
      run_id: { type: 'string', description: 'Optional orchestration run/batch id.' },
      depends_on: { type: 'array', items: { type: 'string' }, description: 'Optional prerequisite task keys (task_key, launch:<task_key> or session:<id>). The task is queued as blocked until every prerequisite is done and its decision gate (if any) is approved.' },
      decision_gate: { type: 'boolean', description: 'Mark this task as requiring user approval before downstream tasks are released. The task stays in review after it reports back until the gate is approved.' },
      acceptance_criteria: { type: 'string', description: 'Acceptance criteria, echoed back together with the completion receipt so the lead can check the result item by item.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          sessionId: { type: 'string', required: true },
          provider: { type: 'string' },
          model: { type: 'string' },
          reasoningEffort: { type: 'string' },
          runId: { type: 'string' },
        },
      },
      render: (_args, result) => {
        const route = [result.provider, result.model, result.reasoningEffort].filter(Boolean).join(' / ')
        // 未就绪时返回的是任务记录 id（`launch:…`），没有新建会话。
        if (/^(?:launch|session):/.test(result.sessionId)) {
          return [{ type: 'text', text: `任务已排队等待（任务记录 ${result.sessionId}）${result.runId ? `，批次 ${result.runId}` : ''}：前置任务未完成或已达并发上限，就绪后会自动派发，无需重复交办。` }]
        }
        return [{ type: 'text', text: `已交办至项目会话 ${result.sessionId}${route ? `（执行模型：${route}）` : ''}${result.runId ? `，批次 ${result.runId}` : ''}。任务完成后将自动回流摘要与产出文件，也可从项目总览继续此会话。` }]
      },
    },
    async execute(args, exec) {
      if (!exec.agent) throw new Error('请从项目主会话交办')
      if (!assessDelegationBrief(args.task).ok) throw new Error('交办须写明独立可读的任务、材料和交付物。')
      const title = args.title.trim()
      if (!title || title.length > 200 || args.task.length > 64 * 1024) throw new Error('任务名称或说明无效')
      const provider = args.provider?.trim()
      const model = args.model?.trim()
      const reasoningEffort = args.reasoningEffort?.trim()
      if (args.provider !== undefined && !provider) throw new Error('请指定有效的执行器（provider）')
      if (args.model !== undefined && (!model || !provider)) throw new Error('指定 model 时须同时提供有效的 provider')
      if (args.reasoningEffort !== undefined && (!reasoningEffort || !provider)) throw new Error('指定 reasoningEffort 时须同时提供有效的 provider')
      if ([provider, model, reasoningEffort].some(value => (value?.length ?? 0) > 128)) throw new Error('请指定有效的 Runtime、模型与推理强度')
      const runId = args.run_id?.trim()
      if (args.run_id !== undefined && (!runId || runId.length > 64)) throw new Error('请指定有效的批次标识（run_id）')
      const route = provider ? { provider, model: model ?? '', reasoningEffort } : undefined
      const dependsOn = args.depends_on?.map(key => key.trim()).filter(key => key !== '')
      if (dependsOn !== undefined && (dependsOn.length === 0 || dependsOn.length > 20
          || dependsOn.some(key => !/^[a-zA-Z0-9_:-]{1,100}$/.test(key)))) {
        throw new Error('请指定有效的前置任务键（depends_on）')
      }
      const acceptanceCriteria = args.acceptance_criteria?.trim()
      if (args.acceptance_criteria !== undefined && (!acceptanceCriteria || acceptanceCriteria.length > 4000)) {
        throw new Error('请指定有效的验收标准（acceptance_criteria）')
      }
      return board.delegateWithRoute(exec.agent, {
        id: args.task_key, title, brief: args.task, route, targetSessionId: args.session_id, expectedArtifacts: args.expectedArtifacts,
        ...(runId ? { runId } : {}),
        ...(dependsOn ? { dependsOn } : {}),
        ...(args.decision_gate === true ? { decisionGate: true } : {}),
        ...(acceptanceCriteria ? { acceptanceCriteria } : {}),
      }, exec.signal)
    },
  }))

  const unregisterSend = ctx.tools.register(defineTool({
    name: 'project_send',
    description: 'Append a follow-up instruction to an existing independent project conversation (never starts a new one). Pass the task_key given at delegation time (or its session_id). Use it to refine, extend or re-run work in the same task conversation so its context is preserved.',
    parameters: {
      message: { type: 'string', required: true, description: 'The follow-up instruction, written in full.' },
      task_key: { type: 'string', description: 'Task key of the target project task (as returned by workspace_project_delegate).' },
      session_id: { type: 'string', description: 'Session id of the target project conversation, when the task key is unknown.' },
      expectedArtifacts: { type: 'array', items: { type: 'string' }, description: 'Expected project-relative deliverable paths for this follow-up.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          taskId: { type: 'string', required: true },
          taskKey: { type: 'string', required: true },
          sessionId: { type: 'string', required: true },
          runId: { type: 'string', required: true },
          message: { type: 'string', required: true },
        },
      },
      render: (_args, result) => [{ type: 'text', text: result.message }],
    },
    async execute(args, exec) {
      const agent = callingAgent(exec, '请从项目主会话追问')
      return board.sendToTask(agent, {
        message: args.message,
        ...(args.task_key === undefined ? {} : { taskKey: args.task_key }),
        ...(args.session_id === undefined ? {} : { sessionId: args.session_id }),
        ...(args.expectedArtifacts === undefined ? {} : { expectedArtifacts: args.expectedArtifacts }),
      }, exec.signal)
    },
  }))

  const unregisterAsk = ctx.tools.register(defineTool({
    name: 'project_ask',
    description: 'Ask the project lead session a question and pause this independent project task until it answers. Use it when project materials conflict, the scope is ambiguous, or the user must decide something: ask instead of guessing. This task moves to "waiting" and you are woken with the answer.',
    parameters: {
      question: { type: 'string', required: true, description: 'The concrete question, including the conflicting facts or the decision needed.' },
      options: { type: 'array', items: { type: 'string' }, description: 'Optional suggested answers for the lead to choose from (at most 12).' },
      task_key: { type: 'string', description: 'Optional task key of this task; supplied only as a self-check.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          taskId: { type: 'string', required: true },
          taskKey: { type: 'string', required: true },
          askId: { type: 'string', required: true },
          leadSessionId: { type: 'string', required: true },
          woken: { type: 'boolean', required: true },
          message: { type: 'string', required: true },
        },
      },
      render: (_args, result) => [{ type: 'text', text: result.message }],
    },
    async execute(args, exec) {
      const agent = callingAgent(exec, '只有项目内的独立任务会话可以提问')
      return board.askLead(agent, {
        question: args.question,
        ...(args.options === undefined ? {} : { options: args.options }),
        ...(args.task_key === undefined ? {} : { taskKey: args.task_key }),
      })
    },
  }))

  const unregisterReply = ctx.tools.register(defineTool({
    name: 'project_reply',
    description: 'Answer a pending question from an independent project conversation (the "子会话提问" wake-up). The answering task is woken and continues; pass ask_id when the wake-up included one, otherwise task_key. Only the project lead session can answer — a child task session cannot answer itself.',
    parameters: {
      answer: { type: 'string', required: true, description: 'The answer to send back, with the decision and the reason in one or two sentences.' },
      ask_id: { type: 'string', description: 'Optional ask id from the wake-up, used to refuse answering a superseded question.' },
      task_key: { type: 'string', description: 'Optional task key of the asking task. Omit only when the project has exactly one pending question.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          taskId: { type: 'string', required: true },
          taskKey: { type: 'string', required: true },
          sessionId: { type: 'string' },
          woken: { type: 'boolean', required: true },
          message: { type: 'string', required: true },
        },
      },
      render: (_args, result) => [{ type: 'text', text: result.message }],
    },
    async execute(args, exec) {
      const agent = callingAgent(exec, '请从项目主会话答复子会话提问')
      return board.replyQuestion(agent, {
        answer: args.answer,
        ...(args.ask_id === undefined ? {} : { askId: args.ask_id }),
        ...(args.task_key === undefined ? {} : { taskKey: args.task_key }),
      })
    },
  }))

  const unregisterStatus = ctx.tools.register(defineTool({
    name: 'project_status',
    description: 'Read the orchestration status of this project: every task with its state and execution route, pending questions, and the most recent dispatch/reply log. Use it before re-dispatching or when the user asks what the project tasks are doing.',
    parameters: {
      run_id: { type: 'string', description: 'Optional orchestration run/batch id to narrow the snapshot.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          workspaceId: { type: 'string', required: true },
          folder: { type: 'string', required: true },
          runId: { type: 'string' },
          leadSessionId: { type: 'string' },
          text: { type: 'string', required: true },
          tasks: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                taskId: { type: 'string', required: true },
                taskKey: { type: 'string', required: true },
                title: { type: 'string', required: true },
                state: { type: 'string', required: true },
                sessionId: { type: 'string' },
                route: { type: 'string' },
                runId: { type: 'string' },
                waiting: { type: 'string' },
              },
            },
          },
          logs: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                runId: { type: 'string' },
                taskId: { type: 'string', required: true },
                kind: { type: 'string', required: true },
                fromSessionId: { type: 'string', required: true },
                toSessionId: { type: 'string' },
                summary: { type: 'string', required: true },
                createdAt: { type: 'string', required: true },
              },
            },
          },
        },
      },
      render: (_args, result) => [{ type: 'text', text: result.text }],
    },
    async execute(args, exec) {
      const agent = callingAgent(exec, '请从项目会话查询编排状态')
      return board.orchestrationStatus(agent.session.id, args.run_id)
    },
  }))

  const unregisterCancel = ctx.tools.register(defineTool({
    name: 'project_cancel',
    description: 'Cancel one project task: best-effort abort its independent conversation, clear any pending question or callback, and mark the task cancelled so queued downstream tasks can be released. Use it when the user withdraws a task or when a task must stop.',
    parameters: {
      task_key: { type: 'string', description: 'Task key of the task to cancel (as returned by workspace_project_delegate).' },
      id: { type: 'string', description: 'Record id of the task, when the task key is unknown.' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          taskId: { type: 'string', required: true },
          taskKey: { type: 'string', required: true },
          sessionId: { type: 'string' },
          state: { type: 'string', required: true },
          message: { type: 'string', required: true },
        },
      },
      render: (_args, result) => [{ type: 'text', text: result.message }],
    },
    async execute(args, exec) {
      const agent = callingAgent(exec, '请从项目会话取消任务')
      return board.cancelTask(agent, {
        ...(args.task_key === undefined ? {} : { taskKey: args.task_key }),
        ...(args.id === undefined ? {} : { id: args.id }),
      })
    },
  }))

  // 宿主按 pre-execute → 原生确认 → guard 顺序处理；不覆盖其他策略的拒绝。
  const pendingApproval = new WeakSet<object>()
  const off = ctx.on('tools/pre-execute', async (exec, next) => {
    const decision = await next()
    if (!exec.agent || !dispatchTools.has(exec.name)) return decision
    const policy = dispatchPolicy(ctx, exec.agent.session.id, exec.name)
    if (decision.kind === 'deny' || decision.kind === 'cancel') return decision
    if (policy === 'restricted') return { kind: 'deny' as const, reason: '项目仅允许通过 workspace_subagent 派遣已授权的角色。' }
    if (policy !== 'confirm') return decision
    pendingApproval.add(exec)
    if (decision.kind === 'ask') return decision
    const args = exec.arguments as { [key: string]: unknown } | undefined
    const brief = [args?.provider, args?.model, args?.agent, args?.title, args?.description, args?.task ?? args?.prompt]
      .filter(value => typeof value === 'string').join(' · ').slice(0, 500)
    return { kind: 'ask' as const, reason: `确认本次派发（${exec.name}）？${brief}` }
  }, { prepend: true })
  const unguard = ctx.tools.guard?.(exec => {
    if (!exec.agent || !dispatchTools.has(exec.name)) return
    const policy = dispatchPolicy(ctx, exec.agent.session.id, exec.name)
    if (policy === 'restricted') return '项目仅允许通过 workspace_subagent 派遣已授权的角色。'
    if (policy === 'confirm' && !pendingApproval.delete(exec)) return '派发未经过确认流程，请重新发起。'
    return undefined
  })
  return () => {
    off()
    unguard?.()
    unregister()
    unregisterSend()
    unregisterAsk()
    unregisterReply()
    unregisterStatus()
    unregisterCancel()
  }
}
