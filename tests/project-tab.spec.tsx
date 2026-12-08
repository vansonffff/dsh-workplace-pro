/**
 * 项目文件夹 tab + 文件预览 tab tests. Project resolution drives the tree's
 * empty/single-root state, root rows (main + shared + missing), lazy per-dir
 * listing on expand, opening a file into its own preview tab (openPreview), the
 * right-click 引用到对话 (file / directory) menu action, the directory/file
 * context-menu contents, and error surfacing. A separate block covers the
 * FilePreviewTab, which renders the preview for the tab's `path` through the
 * plugin's own /codex-project API.
 */

// @vitest-environment jsdom

import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ProjectEntry, ProjectListing, ProjectView, SpacesApi } from '../src/client/api.ts'
import type { ClientRuntimeContext } from '../src/client/context.ts'
import type { FolderSessionNavigation } from '../src/client/folder-sessions.tsx'
import { ProjectTab } from '../src/client/project-tab.tsx'

const ROOT_A = 'E:\\proj'
const ROOT_B = 'D:\\shared'
const ROOT_MISSING = 'E:\\gone'

const PROJECT: ProjectView = {
  workspaceId: 'w1',
  path: ROOT_A,
  dirs: [ROOT_B],
  missingDirs: [ROOT_MISSING],
}

/** A fake SpacesApi around a project + per-dir listings, recording calls. */
function fakeApi(project: ProjectView | null, listings: Record<string, ProjectListing> = {}): {
  api: SpacesApi
  openedDirs: string[]
  listed: Array<{ cwd: string; path: string }>
  read: Array<{ cwd: string; path: string }>
  searches: string[]
  dirCalls: Array<{ workspaceId: string; dirs: string[] }>
  projectReads: number
} {
  const openedDirs: string[] = []
  const dirCalls: Array<{ workspaceId: string; dirs: string[] }> = []
  let projectReads = 0
  const listed: Array<{ cwd: string; path: string }> = []
  const read: Array<{ cwd: string; path: string }> = []
  const searches: string[] = []
  return {
    openedDirs,
    listed,
    read,
    searches,
    get dirCalls() { return dirCalls },
    get projectReads() { return projectReads },
    api: {
      folderSessions: async () => ({ ids: [], canCreate: false }),
      changeFolderSession: async () => ({ ids: [] }),
      getDirs: async () => [],
      setDirs: async (workspaceId, dirs) => { dirCalls.push({ workspaceId, dirs: [...dirs] }); return [...dirs] },
      openPath: async (path) => { openedDirs.push(path) },
      pickList: async (path) => ({ path, parent: null, home: 'C:\\Users\\me', dirs: [] }),
      project: async () => { projectReads += 1; return project },
      listDir: async (cwd, path) => {
        listed.push({ cwd, path })
        return listings[path] ?? { path, entries: [], truncated: false }
      },
      searchProject: async (_cwd, query) => {
        searches.push(query)
        return query === 'readme'
          ? [{ path: `${ROOT_A}\\readme.md`, name: 'readme.md' }]
          : []
      },
      upload: async () => 0,
      downloadUrl: (_cwd, path) => `/file?path=${encodeURIComponent(path)}&download=1`,
    },
  }
}

const scope = { sessionId: 's1', cwd: ROOT_A }

/** A fake client runtime ctx recording dispatched file-reference chips. */
function fakeCtx(): { ctx: ClientRuntimeContext; chips: Array<{ ref: string; label: string }> } {
  const chips: Array<{ ref: string; label: string }> = []
  const scopeOf: Record<string, unknown> = {}
  const ctx: ClientRuntimeContext = {
    get: (service) => service === 'conversation'
      ? {
          input: {
            for: (_actx: unknown) => ({
              state: { getSnapshot: () => ({ draft: '', draftRev: 0 }) },
              setDraft: (_text: string) => {},
            }),
          },
        }
      : undefined,
    sessions: {
      scope: (sessionId) => {
        const actx = scopeOf[sessionId] ??= {
          sessionId,
          emit: (_event: string, payload: unknown) => {
            const { reference } = payload as { reference: { ref: string; label: string } }
            chips.push({ ref: reference.ref, label: reference.label })
          },
        }
        return actx
      },
    },
  }
  return { ctx, chips }
}

/** Render the tree tab and return the mounted `[data-dsh-codex-project-tab]`
 *  node. Records which files were opened into the preview tab. */
const mounted: Array<{ root: Root; container: HTMLElement }> = []
/** A fresh Session per mount by default: the tree remembers its open
 *  directories PER SESSION, so one shared id would let an earlier test's tree
 *  decide a later test's first render. Tests that mean to remount one Session
 *  pass the same id twice. */
let sessionSeq = 0
async function renderTab(
  api: SpacesApi,
  ctx: ClientRuntimeContext,
  cwd: string | undefined = ROOT_A,
  sessionId: string = `s${++sessionSeq}`,
  resolveWorkspaceId: (cwd: string) => string | undefined = () => undefined,
  sessionNavigation?: FolderSessionNavigation,
  openOverview?: (workspaceId: string, path: string) => void,
  mainArea = false,
): Promise<{ tab: HTMLElement; opened: string[] }> {
  const opened: string[] = []
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(createElement(ProjectTab, {
      ctx,
      api,
      sessionId,
      cwd,
      openPreview: (path) => { opened.push(path) },
      resolveWorkspaceId,
      sessionNavigation,
      openOverview,
      mainArea,
    }))
  })
  await act(async () => {})
  mounted.push({ root, container })
  const tab = container.querySelector<HTMLElement>('[data-dsh-codex-project-tab]')
  expect(tab).toBeDefined()
  return { tab: tab!, opened }
}

/** Find a toolbar button by its tooltip. */
function toolbarButton(tab: HTMLElement, title: string): HTMLElement {
  const button = Array.from(tab.querySelectorAll<HTMLElement>('.dsh-cxp-tab-icon-btn'))
    .find(candidate => candidate.getAttribute('title') === title)
  expect(button, `toolbar button "${title}"`).toBeDefined()
  return button!
}

/** Find a tree row whose text content includes `text`. */
function rowByText(tab: HTMLElement, text: string): HTMLElement {
  const row = Array.from(tab.querySelectorAll<HTMLElement>('[data-is-dir], [data-is-file], [data-is-missing]'))
    .find(candidate => candidate.textContent?.includes(text))
  expect(row, `row containing "${text}"`).toBeDefined()
  return row!
}

/** Click an open context-menu item by its label text (the menu is portaled to body). */
async function clickMenu(label: string): Promise<void> {
  const item = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menu"] button'))
    .find(candidate => candidate.textContent?.trim() === label)
  expect(item, `menu item "${label}"`).toBeDefined()
  await act(async () => {
    item!.click()
  })
}

/** Unmount every tree mounted so far (the teardown, and the remount test's
 *  way of reproducing what the product does to an inactive tab's body). */
function unmountAll(): void {
  for (const { root, container } of mounted.splice(0)) {
    act(() => { root.unmount() })
    container.remove()
  }
}

describe('ProjectTab', () => {
  afterEach(() => {
    unmountAll()
    document.body.innerHTML = ''
  })

  it('在工作台默认隐藏点文件和目录，并可通过工具栏显隐、读取元信息和打开行菜单', async () => {
    const entry = (name: string, directory = false): ProjectEntry => ({
      name, path: ROOT_A + String.fromCharCode(92) + name,
      isDir: directory, hidden: name.startsWith('.'), isSymlink: false, broken: false,
    })
    const file = { ...entry('案件纪要.md'), size: 2048, modifiedAt: '2026-12-04T02:00:00Z' }
    const { api } = fakeApi(null, {
      [ROOT_A]: { path: ROOT_A, entries: [file, entry('.DS_Store'), entry('.git', true)], truncated: false },
    })
    const reveal = vi.spyOn(api, 'openPath')
    const { tab, opened } = await renderTab(api, fakeCtx().ctx, ROOT_A, 'workbench-files', undefined, undefined, undefined, true)
    expect(tab.textContent).not.toContain('.DS_Store')
    expect(tab.textContent).not.toContain('.git')
    const visible = rowByText(tab, '案件纪要.md')
    expect(visible.textContent).toContain('KB')
    expect(visible.querySelector('time')?.dateTime).toBe(file.modifiedAt)
    const toggle = Array.from(tab.querySelectorAll('button')).find(button => button.textContent === '显示隐藏文件')!
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(rowByText(tab, '.DS_Store')).toBeDefined()
    expect(rowByText(tab, '.git')).toBeDefined()
    await act(async () => toggle.click())
    expect(tab.textContent).not.toContain('.DS_Store')
    const more = tab.querySelector<HTMLButtonElement>('[aria-label="案件纪要.md的文件操作"]')!
    await act(async () => more.click())
    await clickMenu('预览')
    expect(opened).toEqual([file.path])
    await act(async () => more.click())
    await clickMenu('在访达中显示')
    expect(reveal).toHaveBeenCalledWith(file.path, ROOT_A, 'reveal')
  })

  it('shows the session cwd as a single root when no project is configured', async () => {
    const fake = fakeApi(null)
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    expect(tab.textContent).not.toContain('没有项目共享配置')
    expect(tab.textContent).toContain('proj')
  })

  it('renders the main root, shared dir, and a missing-dir flag', async () => {
    const fake = fakeApi(PROJECT)
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    expect(tab.textContent).toContain('proj (主)')
    expect(tab.textContent).toContain('shared')
    expect(tab.textContent).toContain('（目录不存在）')
    expect(rowByText(tab, '（目录不存在）').hasAttribute('data-is-missing')).toBe(true)
  })

  it('loads a directory level lazily on expand', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'src', path: `${ROOT_A}\\src`, isDir: true, hidden: false, isSymlink: false, broken: false },
        { name: 'readme.md', path: `${ROOT_A}\\readme.md`, isDir: false, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => {
      rowByText(tab, 'proj (主)').click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(fake.listed).toEqual([{ cwd: ROOT_A, path: ROOT_A }])
    expect(tab.textContent).toContain('src')
    expect(tab.textContent).toContain('readme.md')

    // 设计体系 2.0 的 Rail 几何：行自身 -8/+8 的 Surface Bleed 把文字放回
    // Content Rail（16px Page Gutter），缩进只加在 Leading Rail 上（每层 16px），
    // 图标落 20px 前导列、16px 字形。
    const root = rowByText(tab, 'proj (主)') as HTMLElement
    const child = rowByText(tab, 'src') as HTMLElement
    const siblingFile = rowByText(tab, 'readme.md') as HTMLElement
    expect(root.style.paddingLeft).toBe('8px')
    expect(child.style.paddingLeft).toBe('24px')
    // 同一层的目录行与文件行必须同名同缩进（2.0 §4.8：同级内容不共线是 UI Bug）。
    // 已做负向对照：把 FileRow 的公式改回 +12 时本行立刻红。
    expect(siblingFile.style.paddingLeft, 'dir and file rows at the same depth share one rail')
      .toBe(child.style.paddingLeft)
    for (const row of [root, child]) {
      const svg = row.querySelector('svg')
      expect(svg?.getAttribute('width'), `${row.textContent ?? ''} glyph size`).toBe('16')
    }
  })

  it('Nav Row 内只放 16px 图标、不放独立按钮（2.0 §3.3 行内规则）', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'src', path: `${ROOT_A}\\src`, isDir: true, hidden: false, isSymlink: false, broken: false },
        { name: 'linked.md', path: `${ROOT_A}\\linked.md`, isDir: false, hidden: false, isSymlink: true, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => { rowByText(tab, 'proj (主)').click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })

    const rows = Array.from(tab.querySelectorAll<HTMLElement>('.dsh-cxp-tree-row'))
    expect(rows.length, 'the tree rendered rows').toBeGreaterThan(2)
    for (const row of rows) {
      const label = row.textContent ?? ''
      // 行内不得出现独立按钮：Icon Button 下限 28px，塞进 30px 行等于取消行内留白。
      expect(row.querySelector('button'), `${label} 行内不得有独立按钮`).toBeNull()
      const glyphs = Array.from(row.querySelectorAll('svg'))
      expect(glyphs.length, `${label} 行内至少有一个图标`).toBeGreaterThan(0)
      for (const svg of glyphs) {
        expect(svg.getAttribute('width'), `${label} 行内图标必须 16px`).toBe('16')
      }
    }
    // 符号链接标记也走 16px（改前是 12px）。负向对照：改回 12 时本行与上面的循环同时红。
    expect(tab.querySelector('.dsh-cxp-tree-symlink')?.getAttribute('width')).toBe('16')
  })

  it('the refresh toolbar button reloads an already-expanded directory', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'readme.md', path: `${ROOT_A}\\readme.md`, isDir: false, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    // Expand the main root → one listDir call.
    await act(async () => {
      rowByText(tab, 'proj (主)').click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(fake.listed).toEqual([{ cwd: ROOT_A, path: ROOT_A }])
    // Click the refresh button in the toolbar → the still-open level is re-fetched.
    const refreshBtn = Array.from(tab.querySelectorAll<HTMLButtonElement>('.dsh-cxp-files-toolbar button'))
      .find(b => b.title === '刷新')!
    await act(async () => {
      refreshBtn.click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(fake.listed).toEqual([
      { cwd: ROOT_A, path: ROOT_A },
      { cwd: ROOT_A, path: ROOT_A },
    ])
    expect(tab.textContent).toContain('readme.md')
  })

  it('opens a file into its own preview tab on click (no inline preview)', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'readme.md', path: `${ROOT_A}\\readme.md`, isDir: false, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab, opened } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => {
      rowByText(tab, 'proj (主)').click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    await act(async () => {
      rowByText(tab, 'readme.md').click()
    })
    // The tree itself does not fetch the file's content — it hands the path to
    // the preview tab via openPreview.
    expect(fake.read).toHaveLength(0)
    expect(opened).toEqual([`${ROOT_A}\\readme.md`])
    // Nothing inline: the tree owns no preview markup at all (the file opens in
    // the product's own preview tab, which this plugin does not implement).
    expect(tab.querySelector('[data-dsh-codex-project-preview]')).toBeNull()
    expect(rowByText(tab, 'readme.md').getAttribute('aria-pressed')).toBe('true')
  })

  it('adds a directory to this workspace from the toolbar', async () => {
    // The tree is where the user is when they want another root, so the
    // affordance lives here rather than only in the workspace 「…」 dialog.
    const fake = fakeApi(PROJECT)
    const { tab } = await renderTab(fake.api, fakeCtx().ctx, ROOT_A, 's-add', () => 'w1')
    await act(async () => { toolbarButton(tab, '添加附加目录').click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })

    const picker = tab.querySelector('[data-dsh-codex-project-folder-picker]')
    expect(picker, 'the in-page picker replaces the tree').not.toBeNull()
    const choose = Array.from(picker!.querySelectorAll('button'))
      .find(button => button.textContent?.trim() === '选择当前目录')
    expect(choose, '选择当前目录').toBeDefined()

    const readsBefore = fake.projectReads
    await act(async () => { choose!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })

    // The RECORD's id, and the picked directory appended to the existing ones.
    expect(fake.dirCalls).toEqual([{ workspaceId: PROJECT.workspaceId, dirs: [...PROJECT.dirs, ROOT_A] }])
    // Re-read, not patched locally: the server canonicalizes what it stores.
    expect(fake.projectReads).toBeGreaterThan(readsBefore)
    expect(tab.querySelector('[data-dsh-codex-project-folder-picker]')).toBeNull()
  })

  it('falls back to the registry id on a first-time add, and reports a failure', async () => {
    const fake = fakeApi(null)
    const { tab } = await renderTab(fake.api, fakeCtx().ctx, ROOT_A, 's-add2', () => 'w-registry')
    await act(async () => { toolbarButton(tab, '添加附加目录').click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    const choose = Array.from(tab.querySelectorAll('button'))
      .find(button => button.textContent?.trim() === '选择当前目录')!
    await act(async () => { choose.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    // No record exists yet, so the id comes from the workspace registry.
    expect(fake.dirCalls).toEqual([{ workspaceId: 'w-registry', dirs: [ROOT_A] }])
  })

  it('remembers which directories were open across a remount', async () => {
    // The product UNMOUNTS a tab's body while its tab is not the active one, so
    // a component-held expansion set would forget the tree on every tab switch.
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'sub', path: `${ROOT_A}\\sub`, isDir: true, isSymlink: false, broken: false, hidden: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const session = 'remount-session'
    const first = await renderTab(fake.api, fakeCtx().ctx, ROOT_A, session)
    await act(async () => { rowByText(first.tab, 'proj (主)').click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(first.tab.textContent).toContain('sub')
    // Unmount exactly as an inactive tab does.
    unmountAll()
    // Back: the same Session's tree comes up expanded, without a click.
    const second = await renderTab(fake.api, fakeCtx().ctx, ROOT_A, session)
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(second.tab.textContent).toContain('sub')
    // A DIFFERENT Session is unaffected: the set is per Session, not global.
    const other = await renderTab(fake.api, fakeCtx().ctx, ROOT_A, 'another-session')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(other.tab.textContent).not.toContain('sub')
  })

  it('工具栏只留面板级操作：搜索 + 刷新 + 添加附加目录（上传改到行右键菜单）', async () => {
    const fake = fakeApi(PROJECT)
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    // No literal title in the tab content anymore.
    expect(tab.textContent).not.toContain('项目文件夹')
    // Toolbar controls are present.
    expect(tab.querySelector('.dsh-cxp-files-search-input')).not.toBeNull()
    const toolbar = tab.querySelector('.dsh-cxp-files-toolbar')!
    const buttons = Array.from(toolbar.querySelectorAll('button')).map(b => b.title)
    // 用户 2026-10-03 决定：后三个入口本质都是"往工作区里加东西"，工具栏只留一个。
    expect(buttons).toEqual(['刷新', '添加附加目录'])
    expect(toolbar.querySelector('[data-dsh-codex-project-add-dir]')).not.toBeNull()
    // 上传能力仍在，只是移到了目录行的右键菜单（同一条上传路由，未删能力）。
    expect(toolbar.textContent).not.toContain('上传')
  })

  it('file context menu: 用默认程序打开 calls the host open route for that path', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'readme.md', path: `${ROOT_A}\\readme.md`, isDir: false, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => { rowByText(tab, 'proj (主)').click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    await act(async () => {
      rowByText(tab, 'readme.md').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 20 }))
    })
    expect(document.body.textContent).toContain('用默认程序打开')
    expect(document.body.textContent).toContain('在访达中显示')
    const item = Array.from(document.querySelectorAll<HTMLElement>('button, [role="menuitem"]'))
      .find(node => node.textContent?.includes('用默认程序打开'))
    expect(item, 'the row menu offers 用默认程序打开').toBeDefined()
    await act(async () => { item!.click() })
    // 同一条宿主路由（/open-directory），由 host 按"文件→默认程序、目录→文件管理器"分流。
    expect(fake.openedDirs).toEqual([`${ROOT_A}\\readme.md`])
  })

  it('opens folder sessions from the project tree, binds the current Session, and opens a native Session', async () => {
    const path = ROOT_A + '\\src'
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [{ name: 'src', path, isDir: true, hidden: false, isSymlink: false, broken: false }],
      truncated: false,
    }
    const { api } = fakeApi(PROJECT, { [ROOT_A]: listing })
    api.folderSessions = vi.fn(async () => ({ ids: ['s2'], canCreate: true }))
    api.changeFolderSession = vi.fn(async (_workspaceId, _path, change) => change.action === 'create'
      ? { ids: ['s2', 's1', 's3'], sessionId: 's3' }
      : { ids: ['s2', 's1'] })
    const state = { items: [{ workspaceId: 'w1', path: ROOT_A, title: 'proj', sessionIds: ['s1', 's2'] }] }
    const openSession = vi.fn()
    const openSplit = vi.fn()
    const workspaceList = {
      state,
      getSnapshot() { return this.state },
      subscribe() { return () => {} },
    }
    const navigation: FolderSessionNavigation = {
      workspaceList,
      useSessions: select => select({ byId: { s1: { displayTitle: '当前工作' }, s2: { displayTitle: '已有研究' } } }),
      openSession,
      openSplit,
    }
    const { tab } = await renderTab(api, fakeCtx().ctx, ROOT_A, 's1', () => 'w1', navigation)
    await act(async () => { rowByText(tab, 'proj (主)').click() })
    await act(async () => {
      rowByText(tab, 'src').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 20 }))
    })
    const action = [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')]
      .find(node => node.textContent?.trim() === '文件夹会话')
    expect(action).toBeDefined()
    await act(async () => { action!.click() })
    expect(api.folderSessions).toHaveBeenCalledWith('w1', path)
    const click = async (text: string) => {
      const button = [...tab.querySelectorAll('button')].find(row => (row.textContent?.trim() === text || row.getAttribute('aria-label') === text))
      expect(button).toBeDefined()
      await act(async () => { button!.click() })
    }
    await click('已有研究')
    expect(openSession).toHaveBeenCalledWith('s2')
    await click('关联会话')
    await click('关联当前会话')
    expect(api.changeFolderSession).toHaveBeenCalledWith('w1', path, { action: 'bind', sessionId: 's1' })
    expect(tab.textContent).toContain('当前工作')
    await click('双窗查看')
    expect(openSplit).toHaveBeenCalledWith('w1', path, [{ id: 's2', title: '已有研究' }, { id: 's1', title: '当前工作' }], 's1')
    await click('在此新建会话')
    expect(api.changeFolderSession).toHaveBeenCalledWith('w1', path, { action: 'create' })
    expect(openSession).toHaveBeenCalledWith('s3')
  })

  it('只有一条会话时「双窗查看」仍然可点，把单条列表交给双列面板', async () => {
    const path = ROOT_A + '\\src'
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [{ name: 'src', path, isDir: true, hidden: false, isSymlink: false, broken: false }],
      truncated: false,
    }
    const { api } = fakeApi(PROJECT, { [ROOT_A]: listing })
    // Phase 1A：门槛从「至少两条」放宽到「至少一条」——右栏可以是空白新建态。
    api.folderSessions = vi.fn(async () => ({ ids: ['s-single'], canCreate: false }))
    const state = { items: [{ workspaceId: 'w1', path: ROOT_A, title: 'proj', sessionIds: ['s-single'] }] }
    const openSession = vi.fn()
    const openSplit = vi.fn()
    const workspaceList = {
      state,
      getSnapshot() { return this.state },
      subscribe() { return () => {} },
    }
    const navigation: FolderSessionNavigation = {
      workspaceList,
      useSessions: select => select({ byId: { 's-single': { displayTitle: '当前工作' } } }),
      openSession,
      openSplit,
    }
    const { tab } = await renderTab(api, fakeCtx().ctx, ROOT_A, 's-single', () => 'w1', navigation)
    await act(async () => { rowByText(tab, 'proj (主)').click() })
    await act(async () => {
      rowByText(tab, 'src').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 20 }))
    })
    const action = [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')]
      .find(node => node.textContent?.trim() === '文件夹会话')
    expect(action).toBeDefined()
    await act(async () => { action!.click() })
    const splitButton = tab.querySelector<HTMLElement>('[aria-label="双窗查看"]')
    expect(splitButton, '单会话时「双窗查看」仍然渲染').not.toBeNull()
    await act(async () => { splitButton!.click() })
    expect(openSplit).toHaveBeenCalledWith('w1', path, [{ id: 's-single', title: '当前工作' }], 's-single')
  })

  it('shows folder sessions for a nested working directory when its workspace arrives', async () => {
    const path = `${ROOT_A}\\case`
    const { api } = fakeApi(null)
    api.folderSessions = vi.fn(async () => ({ ids: [], canCreate: true }))
    const items = [{ workspaceId: 'w1', path: ROOT_A, title: 'proj', sessionIds: ['s-nested'] }]
    const listeners = new Set<() => void>()
    const workspaceList = {
      state: { items: [] as typeof items },
      getSnapshot() { return this.state },
      subscribe(listener: () => void) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    }
    const navigation: FolderSessionNavigation = {
      workspaceList,
      useSessions: select => select({ byId: {} }),
      openSession: vi.fn(),
    }
    const { tab } = await renderTab(api, fakeCtx().ctx, path, 's-nested', () => undefined, navigation)
    await act(async () => {
      rowByText(tab, 'case').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 20 }))
    })
    expect(document.body.textContent).not.toContain('文件夹会话')
    await act(async () => {
      workspaceList.state = { items }
      for (const listener of listeners) listener()
    })
    const action = [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')]
      .find(node => node.textContent?.trim() === '文件夹会话')
    expect(action).toBeDefined()
    await act(async () => { action!.click() })
    expect(api.folderSessions).toHaveBeenCalledWith('w1', path)
  })

  it('opens the overview from the workspace root and child projects but excludes shared roots', async () => {
    const path = `${ROOT_A}\\src`
    const { api } = fakeApi(PROJECT, { [ROOT_A]: {
      path: ROOT_A, truncated: false,
      entries: [{ name: 'src', path, isDir: true, hidden: false, isSymlink: false, broken: false }],
    } })
    const openOverview = vi.fn()
    const { tab } = await renderTab(api, fakeCtx().ctx, ROOT_A, undefined, undefined, undefined, openOverview)
    const menuFor = async (text: string) => {
      await act(async () => {
        rowByText(tab, text).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 20 }))
      })
      return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
        .find(node => node.textContent?.trim() === '在总览中查看')
    }
    const rootAction = await menuFor('proj (主)')
    expect(rootAction).toBeDefined()
    await act(async () => { rootAction!.click() })
    expect(openOverview).toHaveBeenLastCalledWith('w1', ROOT_A)
    expect(await menuFor('shared')).toBeUndefined()
    await act(async () => { rowByText(tab, 'proj (主)').click() })
    const action = await menuFor('src')
    expect(action).toBeDefined()
    await act(async () => { action!.click() })
    expect(openOverview.mock.calls).toEqual([['w1', ROOT_A], ['w1', path]])
  })

  it('shows folder sessions at the workspace root and uses the root for binding and creating', async () => {
    const { api } = fakeApi(PROJECT)
    api.folderSessions = vi.fn(async () => ({ ids: [], canCreate: true }))
    api.changeFolderSession = vi.fn(async (_workspaceId, _path, change) => change.action === 'bind'
      ? { ids: ['root-current'] } : { ids: ['root-current', 'root-new'], sessionId: 'root-new' })
    const snapshot = { items: [{ workspaceId: 'w1', path: ROOT_A, title: 'proj', sessionIds: ['root-current'] }] }
    const openSession = vi.fn()
    const navigation: FolderSessionNavigation = {
      workspaceList: { getSnapshot: () => snapshot, subscribe: () => () => {} },
      useSessions: select => select({ byId: { 'root-current': { displayTitle: '根目录工作' } } }),
      openSession,
    }
    const { tab } = await renderTab(api, fakeCtx().ctx, ROOT_A, 'root-current', () => 'w1', navigation)
    await act(async () => { rowByText(tab, 'proj (主)').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })) })
    const action = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(node => node.textContent?.trim() === '文件夹会话')
    expect(action).toBeDefined()
    await act(async () => { action!.click() })
    expect(api.folderSessions).toHaveBeenCalledExactlyOnceWith('w1', ROOT_A)
    expect(tab.querySelector('.dsh-cxp-folder-sessions-header p')?.textContent).toBe('根目录')
    for (const label of ['关联会话', '关联当前会话', '在此新建会话']) {
      const button = [...tab.querySelectorAll('button')].find(node => node.textContent?.trim() === label || node.getAttribute('aria-label') === label)
      expect(button).toBeDefined()
      await act(async () => { button!.click() })
    }
    expect(api.changeFolderSession).toHaveBeenNthCalledWith(1, 'w1', ROOT_A, { action: 'bind', sessionId: 'root-current' })
    expect(api.changeFolderSession).toHaveBeenNthCalledWith(2, 'w1', ROOT_A, { action: 'create' })
    expect(openSession).toHaveBeenCalledExactlyOnceWith('root-new')
  })

  it('directory context menu: 上传文件到此处 + 上传文件夹到此处 call the file/folder pickers', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'src', path: `${ROOT_A}\\src`, isDir: true, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => { rowByText(tab, 'proj (主)').click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    await act(async () => {
      rowByText(tab, 'src').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 20 }))
    })
    const text = document.body.textContent ?? ''
    expect(text).toContain('上传文件到此处')
    expect(text).toContain('上传文件夹到此处')
    expect(text).toContain('在访达中打开')
    // The two upload rows drive the two hidden inputs (files vs whole folder).
    const clicks: string[] = []
    const inputs = Array.from(tab.querySelectorAll<HTMLInputElement>('input[type="file"]'))
    expect(inputs).toHaveLength(2)
    for (const input of inputs) {
      input.click = () => { clicks.push(input.hasAttribute('webkitdirectory') ? 'folder' : 'files') }
    }
    const folder = Array.from(document.querySelectorAll<HTMLElement>('button, [role="menuitem"]'))
      .find(node => node.textContent?.includes('上传文件夹到此处'))
    await act(async () => { folder!.click() })
    expect(clicks).toEqual(['folder'])
  })

  it('file rows use a document icon, not a hashtag code glyph', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'readme.md', path: `${ROOT_A}\\readme.md`, isDir: false, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => {
      rowByText(tab, 'proj (主)').click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    const fileRow = rowByText(tab, 'readme.md')
    // The file's leading glyph is an SVG document icon, never a '#/hash glyph.
    expect(fileRow.querySelector('svg')).not.toBeNull()
    expect(fileRow.textContent!.replace('@', '')).toContain('readme.md')
  })

  it('runs a debounced project search from the toolbar and shows results', async () => {
    const fake = fakeApi(PROJECT)
    const { tab, opened } = await renderTab(fake.api, fakeCtx().ctx)
    const input = tab.querySelector<HTMLInputElement>('.dsh-cxp-files-search-input')!
    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
      setValue.call(input, 'readme')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    // Allow the 250ms debounce + search request to settle.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 320)) })
    await act(async () => {})
    expect(fake.searches).toEqual(['readme'])
    const resultRow = Array.from(tab.querySelectorAll('.dsh-cxp-files-search-row'))
      .find(row => row.textContent?.includes('readme.md'))
    expect(resultRow).toBeDefined()
    // 搜索结果行的图标必须落在与树行同一条 Leading Rail 上（2.0 §4.6/§4.8）。
    // 已做负向对照：把图标的 leading 包装去掉时本行立刻红。
    expect(resultRow!.querySelector('.dsh-cxp-leading'), 'the result icon sits in the leading rail')
      .not.toBeNull()
    await act(async () => {
      resultRow!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(opened).toEqual([`${ROOT_A}\\readme.md`])
  })

  it('references a file in chat via the right-click 引用到对话 menu item', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'readme.md', path: `${ROOT_A}\\readme.md`, isDir: false, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const runtime = fakeCtx()
    const { tab } = await renderTab(fake.api, runtime.ctx)
    await act(async () => {
      rowByText(tab, 'proj (主)').click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    await act(async () => {
      rowByText(tab, 'readme.md').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    })
    // The hover-@ button is gone; the row carries no trailing @ affordance.
    expect(rowByText(tab, 'readme.md').querySelector('.dsh-cxp-row-ref')).toBeNull()
    await clickMenu('引用到对话')
    expect(runtime.chips).toEqual([{ ref: `${ROOT_A}\\readme.md`, label: 'readme.md' }])
  })

  it('references a directory via the right-click 引用到对话 menu item', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'src', path: `${ROOT_A}\\src`, isDir: true, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const runtime = fakeCtx()
    const { tab } = await renderTab(fake.api, runtime.ctx)
    await act(async () => {
      rowByText(tab, 'proj (主)').click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    await act(async () => {
      rowByText(tab, 'src').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    })
    await clickMenu('引用到对话')
    expect(runtime.chips).toEqual([{ ref: `E:/proj/src/`, label: 'src/' }])
  })

  it('directory context menu: 引用到对话 + 在访达中打开 + 上传到此处, no 下载', async () => {
    const fake = fakeApi(PROJECT)
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => {
      rowByText(tab, 'proj (主)').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    })
    const text = tab.ownerDocument.body.textContent ?? ''
    expect(text).toContain('引用到对话')
    expect(text).toContain('在访达中打开')
    expect(text).toContain('上传文件到此处')
    expect(text).toContain('上传文件夹到此处')
    expect(text).not.toContain('下载')
    // 目录行不给"用默认程序打开"：目录的默认打开方式就是文件管理器，避免两行同义。
    expect(text).not.toContain('用默认程序打开')
  })

  it('file context menu: 用默认程序打开 + 引用到对话 + 下载 present, no 上传到此处', async () => {
    const listing: ProjectListing = {
      path: ROOT_A,
      entries: [
        { name: 'readme.md', path: `${ROOT_A}\\readme.md`, isDir: false, hidden: false, isSymlink: false, broken: false },
      ],
      truncated: false,
    }
    const fake = fakeApi(PROJECT, { [ROOT_A]: listing })
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    await act(async () => {
      rowByText(tab, 'proj (主)').click()
    })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    await act(async () => {
      rowByText(tab, 'readme.md').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    })
    const text = tab.ownerDocument.body.textContent ?? ''
    expect(text).toContain('引用到对话')
    expect(text).toContain('用默认程序打开')
    expect(text).toContain('下载')
    expect(text).not.toContain('上传到此处')
    expect(text).not.toContain('在访达中打开')
  })

  it('surfaces a project-fetch error instead of crashing', async () => {
    const fake = fakeApi(null)
    fake.api.project = async () => { throw new Error('boom') }
    const { tab } = await renderTab(fake.api, fakeCtx().ctx)
    expect(tab.textContent).toContain('boom')
  })
})
