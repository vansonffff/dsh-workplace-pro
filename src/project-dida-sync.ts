import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Context } from '@deepseek-ai/cordis'
import { projectEntries, saveProjectEntry } from './dirs-config.ts'
import { DirsStoreError } from './dirs-store.ts'

type ToolName = 'list_projects' | 'create_task' | 'update_task' | 'get_project_with_undone_tasks'
type Result = { isError: boolean; value?: { structuredContent?: unknown }; content: { type: string; text?: string }[] }
interface Tools {
  executable(name: string, agent: Agent): unknown
  execute(input: { agent: Agent; signal: AbortSignal; calls: { type: 'tool-call'; id: string; name: string; arguments: string }[] }):
    Promise<{ results: { result: Result }[] }>
}
type DidaProject = { id?: string; name?: string; permission?: string; closed?: boolean; kind?: string }
type Link = { id: string; externalId?: string }

function nameOf(name: ToolName) { return `mcp__magpie__dida365__${name}` }

export class ProjectDidaSync {
  private running = new Set<string>()
  constructor(private readonly ctx: Context) {}

  private tools() { return this.ctx.get('tools') as Tools | undefined }

  discoverable(): boolean {
    const tools = this.tools()
    return typeof tools?.execute === 'function' && typeof tools?.executable === 'function'
  }

  available(agent: Agent): boolean {
    const tools = this.tools()
    return typeof tools?.execute === 'function' && typeof tools?.executable === 'function'
      && (['list_projects', 'create_task', 'update_task', 'get_project_with_undone_tasks'] as const).every(name => tools.executable(nameOf(name), agent) !== undefined)
  }

  private async call<T>(agent: Agent, action: ToolName, payload: unknown): Promise<T> {
    const tools = this.tools()
    const name = nameOf(action)
    if (!tools || !this.available(agent) || tools.executable(name, agent) === undefined) {
      throw new DirsStoreError('invalid', '当前项目会话缺少所需的滴答清单 MCP 工具')
    }
    const { results } = await tools.execute({
      agent, signal: AbortSignal.timeout(30_000),
      calls: [{ type: 'tool-call', id: crypto.randomUUID(), name, arguments: JSON.stringify(payload) }],
    })
    const result = results[0]?.result
    if (!result || result.isError) throw new DirsStoreError('conflict', '滴答清单调用未成功，项目记录已保留')
    const value = result.value?.structuredContent
    if (value !== undefined) return value as T
    const item = result.content.find(part => part.type === 'text')
    try { return JSON.parse(item?.text ?? '') as T } catch {
      throw new DirsStoreError('conflict', '滴答清单返回的结果无法核对')
    }
  }

  async targets(agent: Agent) {
    if (!this.available(agent)) throw new DirsStoreError('invalid', '当前项目会话缺少所需的滴答清单 MCP 工具')
    const response = await this.call<{ result?: DidaProject[] } | DidaProject[]>(agent, 'list_projects', {})
    const projects = Array.isArray(response) ? response : response?.result
    if (!Array.isArray(projects)) throw new DirsStoreError('conflict', '无法读取滴答清单的目标列表')
    return projects.filter(project => project.id && project.name && !project.closed && project.kind !== 'NOTE'
      && project.permission !== 'read' && project.permission !== 'comment')
      .map(project => ({ id: project.id!, label: project.name! }))
  }

  async sync(agent: Agent, projectId: string, item: { id: string; title: string; date?: string; time?: string }, listId: string, previousTaskId?: string) {
    const id = JSON.stringify([item.id, listId])
    const lock = JSON.stringify([projectId, id])
    if (this.running.has(lock)) throw new DirsStoreError('conflict', '此事项正在同步')
    this.running.add(lock)
    try {
      const target = (await this.targets(agent)).find(target => target.id === listId)
      if (!target) throw new DirsStoreError('forbidden', '请选择可写的滴答清单列表')
      const links = projectEntries<Link>(projectId, 'dida-link')
      const legacy = previousTaskId === undefined ? undefined : links.find(row => row.id === JSON.stringify([previousTaskId, listId]))
      const link = links.find(row => row.id === id) ?? legacy
      const marker = `DSH 项目事项 ${projectId}/${link === legacy && legacy ? previousTaskId : item.id}`
      let externalId = link?.externalId
      if (link && !externalId) {
        const response = await this.call<{ tasks?: { id?: string; content?: string }[] }>(agent, 'get_project_with_undone_tasks', { project_id: listId })
        const matches = response?.tasks?.filter(task => task.id && task.content === marker) ?? []
        externalId = matches.at(0)?.id
        if (matches.length !== 1 || !externalId) throw new DirsStoreError('conflict', '上次同步结果待核对，请检查滴答清单中的任务')
      }
      const timeZone = 'Asia/Shanghai'
      const dueDate = item.date ? `${item.date}T${item.time ?? '00:00'}:00+08:00` : null
      const task = { title: item.title, projectId: listId, dueDate, isAllDay: Boolean(item.date && !item.time), timeZone }
      if (!link) saveProjectEntry(projectId, 'dida-link', { id } satisfies Link)
      const result = externalId
        ? await this.call<{ id?: string }>(agent, 'update_task', {
          client_timezone: timeZone, task_id: externalId, task: { ...task, id: externalId },
        })
        : await this.call<{ id?: string }>(agent, 'create_task', {
          client_timezone: timeZone, task: { ...task, kind: 'TEXT', content: marker },
        })
      if (typeof result?.id !== 'string' || !result.id) throw new DirsStoreError('conflict', '未收到可核对的滴答清单任务标识')
      saveProjectEntry(projectId, 'dida-link', { id, externalId: result.id } satisfies Link)
      return target.label
    } finally {
      this.running.delete(lock)
    }
  }
}
