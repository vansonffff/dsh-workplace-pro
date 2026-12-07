/** @vitest-environment jsdom */
import { createElement } from 'react'
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ModuleSettings, type ModuleConfigForm } from '../src/client/module-settings.tsx'
;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

describe('插件详情页模块设置', () => {
  async function mount(accepted: boolean) {
    let state = { value: { features: { profile: true, multiProject: true } }, writable: true, revision: 7 }
    const listeners = new Set<() => void>()
    const writes: unknown[] = []
    const form: ModuleConfigForm = {
      getSnapshot: () => state,
      subscribe(callback) { listeners.add(callback); return () => { listeners.delete(callback) } },
      async mutate(ops, revision) {
        writes.push({ ops, revision })
        if (!accepted) return false
        state = { ...state, revision: 8, value: { features: { ...state.value.features, [ops[0]!.path[1]!]: ops[0]!.value } } }
        listeners.forEach(callback => callback())
        return true
      },
    }
    const container = document.createElement('div');document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => root.render(createElement(ModuleSettings, { form })))
    return { container, root, writes }
  }
  it('使用宿主表单和读取到的 revision 保存开关，状态由表单回读更新', async () => {
    const { container, root, writes } = await mount(true)
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="启用项目工作台与多目录编排"]')!.click())
    expect(writes).toEqual([{ ops: [{ op: 'set', path: ['features', 'multiProject'], value: false }], revision: 7 }])
    expect(container.querySelector('[aria-label="启用项目工作台与多目录编排"]')!.getAttribute('aria-checked')).toBe('false')
    await act(async () => root.unmount());container.remove()
  })
  it('宿主拒绝保存时显示错误并保持原开关状态', async () => {
    const { container, root } = await mount(false)
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="启用工作区规则与角色"]')!.click())
    expect(container.textContent).toContain('保存未成功')
    expect(container.querySelector('[aria-label="启用工作区规则与角色"]')!.getAttribute('aria-checked')).toBe('true')
    await act(async () => root.unmount());container.remove()
  })

  it('保存成功提示 2.5 秒后自动清除，不常驻占行', async () => {
    vi.useFakeTimers()
    try {
      const { container, root } = await mount(true)
      await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="启用工作区规则与角色"]')!.click())
      expect(container.textContent).toContain('已保存')
      await act(async () => { vi.advanceTimersByTime(2600) })
      expect(container.textContent).not.toContain('已保存')
      await act(async () => root.unmount()); container.remove()
    } finally {
      vi.useRealTimers()
    }
  })
})
