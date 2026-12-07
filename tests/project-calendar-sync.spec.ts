import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it } from 'vitest'
import { ProjectCalendarSync } from '../src/project-calendar-sync.ts'
import { formatIcsCalendar } from '../src/project-ics.ts'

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

describe('Apple 日历静态探测与多后端', () => {
  it('非 macOS 直接降级为 ics-only，不查私有日历服务', () => {
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: complete })).inspect('win32'))
      .toMatchObject({ status: 'unsupported-os', supportedPlatform: false, activeBackend: 'ics-only', icsSupported: true })
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: complete })).inspect('linux'))
      .toMatchObject({ status: 'unsupported-os', supportedPlatform: false, activeBackend: 'ics-only', icsSupported: true })
  })

  it('macOS 未挂载扩展时标记未安装并兜底 ics-only', () => {
    expect(new ProjectCalendarSync(ctxOf()).inspect('darwin'))
      .toMatchObject({ status: 'not-installed', supportedPlatform: true, activeBackend: 'ics-only', icsSupported: true })
  })

  it('检测到标准日历 MCP 时识别 mcp 后端', () => {
    const tools = { schemas: () => [{ name: 'mcp__google_calendar__create_event' }] }
    expect(new ProjectCalendarSync(ctxOf({ tools })).inspect('linux'))
      .toMatchObject({ status: 'unsupported-os', activeBackend: 'mcp', mcpServer: 'google_calendar', icsSupported: true })
  })

  it('接口不齐时标记 incomplete，不当作可用', () => {
    const { createEvent: _omit, ...incomplete } = complete
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: incomplete })).inspect('darwin'))
      .toMatchObject({ status: 'incomplete', supportedPlatform: true, activeBackend: 'ics-only' })
  })

  it('接口齐全时同步读取桥接状态，且不调用 listCalendars', () => {
    let listed = 0
    const calendar = {
      ...complete,
      listCalendars: async () => { listed += 1; return { groups: [] } },
      getStatus: () => ({ bridge: { state: 'stopped' }, defaultCalendarId: 'cal-default' }),
    }
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: calendar })).inspect('darwin'))
      .toMatchObject({ status: 'ready', supportedPlatform: true, activeBackend: 'apple-calendar-plugin', bridgeState: 'stopped', defaultCalendarId: 'cal-default' })
    expect(listed).toBe(0)
  })

  it('读取桥接状态抛错时仍按接口齐全给出 ready', () => {
    const calendar = { ...complete, getStatus: () => { throw new Error('bridge down') } }
    expect(new ProjectCalendarSync(ctxOf({ appleCalendar: calendar })).inspect('darwin'))
      .toMatchObject({ status: 'ready', supportedPlatform: true, activeBackend: 'apple-calendar-plugin' })
  })

  it('formatIcsCalendar 生成符合 RFC 5545 的全天与定时日程文本', () => {
    const text = formatIcsCalendar([
      { id: 'ev-1', title: '债权人会议;第一次,主会场', date: '2026-12-20' },
      { id: 'ev-2', title: '合议庭沟通', date: '2026-12-21', time: '09:30', notes: '第一行\n第二行' },
    ], '测试项目', new Date('2026-12-07T00:00:00Z'), 'Asia/Shanghai')
    expect(text).toContain('BEGIN:VCALENDAR\r\nVERSION:2.0')
    expect(text).toContain('DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221')
    expect(text).toContain('SUMMARY:债权人会议\\;第一次\\,主会场')
    expect(text).toContain('DTSTART:20261221T013000Z\r\nDTEND:20261221T023000Z')
    expect(text).toContain('DESCRIPTION:第一行\\n第二行')
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })
})
