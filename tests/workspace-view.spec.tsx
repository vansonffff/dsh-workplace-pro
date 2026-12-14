/**
 * Left Session tab 「工作区」 测试。
 *
 * 用户要的是放在左边「对话 / 轨迹 / 上下文 / 编队」这一行里的「工作区」入口，
 * 不是会话头部右侧、也不是侧边栏快捷方式。因此这里守卫真实的宿主契约：
 * `conversation.view` list 槽、label 恰为「工作区」、排在编队(order 30)之后、
 * 激活时在主会话视图区域渲染工作区总览，而且不再注册 header utilities。
 */

// @vitest-environment jsdom

import { createElement, act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ClientSlotRegistration, ClientSlotsService } from '../src/client/context.ts'
import {
  WORKSPACE_VIEW_ID,
  WORKSPACE_VIEW_LABEL,
  WORKSPACE_VIEW_ORDER,
  mountWorkspaceView,
} from '../src/client/workspace-view.tsx'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

let root: ReturnType<typeof createRoot> | undefined
function render(element: ReactNode): HTMLElement {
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

describe('左侧会话标签「工作区」', () => {
  it('注册在 conversation.view 列表，名称只显示「工作区」并紧邻编队之后', () => {
    let registration: ClientSlotRegistration | undefined
    let Body: ((props: Record<string, never>) => ReactNode) | undefined
    const injected: string[] = []
    const disposeRegistration = vi.fn()
    const slots: ClientSlotsService = {
      register(options, component) {
        registration = options
        Body = component as (props: Record<string, never>) => ReactNode
        return disposeRegistration
      },
      inject(name, callback) {
        injected.push(name)
        const dispose = callback()
        return () => { if (typeof dispose === 'function') dispose() }
      },
    }

    const dispose = mountWorkspaceView(slots, () => createElement('section', { 'data-workspace-body': '' }, '总览内容'))

    expect(injected).toEqual(['conversation.view'])
    expect(injected).not.toContain('conversation.session.header.utilities')
    expect(registration?.name).toBe('conversation.view')
    expect(registration?.id).toBe(WORKSPACE_VIEW_ID)
    expect(registration?.order).toBe(WORKSPACE_VIEW_ORDER)
    // 编队（dsh-context fleet）order=30；工作区紧邻其后且仍排在 stats=40 前。
    expect(WORKSPACE_VIEW_ORDER).toBe(31)
    expect(registration?.label?.()).toBe(WORKSPACE_VIEW_LABEL)
    expect(registration?.label?.()).toBe('工作区')
    expect(registration?.inject).toBeUndefined()

    const host = render(Body!({}))
    expect(host.querySelector('[data-workspace-body]')?.textContent).toBe('总览内容')
    dispose()
    expect(disposeRegistration).toHaveBeenCalledTimes(1)
  })
})
