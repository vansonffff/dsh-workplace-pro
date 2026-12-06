import { defineTool } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import { findProjectLead } from './dirs-config.ts'
import type { ProjectBoardHost } from './project-board-host.ts'
import { assessDelegationBrief } from './profile/delegation-brief.js'

const freeDelegation = new Set(['subagent', 'subagent_fork', 'spawn_teammate', 'workflow'])

export function registerProjectBoardTools(ctx: Context, board: ProjectBoardHost): () => void {
  const unregister = ctx.tools.register(defineTool({
    name: 'workspace_project_delegate',
    description: 'Primary task-delegation tool for a designated project lead (especially in /lead mode). Creates an independent persistent DSH conversation in this project (or continues an existing project conversation via session_id), directly switches that conversation to the requested Runtime/provider and model (supports exact provider IDs such as codex-runtime, agy-runtime, workbuddy-runtime or aliases codex, agy, workbuddy; omits model to use that provider\'s default model), sends its task, and automatically reports results and produced files back to this lead session when done. Always pass provider when the user requests a specific runtime/model; never omit provider and tell the new session in prose to call codex/agy CLI or subagents. Reuse task_key verbatim when retrying the same request.',
    parameters: {
      task_key: { type: 'string', required: true, description: 'A stable ASCII request key of 8–100 letters, digits, underscores or hyphens.' },
      title: { type: 'string', required: true, description: 'Title of the new project task and conversation.' },
      task: { type: 'string', required: true, description: 'Self-contained instructions with scope, project-relative materials, requirements and expected deliverable.' },
      provider: { type: 'string', description: 'Target runtime/model provider (e.g. codex-runtime, agy-runtime, workbuddy-runtime, or alias codex / agy / workbuddy). May be supplied alone to use that provider\'s default model.' },
      model: { type: 'string', description: 'Optional model id under the chosen provider. Omit to automatically pick the provider\'s default registered model.' },
      reasoningEffort: { type: 'string', description: 'Optional reasoning effort accepted by the chosen provider and model.' },
      expectedArtifacts: { type: 'array', items: { type: 'string' }, description: 'Expected project-relative deliverable paths. Use one path per entry.' },
      session_id: { type: 'string', description: 'Optional Session id of another ordinary conversation already bound to this project. Omit to create a fresh conversation. When no provider is supplied, retain its current model.' },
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
        },
      },
      render: (_args, result) => {
        const route = [result.provider, result.model, result.reasoningEffort].filter(Boolean).join(' / ')
        return [{ type: 'text', text: `已交办至项目会话 ${result.sessionId}${route ? `（执行模型：${route}）` : ''}。任务完成后将自动回流摘要与产出文件，也可从项目总览继续此会话。` }]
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
      const route = provider ? { provider, model: model ?? '', reasoningEffort } : undefined
      return board.delegateWithRoute(exec.agent, {
        id: args.task_key, title, brief: args.task, route, targetSessionId: args.session_id, expectedArtifacts: args.expectedArtifacts,
      }, exec.signal)
    },
  }))
  const unguard = ctx.tools.guard?.(execution => {
    if (!execution.agent || !freeDelegation.has(execution.name)) return undefined
    const id = execution.agent.session.id
    const lead = findProjectLead(id)
    return lead?.strictRoles === true && ctx.workspaceRegistry.list().some(workspace => workspace.id === lead.workspaceId && workspace.sessionIds?.includes(id))
      ? '此项目主会话只可通过 workspace_subagent 选择已启用的工作区角色，再使用官方 Team 工具分派任务。'
      : undefined
  })
  return () => { unguard?.(); unregister() }
}
