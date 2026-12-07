import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Session } from '@deepseek-ai/dsh-session';
import type { SessionEvent } from '@deepseek-ai/dsh-session/types';
import { type UserMessage } from '@deepseek-ai/dsh-llm';
import type { WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectActivity, ProjectBoardSnapshot, ProjectCalendarEvent, ProjectFile, ProjectSyncResult } from './project-board-types.ts';
import type { ProjectLeadMode, ProjectModelRoute, ProjectOrchestration } from './project-board-types.ts';
type Route = ProjectModelRoute;
type LaunchRequest = {
    id: string;
    title: string;
    source: 'manual' | 'delegated';
    route?: Route;
    brief?: string;
    targetSessionId?: string;
    parentMainSessionId?: string;
    expectedArtifacts?: string[];
};
export declare class ProjectBoardHost {
    private readonly ctx;
    private readonly registry;
    private launching;
    private readonly delegatedTurns;
    private readonly flushing;
    private cachedRuntimes;
    private catalogRefreshAt;
    private catalogLoading?;
    private disposed;
    private calendar;
    private dida;
    constructor(ctx: Context, registry: WorkspaceRegistryFace, options?: {
        magpieGatewayEnabled?: () => boolean;
    });
    private controller;
    private refreshRuntimeCatalog;
    private roles;
    private workspace;
    dispose(): void;
    private activeLead;
    setLeadMode(sessionId: string, leadMode: ProjectLeadMode): void;
    leadPrompt(sessionId: string): string;
    private delegatedRequest;
    claimDelegatedMessage(session: Session, message: UserMessage): void;
    discardDelegatedMessage(session: Session, message: UserMessage): Promise<void>;
    sessionEvent(session: Session, event: SessionEvent): Promise<void>;
    private completeDelegation;
    flushCallbacks(agent: Agent): Promise<void>;
    private projections;
    private model;
    private folder;
    leadsSummary(): {
        [sessionId: string]: ProjectLeadMode;
    };
    read(workspaceId: string, selected?: string, includeModels?: boolean): Promise<ProjectBoardSnapshot>;
    detail(workspaceId: string, projectId: string, directory?: string): Promise<{
        events: ProjectCalendarEvent[];
        activity: ProjectActivity[];
        files: ProjectFile[];
        fileError: string | undefined;
        canSyncCalendar: boolean;
        syncResults: ProjectSyncResult[];
        canSyncDida: boolean;
        leadMode: ProjectLeadMode;
        confirmBeforeDispatch: boolean;
        autoCallback: boolean;
        defaultRoutes?: globalThis.Record<string, ProjectModelRoute>;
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
        orchestration?: ProjectOrchestration;
    }>;
    delegate(agent: Agent, request: Omit<LaunchRequest, 'source'> & {
        brief: string;
    }, signal: AbortSignal): Promise<string>;
    delegateWithRoute(agent: Agent, request: Omit<LaunchRequest, 'source'> & {
        brief: string;
    }, signal: AbortSignal): Promise<{
        sessionId: string;
        provider?: string;
        model?: string;
        reasoningEffort?: string;
    }>;
    private launch;
    private resolveDelegatedRoute;
    private selectDelegatedModel;
    private launchOnce;
}
export {};
