import type { Context } from '@deepseek-ai/cordis'
import { projectEntries, saveProjectEntry } from './dirs-config.ts'
import { DirsStoreError } from './dirs-store.ts'
import { localDateTime } from './local-time.ts'
import type { ProjectCalendarEvent } from './project-board-types.ts'

interface CalendarEvent {
  id: string
  start: string
  notes?: string | null
}

interface CalendarWrite {
  title: string
  start: string
  end: string
  isAllDay: boolean
  calendarId: string
  timeZone: string
}

interface AppleCalendar {
  getStatus?(): { bridge?: { state?: string }; defaultCalendarId?: string | null }
  listCalendars(): Promise<{ groups: { source: { title: string }; calendars: { id: string; title: string; allowsContentModifications: boolean }[] }[] }>
  queryEvents(args: { start: string; end: string; calendarIds: string[] }): Promise<{ events: CalendarEvent[] }>
  getEvent(args: { id: string; occurrenceDate?: string }): Promise<{ event: CalendarEvent }>
  createEvent(args: CalendarWrite & { notes: string }): Promise<{ event: CalendarEvent }>
  updateEvent(args: CalendarWrite & { id: string; occurrenceDate?: string }): Promise<{ event: CalendarEvent }>
}

export interface CalendarInspection {
  status: 'unsupported-os' | 'not-installed' | 'incomplete' | 'ready' | 'error'
  supportedPlatform: boolean
  bridgeState?: string
  defaultCalendarId?: string | null
}

type Link = { id: string; start: string; end: string; externalId?: string }

export class ProjectCalendarSync {
  private running = new Set<string>()

  constructor(private readonly ctx: Context) {}

  private service(calendar = this.ctx.get('appleCalendar') as AppleCalendar | undefined): AppleCalendar | undefined {
    return calendar && [calendar.listCalendars, calendar.queryEvents, calendar.getEvent, calendar.createEvent, calendar.updateEvent]
      .every(method => typeof method === 'function') ? calendar : undefined
  }

  /** 只读桥接状态，打开设置页时不启动 EventKit 或请求日历权限。 */
  inspect(platform = process.platform): CalendarInspection {
    if (platform !== 'darwin') return { status: 'unsupported-os', supportedPlatform: false }
    try {
      const calendar = this.ctx.get('appleCalendar') as AppleCalendar | undefined
      if (!calendar) return { status: 'not-installed', supportedPlatform: true }
      if (!this.service(calendar)) return { status: 'incomplete', supportedPlatform: true }
      const result: CalendarInspection = { status: 'ready', supportedPlatform: true }
      try {
        const status = calendar.getStatus?.()
        if (typeof status?.bridge?.state === 'string') result.bridgeState = status.bridge.state
        if (status?.defaultCalendarId === null || typeof status?.defaultCalendarId === 'string') {
          result.defaultCalendarId = status.defaultCalendarId
        }
      } catch { /* 可选元数据读取失败不影响接口齐全的结论。 */ }
      return result
    } catch {
      return { status: 'error', supportedPlatform: true }
    }
  }

  available(): boolean { return this.service() !== undefined }

  async targets() {
    const calendar = this.service()
    if (!calendar) throw new DirsStoreError('invalid', 'Apple 日历插件或连接不可用')
    const { groups } = await calendar.listCalendars()
    return groups.flatMap(({ source, calendars }) => calendars.filter(row => row.allowsContentModifications)
      .map(row => ({ id: row.id, label: `${row.title} · ${source.title}` })))
  }

  async sync(projectId: string, event: ProjectCalendarEvent, calendarId: string): Promise<string> {
    const calendar = this.service()
    if (!calendar) throw new DirsStoreError('invalid', 'Apple 日历连接不可用')
    const id = JSON.stringify([event.id, calendarId])
    const lock = JSON.stringify([projectId, id])
    if (this.running.has(lock)) throw new DirsStoreError('conflict', '该日程正在同步')
    this.running.add(lock)
    try {
      const target = (await this.targets()).find(target => target.id === calendarId)
      if (!target) throw new DirsStoreError('forbidden', '请选择可写的日历')
      const { iso: start, timeZone } = localDateTime(event.date, event.time ?? '00:00')
      const end = new Date(Date.parse(start) + (event.time ? 3_600_000 : 86_400_000)).toISOString()
      const args = { title: event.title, start, end, calendarId, isAllDay: !event.time, timeZone }
      const marker = `DSH 项目日程 ${projectId}/${event.id}`
      const links = projectEntries<Link>(projectId, 'calendar-link')
      const link = links.find(row => row.id === id)
      let existing: CalendarEvent | undefined
      if (link?.externalId) {
        existing = (await calendar.getEvent({ id: link.externalId })).event
        if (existing?.notes?.includes(marker) !== true) throw new DirsStoreError('conflict', '外部日程的关联已变化，请先核对日历')
      } else if (link) {
        const matches = (await calendar.queryEvents({ start: link.start, end: link.end, calendarIds: [calendarId] })).events
          .filter(row => row.notes?.includes(marker))
        if (matches.length !== 1) throw new DirsStoreError('conflict', '上次同步结果待核对，请检查目标日历')
        existing = matches[0]
      }

      // 创建前留痕。响应丢失时，下一次先在原时间范围查找标记。
      if (!existing) saveProjectEntry(projectId, 'calendar-link', { id, start, end } satisfies Link)
      const result = existing
        ? await calendar.updateEvent({ ...args, id: existing.id, occurrenceDate: existing.start })
        : await calendar.createEvent({ ...args, notes: marker })
      if (!result.event?.id) throw new DirsStoreError('conflict', '未收到可核对的外部日程标识')
      saveProjectEntry(projectId, 'calendar-link', { id, start, end, externalId: result.event.id } satisfies Link)
      return target.label
    } finally {
      this.running.delete(lock)
    }
  }
}
