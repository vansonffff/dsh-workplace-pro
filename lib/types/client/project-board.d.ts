import { type ReactNode } from 'react';
import type { ProjectBoardFolder, ProjectTask } from '../project-board-types.ts';
import type { createProjectBoardApi } from './api.ts';
import type { ClientSlotsService, ClientWorkspacesService, ClientWorkspaceView } from './context.ts';
import type { SplitLayout } from './folder-session-split.tsx';
import type { FolderSessionNavigation } from './folder-sessions.tsx';
export declare const projectFolderStorageKey: (workspaceId: string) => string;
type SessionsSnapshot = {
    byId: Record<string, {
        displayTitle?: string;
        updatedAt?: number;
        running?: boolean;
        retainedBy?: {
            mainView?: number;
        };
    } | undefined>;
};
interface SessionList {
    getSnapshot(): SessionsSnapshot;
    subscribe(listener: () => void): () => void;
}
interface Services {
    api: ReturnType<typeof createProjectBoardApi>;
    workspaces: ClientWorkspacesService['list'];
    sessions?: SessionList;
    status?: FolderSessionNavigation['status'];
    openSession(id: string): void;
    unlinkSession?(workspaceId: string, path: string, id: string): Promise<void>;
    openChild?(child: NonNullable<ProjectTask['child']>): void;
    openFile?(workspace: ClientWorkspaceView, project: ProjectBoardFolder, path: string, signal: AbortSignal): Promise<void>;
    renderFiles?(workspace: ClientWorkspaceView, project: ProjectBoardFolder, openFile: (path: string) => void): ReactNode;
    cancelPreview?(): void;
    manageWorkspace?(workspace: ClientWorkspaceView, returnFocus?: HTMLElement): void;
}
export declare function projectForPath(folders: ProjectBoardFolder[], path: string): ProjectBoardFolder | undefined;
export declare function mountProjectBoard(slots: ClientSlotsService, layout: SplitLayout, services: Services): {
    show(workspaceId: string, path: string): void;
    dispose(): void;
};
export {};
