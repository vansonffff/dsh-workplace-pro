/**
 * 同步日程与任务时的本地时间与时区。
 *
 * 同步曾把 `Asia/Shanghai` 与 `+08:00` 写死，非东八区用户同步出去的时间会整体偏移。
 * 这里统一取系统时区，并按目标日期算出那一刻的真实偏移（含夏令时）。
 */

/** 当前系统时区；拿不到时退回 UTC。 */
export function resolveSystemTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** 某一时刻在指定时区的 UTC 偏移（分钟）。 */
export function offsetMinutesAt(instant: Date, timeZone = resolveSystemTimeZone()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant)
  const read = (type: string): number => Number(parts.find(part => part.type === type)?.value ?? '0')
  const asUtc = Date.UTC(read('year'), read('month') - 1, read('day'), read('hour'), read('minute'), read('second'))
  return Math.round((asUtc - instant.getTime()) / 60_000)
}

/** 分钟偏移格式化为 `+08:00` / `-05:00` / `+00:00`。 */
export function formatOffset(minutes: number): string {
  const abs = Math.abs(minutes)
  const sign = minutes < 0 ? '-' : '+'
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`
}

/** 本地墙上时间（日期 + 可选时刻）在该日期的真实 UTC 偏移（分钟）。 */
export function localOffsetMinutes(date: string, time = '00:00', timeZone = resolveSystemTimeZone()): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const clock = /^(\d{2}):(\d{2})/.exec(time)
  const wall = match && clock
    ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(clock[1]), Number(clock[2]))
    : Date.parse(`${date}T${time}:00Z`)
  const guess = Number.isFinite(wall) ? wall : Date.now()
  // 先按墙上时间当 UTC 估一次偏移，再用该偏移回推实际时刻，跨夏令时也能取到那一侧。
  const first = offsetMinutesAt(new Date(guess), timeZone)
  return offsetMinutesAt(new Date(guess - first * 60_000), timeZone)
}

/**
 * 交给日历/滴答接口的本地时间与偏移。
 * @param date `YYYY-MM-DD`
 * @param time `HH:mm`，缺省为零点
 */
export function localDateTime(date: string, time = '00:00', timeZone = resolveSystemTimeZone()): { iso: string; timeZone: string } {
  return { iso: `${date}T${time}:00${formatOffset(localOffsetMinutes(date, time, timeZone))}`, timeZone }
}
