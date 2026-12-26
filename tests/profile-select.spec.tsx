// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { Select } from '../src/client/profile/index.js'

it('自绘下拉支持选择、Escape、外部点击与焦点返回', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  let value = ''
  await act(async () => root.render(createElement(Select, {
    value: 'a', style: { fontSize: '13px', height: 30, borderRadius: 7 }, 'aria-label': '工作区类型', onChange: (event: any) => { value = event.target.value },
  }, [createElement('option', { key: 'a', value: 'a' }, '类型 A'), createElement('option', { key: 'b', value: 'b' }, '类型 B（较长工作区名称示例）')])))
  const trigger = host.querySelector('button')!
  expect(host.querySelector('select')).toBeNull()
  expect(trigger.style.height).toBe('30px')
  expect(trigger.style.borderRadius).toBe('7px')
  await act(async () => trigger.click())
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  const listbox = document.querySelector<HTMLElement>('[role=listbox]')!
  expect(getComputedStyle(listbox).fontSize).toBe(getComputedStyle(trigger).fontSize)
  expect(listbox.style.width).toBe('max-content')
  expect(document.querySelector<HTMLElement>('[role=option]')!.style.whiteSpace).toBe('nowrap')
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

it('下拉选项的聚焦与悬停只用柔和背景高亮，不再出现粗描边', () => {
  const stylesheet = readFileSync('src/client/profile/styles.js', 'utf8')
  const optionRule = stylesheet.split('\n').find(line => line.includes('.wsp7k_selectOption:hover')) ?? ''
  expect(optionRule).toContain('background:')
  expect(optionRule).toContain('outline:none')
  expect(optionRule).not.toContain('outline:2px')
  expect(stylesheet).toContain('.wsp7k_selectOption:focus{outline:none}')
})
