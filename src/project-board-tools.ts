import { defineTool } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import { findProjectLead } from './dirs-config.ts'
import type { ProjectBoardHost } from './project-board-host.ts'
import { assessDelegationBrief } from './profile/delegation-brief.js'

const freeDelegation = new Set(['subagent', 'subagent_fork', 'spawn_teammate', 'workflow'])

export function registerProjectBoardTools(ctx: Context, board: ProjectBoardHost): () => void {
  const unregister = ctx.tools.register(defineTool({
    name: 'workspace_project_delegate',
    description: 'From the designated project lead, create an independent long-lived DSH conversation in this project and send its first task, or send new work to an existing project conversation by its Session id. Use this when the user requests a persistent project conversation. For official Team tasks, use the configured workspace_subagent role. Reuse task_key verbatim when retrying the same request.',
    parameters: {
      task_key: { type: 'string', required: true, description: 'A stable ASCII request key of 8–100 letters, digits, underscores or hyphens.' },
      title: { type: 'string', required: true, description: 'Title of the new project task and conversation.' },
      task: { type: 'string', required: true, description: 'Self-contained instructions with scope, project-relative materials, requirements and expected deliverable.' },
      provider: { type: 'string', description: 'Configured model provider if explicitly chosen. Supply with model.' },
      model: { type: 'string', description: 'Configured model id if explicitly chosen. Supply with provider.' },
      session_id: { type: 'string', description: 'Optional Session id of another ordinary conversation already bound to this project. Omit to create a fresh conversation. Reusing a conversation keeps its current model.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { sessionId: { type: 'string', required: true } } },
      render: (_args, result) => [{ type: 'text', text: `已交办至项目会话 ${result.sessionId}。可从项目总览继续此会话。` }],
    },
    async execute(args, exec) {
      if (!exec.agent) throw new Error('请从项目主会话交办')
      if (!assessDelegationBrief(args.task).ok) throw new Error('交办须写明独立可读的任务、材料和交付物。')
      const title = args.title.trim()
      if (!title || title.length > 200 || args.task.length > 64 * 1024) throw new Error('任务名称或说明无效')
      if ((args.provider === undefined) !== (args.model === undefined)) throw new Error('provider 和 model 须一同指定')
      const route = args.provider && args.model ? { provider: args.provider, model: args.model } : undefined
      const sessionId = await board.delegate(exec.agent, { id: args.task_key, title, brief: args.task, route, targetSessionId: args.session_id }, exec.signal)
      return { sessionId }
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
