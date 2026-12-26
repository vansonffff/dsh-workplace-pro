/**
 * 会话交接（session handoff）后端测试。
 *
 * 覆盖：注入源/reasoning 过滤、项目内文件核验与越界拦截、纪要落盘同名递增、
 * `action: 'handoff-session'` 路由，以及 `/handoff` 斜杠命令。
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { CommandInvocation } from '@deepseek-ai/dsh-commands'
import { closeDirsDb } from '../src/dirs-config.ts'
import { dirsApi } from '../src/dirs-api.ts'
import { DirsStore } from '../src/dirs-store.ts'
import { ProjectBoardHost } from '../src/project-board-host.ts'
import { projectModeCommands } from '../src/project-orchestration.ts'
import { buildSessionHandoffPacket, saveHandoffMarkdown, type HandoffMessageLike } from '../src/session-handoff.ts'

const signal = new AbortController().signal

describe('会话交接 · 纪要生成', () => {
  let root: string
  beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-handoff-'))) })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('过滤 dsh-mnemon 注入与 reasoning 块，只保留真实对话', async () => {
    const messages: HandoffMessageLike[] = [
      { role: 'user', content: '先核对 `材料.md`', source: { kind: 'user' } },
      { role: 'user', content: '记忆注入：用户偏好现金结算', source: { kind: 'dsh-mnemon' } },
      { role: 'user', content: '插件注入的上下文', source: { kind: 'plugin:dsh-workplace-pro' } },
      { role: 'assistant', content: [{ type: 'reasoning', text: '这里是内部推理' }, { type: 'text', text: '已完成核对。' }] },
      { role: 'tool', content: [{ type: 'text', text: '工具结果不应出现' }] },
    ]
    const packet = await buildSessionHandoffPacket(messages, { projectPath: root, title: '租期核对', sessionId: 'session-abcdef123456' })
    expect(packet.markdown).toContain('租期核对')
    expect(packet.markdown).toContain('- 原会话 ID：session-abcdef123456') // 保留完整会话 ID，不被截成 session-
    expect(packet.markdown).toContain('先核对')
    expect(packet.markdown).toContain('已完成核对。')
    expect(packet.markdown).toContain('插件注入的上下文')
    expect(packet.markdown).not.toContain('记忆注入')
    expect(packet.markdown).not.toContain('内部推理')
    expect(packet.markdown).not.toContain('工具结果不应出现')
    expect(packet.markdown).toContain('如发现事实冲突、依据缺口或待确认口径请先指出并核实')
  })

  it('只保留最近 maxTurns 轮并把总字数压在上限内', async () => {
    const messages: HandoffMessageLike[] = Array.from({ length: 20 }, (_, index) => ([
      { role: 'user', content: `第 ${index + 1} 轮问题 ` + '甲'.repeat(200) },
      { role: 'assistant', content: `第 ${index + 1} 轮答复 ` + '乙'.repeat(200) },
    ])).flat()
    const packet = await buildSessionHandoffPacket(messages, { projectPath: root, maxTurns: 3, maxChars: 2500 })
    expect(packet.markdown).toContain('第 20 轮问题')
    expect(packet.markdown).not.toContain('第 17 轮问题')
    expect(packet.markdown.length).toBeLessThan(4000)
    expect(packet.markdown).toContain('如发现事实冲突、依据缺口或待确认口径请先指出并核实')
  })

  it('核验项目内文件并拦截越界、不存在与外部链接', async () => {
    writeFileSync(join(root, '材料.md'), '合同正文')
    mkdirSync(join(root, '附件'))
    writeFileSync(join(root, '附件', '补充.md'), '补充材料')
    writeFileSync(join(tmpdir(), `outside-${process.pid}.md`), '项目外文件')
    symlinkSync(join(tmpdir(), `outside-${process.pid}.md`), join(root, '越界.md'))
    const assistant = [
      '已核对：`材料.md`、`附件/补充.md`、`越界.md`、`../外部.md`、`缺失.md`。',
      `另见 [补充](附件/补充.md) 与 [材料](<${pathToFileURL(join(root, '材料.md')).href}>)。`,
      '外部链接 https://example.com/材料.md 不应计入。',
    ].join('\n')
    const packet = await buildSessionHandoffPacket([
      { role: 'user', content: '核对材料' },
      { role: 'assistant', content: assistant },
    ], { projectPath: root })
    expect(packet.files).toEqual(['材料.md', '附件/补充.md'])
    const filesSection = packet.markdown.split('## 最近核心对话')[0] ?? ''
    expect(filesSection).toContain('"材料.md"')
    expect(filesSection).toContain('"附件/补充.md"')
    expect(filesSection).not.toContain('越界.md')
    expect(filesSection).not.toContain('缺失.md')
    rmSync(join(tmpdir(), `outside-${process.pid}.md`), { force: true })
  })

  it('同名纪要递增后缀，不覆盖已有文件', async () => {
    const first = await saveHandoffMarkdown(root, '# 第一份\n')
    const second = await saveHandoffMarkdown(root, '# 第二份\n')
    const third = await saveHandoffMarkdown(root, '# 第三份\n')
    expect(first).toMatch(/^Agents\/过程稿\/handoff-\d{8}-\d{4}\.md$/)
    expect(second).toBe(first.replace(/\.md$/, '-2.md'))
    expect(third).toBe(first.replace(/\.md$/, '-3.md'))
    expect(readFileSync(join(root, first), 'utf8')).toBe('# 第一份\n')
    expect(readFileSync(join(root, second), 'utf8')).toBe('# 第二份\n')
  })
})

describe('会话交接 · 路由与命令', () => {
  let tmp: string
  let root: string
  let previousDb: string | undefined
  let members: string[]

  beforeEach(() => {
    tmp = realpathSync(mkdtempSync(join(tmpdir(), 'workplace-handoff-api-')))
    root = join(tmp, '项目')
    mkdirSync(root)
    previousDb = process.env.DSH_CODEX_PROJECT_CONFIG
    process.env.DSH_CODEX_PROJECT_CONFIG = join(tmp, 'dirs.db')
    members = ['source-session']
  })

  afterEach(() => {
    closeDirsDb()
    if (previousDb === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
    else process.env.DSH_CODEX_PROJECT_CONFIG = previousDb
    rmSync(tmp, { recursive: true, force: true })
  })

  const registry = () => ({ list: () => [{ id: 'workspace', path: root, sessionIds: members }] })
  const endpoint = '/workplace-pro/api/project/folder-sessions'

  it('action handoff-session 绑定目录并返回新会话与交接提示', async () => {
    const handoffSession = vi.fn(async (input: { sourceSessionId: string; note?: string }) => {
      members.push('handoff-new')
      return { sessionId: 'handoff-new', title: '交接 · 租期核对', draftPrompt: `提示 ${input.sourceSessionId} ${input.note ?? ''}`,
        handoffFile: 'Agents/过程稿/handoff-20260101-1000.md' }
    })
    const post = (body: Record<string, unknown>) => dirsApi(new DirsStore(), registry(), 'POST', endpoint,
      { workspaceId: 'workspace', path: root, action: 'handoff-session', ...body }, { handoffSession })
    const result = await post({ sourceSessionId: 'source-session', note: '继续核对押金' })
    expect(result.status).toBe(200)
    expect(result.body).toEqual({
      ids: ['handoff-new'], sessionId: 'handoff-new', title: '交接 · 租期核对',
      draftPrompt: '提示 source-session 继续核对押金', handoffFile: 'Agents/过程稿/handoff-20260101-1000.md',
    })
    expect(handoffSession).toHaveBeenCalledWith(expect.objectContaining({
      workspaceId: 'workspace', folder: '.', directory: realpathSync(root),
      sourceSessionId: 'source-session', note: '继续核对押金',
    }))
    expect((await post({ sourceSessionId: 'outsider' })).status).toBe(403)
    expect((await dirsApi(new DirsStore(), registry(), 'POST', endpoint,
      { workspaceId: 'workspace', path: root, action: 'handoff-session', sourceSessionId: 'source-session' })).status).toBe(503)
  })

  it('/handoff 命令返回新会话标题与 ID，失败时返回错误', async () => {
    const handoffFromAgent = vi.fn(async () => ({
      sessionId: 'handoff-command', title: '交接 · 租期核对', draftPrompt: '提示', handoffFile: 'Agents/过程稿/handoff-20260101-1000.md',
    }))
    const board = { handoffFromAgent } as unknown as ProjectBoardHost
    const command = projectModeCommands(board).find(item => item.name === 'handoff')
    expect(command).toMatchObject({ description: expect.stringContaining('交接到同项目新会话'), input: { hint: expect.any(String) } })
    const invoke = (rawInput = '') => command!.handler({ agent: { session: { id: 'source' } }, rawInput, signal } as unknown as CommandInvocation)
    expect(await invoke('  请优先核对押金  ')).toEqual({
      kind: 'success', text: '已交接为新会话「交接 · 租期核对」（ID：handoff-command），交接纪要：Agents/过程稿/handoff-20260101-1000.md',
    })
    expect(handoffFromAgent).toHaveBeenCalledWith(expect.objectContaining({ session: { id: 'source' } }), '请优先核对押金')
    handoffFromAgent.mockRejectedValueOnce(new Error('当前会话未关联项目目录，请先到项目总览绑定。'))
    expect(await invoke()).toEqual({ kind: 'error', text: '当前会话未关联项目目录，请先到项目总览绑定。' })
  })

  it('宿主 handoffSession 生成并落盘纪要后创建新会话', async () => {
    writeFileSync(join(root, '材料.md'), '合同正文')
    const messages: HandoffMessageLike[] = [
      { role: 'user', content: '核对 `材料.md` 与 `../外部.md`', source: { kind: 'user' } },
      { role: 'user', content: '记忆注入内容', source: { kind: 'dsh-mnemon' } },
      { role: 'assistant', content: [{ type: 'reasoning', text: '内部推理' }, { type: 'text', text: '已核对材料.md。' }] },
    ]
    const created: string[] = []
    const renamed: Array<{ sessionId: string; title: string }> = []
    const prompts: string[] = []
    const services: { [key: string]: unknown } = {
      sessionController: {
        async create({ sessionId }: { sessionId: string }) { created.push(sessionId); members.push(sessionId); return { sessionId } },
        async resolveAgent(id: string) { return { agent: { session: { id } } } },
        async rename(input: { sessionId: string; title: string }) { renamed.push(input) },
        async prompt(request: { content: [{ text: string }] }) { prompts.push(request.content[0]!.text) },
      },
      workingDirectory: { set: vi.fn(async () => '') },
      sessions: { get: (id: string) => id === 'source-session' ? { deriveMessages: () => messages } : undefined },
    }
    const board = new ProjectBoardHost({ get: (name: string) => services[name] } as unknown as Context, registry())
    const result = await board.handoffSession({
      workspaceId: 'workspace', folder: '.', directory: root, sourceSessionId: 'source-session', note: '优先核对押金', autoSend: true,
    })
    expect(created).toHaveLength(1)
    expect(created[0]).toMatch(/^session-/)
    expect(result.sessionId).toBe(created[0])
    expect(renamed[0]?.title).toBe(result.title)
    expect(result.handoffFile).toMatch(/^Agents\/过程稿\/handoff-\d{8}-\d{4}\.md$/)
    const saved = readFileSync(join(root, result.handoffFile!), 'utf8')
    const savedFiles = saved.split('## 最近核心对话')[0] ?? ''
    expect(savedFiles).toContain('"材料.md"')
    expect(savedFiles).not.toContain('外部.md')
    expect(saved).not.toContain('记忆注入内容')
    expect(saved).not.toContain('内部推理')
    expect(saved).toContain('优先核对押金')
    expect(saved).toContain('- 原会话 ID：source-session')
    expect(result.draftPrompt).toContain('请先阅读当前项目下的交接纪要文件')
    expect(result.draftPrompt).toContain('原会话 ID：source-session')
    expect(result.draftPrompt).toContain('优先核对押金')
    expect(prompts).toEqual([result.draftPrompt])

    const draftOnly = await board.handoffSession({
      workspaceId: 'workspace', folder: '.', directory: root, sourceSessionId: 'source-session', saveFile: false,
    })
    expect(draftOnly.handoffFile).toBeUndefined()
    expect(draftOnly.draftPrompt).toContain('# 会话交接纪要')
    expect(draftOnly.draftPrompt).toContain('- 原会话 ID：source-session')

    const prefixed = await board.handoffSession({
      workspaceId: 'workspace', folder: '.', directory: root, sourceSessionId: 'source-session',
      title: '交接 · 租期核对', saveFile: false,
    })
    expect(prefixed.title).toBe('交接 · 租期核对')
    expect(prefixed.title).not.toContain('交接 · 交接 ·')
  })
})
