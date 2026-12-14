/**
 * 会话头部「工作区总览」入口测试。
 *
 * 覆盖三件事：
 * - 从会话反查工作区只用 registry 的 `sessionIds`（会话归属的唯一公开来源）；
 * - 命中时按该工作区的 id + path 打开总览，让总览的下拉预选中它；
 * - 未命中（或总览半边没挂）时**说明原因**，不静默吞掉点击。
 */

// @vitest-environment jsdom

import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ClientSlotsService, ClientSlotRegistration, ClientWorkspaceView } from '../src/client/context.ts'
import {
  OVERVIEW_ENTRY_ID,
  OVERVIEW_UNRESOLVED,
  OverviewEntry,
  mountSessionOverviewEntry,
  workspaceForSession,
} from '../src/client/overview-entry.tsx'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const REGISTRY: ClientWorkspaceView[] = [
  { workspaceId: 'w-litigation', title: '诉讼', path: '/Users/example/Work', sessionIds: ['s-a', 's-b'] },
  { workspaceId: 'w-bankruptcy', title: '破产', path: '/Users/example/Bankruptcy', sessionIds: ['s-c'] },
  { workspaceId: 'w-empty', title: '空', path: '/Users/example/Empty' },
]

function listOf(items: readonly ClientWorkspaceView[], subscriptions = 0) {
  return {
    getSnapshot: () => ({ items }),
    subscribe: () => { subscriptions += 1; return () => {} },
  }
}

let root: ReturnType<typeof createRoot> | undefined
function render(element: ReturnType<typeof createElement>): HTMLElement {
  const host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => { root!.render(element) })
  return host
}

afterEach(() => {
  act(() => { root?.unmount() })
  root = undefined
  document.body.innerHTML = ''
})

describe('从会话反查工作区', () => {
  it('按 sessionIds 命中会话所属工作区', () => {
    expect(workspaceForSession(REGISTRY, 's-c')?.workspaceId).toBe('w-bankruptcy')
  })

  it('会话没有归属时返回 undefined', () => {
    expect(workspaceForSession(REGISTRY, 's-missing')).toBeUndefined()
    expect(workspaceForSession(REGISTRY, undefined)).toBeUndefined()
    expect(workspaceForSession(REGISTRY, '')).toBeUndefined()
  })
})

describe('入口点击', () => {
  it('打开该会话所属工作区的总览', () => {
    const openOverview = vi.fn()
    const host = render(createElement(OverviewEntry, {
      sessionId: 's-a', workspaces: listOf(REGISTRY), openOverview,
    }))
    const button = host.querySelector<HTMLButtonElement>('[data-dsh-workplace-overview-entry]')
    expect(button).not.toBeNull()
    act(() => { button!.click() })
    expect(openOverview).toHaveBeenCalledWith('w-litigation', '/Users/example/Work')
    expect(host.querySelector('[role="status"]')).toBeNull()
  })

  it('会话无归属时就地说明原因，且不打开任何总览', () => {
    const openOverview = vi.fn()
    const host = render(createElement(OverviewEntry, {
      sessionId: 's-missing', workspaces: listOf(REGISTRY), openOverview,
    }))
    act(() => { host.querySelector<HTMLButtonElement>('[data-dsh-workplace-overview-entry]')!.click() })
    expect(openOverview).not.toHaveBeenCalled()
    expect(host.querySelector('[role="status"]')?.textContent).toBe(OVERVIEW_UNRESOLVED)
  })

  it('总览半边未挂载时同样说明原因', () => {
    const host = render(createElement(OverviewEntry, {
      sessionId: 's-a', workspaces: listOf(REGISTRY),
    }))
    act(() => { host.querySelector<HTMLButtonElement>('[data-dsh-workplace-overview-entry]')!.click() })
    expect(host.querySelector('[role="status"]')?.textContent).toBe(OVERVIEW_UNRESOLVED)
  })
})

describe('挂载契约', () => {
  it('注册在会话头部 utilities 列表，并通过 inject 交付 sessionId 与打开能力', () => {
    let registration: ClientSlotRegistration | undefined
    let EntryBody: ((props: any) => unknown) | undefined
    const slots: ClientSlotsService = {
      register(options, Body) {
        registration = options
        EntryBody = Body as (props: any) => unknown
        return () => {}
      },
      inject(name, callback) {
        expect(name).toBe('conversation.session.header.utilities')
        const dispose = callback()
        return () => { if (typeof dispose === 'function') dispose() }
      },
    }
    const dispose = mountSessionOverviewEntry(slots, { workspaces: listOf(REGISTRY), openOverview: () => {} })
    expect(registration?.name).toBe('conversation.session.header.utilities')
    expect(registration?.id).toBe(OVERVIEW_ENTRY_ID)
    expect(registration?.label?.()).toBe('工作区总览')
    // 0.3.0 host: ConversationHeaderActionOwnerProps is a marker only.
    // The actual session id must come from the registration inject factory.
    const injected = registration?.inject?.('s-a' as never) as any
    expect(injected.sessionId).toBe('s-a')
    expect(typeof injected.workspaces.getSnapshot).toBe('function')
    const openOverview = vi.fn()
    const host = render(EntryBody!({ ...injected, openOverview }) as ReturnType<typeof createElement>)
    act(() => { host.querySelector<HTMLButtonElement>('[data-dsh-workplace-overview-entry]')!.click() })
    expect(openOverview).toHaveBeenCalledWith('w-litigation', '/Users/example/Work')
    expect(typeof dispose).toBe('function')
    dispose()
  })
})
