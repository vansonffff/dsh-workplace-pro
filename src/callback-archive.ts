/**
 * 子会话回传主会话的分层保真：多步文本聚合、超长回执无损落盘与结构感知摘要。
 *
 * 短回复（≤ {@link INLINE_FULL_LIMIT}）原样内联，不落盘；超长回复把原文写入
 * `<项目>/Agents/过程稿/callbacks/`（`wx` 不覆盖旧件），并把「标题纲要 + 头尾重点」
 * 压到 {@link STRUCTURED_SUMMARY_LIMIT} 字以内回传主会话。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve, sep } from 'node:path'
import { fencedProjectTarget } from './project-fence.ts'

/** 小于等于该长度的回复全文内联回传。 */
export const INLINE_FULL_LIMIT = 4000
/** 长回复的结构化摘要上限。 */
export const STRUCTURED_SUMMARY_LIMIT = 4000
/** 单个轮次保存在内存里的助手文本上限。 */
export const CALLBACK_MEMORY_LIMIT = 200_000

/** 固定的中段省略标记（计入摘要预算）。 */
const GAP = '\n…（中段已省略，完整原文见回报文件）…\n'
const OUTLINE_LIMIT = 25
const CONCLUSION_PATTERN = /结论|总结|核心要点|建议|处理意见/

/**
 * 合并同一受托轮次内多步 `assistant/message` 的助手文本。
 *
 * - 相邻重复、前序前缀包容（流式片段被再次整段回报）时只留较长的一份；
 * - 段落级的首尾重叠也只保留一次；
 * - 其余按空行拼接，保留每一步的实质内容。
 */
export function mergeAssistantText(previous: string, next: string): string {
  const a = previous.trim()
  const b = next.trim()
  if (a === '') return b
  if (b === '') return a
  if (a === b) return a
  if (b.startsWith(a)) return b
  const left = a.split(/\n{2,}/)
  const right = b.split(/\n{2,}/)
  for (let size = Math.min(left.length, right.length); size > 0; size -= 1) {
    if (left.slice(-size).join('\n\n') === right.slice(0, size).join('\n\n')) {
      return [...left.slice(0, -size), ...right].join('\n\n')
    }
  }
  return a + '\n\n' + b
}

/** 内存上限保护：超过上限时保留头部与尾部，中间标注截断。 */
export function capCallbackText(text: string, limit = CALLBACK_MEMORY_LIMIT): string {
  if (text.length <= limit) return text
  const head = 4000
  const marker = '\n…\n'
  return text.slice(0, head) + marker + text.slice(-(limit - head - marker.length))
}

/** 提取 Markdown 1–3 级标题（跳过围栏代码块），带行首偏移。 */
export function extractHeadings(text: string): { level: number; title: string; start: number }[] {
  const result: { level: number; title: string; start: number }[] = []
  let offset = 0
  let fence: string | undefined
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed)
    if (fenceMatch) {
      if (fence === undefined || trimmed.startsWith(fence)) {
        fence = fence === undefined ? fenceMatch[1] : undefined
      }
    } else if (fence === undefined) {
      const match = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line)
      if (match) result.push({ level: match[1]!.length, title: match[2]!.trim(), start: offset })
    }
    offset += line.length + 1
  }
  return result
}

function trimBudget(text: string, limit: number): string {
  if (text.length <= limit) return text
  return limit <= 0 ? '' : text.slice(0, limit)
}

function excerptOf(reply: string, budget: number): string {
  if (budget <= 0) return ''
  if (reply.length <= budget) return reply
  // 结尾含「结论 / 总结 / 核心要点 / 建议 / 处理意见」章节时，优先完整保留该节起至文末。
  const headings = extractHeadings(reply)
  const conclusion = [...headings].reverse().find(heading => CONCLUSION_PATTERN.test(heading.title))
  if (conclusion !== undefined) {
    const tail = reply.slice(conclusion.start).trim()
    if (tail.length + GAP.length <= budget) {
      const headBudget = budget - tail.length - GAP.length
      const head = headBudget > 0 ? reply.slice(0, headBudget).trimEnd() : ''
      return head ? head + GAP + tail : '…（前略）…\n' + tail
    }
  }
  const gap = GAP
  const tailBudget = Math.floor(budget * 0.65)
  const headBudget = budget - tailBudget - gap.length
  if (headBudget <= 0) return reply.slice(-budget)
  return reply.slice(0, headBudget).trimEnd() + gap + reply.slice(-tailBudget).trimStart()
}

/**
 * 结构化摘要：头部标注原文长度与落盘相对路径，再给标题纲要与头尾重点节选。
 * 摘要总长不超过 {@link STRUCTURED_SUMMARY_LIMIT}。
 */
export function summarizeCallbackReply(reply: string, archiveRelPath?: string): string {
  const header = archiveRelPath === undefined
    ? `[子会话回复共 ${reply.length} 字，已超越内联上限，以下为标题纲要与头尾重点节选]`
    : `[子会话回复共 ${reply.length} 字，已超越内联上限，完整正文已无损保存至 ${archiveRelPath}，以下为标题纲要与头尾重点节选]`
  const headings = extractHeadings(reply).slice(0, OUTLINE_LIMIT)
  const outline = headings.length
    ? '## 标题纲要\n' + headings.map(item => `- ${'#'.repeat(item.level)} ${item.title}`).join('\n')
    : ''
  const excerptTitle = '## 头尾重点节选'
  const sections = [header]
  let used = header.length
  if (outline) {
    const cost = outline.length + 2
    // 给重点节选至少留 300 字；放不下时截短纲要。
    const room = STRUCTURED_SUMMARY_LIMIT - used - excerptTitle.length - 2 - 2 - 300
    if (room > 80) {
      sections.push(trimBudget(outline, Math.min(outline.length, room)))
      used += Math.min(outline.length, room) + 2
    }
  }
  const excerptBudget = STRUCTURED_SUMMARY_LIMIT - used - 2 - excerptTitle.length - 1
  sections.push(excerptTitle + '\n' + excerptOf(reply, excerptBudget))
  return trimBudget(sections.join('\n\n'), STRUCTURED_SUMMARY_LIMIT)
}

function stamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
}

function shortTaskKey(taskKey: string): string {
  const cleaned = taskKey.replace(/^(?:launch|session):/, '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
  return (cleaned || 'task').slice(0, 24)
}

/** 超长回执在项目内的相对落盘目录。 */
export const CALLBACK_ARCHIVE_FOLDER = 'Agents/过程稿/callbacks'

/**
 * 把超长回执无损落盘到 `<project>/Agents/过程稿/callbacks/`。
 *
 * 路径先经 {@link fencedProjectTarget} 围栏校验；写入采用 `wx`，重名时递增
 * `-2`、`-3`……绝不覆盖旧件。
 * @returns 相对项目根目录的落盘路径与供主会话使用的结构化摘要。
 */
export async function archiveCallbackReply(
  project: string,
  taskKey: string,
  reply: string,
  now = new Date(),
): Promise<{ archiveRelPath: string; summary: string }> {
  const base = `cb-${stamp(now)}-${shortTaskKey(taskKey)}`
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const file = `${base}${attempt === 0 ? '' : '-' + (attempt + 1)}.md`
    const relPath = `${CALLBACK_ARCHIVE_FOLDER}/${file}`
    const target = await fencedProjectTarget(resolve(project, relPath), [project])
    if (target === undefined) throw new Error('回执全文落盘路径超出项目范围')
    await mkdir(dirname(target), { recursive: true })
    try {
      await writeFile(target, reply, { encoding: 'utf8', flag: 'wx' })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue
      throw error
    }
    const canonicalRel = relative(project, target).split(sep).join('/')
    return { archiveRelPath: canonicalRel, summary: summarizeCallbackReply(reply, canonicalRel) }
  }
  throw new Error('回执全文落盘失败：同名文件过多')
}
