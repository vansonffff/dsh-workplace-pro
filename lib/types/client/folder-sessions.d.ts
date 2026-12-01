import { type ReactNode } from 'react';
import type { SpacesApi } from './api.ts';
import type { ClientWorkspacesService, SidebarTabStandardProps } from './context.ts';
import type { FolderSplitSelection } from './folder-session-split.tsx';
interface Status {
    running?: boolean;
    pendingInteraction?: unknown;
}
export interface FolderSessionNavigation {
    openSession(id: string): void;
    openHandoff?(id: string, file: string): void;
    openSplit?(workspaceId: string, path: string, sessions: FolderSplitSelection['sessions'], currentId: string): void;
    workspaceList: ClientWorkspacesService['list'];
    useSessions: SidebarTabStandardProps['useSessions'];
    status?: {
        subscribe(listener: () => void): () => void;
        getSnapshot(): ReadonlyMap<string, Status>;
    };
}
interface Props {
    api: SpacesApi;
    workspaceId: string;
    path: string;
    isWorkspaceRoot: boolean;
    currentSessionId: string;
    navigation: FolderSessionNavigation;
    onBack(): void;
}
export declare function FolderSessions({ api, workspaceId, path, isWorkspaceRoot, currentSessionId, navigation, onBack }: Props): ReactNode;
export {};
