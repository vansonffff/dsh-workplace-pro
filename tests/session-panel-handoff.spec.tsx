/**
 * 会话面板「新建与接续」分栏（方案 2A）回归。
 *
 * 覆盖：槽位注册契约、默认空白 / 接续分段切换、内置与 CLI 模型路由透传、
 * overlay 关闭顺序、非工作区会话安全降级、卸载后槽位清理。
 */
// @vitest-environment jsdom
import { createElement } from 'react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ProjectBoardSnapshot } from '../src/project-board-types.ts'
import type { ClientSlotRegistration, ClientSlotsService } from '../src/client/context.ts'
import {
  mountSessionPanelHandoff, SESSION_HANDOFF_SECTION_ID, SESSION_HANDOFF_SECTION_LABEL, SESSION_HANDOFF_SECTION_ORDER,
  type SessionPanelHandoffServices,
} from '../src/client/session-panel-handoff.tsx'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const snapshot = {
  settings: { mode: 'single', archived: [], candidates: [] },
  folders: [{
    folder: '.', path: '/proj', members: ['s1', 's2'], lead: 's1', strictRoles: true, teamEnabled: false,
    tasks: [], leadMode: 'lead', confirmBeforeDispatch: true, autoCallback: true,
  }],
  models: [
    { provider: 'deepseek', providerLabel: 'DeepSeek', model: 'chat', label: 'k3.1-pro' },
    { provider: 'agy-runtime', providerLabel: 'Antigravity', model: 'gemini-4', label: 'Gemini 4' },
    { provider: 'codex-runtime', providerLabel: 'Codex', model: 'gpt-6.2', label: 'gpt-6.2' },
    { provider: 'codex-runtime', providerLabel: 'Codex', model: 'gpt-5.4', label: 'gpt-5.4', defaultEffort: 'high' },
  ],
  canCreate: true, canRestrict: true, roles: [],
} as unknown as ProjectBoardSnapshot

const roots: Root[] = []
const containers: HTMLElement[] = []

afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount())
  for (const container of containers.splice(0)) container.remove()
  document.body.innerHTML = ''
})
beforeEach(() => { document.body.innerHTML = '' })

function fakeSlots() {
  let registration: { options: ClientSlotRegistration; component: (props: unknown) => unknown } | undefined
  let disposed = false
  const injectNames: string[] = []
  const registerNames: string[] = []
  const slots: ClientSlotsService = {
    register(options, component) {
      registerNames.push(options.name)
      registration = { options, component: component as (props: unknown) => unknown }
      return () => { registration = undefined }
    },
    inject(name, install) {
      injectNames.push(name)
      const result = install()
      return () => { if (typeof result === 'function') result(); disposed = true }
    },
  }
  return {
    slots, injectNames, registerNames,
    get registration() { return registration },
    get disposed() { return disposed },
  }
}

function services(overrides: Partial<SessionPanelHandoffServices> = {}) {
  const workspacesSnapshot = {
    items: [{ workspaceId: 'w1', path: '/proj', title: 'Proj', sessionIds: ['s1', 's2'] }],
  }
  const sessionSnapshot = {
    byId: {
      s1: { displayTitle: '主会话', cwd: '/proj' },
      s2: { displayTitle: '另一会话', cwd: '/proj' },
    },
    projectionsBySession: { s1: { values: { modelSelection: { next: { provider: 'deepseek', model: 'k3.1-pro' } } } } },
  }
  const api = {
    read: vi.fn(async () => snapshot),
    change: vi.fn(async () => ({ sessionId: 'new-blank' })),
  }
  const changeFolderSession = vi.fn(async () => ({
    ids: ['s1', 's2', 'new-handoff'], sessionId: 'new-handoff', title: '交接 · 主会话', draftPrompt: '交接草稿',
  }))
  const base: SessionPanelHandoffServices = {
    api: api as unknown as SessionPanelHandoffServices['api'],
    changeFolderSession: changeFolderSession as unknown as SessionPanelHandoffServices['changeFolderSession'],
    workspaces: { getSnapshot: () => workspacesSnapshot, subscribe: () => () => {} },
    sessions: { getSnapshot: () => sessionSnapshot, subscribe: () => () => {} },
    openSession: vi.fn(),
    fillDraftPrompt: vi.fn(() => true),
    openSplit: vi.fn(),
    openWorkspace: vi.fn(),
    ...overrides,
  }
  return { svc: base, api, changeFolderSession, sessionSnapshot, workspacesSnapshot }
}

function buttonByText(container: ParentNode, text: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(node => node.textContent?.includes(text))
}
function buttonByLabel(container: ParentNode, label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(node => node.getAttribute('aria-label') === label)
}

async function mount(svc: SessionPanelHandoffServices, slotsFake = fakeSlots(), props: Record<string, unknown> = {}) {
  const dispose = mountSessionPanelHandoff(slotsFake.slots, svc)
  const registration = slotsFake.registration!
  const container = document.body.appendChild(document.createElement('div'))
  containers.push(container)
  const root = createRoot(container)
  roots.push(root)
  await act(async () => {
    root.render(createElement(registration.component as any, {
      sessionId: 's1', presentation: 'docked', dismissOverlay: () => {}, ...props,
    }))
  })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  return { container, dispose, slotsFake, root }
}

describe('会话面板「新建与接续」', () => {
  it('注册到 conversation.session.panel.section 且 id/order/label/inject 正确', () => {
    const { svc } = services()
    const slotsFake = fakeSlots()
    mountSessionPanelHandoff(slotsFake.slots, svc)
    expect(slotsFake.injectNames).toEqual(['conversation.session.panel.section'])
    const registration = slotsFake.registration!
    expect(registration.options.name).toBe('conversation.session.panel.section')
    expect(registration.options.id).toBe(SESSION_HANDOFF_SECTION_ID)
    expect(SESSION_HANDOFF_SECTION_ID).toBe('dsh-workplace-pro.session-handoff')
    expect(registration.options.order).toBe(SESSION_HANDOFF_SECTION_ORDER)
    expect(registration.options.order).toBe(20)
    expect(registration.options.label?.()).toBe(SESSION_HANDOFF_SECTION_LABEL)
    expect((registration.options.inject as unknown as (id: string) => unknown)('s1')).toEqual({ sessionId: 's1' })
    // 不向只读的 actions 槽位放按钮。
    expect(slotsFake.registerNames).not.toContain('conversation.session.panel.section.actions')
  })

  it('默认选中「空白对话」，新会话走 new-session 且不生成交接标题；切到「接续当前会话」才走 handoff-session', async () => {
    const { svc, api, changeFolderSession } = services()
    const { container } = await mount(svc)
    const handoffTab = buttonByText(container, '接续当前会话')!
    const blankTab = buttonByText(container, '空白对话')!
    expect(handoffTab.getAttribute('aria-pressed')).toBe('false')
    expect(blankTab.getAttribute('aria-pressed')).toBe('true')
    expect(handoffTab.querySelector('.dsh-wp-sp-info')).not.toBeNull()
    // 行沿用宿主原生行结构，并用 .dsh-wp-sp-trailing-text 包裹省略号文本。
    const firstBody = container.querySelector<HTMLButtonElement>('[data-session-panel-row] button[data-row-part="body"]')!
    expect(firstBody.textContent).toContain('沿用当前模型')
    const currentTrailing = container.querySelector('.dsh-wp-sp-trailing-text')
    expect(currentTrailing?.textContent).toBe('k3.1-pro')
    expect(currentTrailing?.getAttribute('title')).toBe('k3.1-pro')

    await act(async () => { firstBody.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(api.change).toHaveBeenCalledWith('w1', '/proj', { action: 'new-session' })
    expect(changeFolderSession).not.toHaveBeenCalled()
    expect(svc.fillDraftPrompt).not.toHaveBeenCalled()
    expect(svc.openSession).toHaveBeenCalledWith('new-blank')

    await act(async () => { handoffTab.click() })
    expect(blankTab.getAttribute('aria-pressed')).toBe('false')
    expect(handoffTab.getAttribute('aria-pressed')).toBe('true')
    changeFolderSession.mockClear()
    await act(async () => { buttonByText(container, '沿用当前模型')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(changeFolderSession).toHaveBeenCalledWith('w1', '/proj', {
      action: 'handoff-session', sourceSessionId: 's1', title: '主会话', saveFile: false, autoSend: false,
    })
    expect(svc.fillDraftPrompt).toHaveBeenCalledWith('new-handoff', '交接草稿')
    expect(svc.openSession).toHaveBeenCalledWith('new-handoff')
  })

  it('CLI 行点主体用默认模型，点 › 原地展开并精确传出所选 route；未启用行置灰', async () => {
    const { svc, changeFolderSession } = services()
    const { container } = await mount(svc)
    await act(async () => { buttonByText(container, '接续当前会话')!.click() })
    const codexRow = buttonByLabel(container, 'Codex CLI')!
    expect(codexRow.querySelector('[data-row-part="icon"]')?.innerHTML ?? container.innerHTML).toContain('svg')
    expect(buttonByLabel(container, 'WorkBuddy CLI 未启用')?.disabled).toBe(true)
    const workbuddyRow = buttonByLabel(container, 'WorkBuddy CLI 未启用')!.closest('[data-session-panel-row]')!
    expect(workbuddyRow.className).toContain('dsh-wp-sp-disabled')
    expect(workbuddyRow.textContent).toContain('未启用')

    await act(async () => { codexRow.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(changeFolderSession).toHaveBeenCalledWith('w1', '/proj', {
      action: 'handoff-session', sourceSessionId: 's1', title: '主会话', saveFile: false, autoSend: false,
      route: { provider: 'codex-runtime', model: 'gpt-6.2' },
    })

    changeFolderSession.mockClear()
    const expand = buttonByLabel(container, '展开 Codex CLI 的模型')!
    expect(expand.getAttribute('aria-expanded')).toBe('false')
    await act(async () => { expand.click() })
    expect(expand.getAttribute('aria-expanded')).toBe('true')
    expect(container.querySelector('[aria-label="Codex CLI 模型"]')).not.toBeNull()
    await act(async () => { buttonByText(container, 'gpt-5.4')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(changeFolderSession).toHaveBeenCalledWith('w1', '/proj', {
      action: 'handoff-session', sourceSessionId: 's1', title: '主会话', saveFile: false, autoSend: false,
      route: { provider: 'codex-runtime', model: 'gpt-5.4', reasoningEffort: 'high' },
    })
    // 内置模型同样可展开选择。
    changeFolderSession.mockClear()
    await act(async () => { buttonByText(container, '选择其他内置模型…')!.click() })
    await act(async () => { buttonByText(container, 'k3.1-pro')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(changeFolderSession).toHaveBeenCalledWith('w1', '/proj', {
      action: 'handoff-session', sourceSessionId: 's1', title: '主会话', saveFile: false, autoSend: false,
      route: { provider: 'deepseek', model: 'chat' },
    })
  })

  it('overlay 态先 dismissOverlay 再切会话或打开高级弹窗，且卸载面板时弹窗不闪退并可正常关闭/清理', async () => {
    const order: string[] = []
    const { svc, api } = services()
    api.change.mockImplementation(async () => { order.push('api'); return { sessionId: 'new-blank' } })
    const { container, dispose } = await mount(svc, fakeSlots(), {
      presentation: 'overlay', dismissOverlay: () => order.push('dismiss'),
    })
    await act(async () => { buttonByText(container, '空白对话')!.click() })
    await act(async () => { buttonByText(container, '沿用当前模型')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(order.indexOf('dismiss')).toBeGreaterThanOrEqual(0)
    expect(order.indexOf('dismiss')).toBeLessThan(order.indexOf('api'))

    order.length = 0
    await act(async () => { buttonByText(container, '高级接续选项…')!.click() })
    expect(order).toEqual(['dismiss'])
    expect(document.querySelector('form[aria-label="交接会话"]')).not.toBeNull()
    await act(async () => { dispose() })
    expect(document.querySelector('form[aria-label="交接会话"]')).toBeNull()

    // 模拟真实 overlay 宿主行为：dismissOverlay 立即 unmount 面板组件。
    let panelRoot: Root | undefined
    const overlaySvc = services()
    const mounted = await mount(overlaySvc.svc, fakeSlots(), {
      presentation: 'overlay',
      dismissOverlay: () => { panelRoot?.unmount() },
    })
    panelRoot = mounted.root
    await act(async () => { buttonByText(mounted.container, '高级接续选项…')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(document.querySelector('form[aria-label="交接会话"]')).not.toBeNull()

    // Escape 关闭
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) })
    expect(document.querySelector('form[aria-label="交接会话"]')).toBeNull()

    // 重新打开后点击取消关闭
    const second = await mount(services().svc)
    await act(async () => { buttonByText(second.container, '高级接续选项…')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(document.querySelector('form[aria-label="交接会话"]')).not.toBeNull()
    await act(async () => { buttonByText(document, '取消')!.click() })
    expect(document.querySelector('form[aria-label="交接会话"]')).toBeNull()

    // 再次打开后通过 dispose() 卸载清理
    await act(async () => { buttonByText(second.container, '高级接续选项…')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(document.querySelector('form[aria-label="交接会话"]')).not.toBeNull()
    await act(async () => { second.dispose() })
    expect(document.querySelector('form[aria-label="交接会话"]')).toBeNull()
  })

  it('非工作区会话安全降级，不发非法 API 请求；卸载清理槽位', async () => {
    const emptyWorkspaces = { items: [] }
    const { svc, api } = services({
      workspaces: { getSnapshot: () => emptyWorkspaces, subscribe: () => () => {} },
    })
    const slotsFake = fakeSlots()
    const { container, dispose } = await mount(svc, slotsFake)
    expect(api.read).not.toHaveBeenCalled()
    expect(container.textContent).toContain('当前会话未关联项目目录，点击管理工作区')
    await act(async () => { buttonByText(container, '打开工作区')!.click() })
    expect(svc.openWorkspace).toHaveBeenCalledWith('s1')
    expect(slotsFake.registration).toBeDefined()
    dispose()
    expect(slotsFake.registration).toBeUndefined()
    expect(slotsFake.disposed).toBe(true)
  })

  it('多项目模式按绑定项目或 cwd 定位；未命中时降级', async () => {
    const multi = {
      ...snapshot,
      settings: { mode: 'multiple', archived: [], candidates: [] },
      folders: [{ ...snapshot.folders[0]!, folder: 'a', path: '/proj/a', members: ['s2'] }],
    } as unknown as ProjectBoardSnapshot
    const { svc, api } = services()
    api.read.mockResolvedValue(multi)
    const rendered = await mount(svc)
    // s1 不在 a 的 members 中，cwd=/proj 也不在 /proj/a 之下 → 降级。
    expect(rendered.container.textContent).toContain('当前会话未关联项目目录')

    const cwdSessionSnapshot = {
      byId: { s1: { displayTitle: '主会话', cwd: '/proj/a/sub' } },
      projectionsBySession: {},
    }
    const withCwd = services({
      sessions: {
        getSnapshot: () => cwdSessionSnapshot,
        subscribe: () => () => {},
      },
    })
    withCwd.api.read.mockResolvedValue(multi)
    const second = await mount(withCwd.svc)
    expect(second.container.textContent).toContain('接续当前会话')
    await act(async () => { buttonByText(second.container, '接续当前会话')!.click() })
    await act(async () => { buttonByText(second.container, '沿用当前模型')!.click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(withCwd.changeFolderSession).toHaveBeenCalledWith('w1', '/proj/a', expect.objectContaining({ action: 'handoff-session' }))
  })

  it('modelSelection.next 命中快照模型列表时展示友好名称并带完整 title 悬停提示', async () => {
    const mappedSnapshot = {
      byId: { s1: { displayTitle: '主会话', cwd: '/proj' } },
      projectionsBySession: { s1: { values: { modelSelection: { next: { provider: 'deepseek', model: 'chat' } } } } },
    }
    const { svc } = services({
      sessions: { getSnapshot: () => mappedSnapshot, subscribe: () => () => {} },
    })
    const { container } = await mount(svc)
    const currentTrailing = container.querySelector('.dsh-wp-sp-trailing-text')
    expect(currentTrailing?.textContent).toBe('k3.1-pro')
    expect(currentTrailing?.getAttribute('title')).toBe('k3.1-pro')
  })

  it('在外部 CLI 行内轻量展示 5h 与周额度且不显示重置时间，WorkBuddy 或异常时不占位', async () => {
    const quotaRemote = {
      quota: vi.fn(async () => ({
        ok: true,
        value: [
          {
            runtimeId: 'agy', status: 'ok',
            windows: [
              { remainingPercent: 89, windowDurationMins: 300 },
              { remainingPercent: 42, windowDurationMins: 10080 },
            ],
          },
          {
            runtimeId: 'codex', status: 'ok',
            windows: [
              { remainingPercent: 92, windowDurationMins: 300 },
              { remainingPercent: 99, windowDurationMins: 10080 },
            ],
          },
          { runtimeId: 'workbuddy', status: 'unsupported', windows: [] },
        ],
      })),
    }
    const snapshotWithWb = {
      ...snapshot,
      models: [
        ...snapshot.models,
        { provider: 'workbuddy-runtime', providerLabel: 'WorkBuddy', model: 'hy4std', label: 'hy4std' },
      ],
    } as unknown as ProjectBoardSnapshot
    const { svc, api } = services({
      runtimeQuota: { getSnapshot: () => quotaRemote, subscribe: () => () => {} },
    })
    api.read.mockResolvedValue(snapshotWithWb)
    const { container } = await mount(svc)

    const agyQuota = buttonByLabel(container, 'Antigravity CLI')!.querySelector('.dsh-wp-sp-quota')!
    expect(agyQuota.textContent).toBe('5h 89% · 周 42%')
    expect(agyQuota.getAttribute('data-tone')).toBe('low')

    const codexQuota = buttonByLabel(container, 'Codex CLI')!.querySelector('.dsh-wp-sp-quota')!
    expect(codexQuota.textContent).toBe('5h 92% · 周 99%')
    expect(codexQuota.getAttribute('data-tone')).toBe('normal')

    expect(buttonByLabel(container, 'WorkBuddy CLI')!.querySelector('.dsh-wp-sp-quota')).toBeNull()
    expect(container.textContent).not.toContain('重置')

    // 低于 20% 触发 critical 提示；查询异常或未注入时静默降级不报错。
    const criticalRemote = {
      quota: vi.fn(async () => [
        { runtimeId: 'codex', status: 'ok', windows: [{ remainingPercent: 12, windowDurationMins: 300 }] },
      ]),
    }
    const criticalSvc = services({
      runtimeQuota: { getSnapshot: () => criticalRemote, subscribe: () => () => {} },
    })
    const criticalMounted = await mount(criticalSvc.svc)
    expect(buttonByLabel(criticalMounted.container, 'Codex CLI')!.querySelector('.dsh-wp-sp-quota')?.getAttribute('data-tone')).toBe('critical')

    const failingSvc = services({
      runtimeQuota: { getSnapshot: () => ({ quota: vi.fn(async () => { throw new Error('boom') }) }), subscribe: () => () => {} },
    })
    const failingMounted = await mount(failingSvc.svc)
    expect(failingMounted.container.querySelectorAll('.dsh-wp-sp-quota').length).toBe(0)
    expect(failingMounted.container.querySelector('[role="alert"]')).toBeNull()
  })
})
