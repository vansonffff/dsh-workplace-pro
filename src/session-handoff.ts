/**
 * 会话交接（session handoff）：把当前会话的核心内容压缩成一份结构化 Markdown
 * 交接纪要，交给同一项目里的新会话承接。
 *
 * 设计要点：
 * - 只采纳「用户真实输入 + 助手可见正文」：`dsh-mnemon` 之类的注入源与
 *   `reasoning` 块一律过滤，避免把内部推理或外部记忆注入当成用户口径交接出去。
 * - 助手正文里出现的文件路径都要经项目围栏（`fencedProjectTarget`）核验并与
 *   真实文件比对，越界或不存在的一律不写入纪要，最多保留 20 条去重相对路径。
 * - 落盘时写入 `<项目>/Agents/过程稿/handoff-YYYYMMDD-HHMM.md`，同名递增后缀，
 *   绝不覆盖历史纪要。
 * @module dsh-workplace-pro/session-handoff
 */
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { fencedProjectTarget } from './project-fence.ts'
import type { ProjectModelRoute } from './project-board-types.ts'

/** 会话交接请求（host 侧实现，Web 端只能传字段，不能指定权限根）。 */
export interface SessionHandoffRequest {
  workspaceId: string
  folder: string
  directory: string
  sourceSessionId: string
  title?: string
  route?: ProjectModelRoute
  note?: string
  saveFile?: boolean
  autoSend?: boolean
}

/** 会话交接结果。 */
export interface SessionHandoffResult {
  sessionId: string
  title: string
  draftPrompt: string
  handoffFile?: string
}

/** 交接可接受的最小消息形状（与宿主 `Message` 结构兼容）。 */
export interface HandoffMessageLike {
  role: 'user' | 'assistant' | string
  content: string | readonly { type: string; text?: string }[]
  source?: { kind?: string }
}

/** 交接纪要生成选项。 */
export interface SessionHandoffOptions {
  /** 原会话标题，缺省按「未命名会话」处理。 */
  title?: string
  /** 原会话 ID，用于标题里的短 ID 与纪要来源追溯。 */
  sessionId?: string
  /** 项目目录绝对路径（文件核验的围栏根）。 */
  projectPath: string
  /** 用户附带的补充要求。 */
  note?: string
  /** 保留的最近轮次，默认 8。 */
  maxTurns?: number
  /** 纪要正文总字数上限，默认 6000。 */
  maxChars?: number
}

/** 生成结果：Markdown 正文 + 核验过的项目内相对路径。 */
export interface SessionHandoffPacket {
  markdown: string
  files: string[]
  title: string
}

/** 默认保留轮次。 */
export const HANDOFF_DEFAULT_TURNS = 8
/** 默认正文字符上限。 */
export const HANDOFF_DEFAULT_CHARS = 6000
/** 核验路径上限。 */
export const HANDOFF_MAX_FILES = 20
/** 交接纪要落盘目录（相对项目目录）。 */
export const HANDOFF_DIRECTORY = join('Agents', '过程稿')

/** 纳入交接的用户消息来源：原生用户输入或本插件的注入。 */
function isHandoffUserSource(message: HandoffMessageLike): boolean {
  const kind = message.source?.kind
  return kind === undefined || kind === 'user' || kind === 'plugin:dsh-workplace-pro'
}

/** 把消息内容压成纯文本块；助手侧只保留 `text`（过滤 reasoning 等）。 */
function textOf(message: HandoffMessageLike): string {
  const { content } = message
  if (typeof content === 'string') return content.trim()
  if (!Array.isArray(content)) return ''
  return content
    .filter(block => block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text as string)
    .join('\n')
    .trim()
}

/** 收集一条消息可交接的文本（角色 + 来源过滤后的结果）。 */
function handoffText(message: HandoffMessageLike): string | undefined {
  if (message === null || typeof message !== 'object') return undefined
  if (message.role === 'user') {
    if (!isHandoffUserSource(message)) return undefined
    const text = textOf(message)
    return text || undefined
  }
  if (message.role === 'assistant') {
    const text = textOf(message)
    return text || undefined
  }
  return undefined
}

/** 从文本中抽取候选路径：反引号片段与 Markdown 链接目标。 */
function pathCandidates(text: string): string[] {
  const found: string[] = []
  for (const match of text.matchAll(/`([^`\n]+)`/g)) found.push(match[1]!.trim())
  for (const match of text.matchAll(/\[[^\]\n]*\]\(\s*<?([^<>\s)]+)>?\s*\)/g)) {
    const target = match[1]!.trim()
    // `file:` URL 原样保留，交给 verifyHandoffFiles 还原成本地路径。
    if (target.startsWith('file:')) { found.push(target); continue }
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue
    try { found.push(decodeURIComponent(target)) } catch { found.push(target) }
  }
  return found
}

/** 把 `file:` URL 还原成本地绝对路径；非 file URL 返回 undefined。 */
function fileUrlToPath(target: string): string | undefined {
  if (!target.startsWith('file:')) return undefined
  try {
    const url = new URL(target)
    return decodeURIComponent(url.pathname)
  } catch { return undefined }
}

/**
 * 核验文本里的项目内文件引用。
 * @param projectPath 项目目录（绝对、已规范）。
 * @param text 待扫描文本。
 * @returns 去重后的相对路径（最多 {@link HANDOFF_MAX_FILES} 条）。
 */
export async function verifyHandoffFiles(projectPath: string, text: string): Promise<string[]> {
  const candidates = pathCandidates(text)
    .map(candidate => candidate.replace(/^<|>$/g, ''))
    .filter(candidate => candidate !== '' && candidate.length <= 2048 && !/[\x00-\x1f\x7f]/.test(candidate))
  const verified: string[] = []
  const seen = new Set<string>()
  for (const candidate of candidates) {
    if (verified.length >= HANDOFF_MAX_FILES) break
    const absolute = fileUrlToPath(candidate) ?? candidate
    if (absolute.startsWith('http://') || absolute.startsWith('https://')) continue
    const target = await fencedProjectTarget(resolve(projectPath, absolute), [projectPath]).catch(() => undefined)
    if (target === undefined) continue
    const info = await stat(target).catch(() => undefined)
    if (info === undefined || !info.isFile()) continue
    const relPath = relative(projectPath, target).split('\\').join('/')
    if (relPath === '' || relPath.startsWith('..') || isAbsolute(relPath) || seen.has(relPath)) continue
    seen.add(relPath)
    verified.push(relPath)
  }
  return verified
}

/** 原会话完整 ID（去除首尾空白），缺失时回落为「未知」。 */
function formatSessionId(sessionId: string | undefined): string {
  return sessionId?.trim() || '未知'
}

/** 生成一个 `HandoffMessageLike` 队列的交接轮次（用户 + 助手成对）。 */
interface HandoffTurn { user?: string; assistant?: string }

function toTurns(messages: readonly HandoffMessageLike[]): HandoffTurn[] {
  const turns: HandoffTurn[] = []
  for (const message of messages) {
    const text = handoffText(message)
    if (text === undefined) continue
    if (message.role === 'user') {
      turns.push({ user: text })
      continue
    }
    const last = turns[turns.length - 1]
    if (last !== undefined && last.assistant === undefined) last.assistant = text
    else turns.push({ assistant: text })
  }
  return turns
}

/** 按字符上限裁剪文本，超出时保留头尾并标注省略。 */
function clip(text: string, limit: number): string {
  if (limit <= 0) return ''
  if (text.length <= limit) return text
  const head = Math.max(1, Math.floor(limit * 0.65))
  const tail = Math.max(0, limit - head - 5)
  return text.slice(0, head) + '\n…\n' + (tail > 0 ? text.slice(text.length - tail) : '')
}

/**
 * 生成会话交接纪要。
 * @param messages 会话消息数组（宿主 `Message` 结构或测试替身）。
 * @param options 交接选项（项目目录必填）。
 * @returns Markdown 正文、核验文件列表与标题。
 */
export async function buildSessionHandoffPacket(
  messages: readonly HandoffMessageLike[],
  options: SessionHandoffOptions,
): Promise<SessionHandoffPacket> {
  const projectPath = resolve(options.projectPath)
  const title = (options.title?.trim() || '未命名会话').slice(0, 200)
  const maxTurns = Number.isFinite(options.maxTurns) && (options.maxTurns ?? 0) > 0
    ? Math.min(Math.floor(options.maxTurns as number), 50)
    : HANDOFF_DEFAULT_TURNS
  const maxChars = Number.isFinite(options.maxChars) && (options.maxChars ?? 0) > 0
    ? Math.min(Math.floor(options.maxChars as number), 60_000)
    : HANDOFF_DEFAULT_CHARS

  const turns = toTurns(Array.isArray(messages) ? messages : [])
  const recent = turns.slice(-maxTurns)
  const files = await verifyHandoffFiles(projectPath, turns
    .map(turn => [turn.user, turn.assistant].filter(Boolean).join('\n'))
    .join('\n'))

  const header = [
    `# 会话交接纪要 · ${title}`,
    '',
    `- 原会话标题：${title}`,
    `- 原会话 ID：${formatSessionId(options.sessionId)}`,
    `- 项目目录：${projectPath}`,
    `- 生成时间：${new Date().toISOString()}`,
    '',
    '## 交接说明',
    '',
    '这是上一段会话的交接纪要，用于在同一项目内承接前序结论继续工作。后续会话应以本纪要为准，'
      + '并自行核验关键事实；纪要未覆盖的内容不要臆测。',
    ...(options.note?.trim() ? ['', `补充要求：${options.note.trim()}`] : []),
    '',
    '## 已核验项目文件',
    '',
    ...(files.length > 0 ? files.map(path => `- ${JSON.stringify(path)}`) : ['无（本会话未引用可核验的项目内文件）。']),
    '',
    `## 最近核心对话（最近 ${recent.length} 轮）`,
    '',
  ]

  const body: string[] = []
  for (const [index, turn] of recent.entries()) {
    body.push(`### 第 ${index + 1} 轮`)
    body.push('')
    if (turn.user !== undefined) body.push(`- 用户：${clip(turn.user, Math.max(200, Math.floor(maxChars / 6)))}`)
    if (turn.assistant !== undefined) body.push(`- 助手：${clip(turn.assistant, Math.max(400, Math.floor(maxChars / 3)))}`)
    if (turn.user === undefined && turn.assistant === undefined) body.push('- 无可用内容。')
    body.push('')
  }
  if (recent.length === 0) body.push('本会话没有可交接的对话内容。', '')

  const footer = [
    '## 承接说明',
    '',
    '如发现事实冲突、依据缺口或待确认口径请先指出并核实。',
  ]

  // 正文超出上限时逐轮裁剪，始终保住标题、文件列表和结尾提示。
  let dialogue = body.join('\n')
  const reserved = header.join('\n').length + footer.join('\n').length
  if (reserved + dialogue.length > maxChars) {
    const budget = Math.max(200, maxChars - reserved)
    dialogue = clip(dialogue, budget)
  }

  return { markdown: [...header, dialogue, '', ...footer].join('\n'), files, title }
}

/** 生成 `handoff-YYYYMMDD-HHMM.md`（本地时间）。 */
export function handoffFileStamp(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `handoff-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
}

/**
 * 把交接纪要写入 `<项目>/Agents/过程稿/`。
 * 同名文件已存在时追加 `-2`、`-3`……，绝不覆盖旧纪要。
 * @param projectPath 项目目录绝对路径。
 * @param markdown 纪要正文。
 * @returns 相对项目目录的落盘路径（正斜杠）。
 */
export async function saveHandoffMarkdown(projectPath: string, markdown: string): Promise<string> {
  const root = resolve(projectPath)
  const directory = await fencedProjectTarget(join(root, HANDOFF_DIRECTORY, '.keep'), [root]).catch(() => undefined)
  // 目录尚未创建时围栏按最近现存祖先解析，因此上面只用于确认仍在项目内。
  if (directory === undefined) throw new Error('请选择项目内的交接纪要目录')
  const targetDirectory = join(root, HANDOFF_DIRECTORY)
  await mkdir(targetDirectory, { recursive: true })
  const base = handoffFileStamp()
  for (let attempt = 1; attempt <= 100; attempt += 1) {
    const name = `${base}${attempt === 1 ? '' : `-${attempt}`}.md`
    const target = await fencedProjectTarget(join(targetDirectory, name), [root])
    if (target === undefined) throw new Error('交接纪要路径越界')
    try {
      // `wx`：已存在则失败，保证不覆盖历史纪要。
      await writeFile(target, markdown, { encoding: 'utf8', flag: 'wx' })
      return relative(root, target).split('\\').join('/')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue
      throw error
    }
  }
  throw new Error('同名交接纪要过多，请稍后重试')
}

/**
 * 落盘/未落盘两种形态的交接提示词。
 * @param relPath 落盘返回的相对路径（未落盘时传 undefined）。
 * @param markdown 纪要正文（未落盘时作为提示词本体）。
 * @param note 用户补充要求。
 * @param sourceSessionId 原会话 ID（落盘模式下附加于引导语中）。
 */
export function handoffDraftPrompt(
  relPath: string | undefined,
  markdown: string,
  note?: string,
  sourceSessionId?: string,
): string {
  if (relPath === undefined) return markdown
  const idSuffix = sourceSessionId?.trim() ? `（原会话 ID：${sourceSessionId.trim()}）` : ''
  return '请先阅读当前项目下的交接纪要文件 ' + JSON.stringify(relPath) + idSuffix + '，承接前序结论继续工作。'
    + (note ? '\n\n补充要求：' + note : '')
}
