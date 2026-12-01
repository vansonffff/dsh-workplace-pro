import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { WorkspaceRegistryFace } from './dirs-store.ts';
import type { ProjectBoardSnapshot } from './project-board-types.ts';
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
    constructor(ctx: Context, registry: WorkspaceRegistryFace);
    private controller;
    private roles;
    private workspace;
    private projections;
    private model;
    private folder;
    read(workspaceId: string, selected?: string, includeModels?: boolean): Promise<ProjectBoardSnapshot>;
    change(workspaceId: string, path: string, input: {
        [key: string]: unknown;
    }): Promise<{
        sessionId?: string;
    }>;
    delegate(agent: Agent, request: Omit<LaunchRequest, 'source'> & {
        brief: string;
    }, signal: AbortSignal): Promise<string>;
    private launch;
    private launchOnce;
}
export {};
