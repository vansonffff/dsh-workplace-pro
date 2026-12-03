import type { Context } from '@deepseek-ai/cordis';
import type { ProjectCalendarEvent } from './project-board-types.ts';
export declare class ProjectCalendarSync {
    private readonly ctx;
    private running;
    constructor(ctx: Context);
    private service;
    available(): boolean;
    targets(): Promise<{
        id: string;
        label: string;
    }[]>;
    sync(projectId: string, event: ProjectCalendarEvent, calendarId: string): Promise<string>;
}
