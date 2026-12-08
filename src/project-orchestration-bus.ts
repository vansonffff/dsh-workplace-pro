/**
 * 编排双向通信总线：回合尾 `dsh-orch` 协议块解析 + 编排往来日志。
 *
 * 独立项目会话与项目主会话可能跑在**纯 CLI** 的执行器里（Codex / AGY /
 * WorkBuddy 运行时），那里没有本插件的原生工具。回落到唯一双方都具备的通用
 * 面：Markdown 代码块。任何一端在回复末尾写一个语言标记为 `dsh-orch` 的块，
 * 宿主在 `turn/end` 解析它，把动作交给 `ProjectBoardHost` 执行：
 *
 * - `ask`：子会话向主会话提问（主会话被唤醒，可答复或转请律师确认）；
 * - `reply`：主会话答复子会话的提问（子会话被唤醒并继续执行）；
 * - `delegate`：主会话新开一个独立项目会话；
 * - `send`：主会话向已有独立会话原地追加指令。
 *
 * 解析是纯函数、绝不抛错：非法 JSON、未知 action、越界字段一律跳过，一次最多
 * 取 5 条 —— 编排协议块只是「可选的加速通道」，它坏了不能拖垮一轮对话。
 *
 * @module dsh-workplace-pro/project-orchestration-bus
 */

import { deleteProjectWork, readProjectWork, saveProjectWork } from './dirs-config.ts'
import type { ProjectDispatchLog, ProjectTask } from './project-board-types.ts'

/** 回复末尾 `dsh-orch` 块里能执行的一个动作。 */
export type OrchDirective =
  | { action: 'ask'; question: string; options?: string[]; task_key?: string }
  | { action: 'reply'; askId?: string; task_key?: string; answer: string }
  | {
    action: 'delegate'
    task_key: string
    title: string
    task: string
    provider?: string
    model?: string
    reasoningEffort?: string
    expectedArtifacts?: string[]
    run_id?: string
    session_id?: string
  }
  | { action: 'send'; task_key?: string; session_id?: string; message: string; expectedArtifacts?: string[] }

/** 单个回复最多执行的动作数（超出部分静默丢弃）。 */
export const orchDirectiveLimit = 5

/** 编排往来日志在存储里的 `kind` 标记；任务列表读入时一律过滤掉。 */
export const dispatchLogKind = 'dispatch-log'

/** 编排往来日志的保留条数。 */
export const dispatchLogLimit = 200

const dispatchLogPrefix = 'dlog:'
const orchestrationBlock = /```[ \t]*dsh-orch[ \t]*\r?\n([\s\S]*?)```/g

function text(value: unknown, limit: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' || trimmed.length > limit ? undefined : trimmed
}

/** 任务键沿用 `workspace_project_delegate` 的字符集。 */
function taskKey(value: unknown): string | undefined {
  const key = text(value, 100)
  return key !== undefined && /^[a-zA-Z0-9_-]{8,100}$/.test(key) ? key : undefined
}

function optionList(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > 12) return undefined
  const options = value.map(item => text(item, 200)).filter((item): item is string => item !== undefined)
  return options.length === value.length ? options : undefined
}

function artifactList(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > 40) return undefined
  const files = value.map(item => text(item, 1024)).filter((item): item is string => item !== undefined)
  return files.length === value.length ? files : undefined
}

function toDirective(entry: unknown): OrchDirective | undefined {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return undefined
  const value = entry as { [key: string]: unknown }
  const task_key = taskKey(value.task_key)
  if (value.action === 'ask') {
    const question = text(value.question, 4000)
    if (question === undefined) return undefined
    const options = optionList(value.options)
    return { action: 'ask', question, ...(options ? { options } : {}), ...(task_key ? { task_key } : {}) }
  }
  if (value.action === 'reply') {
    const answer = text(value.answer, 8000)
    if (answer === undefined) return undefined
    const askId = text(value.askId ?? value.ask_id, 95)
    return { action: 'reply', answer, ...(askId ? { askId } : {}), ...(task_key ? { task_key } : {}) }
  }
  if (value.action === 'send') {
    const message = text(value.message, 64 * 1024)
    if (message === undefined) return undefined
    const session_id = text(value.session_id, 255)
    const expectedArtifacts = artifactList(value.expectedArtifacts)
    if (!task_key && !session_id) return undefined
    return {
      action: 'send', message,
      ...(task_key ? { task_key } : {}), ...(session_id ? { session_id } : {}),
      ...(expectedArtifacts ? { expectedArtifacts } : {}),
    }
  }
  if (value.action === 'delegate') {
    // 任务键是派发的幂等键，缺失或非法时不猜，直接丢弃这一条。
    if (task_key === undefined) return undefined
    const title = text(value.title, 200)
    const task = text(value.task, 64 * 1024)
    if (title === undefined || task === undefined) return undefined
    const provider = text(value.provider, 128)
    const model = text(value.model, 128)
    const reasoningEffort = text(value.reasoningEffort, 128)
    const expectedArtifacts = artifactList(value.expectedArtifacts)
    const run_id = text(value.run_id, 64)
    const session_id = text(value.session_id, 255)
    return {
      action: 'delegate', task_key, title, task,
      ...(provider ? { provider } : {}), ...(model ? { model } : {}),
      ...(reasoningEffort ? { reasoningEffort } : {}),
      ...(expectedArtifacts ? { expectedArtifacts } : {}),
      ...(run_id ? { run_id } : {}), ...(session_id ? { session_id } : {}),
    }
  }
  return undefined
}

/**
 * 解析一条回复里所有 `dsh-orch` 协议块。
 *
 * 支持单对象与数组两种 JSON 形态；非法 JSON、未知 action、字段越界一律跳过；
 * 累计到 {@link orchDirectiveLimit} 条即停止。
 * @param reply - 助手回复正文。
 * @returns 可执行的动作序列（可能为空）。
 */
export function parseOrchDirectives(reply: string): OrchDirective[] {
  if (typeof reply !== 'string' || reply === '') return []
  const directives: OrchDirective[] = []
  for (const match of reply.matchAll(orchestrationBlock)) {
    if (directives.length >= orchDirectiveLimit) break
    const body = match[1]
    if (body === undefined) continue
    let parsed: unknown
    try { parsed = JSON.parse(body.trim()) } catch { continue }
    for (const entry of Array.isArray(parsed) ? parsed : [parsed]) {
      const directive = toDirective(entry)
      if (directive === undefined) continue
      directives.push(directive)
      if (directives.length >= orchDirectiveLimit) break
    }
  }
  return directives
}

/** 本轮编排批次标识：`run-YYYYMMDD-HHmm`（本地时间，避免跨时区误读）。 */
export function newRunId(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `run-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
    + `-${pad(now.getHours())}${pad(now.getMinutes())}`
}

function taskLabel(task: ProjectTask): string {
  const key = task.id.startsWith('launch:') ? task.id.slice('launch:'.length) : task.id
  return [task.title || '未命名任务', `任务键 ${key}`, ...(task.runId ? [`批次 ${task.runId}`] : [])].join(' · ')
}

/**
 * 子会话提问时交给主会话的唤醒上下文。
 * @param task - 提问任务。
 * @param question - 子会话的问题。
 * @param options - 可选建议答案。
 */
export function askContext(task: ProjectTask, question: string, options?: string[]): string {
  return [
    '## 子会话提问（需要你答复）',
    taskLabel(task),
    `提问会话：${task.sessionId ?? '未知'}`,
    '',
    '> ' + question.split('\n').join('\n> '),
    ...(options?.length ? ['', '建议选项：', ...options.map(option => `- ${option}`)] : []),
    '',
    '该任务已置为「等待答复」，子会话暂停继续执行。请直接答复：可用 project_reply 工具，或让律师在工作台代答；需要用户拍板时可转请用户确认。',
  ].join('\n')
}

/**
 * 主会话答复后交给子会话的唤醒上下文。
 * @param task - 提问任务。
 * @param answer - 主会话（或律师）的答复。
 */
export function replyContext(task: ProjectTask, answer: string): string {
  return [
    '## 主会话答复（请继续执行）',
    taskLabel(task),
    ...(task.pendingQuestion ? ['', '你提出的问题：', '> ' + task.pendingQuestion.text.split('\n').join('\n> ')] : []),
    '',
    '答复：',
    ...answer.split('\n').map(line => '> ' + line),
    '',
    '请以上述答复为准继续完成本任务；若答复与项目材料仍有冲突，用一句话说明冲突点，不要凭空假设。',
  ].join('\n')
}

/**
 * 主会话向已有独立会话追加指令时下发的正文。
 * @param task - 目标任务。
 * @param message - 追加指令。
 */
export function sendBrief(task: ProjectTask, message: string): string {
  return [
    `# 项目任务追问 · ${task.title || '未命名任务'}`,
    taskLabel(task),
    '',
    '## 追加要求',
    message,
    '',
    '请在本任务既有的项目目录与产出基础上继续，不要另开新任务。',
    '完成后在回复末尾用 Markdown 列出所有新增或修改文件相对于项目目录的路径，每行一项并用反引号包裹。没有文件时请说明。',
  ].join('\n')
}

type StoredDispatchLog = Omit<ProjectDispatchLog, 'kind'> & {
  id: string
  kind: typeof dispatchLogKind
  eventKind: ProjectDispatchLog['kind']
}

/** 日志在库里以 `dlog:` 为前缀落 id，避免与任务记录 id 冲突。 */
function storedLogs(workspaceId: string, folder: string): StoredDispatchLog[] {
  return readProjectWork<Partial<StoredDispatchLog>>(workspaceId, folder)
    .filter((record): record is StoredDispatchLog =>
      record.kind === dispatchLogKind && typeof record.id === 'string' && record.id.startsWith(dispatchLogPrefix))
}

/**
 * 追加一条编排往来日志，并保留最近 {@link dispatchLogLimit} 条。
 * @param workspaceId - 工作区 id。
 * @param folder - 项目文件夹键。
 * @param log - 日志内容（`id` 由调用方生成）。
 */
export function appendDispatchLog(workspaceId: string, folder: string, log: ProjectDispatchLog): void {
  const { kind: eventKind, ...rest } = log
  saveProjectWork(workspaceId, folder, { ...rest, id: dispatchLogPrefix + log.id, kind: dispatchLogKind, eventKind })
  const stored = storedLogs(workspaceId, folder)
  const excess = stored.length - dispatchLogLimit
  if (excess <= 0) return
  for (const record of stored.slice(0, excess)) deleteProjectWork(workspaceId, folder, record.id)
}

/**
 * 读取编排往来日志（新的在前），与普通任务记录严格隔离。
 * @param workspaceId - 工作区 id。
 * @param folder - 项目文件夹键。
 */
export function readDispatchLogs(workspaceId: string, folder: string): ProjectDispatchLog[] {
  return storedLogs(workspaceId, folder)
    .map(record => {
      const { kind: _kind, eventKind, ...log } = record
      return { ...log, id: log.id.slice(dispatchLogPrefix.length), kind: eventKind }
    })
    .reverse()
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
}
