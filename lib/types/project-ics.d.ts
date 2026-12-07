export interface IcsEventInput {
    id: string;
    title: string;
    date: string;
    time?: string;
    notes?: string;
}
/**
 * 将项目日程列表导出为标准 RFC 5545 `.ics` 文本（零外部依赖，全平台可用）。
 * 双击生成的文件即可导入 Apple 日历、Outlook、Google Calendar 等任意日历客户端。
 */
export declare function formatIcsCalendar(events: readonly IcsEventInput[], calendarName?: string, now?: Date, timeZone?: string): string;
