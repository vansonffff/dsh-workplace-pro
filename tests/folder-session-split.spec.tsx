/**
 * 双列会话面板（`mountFolderSplit`）的一级入口测试。
 *
 * 覆盖三件在 Phase 0.3 / 1A 才成立的行为：
 * - **单会话也能开双列**：`show()` 只给一条会话时，左栏放它、右栏落到「空白新建态」，
 *   而不是像旧版那样因为凑不出两条会话直接 return；`secondaryId` 可显式指定右栏
 *   （`null` = 空白），记忆里的失效右栏降级为空白而不是死栏。
 * - **栏内「+ 新对话」**：工具条按钮走 `actions.createSession(workspaceId, path)`，
 *   新建的会话直接挂到本栏，且不影响另一侧。
 * - **全屏交回主会话视图**：`actions.openSingle` 收到本栏会话，并退回单栏面板。
 */

// @vitest-environment jsdom

import { createElement, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ClientSlotsService } from '../src/client/context.ts'
import { mountFolderSplit, type SplitLayout, type SplitPanelActions, type SplitSessionService } from '../src/client/folder-session-split.tsx'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const PANEL = 'dsh-workplace-pro/folder-split'
const PATH = 'E:\\proj\\a'

/** The session list the panel is opened with. */
const ONE = [{ id: 's1', title: '甲' }]
const TWO = [{ id: 's1', title: '甲' }, { id: 's2', title: '乙' }]

/** The slot props the product hands the panel body: a provider and a slot renderer. */
function panelProps() {
  const SessionProvider = (props: { session: unknown; children: ReactNode }) => {
    const id = (props.session as { binding?: { id?: string } }).binding?.id ?? 'unknown'
    return createElement('div', { className: 'fake-session', 'data-session': id }, props.children)
  }
  const renderSlot = () => createElement('div', { className: 'fake-chat' }, '聊天')
  return { SessionProvider, renderSlot }
}

/** A slots fake that captures the `main` body so the test can render it. */
function fakeSlots(): { slots: ClientSlotsService; body: () => ReactNode } {
  let registered: ((props: object) => unknown) | undefined
  const slots: ClientSlotsService = {
    register(options, component) {
      if (options.name === 'main') registered = component as (props: object) => unknown
      return () => {}
    },
    inject(_name, install) {
      const dispose = install()
      return () => { if (typeof dispose === 'function') dispose() }
    },
  }
  return {
    slots,
    /** The body as an element — the slot runtime renders it, hooks and all. */
    body() {
      if (registered === undefined) throw new Error('the split panel body never registered')
      return createElement(registered as never, panelProps() as never) as ReactNode
    },
  }
}

/** A sessions fake whose `retain` hands back a reference carrying the id. */
function fakeSessions(): SplitSessionService & { retained: string[]; released: string[] } {
  const retained: string[] = []
  const released: string[] = []
  return {
    retained,
    released,
    retain(id, options) {
      expect(options).toEqual({ source: 'workplaceFolderSplit', facets: { conversation: true } })
      retained.push(id)
      return {
        binding: { id },
        ready: Promise.resolve(),
        release() { released.push(id) },
      }
    },
  }
}

function fakeLayout(): SplitLayout & { activePanelId: string | null } {
  const layout = {
    activePanelId: null as string | null,
    selectPanel(id: string | null) { layout.activePanelId = id },
    panelInfo: { getSnapshot: () => ({ activePanelId: layout.activePanelId }) },
  }
  return layout
}

function storageKey(): string { return 'dsh-workplace-pro:folder-split:' + JSON.stringify(['w1', PATH]) }

/** The rendered `button` whose text (or aria-label) matches. */
function button(container: HTMLElement, label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
    .find(node => node.textContent?.trim() === label || node.getAttribute('aria-label') === label
      || node.getAttribute('title') === label)
}

/** The visible text of one pane's session dropdown. */
function picker(container: HTMLElement, side: '选择左侧会话' | '选择右侧会话'): string {
  return container.querySelector(`[aria-label="${side}"]`)?.textContent?.trim() ?? ''
}

beforeEach(() => { localStorage.clear() })
afterEach(() => { localStorage.clear() })

describe('双列会话面板', () => {
  it('单会话即可开双列：左栏放该会话，右栏是空白新建态', async () => {
    const { slots, body } = fakeSlots()
    const sessions = fakeSessions()
    const layout = fakeLayout()
    const split = mountFolderSplit(slots, layout, sessions)

    split.show('w1', PATH, ONE, 's1')

    const container = document.body.appendChild(document.createElement('div'))
    const root = createRoot(container)
    try {
      await act(async () => { root.render(body()) })
      expect(layout.activePanelId).toBe(PANEL)
      expect(container.querySelector('.dsh-wp-split-body')).not.toBeNull()
      expect(picker(container, '选择左侧会话')).toBe('甲')
      // 右栏没有会话：空白新建态，而不是整块面板拒绝打开。
      expect(picker(container, '选择右侧会话')).toBe('未选择会话')
      expect(container.querySelector('[aria-label="右栏空白新建态"]')).not.toBeNull()
      expect(container.textContent).toContain('右栏还没有会话')
      // 记忆里存的是一对：左栏必有、右栏允许 null。
      expect(JSON.parse(localStorage.getItem(storageKey()) ?? 'null')).toEqual(['s1', null])
      // 只有左栏真的挂载了会话。
      expect(sessions.retained).toEqual(['s1'])
      expect(container.querySelectorAll('.fake-session')).toHaveLength(1)
    } finally {
      await act(async () => { root.unmount(); split.dispose() })
      container.remove()
    }
  })

  it('secondaryId 强制指定右栏（null 即空白），失效的右栏降级为空白', async () => {
    const { slots, body } = fakeSlots()
    const layout = fakeLayout()
    const split = mountFolderSplit(slots, layout, fakeSessions())

    const container = document.body.appendChild(document.createElement('div'))
    const root = createRoot(container)
    try {
      await act(async () => {
        split.show('w1', PATH, TWO, 's1', { secondaryId: 's2' })
        root.render(body())
      })
      expect(picker(container, '选择右侧会话')).toBe('乙')

      // 显式 null：右栏回到空白态，即使记忆里还有 s2。
      await act(async () => { split.show('w1', PATH, TWO, 's1', { secondaryId: null }) })
      expect(picker(container, '选择右侧会话')).toBe('未选择会话')
      expect(JSON.parse(localStorage.getItem(storageKey()) ?? 'null')).toEqual(['s1', null])

      // 目录里的会话变了：记忆中的右栏已不存在 → 空白，而不是一条死栏。
      localStorage.setItem(storageKey(), JSON.stringify(['s1', 'gone']))
      split.dispose()
      const next = fakeSlots()
      const reopened = mountFolderSplit(next.slots, layout, fakeSessions())
      reopened.show('w1', PATH, ONE, 's1')
      await act(async () => { root.render(next.body()) })
      expect(picker(container, '选择右侧会话')).toBe('未选择会话')
      expect(container.querySelector('[aria-label="右栏空白新建态"]')).not.toBeNull()
      reopened.dispose()
    } finally {
      await act(async () => { root.unmount() })
      container.remove()
    }
  })

  it('侧边「+ 新对话」把新建的会话挂到本栏，另一栏不动', async () => {
    const { slots, body } = fakeSlots()
    const layout = fakeLayout()
    const createSession = vi.fn(async () => ({ id: 's9', title: '新对话' }))
    const actions: SplitPanelActions = { createSession }
    const sessions = fakeSessions()
    const split = mountFolderSplit(slots, layout, sessions, actions)

    const container = document.body.appendChild(document.createElement('div'))
    const root = createRoot(container)
    try {
      split.show('w1', PATH, ONE, 's1')
      await act(async () => { root.render(body()) })

      // 右栏工具条上的「+ 新对话」。
      const newChat = button(container.querySelector<HTMLElement>('[aria-label="右栏会话工具条"]')!, '在右栏新建对话')
      expect(newChat, '右栏工具条的 + 新对话').toBeDefined()
      await act(async () => { newChat!.click() })
      await act(async () => { await Promise.resolve() })

      expect(createSession).toHaveBeenCalledWith('w1', PATH)
      expect(picker(container, '选择右侧会话')).toBe('新对话')
      expect(JSON.parse(localStorage.getItem(storageKey()) ?? 'null')).toEqual(['s1', 's9'])
      // 左栏仍是原来的会话。
      expect(picker(container, '选择左侧会话')).toBe('甲')
      expect(sessions.retained).toEqual(['s1', 's9'])
    } finally {
      await act(async () => { root.unmount(); split.dispose() })
      container.remove()
    }
  })

  it('空白右栏的「在此新建对话」与失败提示都落在右栏', async () => {
    const { slots, body } = fakeSlots()
    const layout = fakeLayout()
    const createSession = vi.fn()
      .mockRejectedValueOnce(new Error('当前宿主无法创建项目会话'))
      .mockResolvedValueOnce({ id: 's8', title: '补建对话' })
    const split = mountFolderSplit(slots, layout, fakeSessions(), { createSession })

    const container = document.body.appendChild(document.createElement('div'))
    const root = createRoot(container)
    try {
      split.show('w1', PATH, ONE, 's1')
      await act(async () => { root.render(body()) })

      const empty = container.querySelector<HTMLElement>('[aria-label="右栏空白新建态"]')!
      await act(async () => { button(empty, '在此新建对话')!.click() })
      await act(async () => { await Promise.resolve() })
      expect(container.querySelector('.dsh-wp-split-error')?.textContent).toContain('当前宿主无法创建项目会话')
      expect(picker(container, '选择右侧会话')).toBe('未选择会话')

      await act(async () => { button(container.querySelector<HTMLElement>('[aria-label="右栏会话工具条"]')!, '在右栏新建对话')!.click() })
      await act(async () => { await Promise.resolve() })
      expect(picker(container, '选择右侧会话')).toBe('补建对话')
      expect(container.querySelector('.dsh-wp-split-error')).toBeNull()
    } finally {
      await act(async () => { root.unmount(); split.dispose() })
      container.remove()
    }
  })

  it('全屏把本栏会话交回主会话视图并退回单栏', async () => {
    const { slots, body } = fakeSlots()
    const layout = fakeLayout()
    const openSingle = vi.fn()
    const split = mountFolderSplit(slots, layout, fakeSessions(), { openSingle })

    const container = document.body.appendChild(document.createElement('div'))
    const root = createRoot(container)
    try {
      split.show('w1', PATH, TWO, 's1', { secondaryId: 's2' })
      await act(async () => { root.render(body()) })
      const right = container.querySelector<HTMLElement>('[aria-label="右栏会话工具条"]')!
      await act(async () => { button(right, '右侧会话全屏')!.click() })
      expect(openSingle).toHaveBeenCalledWith('s2')
      expect(layout.activePanelId).toBeNull()
    } finally {
      await act(async () => { root.unmount(); split.dispose() })
      container.remove()
    }
  })

  it('宿主没接动作时不渲染对应按钮，面板仍可开', async () => {
    const { slots, body } = fakeSlots()
    const layout = fakeLayout()
    const split = mountFolderSplit(slots, layout, fakeSessions())

    const container = document.body.appendChild(document.createElement('div'))
    const root = createRoot(container)
    try {
      split.show('w1', PATH, ONE, 's1')
      await act(async () => { root.render(body()) })
      expect(button(container, '在右栏新建对话')).toBeUndefined()
      expect(button(container, '全屏')).toBeUndefined()
      expect(container.querySelector('[aria-label="右栏空白新建态"]')).not.toBeNull()
    } finally {
      await act(async () => { root.unmount(); split.dispose() })
      container.remove()
    }
  })
})
