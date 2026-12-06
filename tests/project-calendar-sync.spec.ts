import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it } from 'vitest'
import { ProjectCalendarSync } from '../src/project-calendar-sync.ts'

function ctxOf(services: Record<string, unknown> = {}) {
  return { get: (name: string) => services[name] } as unknown as Context
}

const complete = {
  listCalendars: async () => ({ groups: [] }),
  queryEvents: async () => ({ events: [] }),
  getEvent: async () => ({ event: { id: 'x', start: '' } }),
  createEvent: async () => ({ event: { id: 'x', start: '' } }),
  updateEvent: async () => ({ event: { id: 'x', start: '' } }),
}

describe('Apple 日历静态探测', () => {
  it('非 macOS 直接降级，不查服务', () => {
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: complete })).inspect('win32'))
      .toEqual({ status: 'unsupported-os', supportedPlatform: false })
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: complete })).inspect('linux'))
      .toEqual({ status: 'unsupported-os', supportedPlatform: false })
  })

  it('macOS 未挂载扩展时标记未安装', () => {
    expect(new ProjectCalendarSync(ctxOf()).inspect('darwin'))
      .toEqual({ status: 'not-installed', supportedPlatform: true })
  })

  it('接口不齐时标记 incomplete，不当作可用', () => {
    const { createEvent: _omit, ...incomplete } = complete
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: incomplete })).inspect('darwin'))
      .toEqual({ status: 'incomplete', supportedPlatform: true })
  })

  it('接口齐全时同步读取桥接状态，且不调用 listCalendars', () => {
    let listed = 0
    const calendar = {
      ...complete,
      listCalendars: async () => { listed += 1; return { groups: [] } },
      getStatus: () => ({ bridge: { state: 'stopped' }, defaultCalendarId: 'cal-default' }),
    }
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: calendar })).inspect('darwin'))
      .toMatchObject({ status: 'ready', supportedPlatform: true, bridgeState: 'stopped', defaultCalendarId: 'cal-default' })
    expect(listed).toBe(0)
  })

  it('读取桥接状态抛错时仍按接口齐全给出 ready', () => {
    const calendar = { ...complete, getStatus: () => { throw new Error('bridge down') } }
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: calendar })).inspect('darwin'))
      .toEqual({ status: 'ready', supportedPlatform: true })
  })
})
