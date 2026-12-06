import type { createProjectBoardApi } from './api.ts';
import type { ClientWorkspaceView } from './context.ts';
type ProjectApi = ReturnType<typeof createProjectBoardApi>;
export declare function ProjectOrchestrationSettings({ api, workspace }: {
    api: ProjectApi;
    workspace: ClientWorkspaceView;
}): import("react").JSX.Element;
export {};
