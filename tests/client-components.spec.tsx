/**
 * dsh-workplace-pro client tests: the native workspace 「…」 menu injection
 * (打开本地目录 + 管理工作区 items) and the manage dialog it opens —
 * additional-writable-dir list with an in-page 添加/移除 flow for the
 * workspace.
 */

// @vitest-environment jsdom

import { createElement, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { createProjectBoardApi, PickLevel, PickRoot, SpacesApi } from '../src/client/api.ts'
import { projectTaskSyncKey, WORKSPACE_ROOT_FOLDER, type ProjectBoardChange, type ProjectCalendarEvent, type ProjectOrchestration, type ProjectTask } from '../src/project-board-types.ts'
import { today } from '../src/client/project-workbench.tsx'
import type { ClientSlotsService, ClientWorkspacesService, ClientWorkspaceView } from '../src/client/context.ts'
import { waitForProjectSidebar } from '../src/client/index.tsx'
import { WorkspaceCompositionSection } from '../src/client/profile/index.js'
import { mountProjectBoard } from '../src/client/project-board.tsx'
import { WorkspaceDialog, type ProfileBridge } from '../src/client/workspace-dialog.tsx'
import { mountWorkspaceMenuManageEntry, MENU_MANAGE_SELECTOR, MENU_OPEN_DIRECTORY_SELECTOR, DIALOG_SELECTOR } from '../src/client/workspace-menu.ts'

const ROOT_A = 'E:\\proj-a'
const ROOT_B = 'D:\\proj-b'
const ROOT_C = 'E:\\proj-c'
const HOME = 'C:\\Users\\me'

/** The registered workspaces the fakes share. */
const WORKSPACES: ClientWorkspaceView[] = [
  { workspaceId: 'w1', path: ROOT_A, title: 'proj-a' },
  { workspaceId: 'w2', path: ROOT_B, title: 'proj-b' },
  { workspaceId: 'w3', path: ROOT_C, title: 'proj-c' },
]

/** A workspaces fake with a cached list snapshot. */
function fakeWorkspaces():
  { service: ClientWorkspacesService; picks: { count: number } } {
  const picks = { count: 0 }
  const snapshot = { items: [...WORKSPACES] }
  return {
    service: {
      list: { getSnapshot: () => snapshot, subscribe: () => () => {} },
      create: async () => ({ workspaceId: 'w-created' }),
    },
    picks,
  }
}

/** A spaces API fake around per-workspace dir lists plus an in-page picker feed. */
function fakeApi(
  dirsByWorkspace: Record<string, string[]> = {},
  fs: Record<string, string[]> = {},
):
  {
    api: SpacesApi
    dirsByWorkspace: Record<string, string[]>
    calls: Array<{ op: string; workspaceId?: string; dirs?: string[] }>
    openedDirs: string[]
    listed: string[]
  } {
  const dirsByWorkspaceCopy = { ...dirsByWorkspace }
  const calls: Array<{ op: string; workspaceId?: string; dirs?: string[] }> = []
  const openedDirs: string[] = []
  const listed: string[] = []
  // pickList mirrors the host: subdir names under `path` become absolute children.
  // A minimal Git-Bash-root emulation maps "/d" → "D:\" so the path-input jump is
  // testable without the host's real normalizePickPath (covered in pick-browse.spec).
  const joinPath = (parent: string, name: string): string =>
    parent.endsWith('\\') ? `${parent}${name}` : `${parent}\\${name}`
  const children = (rawPath: string): PickRoot[] => {
    const path = /^\/[a-zA-Z]$/.test(rawPath) ? `${rawPath[1]!.toUpperCase()}:\\` : rawPath
    return (fs[path] ?? []).map(name => ({ name, path: joinPath(path, name) }))
  }
  return {
    dirsByWorkspace: dirsByWorkspaceCopy,
    calls,
    openedDirs,
    listed,
    api: {
      folderSessions: async () => ({ ids: [], canCreate: false }),
      changeFolderSession: async () => ({ ids: [] }),
      getDirs: async (workspaceId) => [...(dirsByWorkspaceCopy[workspaceId] ?? [])],
      setDirs: async (workspaceId, dirs) => {
        calls.push({ op: 'setDirs', workspaceId, dirs })
        dirsByWorkspaceCopy[workspaceId] = [...dirs]
        return [...dirs]
      },
      openPath: async (path) => { openedDirs.push(path) },
      pickList: async (rawPath): Promise<PickLevel> => {
        listed.push(rawPath)
        const path = /^\/[a-zA-Z]$/.test(rawPath) ? `${rawPath[1]!.toUpperCase()}:\\` : rawPath
        const parent = /^[A-Za-z]:\\$/.test(path) ? null : HOME
        return { path, parent, home: HOME, dirs: children(path) }
      },
      project: async () => null,
      listDir: async () => ({ path: '', entries: [], truncated: false }),
      searchProject: async () => [],
      upload: async () => 0,
      downloadUrl: (_cwd, path) => `/file?path=${encodeURIComponent(path)}&download=1`,
    },
  }
}

/** Render with effects flushed (the dialog loads dirs in useEffect). */
async function renderWithEffects(node: ReactNode): Promise<string> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(node)
  })
  await act(async () => {})
  const html = container.innerHTML
  root.unmount()
  container.remove()
  return html
}

/** Click one button by its text content. */
function clickButton(container: HTMLElement, text: string): void {
  const button = Array.from(container.querySelectorAll('button'))
    .find(candidate => candidate.textContent?.includes(text))
  expect(button, `button containing "${text}"`).toBeDefined()
  button!.click()
}


/** The profile bridge the dialog needs; a working fake remote with both modules on. */
const fakeProfile = (): ProfileBridge => ({
  getRemote: () => ({
    features: async () => ({ profile: true, multiProject: true, revision: 0, available: true }),
    validateRoute: async () => ({ ok: true }),
  }),
  locale: { bind: () => (key: string) => key, subscribe: () => () => {} },
})

it('routes the overview to the requested workspace and closest registered project before and after mount', async () => {
  let renderPanel: (() => ReactNode) | undefined
  const slots: ClientSlotsService = {
    register(options, component) {
      if (options.name === 'main') renderPanel = () => component({} as never) as ReactNode
      return () => {}
    },
    inject(_name, install) {
      const dispose = install()
      return () => { if (typeof dispose === 'function') dispose() }
    },
  }
  let activePanelId: string | null = null
  const layout = {
    selectPanel(id: string | null) { activePanelId = id },
    panelInfo: { getSnapshot: () => ({ activePanelId }) },
  }
  const { service } = fakeWorkspaces()
  const overview = mountProjectBoard(slots, layout, {
    workspaces: service.list,
    api: {
      async read(workspaceId) {
        const root = workspaceId === 'w1' ? ROOT_A : ROOT_B
        const folders = [WORKSPACE_ROOT_FOLDER, 'a', 'a\\nested'].map(folder => ({
          folder, path: folder === WORKSPACE_ROOT_FOLDER ? root : `${root}\\${folder}`,
          members: [], strictRoles: false, teamEnabled: false, tasks: [],
        }))
        return { folders, models: [], roles: [], canCreate: false, canRestrict: false }
      },
      async change() { return {} },
      async detail() { return { files: [], events: [], activity: [], canSyncCalendar: false } },
      async calendarTargets() { return { targets: [] } },
      async preview(_scope, path) { return { path, members: [] } },
      async leads() { return {} },
    },
    openSession: vi.fn(),
  })
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  const selected = () => ({
    workspace: container.querySelector('[aria-label="切换工作区"]')?.getAttribute('title'),
    project: container.querySelector('[aria-label="切换项目"] .dsh-wp-board-project-name')?.textContent,
  })
  try {
    overview.show('w2', `${ROOT_B}\\a\\nested\\notes`)
    await act(async () => { root.render(renderPanel?.()) })
    expect(activePanelId).toBe('dsh-workplace-pro/project-board')
    expect(container.querySelector('.dsh-wp-board-projects')).toBeNull()
    expect(selected()).toEqual({ workspace: 'proj-b', project: 'a\\nested' })
    await act(async () => { overview.show('w1', `${ROOT_A}\\a`) })
    expect(selected()).toEqual({ workspace: 'proj-a', project: 'a' })
    await act(async () => { overview.show('w1', `${ROOT_A}\\a\\nested`) })
    expect(selected()).toEqual({ workspace: 'proj-a', project: 'a\\nested' })
    await act(async () => { overview.show('w1', ROOT_A) })
    expect(selected()).toEqual({ workspace: 'proj-a', project: '根目录' })
    await act(async () => { container.querySelector<HTMLButtonElement>('[aria-label="切换项目"]')?.click() })
    expect(container.querySelector('.dsh-wp-board-project-menu .dsh-wp-board-project-list button')?.getAttribute('aria-pressed')).toBe('true')
    await act(async () => {
      const next = Array.from(container.querySelectorAll<HTMLButtonElement>('.dsh-wp-board-project-menu button'))
        .find(button => button.textContent?.includes('a\\nested'))
      next?.click()
    })
    expect(selected()).toEqual({ workspace: 'proj-a', project: 'a\\nested' })
    expect(container.querySelector('.dsh-wp-board-project-menu')).toBeNull()
    await act(async () => { container.querySelector<HTMLButtonElement>('[aria-label="全部项目进度"]')?.click() })
    expect(container.querySelector('.dsh-wp-board-project-drawer')).not.toBeNull()
    await act(async () => { container.querySelector<HTMLButtonElement>('[aria-label="全部项目进度"]')?.click() })
    expect(container.querySelector('.dsh-wp-board-project-drawer')).toBeNull()
  } finally {
    await act(async () => { root.unmount(); overview.dispose() })
    container.remove()
    for (const key of ['dsh-workplace-pro/project-board', 'dsh-workplace-pro/project-board:w1:folder', 'dsh-workplace-pro/project-board:w2:folder']) {
      localStorage.removeItem(key)
    }
  }
})

it('切换活跃会话时自动跳转到当前会话绑定的工作区与项目，同会话内仍可手动切换', async () => {
  localStorage.setItem('dsh-workplace-pro/project-board', 'w1')
  localStorage.setItem('dsh-workplace-pro/project-board:w1:folder', 'proj-old')
  let renderPanel: (() => ReactNode) | undefined
  const slots: ClientSlotsService = {
    register(options, component) {
      if (options.name === 'main') renderPanel = () => component({} as never) as ReactNode
      return () => {}
    },
    inject(_name, install) {
      const dispose = install()
      return () => { if (typeof dispose === 'function') dispose() }
    },
  }
  const workspacesSnap = {
    items: [
      { workspaceId: 'w1', title: '工作区一', path: ROOT_A, sessionIds: ['s-a', 's-b'] },
      { workspaceId: 'w2', title: '工作区二', path: ROOT_B, sessionIds: ['s-w2'] },
    ],
  }
  let sessionSnap = {
    byId: {
      's-a': { displayTitle: '会话 A', retainedBy: { mainView: 0 } },
      's-b': { displayTitle: '会话 B', retainedBy: { mainView: 1 } },
      's-w2': { displayTitle: '会话 W2', retainedBy: { mainView: 0 } },
    },
  }
  const listeners = new Set<() => void>()
  const setActive = (id: 's-a' | 's-b' | 's-w2') => {
    sessionSnap = {
      byId: {
        's-a': { displayTitle: '会话 A', retainedBy: { mainView: id === 's-a' ? 1 : 0 } },
        's-b': { displayTitle: '会话 B', retainedBy: { mainView: id === 's-b' ? 1 : 0 } },
        's-w2': { displayTitle: '会话 W2', retainedBy: { mainView: id === 's-w2' ? 1 : 0 } },
      },
    }
    for (const listener of listeners) listener()
  }
  const overview = mountProjectBoard(slots, { selectPanel() {}, panelInfo: { getSnapshot: () => ({ activePanelId: null }) } }, {
    workspaces: { getSnapshot: () => workspacesSnap, subscribe: () => () => {} },
    sessions: {
      getSnapshot: () => sessionSnap,
      subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    },
    api: {
      async read(workspaceId) {
        if (workspaceId === 'w2') {
          return {
            folders: [
              { folder: 'proj-w2', path: `${ROOT_B}\\proj-w2`, projectId: 'p-w2', members: ['s-w2'], strictRoles: false, teamEnabled: false, tasks: [] },
            ],
            settings: { mode: 'multiple', candidates: [], archived: [] },
            models: [], roles: [], canCreate: false, canRestrict: false,
          }
        }
        return {
          folders: [
            { folder: 'proj-old', path: `${ROOT_A}\\proj-old`, projectId: 'p-old', members: [], strictRoles: false, teamEnabled: false, tasks: [] },
            { folder: 'proj-a', path: `${ROOT_A}\\proj-a`, projectId: 'p-a', members: ['s-a'], strictRoles: false, teamEnabled: false, tasks: [] },
            { folder: 'proj-b', path: `${ROOT_A}\\proj-b`, projectId: 'p-b', members: ['s-b'], strictRoles: false, teamEnabled: false, tasks: [] },
          ],
          settings: { mode: 'multiple', candidates: [], archived: [] },
          models: [], roles: [], canCreate: false, canRestrict: false,
        }
      },
      async change() { return {} },
      async detail() { return { files: [], events: [], activity: [], canSyncCalendar: false } },
      async calendarTargets() { return { targets: [] } },
      async preview(_scope, path) { return { path, members: [] } },
      async leads() { return {} },
    },
    openSession: vi.fn(),
  })
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  const selected = () => ({
    workspace: container.querySelector('[aria-label="切换工作区"]')?.getAttribute('title'),
    project: container.querySelector('[aria-label="切换项目"] .dsh-wp-board-project-name')?.textContent,
  })
  try {
    await act(async () => { root.render(renderPanel?.()) })
    expect(selected()).toEqual({ workspace: '工作区一', project: 'proj-b' })
    // 同一会话内手动切换到其他项目，不会被拉回 proj-b。
    await act(async () => { container.querySelector<HTMLButtonElement>('[aria-label="切换项目"]')?.click() })
    await act(async () => {
      const old = Array.from(container.querySelectorAll<HTMLButtonElement>('.dsh-wp-board-project-menu button'))
        .find(button => button.textContent?.includes('proj-old'))
      old?.click()
    })
    expect(selected()).toEqual({ workspace: '工作区一', project: 'proj-old' })
    // 切换到同工作区的另一个活跃会话，自动跳转到其绑定项目 proj-a。
    await act(async () => { setActive('s-a') })
    expect(selected()).toEqual({ workspace: '工作区一', project: 'proj-a' })
    // 切换到另一工作区的活跃会话，自动切换工作区并跳转到绑定项目 proj-w2。
    await act(async () => { setActive('s-w2') })
    expect(selected()).toEqual({ workspace: '工作区二', project: 'proj-w2' })
  } finally {
    await act(async () => { root.unmount(); overview.dispose() })
    container.remove()
    for (const key of ['dsh-workplace-pro/project-board', 'dsh-workplace-pro/project-board:w1:folder', 'dsh-workplace-pro/project-board:w2:folder']) {
      localStorage.removeItem(key)
    }
  }
})

describe('工作区面板变体与会话绑定', () => {
  const makeProject = (name: string, members: string[] = []) => ({
    folder: name, path: `${ROOT_A}\\${name}`, projectId: `p-${name}`,
    members, strictRoles: false, teamEnabled: false, tasks: [],
  })
  const settle = async () => {
    await act(async () => {})
    await act(async () => {})
  }

  async function renderBoard(initialProjects: ReturnType<typeof makeProject>[], options: { cwd?: string } = {}) {
    const sessionId = 's1'
    const projects = initialProjects
    const change = vi.fn(async (_workspaceId: string, path: string, action: ProjectBoardChange) => {
      if (action.action === 'bind') {
        const folder = path.slice(path.lastIndexOf('\\') + 1)
        for (const project of projects) {
          project.members = project.members.filter(id => id !== action.sessionId)
          if (project.folder === folder) project.members.push(action.sessionId)
        }
      }
      return {}
    })
    const api = {
      read: async () => ({
        folders: projects.map(project => ({ ...project, members: [...project.members] })),
        settings: { mode: 'multiple' as const, candidates: [], archived: [] },
        models: [], roles: [], canCreate: false, canRestrict: false,
      }),
      change,
      detail: async () => ({ files: [], events: [], activity: [], canSyncCalendar: false }),
      calendarTargets: async () => ({ targets: [] }),
      preview: async (_scope: unknown, path: string) => ({ path, members: [] }),
      leads: async () => ({}),
    } as unknown as ReturnType<typeof createProjectBoardApi>
    let renderPanel: (() => ReactNode) | undefined
    let renderEmbedded: ((props?: { sessionId?: string }) => ReactNode) | undefined
    const slots: ClientSlotsService = {
      register(registration, component) {
        if (registration.name === 'main') renderPanel = () => component({} as never) as ReactNode
        if (registration.name === 'conversation.view') renderEmbedded = props => component((props ?? {}) as never) as ReactNode
        return () => {}
      },
      inject(_name, install) {
        const dispose = install()
        return () => { if (typeof dispose === 'function') dispose() }
      },
    }
    const workspaceList = {
      items: [{ workspaceId: 'w1', title: '工作区一', path: ROOT_A, sessionIds: [sessionId] }],
      subscribe: () => () => {},
    }
    const observations = [{ ...(options.cwd ? { cwd: options.cwd } : {}), displayTitle: '会话一', retainedBy: { mainView: 1 } }]
    const sessionStore = { byId: { [sessionId]: observations[0] } }
    const workspaces = { getSnapshot: () => workspaceList, subscribe: () => () => {} }
    const overview = mountProjectBoard(slots, {
      selectPanel() {}, panelInfo: { getSnapshot: () => ({ activePanelId: null }) },
    } as never, {
      api, workspaces, openSession: vi.fn(),
      sessions: { getSnapshot: () => sessionStore, subscribe: () => () => {} },
    })
    const hosts: HTMLElement[] = []
    const roots: Array<ReturnType<typeof createRoot>> = []
    const render = async (variant: 'panel' | 'embedded') => {
      const host = document.body.appendChild(document.createElement('div'))
      const root = createRoot(host)
      hosts.push(host)
      roots.push(root)
      await act(async () => { root.render(variant === 'panel' ? renderPanel!() : renderEmbedded!({ sessionId })) })
      await settle()
      return host
    }
    const cleanup = async () => {
      for (const root of roots) await act(async () => { root.unmount() })
      for (const host of hosts) host.remove()
      overview.dispose()
      for (const key of ['dsh-workplace-pro/project-board', 'dsh-workplace-pro/project-board:w1:folder']) {
        localStorage.removeItem(key)
      }
    }
    return { render, change, cleanup, sessionId }
  }

  it('两种视图共享操作区和纯文字导航，仅左栏面板显示标题', async () => {
    const board = await renderBoard([makeProject('proj-a', ['s1']), makeProject('proj-b')])
    try {
      const panel = await board.render('panel')
      expect(panel.querySelector('[data-variant="panel"]')?.querySelector('.dsh-wp-board-titlebar h1')?.textContent).toBe('工作区总览')
      expect(panel.querySelector('.dsh-wp-board-titlebar')?.nextElementSibling?.classList.contains('dsh-wp-board-header')).toBe(true)

      expect(panel.querySelector('.dsh-wp-board-header-actions [aria-label="全部项目进度"]')).not.toBeNull()
      expect(panel.querySelector('.dsh-wp-board-tabs-meta')).toBeNull()
      expect(Array.from(panel.querySelectorAll('.dsh-wp-work-tabs button'), b => b.textContent))
        .toEqual(['指挥台', '会话', '文件', '日程与任务'])

      const embedded = await board.render('embedded')
      expect(embedded.querySelector('.dsh-wp-board-header-actions [aria-label="全部项目进度"]')).not.toBeNull()
      expect(embedded.querySelector('.dsh-wp-board-tabs-meta')).toBeNull()
      expect(Array.from(embedded.querySelectorAll('.dsh-wp-work-tabs button'), b => b.textContent))
        .toEqual(['指挥台', '会话', '文件', '日程与任务'])
      expect(embedded.querySelector('[data-variant="embedded"]')?.firstElementChild?.classList.contains('dsh-wp-board-header')).toBe(true)
      expect(embedded.querySelector('[data-variant="embedded"]')).not.toBeNull()
      expect(embedded.querySelector('.dsh-wp-board-titlebar')).toBeNull()
      expect(embedded.querySelector('.dsh-wp-board-header')).not.toBeNull()
      expect(embedded.querySelector('.dsh-wp-work-tabs')).not.toBeNull()
      expect(embedded.textContent).toContain('proj-a')
    } finally { await board.cleanup() }
  })

  it('会话未绑定且工作区有多个项目时提示绑定，会话目录接近某个项目也不算已绑定', async () => {
    const board = await renderBoard([makeProject('proj-a'), makeProject('proj-b')], { cwd: `${ROOT_A}\\proj-a` })
    try {
      const host = await board.render('embedded')
      expect(board.change).not.toHaveBeenCalled()
      expect(host.textContent).toContain('当前会话尚未绑定项目')
      expect(host.textContent).toContain('该工作区有多个项目，请选择一个项目，将当前会话绑定到该项目。')
      expect(host.querySelector('.dsh-wp-work-tabs')).toBeNull()
      const button = host.querySelector<HTMLButtonElement>('[aria-label="将当前会话绑定到 proj-b"]')!
      await act(async () => { button.click() })
      await settle()
      expect(board.change).toHaveBeenCalledWith('w1', `${ROOT_A}\\proj-b`, { action: 'bind', sessionId: 's1' })
      expect(host.querySelector('.dsh-wp-board-crumb-project .dsh-wp-board-project-name')?.textContent).toBe('proj-b')
      expect(host.querySelector('.dsh-wp-work-tabs')).not.toBeNull()
      expect(host.textContent).not.toContain('当前会话尚未绑定项目')
    } finally { await board.cleanup() }
  })

  it('会话目录位于工作区唯一项目内时，点击「工作区」自动绑定并直接进入该项目', async () => {
    const board = await renderBoard([makeProject('proj-only')], { cwd: `${ROOT_A}\\proj-only` })
    try {
      const host = await board.render('embedded')
      expect(board.change).toHaveBeenCalledTimes(1)
      expect(board.change).toHaveBeenCalledWith('w1', `${ROOT_A}\\proj-only`, { action: 'bind', sessionId: 's1' })
      expect(host.querySelector('.dsh-wp-board-crumb-project .dsh-wp-board-project-name')?.textContent).toBe('proj-only')
      expect(host.querySelector('.dsh-wp-work-tabs')).not.toBeNull()
      expect(host.textContent).not.toContain('当前会话尚未绑定项目')
      await settle()
      expect(board.change).toHaveBeenCalledTimes(1)
    } finally { await board.cleanup() }
  })

  it('工作区只有一个项目但会话位于工作区根目录时，不自动绑定，提示由用户选择', async () => {
    const board = await renderBoard([makeProject('proj-only')], { cwd: ROOT_A })
    try {
      const host = await board.render('embedded')
      expect(board.change).not.toHaveBeenCalled()
      expect(host.textContent).toContain('当前会话尚未绑定项目')
      expect(host.textContent).toContain('请选择要绑定的项目')
      expect(host.querySelector<HTMLButtonElement>('[aria-label="将当前会话绑定到 proj-only"]')).not.toBeNull()
      expect(host.querySelector('.dsh-wp-work-tabs')).toBeNull()
    } finally { await board.cleanup() }
  })
})

describe('项目工作台', () => {
  const folder = '2099-沪0000-破001-示例制造'
  const path = ROOT_A + String.fromCharCode(92) + folder
  const deadline = today()
  const tasks: ProjectTask[] = [
    { id: 'active-task', title: '核对租金', state: 'active', source: 'manual', dueDate: deadline, model: 'DeepSeek' },
    { id: 'legacy-task', title: '  ', state: 'active', source: 'delegated', sessionId: 'lead', runtimeProvider: 'agy-runtime' },
    { id: 'review-task', title: '文书起草', state: 'review', source: 'delegated', sessionId: 'second',
      runtimeProvider: 'codex-runtime', dispatchKind: 'session', artifactsJson: ['Agents/过程稿/初稿.docx'],
      callbackSummary: '已起草文书。', callbackFullPath: 'Agents/过程稿/callbacks/cb-test.md' },
    { id: 'done-task', title: '完成对账', state: 'done', source: 'delegated', runtimeProvider: 'workbuddy-runtime' },
  ]
  const events: ProjectCalendarEvent[] = [
    { id: 'event-two', title: '债权人会议', date: deadline, time: '14:00', kind: 'event' },
    { id: 'event-one', title: '听证', date: deadline, time: '09:00', kind: 'deadline' },
  ]

  async function withBoard(run: (view: {
    container: HTMLElement; change: ReturnType<typeof vi.fn>; unlinkSession: ReturnType<typeof vi.fn>
    openFile: ReturnType<typeof vi.fn>; openSession: ReturnType<typeof vi.fn>; openSplit?: ReturnType<typeof vi.fn>
    click(label: string, area?: ParentNode): Promise<void>
  }) => Promise<void>, extra: { openSplit?: ReturnType<typeof vi.fn> } = {}) {
    const { service } = fakeWorkspaces()
    let renderPanel: (() => ReactNode) | undefined
    const slots: ClientSlotsService = {
      register(options, component) {
        if (options.name === 'main') renderPanel = () => component({} as never) as ReactNode
        return () => {}
      },
      inject(_name, install) {
        const dispose = install()
        return () => { if (typeof dispose === 'function') dispose() }
      },
    }
    let policy: ProjectOrchestration = { leadMode: 'work', confirmBeforeDispatch: true, autoCallback: true }
    const change = vi.fn(async (_workspaceId: string, _path: string, action: ProjectBoardChange) => {
      if (action.action !== 'configure-orchestration' || !action.leadMode) return {}
      policy = { ...policy, leadMode: action.leadMode }
      return { orchestration: policy }
    })
    const openFile = vi.fn(async () => {})
    const openSession = vi.fn()
    const unlinkSession = vi.fn(async () => {})
    const openSplit = extra.openSplit ?? undefined
    const sessions = { byId: {
      lead: { displayTitle: '主办会话', updatedAt: Date.UTC(2026, 11, 3), running: true },
      second: { displayTitle: '流水核验', updatedAt: Date.UTC(2026, 11, 4) },
    } }
    const overview = mountProjectBoard(slots, { selectPanel() {}, panelInfo: { getSnapshot: () => ({ activePanelId: null }) } }, {
      workspaces: service.list,
      api: {
        read: async () => ({
          folders: [{ folder, path, projectId: 'project-test', members: ['lead', 'second'], lead: 'lead', strictRoles: false, teamEnabled: false, tasks, ...policy }],
          settings: { mode: 'multiple', candidates: [{ folder: '候选目录', path: ROOT_A + String.fromCharCode(92) + '候选目录' }], archived: [] },
          models: [], roles: [], canCreate: true, canRestrict: false,
        }),
        detail: async () => ({
          files: [], events, activity: [], canSyncCalendar: true,
          syncResults: [{ item: projectTaskSyncKey(tasks[0]!), method: 'dida', target: 'primary', ok: true, message: '已同步', at: '2026-12-04T02:00:00Z' }],
        }),
        change, calendarTargets: async () => ({ targets: [] }),
        preview: async (_scope, path) => ({ path, members: [] }),
        leads: async () => ({}),
      },
      sessions: { getSnapshot: () => sessions, subscribe: () => () => {} },
      openSession, unlinkSession, openFile,
      openSplit: openSplit as Parameters<typeof mountProjectBoard>[2]['openSplit'],
      renderFiles: () => createElement('div', null, '项目文件树'),
    })
    const container = document.body.appendChild(document.createElement('div'))
    const root = createRoot(container)
    const click = async (label: string, area: ParentNode = container) => {
      const button = Array.from(area.querySelectorAll('button')).find(node =>
        node.textContent?.trim() === label || node.getAttribute('aria-label') === label)
      expect(button, label).toBeDefined()
      await act(async () => button!.click())
    }
    try {
      overview.show('w1', path)
      await act(async () => root.render(renderPanel?.()))
      await run({ container, change, unlinkSession, click, openFile, openSession, openSplit })
    } finally {
      await act(async () => { root.unmount(); overview.dispose() })
      container.remove()
      for (const key of ['dsh-workplace-pro/project-board', 'dsh-workplace-pro/project-board:w1:folder', 'dsh-workplace-pro/project-board:project-test:page']) {
        localStorage.removeItem(key)
      }
    }
  }

  it('指挥台显示四页入口、主会话和活跃任务，并保留项目登记及新建会话', async () => {
    await withBoard(async ({ container, change, click }) => {
      const nav = container.querySelector('[aria-label="项目页面"]')!
      expect([...nav.querySelectorAll('button')].map(node => node.textContent)).toEqual(['指挥台', '会话', '文件', '日程与任务'])
      expect(nav.querySelector('[aria-current]')?.textContent).toBe('指挥台')
      const rows = [...container.querySelectorAll('.dsh-wp-work-dispatch')]
      expect(rows.map(row => row.querySelector('.dsh-wp-board-task')?.textContent)).toEqual(['文书起草', '核对租金', '主办会话', '完成对账'])
      expect(rows.map(row => row.querySelector('[data-runtime-provider]')?.getAttribute('data-runtime-provider')))
        .toEqual(['codex-runtime', undefined, 'agy-runtime', 'workbuddy-runtime'])
      expect(rows[1]?.textContent).toContain('进行中')
      expect(rows[1]?.textContent).toContain('今天到期')
      expect(container.querySelector('.dsh-wp-work-lead')?.textContent).toContain('运行中')
      const title = container.querySelector('.dsh-wp-board-project-name')
      expect(title?.getAttribute('title')).toBe(folder)
      expect(container.querySelector('form[aria-label="登记项目"]')).toBeNull()
      await click('登记项目')
      expect(container.querySelector('form[aria-label="登记项目"] [aria-label="选择项目文件夹"]')).not.toBeNull()
      await click('登记项目')
      expect(container.querySelector('form[aria-label="登记项目"]')).toBeNull()
      await click('登记项目')
      await click('取消', container.querySelector('form[aria-label="登记项目"]')!)
      expect(container.querySelector('form[aria-label="登记项目"]')).toBeNull()
      await click('登记项目')
      await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
      expect(container.querySelector('form[aria-label="登记项目"]')).toBeNull()
      await click('新建会话')
      expect(change).toHaveBeenCalledWith('w1', path, { action: 'new-session' })
    })
  })

  it('切换主会话模式、进入分派会话、原生打开产出文件并快捷验收', async () => {
    await withBoard(async ({ container, change, click, openFile, openSession }) => {
      const lead = container.querySelector('[aria-label="主会话编排"]')!
      expect(lead.textContent).toContain('一般工作模式 · /work')
      await click('一般工作模式 · /work', lead)
      expect(change).toHaveBeenLastCalledWith('w1', path, { action: 'configure-orchestration', leadMode: 'lead' })
      expect(lead.textContent).toContain('任务拆解模式 · /lead')
      await click('任务拆解模式 · /lead', lead)
      expect(change).toHaveBeenLastCalledWith('w1', path, { action: 'configure-orchestration', leadMode: 'work' })
      expect(lead.textContent).toContain('一般工作模式 · /work')
      await click('进入主会话 ↗', lead)
      expect(openSession).toHaveBeenLastCalledWith('lead')
      const row = container.querySelector('.dsh-wp-work-dispatch')!
      expect(row.querySelector('svg[data-runtime-provider="codex-runtime"]')?.getAttribute('width')).toBe('14')
      expect(row.textContent).toContain('独立会话')
      expect(row.textContent).toContain('已起草文书。')
      await click('进入会话', row)
      expect(openSession).toHaveBeenLastCalledWith('second')
      await click('初稿.docx', row)
      expect(openFile).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: 'w1' }),
        expect.objectContaining({ path }), `E:/proj-a/${folder}/Agents/过程稿/初稿.docx`, expect.any(AbortSignal))
      await click('完整回报 .md', row)
      expect(openFile).toHaveBeenLastCalledWith(expect.objectContaining({ workspaceId: 'w1' }),
        expect.objectContaining({ path }), `E:/proj-a/${folder}/Agents/过程稿/callbacks/cb-test.md`, expect.any(AbortSignal))
      await click('通过', row)
      expect(change).toHaveBeenLastCalledWith('w1', path, { action: 'state', id: 'review-task', state: 'done' })
    })
  })

  it('日程保留唯一新建按钮，不渲染额外横向切换，月历显示超出数量', async () => {
    await withBoard(async ({ container, click }) => {
      await click('日程与任务', container.querySelector('[aria-label="项目页面"]')!)
      const buttons = Array.from(container.querySelectorAll('button'))
      expect(buttons.filter(button => button.textContent?.trim().startsWith('新建')).map(button => button.textContent?.trim())).toEqual(['新建日程', '新建任务'])
      expect(container.querySelector('[aria-label="日程视图"]')).toBeNull()
      expect(container.querySelector('[aria-label="日程来源"]')).toBeNull()
      expect(container.querySelector('.dsh-wp-work-calendar button[aria-current="date"]')?.textContent).toContain('+1')
      const monthHeading = container.querySelector('.dsh-wp-work-calendar-nav h4')?.textContent
      if (monthHeading === '2026年12月') {
        expect(container.querySelectorAll('.dsh-wp-work-calendar > button').length).toBe(35)
      }
      await click('新建日程')
      expect(container.querySelector('form[aria-label="新建日程"] [aria-haspopup="dialog"]')?.textContent).toBe(deadline.replaceAll('-', '/'))
    })
  })

  it('任务保留五种筛选和同步入口，记录审阅归入指挥台', async () => {
    await withBoard(async ({ container, click }) => {
      await click('日程与任务')
      const table = container.querySelector('table')!
      const filters = container.querySelector('[aria-label="任务状态筛选"]')!
      expect([...filters.querySelectorAll('button')].map(button => button.textContent)).toEqual(['全部', '待开始', '进行中', '待验收', '已完成'])
      await click('进行中', container.querySelector('[aria-label="任务状态筛选"]')!)
      expect(table.textContent).not.toContain('完成对账')
      expect(table.textContent).toContain(deadline)
      expect(table.querySelector('.dsh-wp-board-sync-column button[aria-label="同步任务 核对租金"]')).not.toBeNull()
      expect(table.textContent).toContain('滴答清单')
      await click('同步任务 核对租金')
      expect(container.querySelector('form[aria-label="同步项目事项"]')?.textContent).toContain('同步 核对租金')
      await click('已完成', container.querySelector('[aria-label="任务状态筛选"]')!)
      expect(table.textContent).toContain('完成对账')
      expect(table.textContent).not.toContain('核对租金')
      await click('指挥台')
      expect(container.textContent).toContain('项目动态与回顾')
      await click('记录审阅')
      expect(container.querySelector('form[aria-label="记录审阅"]')).not.toBeNull()
    })
  })

  it('会话行没有任务标题时按会话名称同步', async () => {
    await withBoard(async ({ container, click }) => {
      await click('日程与任务')
      const button = container.querySelector<HTMLButtonElement>('[aria-label="同步任务 主办会话"]')
      expect(button?.disabled).toBe(false)
      await click('同步任务 主办会话')
      expect(container.querySelector('form[aria-label="同步项目事项"]')?.textContent).toContain('同步 主办会话')
    })
  })

  it('任务行直接设置到期日，只提交到期日一个字段', async () => {
    await withBoard(async ({ container, click, change }) => {
      await click('日程与任务')
      const table = container.querySelector('table')!
      expect(table.querySelector('[aria-label^="到期日 文书起草"]')?.textContent).toBe('设到期日')
      await click('到期日 文书起草：请选择日期')
      const dialog = document.querySelector('[role="dialog"][aria-label="到期日 文书起草"]')!
      const day = [...dialog.querySelectorAll<HTMLButtonElement>('.dsh-wp-work-date-grid button')]
        .find(button => button.getAttribute('data-outside') === null)!
      const date = day.getAttribute('aria-label')!
      await act(async () => day.click())
      expect(change).toHaveBeenLastCalledWith('w1', path, { action: 'set-task-due', id: 'review-task', dueDate: date })
    })
  })

  it('会话按标题搜索，支持主会话筛选和行菜单操作，文件页独立渲染', async () => {
    await withBoard(async ({ container, click, unlinkSession }) => {
      await click('文件', container.querySelector('[aria-label="项目页面"]')!)
      expect(container.textContent).toContain('项目文件树')
      await click('会话', container.querySelector('[aria-label="项目页面"]')!)
      expect(container.querySelector('svg[data-runtime-provider="codex-runtime"]')).not.toBeNull()
      const search = container.querySelector<HTMLInputElement>('[aria-label="搜索会话标题"]')!
      const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
      const type = async (value: string) => act(async () => {
        setValue.call(search, value)
        search.dispatchEvent(new Event('input', { bubbles: true }))
      })
      expect(container.textContent).toContain('更新于')
      expect(container.querySelector('[aria-label="流水核验的会话操作"]')).not.toBeNull()
      await type('流水')
      expect(container.textContent).toContain('流水核验')
      expect(container.textContent).not.toContain('主办会话')
      await type('')
      await click('主会话', container.querySelector('[aria-label="会话筛选"]')!)
      expect(container.textContent).toContain('主办会话')
      expect(container.textContent).not.toContain('流水核验')
      await click('全部', container.querySelector('[aria-label="会话筛选"]')!)
      await click('流水核验的会话操作')
      await click('设为主会话', document.body)
      expect(container.querySelector('form[aria-label="配置主会话"] [aria-label="选择会话"]')?.textContent).toContain('流水核验')
      await click('取消')
      await click('流水核验的会话操作')
      await click('解除关联', document.body)
      expect(unlinkSession).toHaveBeenCalledWith('w1', path, 'second')
    })
  })

  it('指挥台「双列对话」以主会话为左栏、右栏沿用记忆开双列', async () => {
    const openSplit = vi.fn()
    await withBoard(async ({ container, click }) => {
      // 一级入口与「新建会话」并排出现在指挥台动作区。
      expect(container.querySelector('.dsh-wp-board-split')?.textContent).toBe('双列对话')
      await click('双列对话')
      expect(openSplit).toHaveBeenCalledWith('w1', path,
        [{ id: 'lead', title: '主办会话' }, { id: 'second', title: '流水核验' }],
        'lead', undefined)
    }, { openSplit })
  })

  it('会话页「右栏对照」把该行会话强制作右栏，主会话作左栏', async () => {
    const openSplit = vi.fn()
    await withBoard(async ({ container, click }) => {
      await click('会话', container.querySelector('[aria-label="项目页面"]')!)
      const rows = [...container.querySelectorAll('.dsh-wp-work-action-row')]
      expect(rows.length).toBe(2)
      // 主会话那一行同样有入口：此时左栏退化为「另一条会话」。
      const secondary = rows.find(row => row.textContent?.includes('流水核验'))!
      await click('右栏对照', secondary)
      expect(openSplit).toHaveBeenLastCalledWith('w1', path,
        [{ id: 'lead', title: '主办会话' }, { id: 'second', title: '流水核验' }],
        'lead', { secondaryId: 'second' })
      const primary = rows.find(row => row.textContent?.includes('主办会话'))!
      await click('右栏对照', primary)
      expect(openSplit).toHaveBeenLastCalledWith('w1', path,
        [{ id: 'lead', title: '主办会话' }, { id: 'second', title: '流水核验' }],
        'second', { secondaryId: 'lead' })
    }, { openSplit })
  })

  it('宿主没接双列时不渲染双列入口', async () => {
    await withBoard(async ({ container, click }) => {
      expect(container.querySelector('.dsh-wp-board-split')).toBeNull()
      await click('会话', container.querySelector('[aria-label="项目页面"]')!)
      expect(container.querySelector('.dsh-wp-work-compare')).toBeNull()
    })
  })
})

it('waits for the mounted native project Session and cancels previews that have been superseded', async () => {
  let mounted: string | undefined
  const callbacks = new Set<() => void>()
  const store = {
    getSnapshot: () => mounted,
    subscribe(callback: () => void) {
      callbacks.add(callback)
      return () => { callbacks.delete(callback) }
    },
  }
  const publish = (id: string) => {
    mounted = id
    for (const callback of callbacks) callback()
  }
  const controller = new AbortController()
  const canceled = waitForProjectSidebar(store, 'original', controller.signal)
  publish('original')
  controller.abort()
  await expect(canceled).resolves.toBe(false)
  expect(callbacks.size).toBe(0)
  mounted = undefined
  const mismatch = waitForProjectSidebar(store, 'original', new AbortController().signal)
  publish('another')
  await expect(mismatch).resolves.toBe(false)
  mounted = undefined
  const ready = waitForProjectSidebar(store, 'original', new AbortController().signal)
  publish('original')
  await expect(ready).resolves.toBe(true)
  expect(callbacks.size).toBe(0)
})

describe('workspace … menu injection', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  /** A fake open workspace row + its portalled menu popup (rects: popup just
   *  below the row, so the nearest-popup matcher finds it). The row carries
   *  its menu trigger as the first button, like the native row. */
  function fakeOpenMenu(): { row: HTMLElement; menu: HTMLElement; trigger: HTMLButtonElement } {
    const row = document.createElement('div')
    row.className = '_projectRow_hash _menuOpen_hash'
    const title = document.createElement('span')
    title.className = '_title_hash'
    title.textContent = 'proj-a'
    row.appendChild(title)
    const trigger = document.createElement('button')
    row.appendChild(trigger)
    document.body.appendChild(row)
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    const viewport = document.createElement('div')
    viewport.setAttribute('role', 'presentation')
    menu.appendChild(viewport)
    document.body.appendChild(menu)
    const rowRect = { top: 100, bottom: 130, left: 50, right: 250, width: 200, height: 30, x: 50, y: 100 }
    const menuRect = { top: 134, bottom: 200, left: 50, right: 250, width: 200, height: 66, x: 50, y: 134 }
    row.getBoundingClientRect = () => rowRect as DOMRect
    menu.getBoundingClientRect = () => menuRect as DOMRect
    return { row, menu, trigger }
  }

  it('injects 打开本地目录 and 管理工作区 into the open workspace menu', async () => {
    const { menu } = fakeOpenMenu()
    const { dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fakeApi().api, profile: fakeProfile() })
    await new Promise(resolve => setTimeout(resolve, 0))
    const openRow = menu.querySelector<HTMLElement>(MENU_OPEN_DIRECTORY_SELECTOR)
    const manageRow = menu.querySelector<HTMLElement>(MENU_MANAGE_SELECTOR)
    // Native-cell structure: menuitem buttons with a leading 16px icon + label.
    expect(openRow?.getAttribute('role')).toBe('menuitem')
    expect(openRow?.querySelector('svg')).not.toBeNull()
    expect(openRow?.textContent).toBe('打开本地目录')
    expect(manageRow?.getAttribute('role')).toBe('menuitem')
    expect(manageRow?.querySelector('svg')).not.toBeNull()
    expect(manageRow?.textContent).toBe('管理工作区')
    dispose()
  })

  it('opens the workspace folder on 打开本地目录 click', async () => {
    fakeOpenMenu()
    const escapeEvents: string[] = []
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') escapeEvents.push('escape') })
    const fake = fakeApi()
    const { dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fake.api, profile: fakeProfile() })
    await new Promise(resolve => setTimeout(resolve, 0))
    const row = document.querySelector<HTMLElement>(MENU_OPEN_DIRECTORY_SELECTOR)!
    await act(async () => {
      row.click()
    })
    await act(async () => {})
    expect(escapeEvents).toEqual(['escape'])
    // The plugin-owned route receives the workspace's canonical path.
    expect(fake.openedDirs).toEqual([ROOT_A])
    dispose()
  })

  it('closes the native menu and opens the dialog on click', async () => {
    fakeOpenMenu()
    const escapeEvents: string[] = []
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') escapeEvents.push('escape') })
    const { dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fakeApi().api, profile: fakeProfile() })
    await new Promise(resolve => setTimeout(resolve, 0))
    const item = document.querySelector<HTMLElement>(MENU_MANAGE_SELECTOR)!
    await act(async () => {
      item.click()
    })
    await act(async () => {})
    expect(escapeEvents).toEqual(['escape'])
    const dialog = document.querySelector<HTMLElement>(DIALOG_SELECTOR)
    expect(dialog).not.toBeNull()
    // The unified chrome: page title 管理工作区, the workspace as context, and
    // 三个横向页签统一承载项目、工作区规则及编排。
    expect(dialog!.textContent).toContain('管理工作区')
    expect(dialog!.textContent).toContain('proj-a')
    const tabLabels = [...dialog!.querySelectorAll('[role="tab"]')].map(el => el.textContent)
    expect(tabLabels).toEqual(['项目与目录', '规则与技能', '编排与多智能体'])
    dispose()
  })

  it('reuses one manage dialog for a direct workspace selection and restores the opener focus', async () => {
    fakeOpenMenu()
    const { openDialog, dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fakeApi().api, profile: fakeProfile() })
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    await act(async () => { document.querySelector<HTMLElement>(MENU_MANAGE_SELECTOR)!.click() })
    await act(async () => { openDialog(WORKSPACES[1]!, trigger) })
    const dialogs = document.querySelectorAll(`${DIALOG_SELECTOR} [role="dialog"]`)
    expect(dialogs).toHaveLength(1)
    expect(dialogs[0]?.getAttribute('aria-label')).toBe('管理工作区：proj-b')
    const close = dialogs[0]?.querySelector<HTMLElement>('button[aria-label="关闭"]')
    expect(document.activeElement).toBe(close)
    await act(async () => { close?.click() })
    expect(document.querySelector(DIALOG_SELECTOR)).toBeNull()
    expect(document.activeElement).toBe(trigger)
    dispose()
  })

  it('does not inject while no workspace menu is open', async () => {
    const menu = document.createElement('div')
    menu.setAttribute('role', 'menu')
    document.body.appendChild(menu)
    const { dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fakeApi().api, profile: fakeProfile() })
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(menu.querySelector(MENU_MANAGE_SELECTOR)).toBeNull()
    dispose()
  })

  it('intercepts the pointer-leave arm when the pointer moves onto the injected item', async () => {
    // The native closeOnPointerLeave grace arms on the pointerout that leaves
    // the trigger toward the item; the plugin intercepts it (the item lives
    // in a separate React root the native region cannot see). A document
    // bubble listener must therefore never observe that pointerout.
    const { row } = fakeOpenMenu()
    const { dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fakeApi().api, profile: fakeProfile() })
    await new Promise(resolve => setTimeout(resolve, 0))
    const host = document.querySelector<HTMLElement>(MENU_MANAGE_SELECTOR)!.parentElement!
    let reachedDocument = false
    document.addEventListener('pointerout', () => { reachedDocument = true })
    row.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: host }))
    expect(reachedDocument).toBe(false)
    dispose()
  })

  it('mirrors the native grace close when the pointer leaves the item to the outside', async () => {
    vi.useFakeTimers()
    try {
      fakeOpenMenu()
      const escapeEvents: string[] = []
      document.addEventListener('keydown', (event) => { if (event.key === 'Escape') escapeEvents.push('escape') })
      const { dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fakeApi().api, profile: fakeProfile() })
      await vi.advanceTimersByTimeAsync(0)
      const host = document.querySelector<HTMLElement>(MENU_MANAGE_SELECTOR)!.parentElement!
      // Leaving the menu region (relatedTarget = the page, not the popup or trigger).
      host.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }))
      await vi.advanceTimersByTimeAsync(210)
      expect(escapeEvents).toEqual(['escape'])
      dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the menu open when the pointer moves from the item back to the trigger', async () => {
    vi.useFakeTimers()
    try {
      const { trigger } = fakeOpenMenu()
      const escapeEvents: string[] = []
      document.addEventListener('keydown', (event) => { if (event.key === 'Escape') escapeEvents.push('escape') })
      const { dispose } = mountWorkspaceMenuManageEntry({ workspaces: fakeWorkspaces().service, api: fakeApi().api, profile: fakeProfile() })
      await vi.advanceTimersByTimeAsync(0)
      const host = document.querySelector<HTMLElement>(MENU_MANAGE_SELECTOR)!.parentElement!
      host.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: trigger }))
      await vi.advanceTimersByTimeAsync(210)
      expect(escapeEvents).toEqual([])
      dispose()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('WorkspaceDialog', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  const workspace = (): ClientWorkspaceView => WORKSPACES[0]!

  it('shows the workspace path and every additional dir, and removes one', async () => {
    const fake = fakeApi({ w1: [ROOT_B, ROOT_C] })
    const html = await renderWithEffects(createElement(WorkspaceDialog, {
      workspace: workspace(),
      api: fake.api,
      workspaces: fakeWorkspaces().service,
      profile: fakeProfile(),
      onClose: () => {},
    }))
    expect(html).toContain('管理工作区')
    expect(html).toContain('主目录')
    expect(html).toContain(ROOT_A)
    expect(html).toContain('附加可写目录')
    expect(html).toContain('proj-b')
    expect(html).toContain(ROOT_B)

    // Remove one additional dir via its row's 移除 button.
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fake.api,
        workspaces: fakeWorkspaces().service,
        profile: fakeProfile(),
        onClose: () => {},
      }))
    })
    await act(async () => {})
    const removeButtons = Array.from(container.querySelectorAll<HTMLButtonElement>('button[title="移除附加目录"]'))
    expect(removeButtons).toHaveLength(2)
    await act(async () => {
      removeButtons[0]!.click()
    })
    await act(async () => {})
    expect(fake.dirsByWorkspace.w1).toEqual([ROOT_C])
    expect(fake.calls).toEqual([{ op: 'setDirs', workspaceId: 'w1', dirs: [ROOT_C] }])
    root.unmount()
    container.remove()
  })

  it('adds the current (workspace) dir through the in-page picker', async () => {
    const fake = fakeApi({ w1: [] }, { [ROOT_A]: ['shared'] })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fake.api,
        workspaces: fakeWorkspaces().service,
        profile: fakeProfile(),
        onClose: () => {},
      }))
    })
    await act(async () => {})
    expect(container.querySelectorAll('.dsh-wp-dialog-row').length).toBe(0)
    clickButton(container, '添加附加目录')
    await act(async () => {})
    // The in-page picker opened (no OS dialog), listing ROOT_A's subdirs.
    expect(container.textContent).toContain('选择当前目录')
    expect(container.textContent).toContain('shared')
    expect(fake.listed).toContain(ROOT_A)
    clickButton(container, '选择当前目录')
    await act(async () => {})
    expect(fake.dirsByWorkspace.w1).toEqual([ROOT_A])
    expect(fake.calls).toEqual([{ op: 'setDirs', workspaceId: 'w1', dirs: [ROOT_A] }])
    root.unmount()
    container.remove()
  })

  it('descends into a subdirectory and adds that folder', async () => {
    const fake = fakeApi({ w1: [] }, { [ROOT_A]: ['shared'], [`${ROOT_A}\\shared`]: [] })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fake.api,
        workspaces: fakeWorkspaces().service,
        profile: fakeProfile(),
        onClose: () => {},
      }))
    })
    await act(async () => {})
    clickButton(container, '添加附加目录')
    await act(async () => {})
    const target = `${ROOT_A}\\shared`
    clickButton(container, 'shared')
    await act(async () => {})
    expect(container.textContent).toContain(target)
    clickButton(container, '选择当前目录')
    await act(async () => {})
    expect(fake.dirsByWorkspace.w1).toEqual([target])
    expect(fake.calls).toEqual([{ op: 'setDirs', workspaceId: 'w1', dirs: [target] }])
    root.unmount()
    container.remove()
  })

  it('jumps to a Git-Bash style drive root typed in the path input', async () => {
    const fake = fakeApi({ w1: [] }, { 'D:\\': ['data'] })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fake.api,
        workspaces: fakeWorkspaces().service,
        profile: fakeProfile(),
        onClose: () => {},
      }))
    })
    await act(async () => {})
    clickButton(container, '添加附加目录')
    await act(async () => {})
    // Type a Git-Bash root and press Enter → the picker asks pickList('/d').
    const input = container.querySelector<HTMLInputElement>('.dsh-wp-folder-picker-input')!
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      setValue.call(input, '/d')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    await act(async () => {})
    expect(fake.listed).toContain('/d')
    // The host-normalized drive root (D:\) is now displayed and browsable.
    expect(container.textContent).toContain('D:\\')
    clickButton(container, 'data')
    await act(async () => {})
    expect(container.textContent).toContain('D:\\data')
    clickButton(container, '选择当前目录')
    await act(async () => {})
    expect(fake.dirsByWorkspace.w1).toEqual(['D:\\data'])
    expect(fake.calls).toEqual([{ op: 'setDirs', workspaceId: 'w1', dirs: ['D:\\data'] }])
    root.unmount()
    container.remove()
  })

  it('does not add when the picker is cancelled', async () => {
    const fake = fakeApi({ w1: [] }, { [ROOT_A]: ['shared'] })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fake.api,
        workspaces: fakeWorkspaces().service,
        profile: fakeProfile(),
        onClose: () => {},
      }))
    })
    await act(async () => {})
    clickButton(container, '添加附加目录')
    await act(async () => {})
    clickButton(container, '取消')
    await act(async () => {})
    expect(fake.calls).toHaveLength(0)
    expect(fake.dirsByWorkspace.w1).toEqual([])
    root.unmount()
    container.remove()
  })

  it('ignores adding a directory already in the list', async () => {
    const fake = fakeApi({ w1: [ROOT_A] }, { [ROOT_A]: [] })
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fake.api,
        workspaces: fakeWorkspaces().service,
        profile: fakeProfile(),
        onClose: () => {},
      }))
    })
    await act(async () => {})
    clickButton(container, '添加附加目录')
    await act(async () => {})
    clickButton(container, '选择当前目录')
    await act(async () => {})
    expect(fake.calls).toHaveLength(0)
    expect(fake.dirsByWorkspace.w1).toEqual([ROOT_A])
    root.unmount()
    container.remove()
  })

  it('closes on Escape', async () => {
    const closed: string[] = []
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fakeApi({}).api,
        workspaces: fakeWorkspaces().service,
        profile: fakeProfile(),
        onClose: () => { closed.push('closed') },
      }))
    })
    await act(async () => {})
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(closed).toEqual(['closed'])
    root.unmount()
    container.remove()
  })
})

describe('WorkspaceDialog module switches', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  const workspace = (): ClientWorkspaceView => WORKSPACES[0]!

  /** A profile bridge whose feature flags live in a mutable box the test drives. */
  function fakeSwitchableProfile(initial: { profile: boolean; multiProject: boolean }, outcome?: { saved: false; message: string }) {
    const state = { ...initial, revision: 0 }
    const writes: Array<{ feature: string; enabled: boolean; expectedRevision: number }> = []
    const bridge: ProfileBridge = {
      getRemote: () => ({
        features: async () => ({ profile: state.profile, multiProject: state.multiProject, revision: state.revision, available: true }),
        setFeature: async (args: { feature: 'profile' | 'multiProject'; enabled: boolean; expectedRevision: number }) => {
          writes.push(args)
          if (outcome !== undefined) return outcome
          state[args.feature] = args.enabled
          state.revision += 1
          return { saved: true, revision: state.revision, features: { profile: state.profile, multiProject: state.multiProject, revision: state.revision } }
        },
        validateRoute: async () => ({ ok: true }),
      }),
      locale: { bind: () => (key: string) => key, subscribe: () => () => {} },
    }
    return { bridge, writes, state }
  }

  async function renderDialog(bridge: ProfileBridge) {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => {
      root.render(createElement(WorkspaceDialog, {
        workspace: workspace(),
        api: fakeApi({}).api,
        workspaces: fakeWorkspaces().service,
        profile: bridge,
        onClose: () => {},
      }))
    })
    await act(async () => {})
    return { container, root }
  }

  it('模块开关移到插件设置页，工作区对话框不再提供开关写入口', async () => {
    const { bridge, writes } = fakeSwitchableProfile({ profile: true, multiProject: true })
    const { container, root } = await renderDialog(bridge)
    expect(container.querySelector('[data-dsh-workplace-module-menu]')).toBeNull()
    expect(writes).toHaveLength(0)
    root.unmount()
    container.remove()
  })

  it('停用的目录模块提示去插件设置页恢复，不发起开关写入', async () => {
    const { bridge, writes } = fakeSwitchableProfile({ profile: true, multiProject: false })
    const { container, root } = await renderDialog(bridge)
    expect(container.querySelector('[data-dsh-workplace-feature-off="multiProject"]')).not.toBeNull()
    expect(container.textContent).toContain('插件 → dsh-workplace-pro 的设置页面')
    expect(writes).toHaveLength(0)
    root.unmount()
    container.remove()
  })
})

it('saves and restores a shared preset, retaining the draft across a revision conflict', async () => {
  const workspace = WORKSPACES[0]!
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  let revision = 3
  let override: string | null = null
  const prompt = '自定义立场 {{example}}'
  const builtIn = '预设原告立场'
  const snapshot = () => ({
    revision,
    workspaces: [{ ...workspace, policy: { profile: 'litigation', defaultPerspective: 'plaintiff', subagents: [] } }],
    vocabulary: { profiles: [{ id: 'litigation', label: '诉讼', perspectives: [
      { id: 'none', label: '不设定' }, { id: 'plaintiff', label: '原告' },
    ] }], perspectives: [] },
    promptPresets: { ready: true, profiles: { litigation: { builtIn: '预设诉讼类型', override: null } },
      perspectives: { litigation: { plaintiff: { builtIn, override } } } },
  })
  const savePromptPreset = vi.fn(async (request: { expectedRevision: number; text: string | null }) => {
    if (request.expectedRevision !== revision) return { saved: false, code: 'revision-conflict' }
    override = request.text
    revision += 1
    return { saved: true, snapshot: snapshot() }
  })
  const remote = { snapshot: async () => snapshot(), models: async () => ({ providers: [] }), savePromptPreset }

  try {
    await act(async () => root.render(createElement(WorkspaceCompositionSection, {
      remote, locale: fakeProfile().locale, validateRoute: async () => ({}),
      fixedWorkspaceId: workspace.workspaceId, controlledTab: 'workspace',
    })))
    await act(async () => clickButton(container, 'editPromptPresets'))
    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-label="promptPresetPart"]')!.click())
    const options = document.querySelector<HTMLElement>('[role="listbox"][aria-label="promptPresetPart"]')!
    await act(async () => clickButton(options, '原告'))
    const field = () => container.querySelector<HTMLTextAreaElement>('textarea[aria-label="promptPresetBody"]')!
    expect(field().value).toBe(builtIn)
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field(), prompt)
      field().dispatchEvent(new Event('input', { bubbles: true }))
    })
    override = '其他窗口保存的正文'
    revision = 4
    await act(async () => clickButton(container, 'savePromptPreset'))
    expect(field().value).toBe(prompt)
    expect(container.textContent).toContain('promptPresetConflict')
    expect(override).toBe('其他窗口保存的正文')

    await act(async () => clickButton(container, 'reload'))
    expect(field().value).toBe(prompt)
    expect(container.textContent).toContain('其他窗口保存的正文')
    await act(async () => clickButton(container, 'savePromptPreset'))
    expect(savePromptPreset).toHaveBeenLastCalledWith({ profile: 'litigation', perspective: 'plaintiff', text: prompt, expectedRevision: 4 })
    expect(field().value).toBe(prompt)

    await act(async () => clickButton(container, 'promptPresetRestore'))
    expect(field().value).toBe(builtIn)
    expect(override).toBe(prompt)
    await act(async () => clickButton(container, 'savePromptPreset'))
    expect(override).toBeNull()
    expect(field().value).toBe(builtIn)
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})

it('管理工作区切换三个页签并保存所选项目的编排策略', async () => {
  const workspace = WORKSPACES[0]!
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  const makeProject = (folder: string) => ({
    folder, path: `${workspace.path}\\${folder}`, projectId: folder, members: [], strictRoles: false, teamEnabled: false, tasks: [],
  })
  const other = makeProject('其他项目')
  const selected = makeProject('选中项目')
  let policy: ProjectOrchestration = { leadMode: 'work', confirmBeforeDispatch: true, autoCallback: true,
    defaultRoutes: { custom: { provider: 'local', model: 'existing' } } }
  const change = vi.fn(async (_workspace: string, _path: string, action: ProjectBoardChange) => {
    if (action.action !== 'configure-orchestration') return {}
    const { action: _action, ...patch } = action
    policy = { ...policy, ...patch, defaultRoutes: patch.defaultRoutes ?? policy.defaultRoutes }
    return { orchestration: policy }
  })
  const projectApi: ReturnType<typeof createProjectBoardApi> = {
    read: async () => ({
      folders: [other, { ...selected, ...policy }],
      models: [
        { provider: 'codex-runtime', providerLabel: 'Codex CLI Runtime', model: 'codex-test', label: 'Codex Test', efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'high' },
        { provider: 'workbuddy-runtime', providerLabel: 'WorkBuddy CLI Runtime', model: 'wb-test', label: 'WorkBuddy Test' },
      ],
      canCreate: true, canRestrict: false, roles: [],
    }),
    detail: async () => ({ files: [], activity: [], events: [], canSyncCalendar: false }),
    change, calendarTargets: async () => ({ targets: [] }), preview: async (_scope, path) => ({ path, members: [] }), leads: async () => ({}),
  }
  const remote = {
    features: async () => ({ profile: true, multiProject: true }),
    snapshot: async () => ({
      revision: 1, workspaces: [{ ...workspace, policy: { profile: 'litigation', defaultPerspective: 'none', subagents: [] } }],
      vocabulary: { profiles: [{ id: 'litigation', label: '诉讼', perspectives: [] }], perspectives: [] },
    }),
    models: async () => ({ providers: [] }),
    skills: vi.fn(async () => ({ available: true, rows: [], complete: true })),
  }
  const click = (label: string, area: HTMLElement = container) => act(async () => {
    const button = [...area.querySelectorAll('button')].find(item =>
      item.textContent?.trim() === label || item.getAttribute('aria-label') === label)
    expect(button, label).toBeDefined()
    button!.click()
  })
  const input = (label: string, value: string) => act(async () => {
    const element = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
  try {
    await act(async () => root.render(createElement(WorkspaceDialog, {
      workspace, api: fakeApi().api, projectApi, workspaces: fakeWorkspaces().service,
      profile: { getRemote: () => remote, locale: fakeProfile().locale }, onClose() {},
    })))
    expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('项目与目录')
    await click('规则与技能')
    expect(container.querySelector('#workspace-profile-panel-rules')?.textContent).toContain('editPromptPresets')
    expect(remote.skills).toHaveBeenCalledWith({ workspaceId: 'w1' })
    await click('编排与多智能体')
    expect(container.querySelector('#workspace-profile-panel-orchestration')?.textContent).toContain('专用子代理模板')
    await click('配置项目')
    await click('选中项目', document.body)
    await click('任务拆解 (/lead)')
    const orchestrationSwitches = container.querySelectorAll<HTMLButtonElement>('form[aria-label="主会话编排策略"] button[role="switch"]')
    expect(orchestrationSwitches.length).toBeGreaterThan(0)
    // §2.4.4：开关统一走宿主 Switch，不再自绘 34×20 轨道。
    expect(container.querySelector('.dsh-wp-switch')).toBeNull()
    for (const toggle of orchestrationSwitches) {
      await act(async () => toggle.click())
    }
    await click('添加规则')
    await input('规则 2 场景名称', '债权审查')
    await click('债权审查执行方式')
    await click('子代理', document.body)
    await click('债权审查思考强度')
    await click('High', document.body)
    await click('保存编排策略')
    expect(change).toHaveBeenCalledOnce()
    expect(change).toHaveBeenCalledWith('w1', selected.path, {
      action: 'configure-orchestration', leadMode: 'lead', confirmBeforeDispatch: false, autoCallback: false,
      defaultRoutes: {
        custom: { provider: 'local', model: 'existing', dispatchMode: 'session' },
        债权审查: { provider: 'codex-runtime', model: 'codex-test', dispatchMode: 'subagent', reasoningEffort: 'high' },
      },
    })
    expect(container.querySelector('form[aria-label="主会话编排策略"] [role="status"]')?.textContent).toBe('已保存编排策略')
    await click('项目与目录')
    expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('项目与目录')
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
