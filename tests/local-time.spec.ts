import { describe, expect, it } from 'vitest'
import { formatOffset, localDateTime, localOffsetMinutes, offsetMinutesAt, resolveSystemTimeZone } from '../src/local-time.ts'

describe('本地时区工具', () => {
  it('分钟偏移格式化为 ±HH:MM', () => {
    expect(formatOffset(480)).toBe('+08:00')
    expect(formatOffset(-300)).toBe('-05:00')
    expect(formatOffset(0)).toBe('+00:00')
    expect(formatOffset(330)).toBe('+05:30')
    expect(formatOffset(-210)).toBe('-03:30')
  })

  it('无夏令时的时区偏移不随日期变化', () => {
    expect(localOffsetMinutes('2026-01-15', '09:00', 'Asia/Shanghai')).toBe(480)
    expect(localOffsetMinutes('2026-07-15', '09:00', 'Asia/Shanghai')).toBe(480)
    expect(localOffsetMinutes('2026-07-15', '00:00', 'UTC')).toBe(0)
  })

  it('跟随目标日期的夏令时取真实偏移', () => {
    expect(localOffsetMinutes('2026-01-15', '09:00', 'America/New_York')).toBe(-300)
    expect(localOffsetMinutes('2026-07-15', '09:00', 'America/New_York')).toBe(-240)
    expect(localDateTime('2026-07-15', '09:30', 'America/New_York').iso).toBe('2026-07-15T09:30:00-04:00')
  })

  it('拼出可直接交给日历与滴答接口的本地时间', () => {
    expect(localDateTime('2026-12-07', '00:00', 'Asia/Shanghai'))
      .toEqual({ iso: '2026-12-07T00:00:00+08:00', timeZone: 'Asia/Shanghai' })
    expect(localDateTime('2026-12-07', '09:30', 'Europe/Berlin').iso).toBe('2026-12-07T09:30:00+01:00')
  })

  it('系统时区非空，且按该时区算出的偏移与 Date 一致', () => {
    const zone = resolveSystemTimeZone()
    expect(zone.length).toBeGreaterThan(0)
    const instant = new Date('2026-12-07T00:00:00Z')
    // Subtract from zero so the expected UTC offset is +0 rather than -0.
    expect(offsetMinutesAt(instant, zone)).toBe(0 - instant.getTimezoneOffset())
    expect(localDateTime('2026-12-07').timeZone).toBe(zone)
  })
})
