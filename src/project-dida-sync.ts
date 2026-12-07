import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Context } from '@deepseek-ai/cordis'
import { projectEntries, saveProjectEntry } from './dirs-config.ts'
import { DirsStoreError } from './dirs-store.ts'
import { localDateTime, resolveSystemTimeZone } from './local-time.ts'

type ToolName = 'list_projects' | 'create_task' | 'update_task' | 'get_project_with_undone_tasks'
type Result = { isError: boolean; value?: { structuredContent?: unknown }; content: { type: string; text?: string }[] }
interface Tools {
  get?(name: string): unknown
  schemas?(): readonly { name: string }[]
  executable(name: string, agent: Agent): unknown
  execute(input: { agent: Agent; signal: AbortSignal; calls: { type: 'tool-call'; id: string; name: string; arguments: string }[] }):
    Promise<{ results: { result: Result }[] }>
}
type DidaProject = { id?: string; name?: string; permission?: string; closed?: boolean; kind?: string }
type Link = { id: string; externalId?: string }

/**
 * 滴答清单 MCP 工具发现规则：
 * 1. 直连任意滴答 MCP（优先）：扫描 `mcp__<server>__<tool>`，凡同一服务器前缀凑齐 4 个核心工具即命中
 *    （涵盖 `mcp__dida365__*`、`mcp__ticktick__*`、自定义服务器名，以及旧式 `mcp__magpie__dida365__*`）；
 * 2. Magpie 网关（可开关，默认开启）：未命中直连时，通过 `mcp__magpie__call_tool` 按
 *    `{ name: 'dida365__<name>', arguments }` 转发。
 */
const SERVER = 'magpie'
const REMOTE = 'dida365'
const LEGACY_MAGPIE_PREFIX = `mcp__${SERVER}__${REMOTE}__`
export const DIDA_GATEWAY_TOOL = `mcp__${SERVER}__call_tool`
const directName = (name: ToolName) => `${LEGACY_MAGPIE_PREFIX}${name}`
const remoteName = (name: ToolName) => `${REMOTE}__${name}`
const REQUIRED: readonly ToolName[] = ['list_projects', 'create_task', 'update_task', 'get_project_with_undone_tasks']
export const DIDA_DIRECT_TOOLS = REQUIRED.map(directName)
export const MAGPIE_FIND_TOOLS = `mcp__${SERVER}__find_tools`
/** 不可用时的统一说明，界面与宿主两侧共用，便于用户按提示自查。 */
export const DIDA_UNAVAILABLE = '当前项目会话没有可用的滴答清单工具：请在 DSH 接入滴答清单 MCP 或开启 Magpie 网关，并确认会话可使用 MCP 工具'

/** 一次可达的调用路径；`direct` 直连工具，`gateway` 经 Magpie 网关转发。 */
type Route = 'direct' | 'gateway'
type ResolvedRoute =
  | { kind: 'direct'; prefix: string; server: string }
  | { kind: 'gateway'; server: typeof SERVER }

export interface DidaInspection {
  status: 'direct' | 'gateway-unverified' | 'missing-mcp' | 'none' | 'no-runtime' | 'error'
  route?: Route
  server?: string
  gatewayEnabled: boolean
  directToolsPresent: number
  directToolsRequired: number
  hasGatewayCallTool: boolean
  hasGatewayFindTools: boolean
  otherMcpCount: number
  otherDidaTools: boolean
  guidance?: string
}

function emptyInspection(status: DidaInspection['status'], gatewayEnabled: boolean): DidaInspection {
  return {
    status, gatewayEnabled, directToolsPresent: 0, directToolsRequired: DIDA_DIRECT_TOOLS.length,
    hasGatewayCallTool: false, hasGatewayFindTools: false, otherMcpCount: 0,
    otherDidaTools: false, guidance: DIDA_UNAVAILABLE,
  }
}

function serverFromPrefix(prefix: string): string {
  const inner = prefix.slice('mcp__'.length, -'__'.length)
  return inner || SERVER
}

interface DirectCandidate {
  prefix: string
  server: string
  present: number
  isMagpie: boolean
}

/**
 * 从全局工具名与可访问判定中识别直连滴答 MCP 前缀。
 * 非 Magpie 的独立滴答 MCP 优先于旧式 `mcp__magpie__dida365__`。
 */
function discoverDirect(names: ReadonlySet<string>, check: (name: string) => boolean): DirectCandidate | undefined {
  const prefixes = new Set<string>([LEGACY_MAGPIE_PREFIX])
  for (const name of names) {
    if (!name.startsWith('mcp__')) continue
    for (const action of REQUIRED) {
      const suffix = `__${action}`
      if (name.endsWith(suffix) && name.length > 'mcp__'.length + suffix.length) {
        prefixes.add(name.slice(0, name.length - action.length))
      }
    }
  }
  const candidates: DirectCandidate[] = []
  for (const prefix of prefixes) {
    const present = REQUIRED.filter(action => check(`${prefix}${action}`)).length
    if (present === 0) continue
    const server = serverFromPrefix(prefix)
    candidates.push({ prefix, server, present, isMagpie: prefix === LEGACY_MAGPIE_PREFIX })
  }
  if (candidates.length === 0) return undefined
  candidates.sort((a, b) => {
    const aFull = a.present === REQUIRED.length ? 1 : 0
    const bFull = b.present === REQUIRED.length ? 1 : 0
    if (aFull !== bFull) return bFull - aFull
    if (a.isMagpie !== b.isMagpie) return a.isMagpie ? 1 : -1
    if (a.present !== b.present) return b.present - a.present
    return a.server.localeCompare(b.server)
  })
  return candidates[0]
}

/**
 * 读取工具正文里的 JSON 值。
 *
 * 网关对「返回多条记录的读取类工具」不是给一个数组，而是把每条记录各 JSON 化后用换行
 * 拼接（`{…}\n{…}`），整体不是合法 JSON；单个对象的工具则是一个完整 JSON 值。这里先按
 * 一个值读，失败再按顶层括号切分逐条读，切出的值多于一个时按数组返回。
 * @param text - 工具正文
 * @returns 读到的值（单值或值数组），无法确定时 `undefined`
 */
function readValues(text: string): unknown[] | undefined {
  const trimmed = text.trim()
  if (!trimmed) return undefined
  try { return [JSON.parse(trimmed)] } catch { /* 可能是拼接的多个值 */ }
  const values: unknown[] = []
  let start = -1
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = 0; index < trimmed.length; index++) {
    const char = trimmed[index]!
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') { inString = true; continue }
    if (char === '{' || char === '[') {
      if (depth === 0) start = index
      depth++
      continue
    }
    if (char === '}' || char === ']') {
      depth--
      if (depth === 0 && start >= 0) {
        try { values.push(JSON.parse(trimmed.slice(start, index + 1))) } catch { return undefined }
        start = -1
      }
      continue
    }
    if (depth === 0 && !/\s/.test(char)) return undefined
  }
  if (depth !== 0 || inString || values.length === 0) return undefined
  return values
}

export class ProjectDidaSync {
  private running = new Set<string>()
  constructor(
    private readonly ctx: Context,
    private readonly magpieGatewayEnabled: () => boolean = () => true,
  ) {}

  private tools() { return this.ctx.get('tools') as Tools | undefined }

  /** 只查全局注册表。会话限制与网关背后的授权由实际同步验证。 */
  inspectGlobal(): DidaInspection {
    const gatewayEnabled = this.magpieGatewayEnabled()
    try {
      const tools = this.tools()
      if (!tools || (typeof tools.get !== 'function' && typeof tools.schemas !== 'function')) {
        return emptyInspection('no-runtime', gatewayEnabled)
      }
      const names = new Set((tools.schemas?.() ?? []).map(row => row.name))
      const has = (name: string) => tools.get ? tools.get(name) !== undefined : names.has(name)
      const direct = discoverDirect(names, has)
      const directToolsPresent = direct?.present ?? 0
      const hasGatewayCallTool = has(DIDA_GATEWAY_TOOL)
      const route: Route | undefined = directToolsPresent === REQUIRED.length
        ? 'direct'
        : gatewayEnabled && hasGatewayCallTool ? 'gateway' : undefined
      const server = route === 'direct' ? direct?.server : route === 'gateway' ? SERVER : undefined
      const matchedPrefix = direct?.prefix
      const other = [...names].filter(name => name.startsWith('mcp__')
        && (!matchedPrefix || !name.startsWith(matchedPrefix))
        && name !== DIDA_GATEWAY_TOOL && name !== MAGPIE_FIND_TOOLS)
      const status: DidaInspection['status'] = route === 'direct'
        ? 'direct'
        : route === 'gateway'
          ? 'gateway-unverified'
          : other.length || hasGatewayCallTool || directToolsPresent > 0 ? 'missing-mcp' : 'none'
      return {
        status, route, server, gatewayEnabled,
        directToolsPresent, directToolsRequired: REQUIRED.length,
        hasGatewayCallTool, hasGatewayFindTools: has(MAGPIE_FIND_TOOLS),
        otherMcpCount: other.length,
        otherDidaTools: other.some(name => name.includes(REMOTE) || name.toLowerCase().includes('ticktick')),
        guidance: route ? undefined : DIDA_UNAVAILABLE,
      }
    } catch {
      return emptyInspection('error', gatewayEnabled)
    }
  }

  discoverable(): boolean {
    const tools = this.tools()
    return typeof tools?.execute === 'function' && typeof tools?.executable === 'function'
  }

  /** 本会话实际可走的调用路径；直连任意滴答 MCP 优先，网关受开关控制。 */
  private resolveRoute(agent: Agent): ResolvedRoute | undefined {
    const tools = this.tools()
    if (typeof tools?.execute !== 'function' || typeof tools?.executable !== 'function') return undefined
    const executable = (name: string) => {
      try { return tools.executable(name, agent) !== undefined } catch { return false }
    }
    const names = new Set((tools.schemas?.() ?? []).map(row => row.name))
    const direct = discoverDirect(names, executable)
    if (direct && direct.present === REQUIRED.length) {
      return { kind: 'direct', prefix: direct.prefix, server: direct.server }
    }
    if (this.magpieGatewayEnabled() && executable(DIDA_GATEWAY_TOOL)) {
      return { kind: 'gateway', server: SERVER }
    }
    return undefined
  }

  available(agent: Agent): boolean {
    return this.resolveRoute(agent) !== undefined
  }

  private async call<T>(agent: Agent, action: ToolName, payload: unknown): Promise<T> {
    const tools = this.tools()
    const route = this.resolveRoute(agent)
    if (!tools || !route) throw new DirsStoreError('invalid', DIDA_UNAVAILABLE)
    const name = route.kind === 'direct' ? `${route.prefix}${action}` : DIDA_GATEWAY_TOOL
    const args = route.kind === 'direct' ? payload : { name: remoteName(action), arguments: payload }
    const { results } = await tools.execute({
      agent, signal: AbortSignal.timeout(30_000),
      calls: [{ type: 'tool-call', id: crypto.randomUUID(), name, arguments: JSON.stringify(args) }],
    })
    const result = results[0]?.result
    if (!result) throw new DirsStoreError('conflict', '滴答清单调用未成功，项目记录已保留')
    if (result.isError) {
      const detail = result.content.find(part => part.type === 'text')?.text?.trim().slice(0, 200)
      throw new DirsStoreError('conflict', `滴答清单调用未成功${detail ? `：${detail}` : ''}（项目记录已保留）`)
    }
    const value = result.value?.structuredContent
    if (value !== undefined) return value as T
    const item = result.content.find(part => part.type === 'text')
    const values = readValues(item?.text ?? '')
    if (!values) throw new DirsStoreError('conflict', '滴答清单返回的结果无法核对')
    return (values.length === 1 ? values[0] : values) as T
  }

  async targets(agent: Agent) {
    if (!this.available(agent)) throw new DirsStoreError('invalid', DIDA_UNAVAILABLE)
    const response = await this.call<{ result?: DidaProject[] } | DidaProject[] | DidaProject>(agent, 'list_projects', {})
    const raw = Array.isArray(response) ? response : (response as { result?: DidaProject[] } | undefined)?.result
    // 只有一个清单的用户，网关会把列表工具的唯一结果当成单值正文，这里按单条记录接受。
    const projects = Array.isArray(raw) ? raw : response && typeof response === 'object' && 'id' in response ? [response as DidaProject] : undefined
    if (!projects) throw new DirsStoreError('conflict', '无法读取滴答清单的目标列表')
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
      const timeZone = resolveSystemTimeZone()
      const dueDate = item.date ? localDateTime(item.date, item.time ?? '00:00', timeZone).iso : null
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
