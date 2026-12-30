import { type caseViews } from './project-cases.ts';
import { type ReactNode } from 'react';
import type { ProjectBoardFolder, ProjectModelRoute, ProjectTask } from '../project-board-types.ts';
import type { createProjectBoardApi } from './api.ts';
import type { ClientSlotsService, ClientWorkspacesService, ClientWorkspaceView } from './context.ts';
import type { SplitLayout } from './folder-session-split.tsx';
import type { FolderSessionNavigation } from './folder-sessions.tsx';
export type ProjectBoardVariant = 'panel' | 'embedded';
export declare const projectFolderStorageKey: (workspaceId: string) => string;
type SessionsSnapshot = {
    byId: Record<string, {
        displayTitle?: string;
        updatedAt?: number;
        running?: boolean;
        cwd?: string;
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
    cases?: ReturnType<typeof caseViews>;
    insertCaseDraft?(sessionId: string, prompt: string): boolean;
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
    /** 一级入口：直接以项目会话列表唤起双列面板（`secondaryId` 可强制指定右栏）。 */
    openSplit?(workspaceId: string, path: string, sessions: {
        id: string;
        title: string;
    }[], currentId: string, options?: {
        secondaryId?: string | null;
    }): void;
    /** 跨会话交接：把源会话交接成同项目的新会话（弹窗提交，草稿与打开由宿主侧接管）。 */
    handoffSession?(workspaceId: string, path: string, input: {
        sourceSessionId: string;
        title?: string;
        route?: ProjectModelRoute;
        note?: string;
        saveFile?: boolean;
        autoSend?: boolean;
    }): Promise<{
        sessionId: string;
        title?: string;
        draftPrompt?: string;
        handoffFile?: string;
    }>;
}
export declare function projectForPath(folders: ProjectBoardFolder[], path: string): ProjectBoardFolder | undefined;
export declare function mountProjectBoard(slots: ClientSlotsService, layout: SplitLayout, services: Services): {
    show(workspaceId: string, path: string): void;
    dispose(): void;
};
export {};
