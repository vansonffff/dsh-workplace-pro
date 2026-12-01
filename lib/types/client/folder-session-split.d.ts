import type { ClientSlotsService } from './context.ts';
export interface FolderSplitSelection {
    storageKey: string;
    path: string;
    sessions: {
        id: string;
        title: string;
    }[];
    pair: [string, string];
}
export interface SplitLayout {
    selectPanel(id: string | null): void;
    panelInfo: {
        getSnapshot(): {
            activePanelId: string | null;
        };
    };
}
export interface SplitSessionReference {
    binding: unknown;
    ready: Promise<unknown>;
    release(): void;
}
export interface SplitSessionService {
    retain(id: string, options: {
        source: string;
    }): SplitSessionReference;
}
export declare function mountFolderSplit(slots: ClientSlotsService, layout: SplitLayout, sessions: SplitSessionService): {
    show(workspaceId: string, path: string, records: FolderSplitSelection["sessions"], currentId: string): void;
    dispose(): void;
};
