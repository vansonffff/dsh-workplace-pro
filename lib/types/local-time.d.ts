/**
 * 同步日程与任务时的本地时间与时区。
 *
 * 同步曾把 `Asia/Shanghai` 与 `+08:00` 写死，非东八区用户同步出去的时间会整体偏移。
 * 这里统一取系统时区，并按目标日期算出那一刻的真实偏移（含夏令时）。
 */
/** 当前系统时区；拿不到时退回 UTC。 */
export declare function resolveSystemTimeZone(): string;
/** 某一时刻在指定时区的 UTC 偏移（分钟）。 */
export declare function offsetMinutesAt(instant: Date, timeZone?: string): number;
/** 分钟偏移格式化为 `+08:00` / `-05:00` / `+00:00`。 */
export declare function formatOffset(minutes: number): string;
/** 本地墙上时间（日期 + 可选时刻）在该日期的真实 UTC 偏移（分钟）。 */
export declare function localOffsetMinutes(date: string, time?: string, timeZone?: string): number;
/**
 * 交给日历/滴答接口的本地时间与偏移。
 * @param date `YYYY-MM-DD`
 * @param time `HH:mm`，缺省为零点
 */
export declare function localDateTime(date: string, time?: string, timeZone?: string): {
    iso: string;
    timeZone: string;
};
