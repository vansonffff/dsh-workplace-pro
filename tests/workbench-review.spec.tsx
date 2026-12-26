// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { WorkbenchPages } from '../src/client/project-workbench.tsx'
import type { ProjectTask } from '../src/project-board-types.ts'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

it('指挥台仅对已交付版本提供审批，退回必须填写意见，换版后清除旧输入', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const change = vi.fn()
  const props = {
    page: 'command', leadMode: 'work', busy: false, change, acceptTask: vi.fn(), sessionName: (id: string) => id,
  } as Partial<ComponentProps<typeof WorkbenchPages>>
  const task: ProjectTask = {
    id: 'launch:review-test', title: '更新说明书', source: 'delegated', state: 'active',
    decisionGate: { required: true, status: 'pending' }, acceptanceCriteria: '写明兼容范围',
  }
  const render = async (state: ProjectTask['state'], revision: number) => {
    await act(async () => root.render(<WorkbenchPages {...props as ComponentProps<typeof WorkbenchPages>}
      tasks={[{ ...task, state, revision }]} />))
  }
  const button = (label: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent === label)
  try {
    await render('active', 0)
    expect(button('批准放行')).toBeUndefined()
    await render('review', 1)
    expect(container.textContent).toContain('写明兼容范围')
    expect(button('通过')).toBeUndefined()
    await act(async () => button('退回修改')!.click())
    expect(button('发回原会话')!.disabled).toBe(true)
    const input = container.querySelector<HTMLInputElement>('[aria-label="修改意见"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '补充平台版本')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => button('发回原会话')!.click())
    expect(change).toHaveBeenCalledWith({ action: 'reject-gate', id: task.id, revision: 1, note: '补充平台版本' })
    await render('review', 2)
    expect(container.querySelector('[aria-label="修改意见"]')).toBeNull()
    await act(async () => button('批准放行')!.click())
    expect(change).toHaveBeenLastCalledWith({ action: 'approve-gate', id: task.id, revision: 2 })
  } finally {
    await act(async () => root.unmount())
    container.remove()
  }
})
