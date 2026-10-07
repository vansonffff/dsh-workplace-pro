// @vitest-environment jsdom
import { createElement } from 'react'
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { Select } from '../src/client/profile/index.js'

it('自绘下拉支持选择、Escape、外部点击与焦点返回', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  let value = ''
  await act(async () => root.render(createElement(Select, {
    value: 'a', style: { fontSize: '13px' }, 'aria-label': '工作区类型', onChange: (event: any) => { value = event.target.value },
  }, [createElement('option', { key: 'a', value: 'a' }, '类型 A'), createElement('option', { key: 'b', value: 'b' }, '类型 B')])))
  const trigger = host.querySelector('button')!
  expect(host.querySelector('select')).toBeNull()
  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(getComputedStyle(document.querySelector('[role=listbox]')!).fontSize).toBe(getComputedStyle(trigger).fontSize)
  await act(async () => document.querySelectorAll<HTMLButtonElement>('[role=option]')[1]!.click())
  expect(value).toBe('b')
  expect(document.activeElement).toBe(trigger)
  await act(async () => trigger.click())
  await act(async () => document.querySelector('[role=listbox]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(document.querySelector('[role=listbox]')).toBeNull()
  await act(async () => trigger.click())
  await act(async () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  await act(async () => root.unmount())
  host.remove()
})
