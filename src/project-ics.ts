import { localDateTime } from './local-time.ts'

export interface IcsEventInput {
  id: string
  title: string
  date: string
  time?: string
  notes?: string
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function formatUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}`
    + `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
}

function compactDate(date: string): string {
  return date.replace(/-/g, '')
}

function nextDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y!, m! - 1, d! + 1))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`
}

/**
 * 将项目日程列表导出为标准 RFC 5545 `.ics` 文本（零外部依赖，全平台可用）。
 * 双击生成的文件即可导入 Apple 日历、Outlook、Google Calendar 等任意日历客户端。
 */
export function formatIcsCalendar(
  events: readonly IcsEventInput[],
  calendarName = 'DSH 项目日程',
  now = new Date(),
  timeZone?: string,
): string {
  const stamp = formatUtcStamp(now)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//dsh-workplace-pro//Project Calendar//CN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ]
  for (const event of events) {
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${escapeIcsText(event.id)}@dsh-workplace-pro`)
    lines.push(`DTSTAMP:${stamp}`)
    if (event.time) {
      const startIso = localDateTime(event.date, event.time, timeZone).iso
      const startMs = Date.parse(startIso)
      const endMs = startMs + 3_600_000
      lines.push(`DTSTART:${formatUtcStamp(new Date(startMs))}`)
      lines.push(`DTEND:${formatUtcStamp(new Date(endMs))}`)
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate(event.date)}`)
      lines.push(`DTEND;VALUE=DATE:${nextDate(event.date)}`)
    }
    lines.push(`SUMMARY:${escapeIcsText(event.title)}`)
    if (event.notes) lines.push(`DESCRIPTION:${escapeIcsText(event.notes)}`)
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR', '')
  return lines.join('\r\n')
}
