import type { Context } from '@deepseek-ai/cordis';
import type { ProjectCalendarEvent } from './project-board-types.ts';
export type CalendarBackendKind = 'apple-calendar-plugin' | 'mcp' | 'ics-only';
export interface CalendarInspection {
    status: 'unsupported-os' | 'not-installed' | 'incomplete' | 'ready' | 'error';
    supportedPlatform: boolean;
    activeBackend?: CalendarBackendKind;
    mcpServer?: string;
    icsSupported?: boolean;
    bridgeState?: string;
    defaultCalendarId?: string | null;
}
export declare class ProjectCalendarSync {
    private readonly ctx;
    private running;
    constructor(ctx: Context);
    private service;
    /** 只读桥接状态，打开设置页时不启动 EventKit 或请求日历权限。 */
    inspect(platform?: NodeJS.Platform): CalendarInspection;
    available(): boolean;
    targets(): Promise<{
        id: string;
        label: string;
    }[]>;
    sync(projectId: string, event: ProjectCalendarEvent, calendarId: string): Promise<string>;
}
