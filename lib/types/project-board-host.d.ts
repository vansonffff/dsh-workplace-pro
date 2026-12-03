import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectActivity, ProjectBoardSnapshot, ProjectCalendarEvent, ProjectFile, ProjectSyncResult } from './project-board-types.ts';
type Route = {
    provider: string;
    model: string;
};
type LaunchRequest = {
    id: string;
    title: string;
    source: 'manual' | 'delegated';
    route?: Route;
    brief?: string;
    targetSessionId?: string;
};
export declare class ProjectBoardHost {
    private readonly ctx;
    private readonly registry;
    private launching;
    private calendar;
    private dida;
    constructor(ctx: Context, registry: WorkspaceRegistryFace);
    private controller;
    private roles;
    private workspace;
    private projections;
    private model;
    private folder;
    read(workspaceId: string, selected?: string, includeModels?: boolean): Promise<ProjectBoardSnapshot>;
    detail(workspaceId: string, projectId: string, directory?: string): Promise<{
        events: ProjectCalendarEvent[];
        activity: ProjectActivity[];
        files: ProjectFile[];
        fileError: string | undefined;
        canSyncCalendar: boolean;
        syncResults: ProjectSyncResult[];
        canSyncDida: boolean;
    }>;
    calendarTargets(workspaceId?: string, projectId?: string): Promise<{
        id: string;
        label: string;
    }[]>;
    private didaAgent;
    change(workspaceId: string, path: string, input: {
        [key: string]: unknown;
    }): Promise<{
        sessionId?: string;
        folder?: string;
    }>;
    delegate(agent: Agent, request: Omit<LaunchRequest, 'source'> & {
        brief: string;
    }, signal: AbortSignal): Promise<string>;
    private launch;
    private launchOnce;
}
export {};
