import { type WorkspaceProjectMode } from '../project-board-types.ts';
import { createProjectBoardApi } from './api.ts';
import type { ClientWorkspaceView } from './context.ts';
export declare function ProjectModeButtons({ value, busy, select }: {
    value: WorkspaceProjectMode | null;
    busy: boolean;
    select(mode: WorkspaceProjectMode): void;
}): import("react").JSX.Element;
export declare function ProjectDirectorySettings({ api, workspace, onModeChanged }: {
    api: ReturnType<typeof createProjectBoardApi>;
    workspace: ClientWorkspaceView;
    onModeChanged?(): void;
}): import("react").JSX.Element;
