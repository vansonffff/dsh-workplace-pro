import type { ClientSlotsService } from './context.ts';
export interface FolderSplitSelection {
    workspaceId: string;
    storageKey: string;
    path: string;
    sessions: {
        id: string;
        title: string;
    }[];
    /** 左栏必有会话；右栏为 `null` 即空白新建态——单会话也能开双列。 */
    pair: [string, string | null];
}
/** 直接打开某一栏时选中的会话（工作台「右栏对照」等一級入口用）。 */
export interface SplitShowOptions {
    /** 显式指定右栏会话；`null` 表示右栏空白态。 */
    secondaryId?: string | null;
}
/**
 * 双列面板对外的三个动作。全部可选：宿主缺少某个能力时对应按钮不渲染，
 * 面板本身仍可切换两侧会话。
 */
export interface SplitPanelActions {
    /** 在指定项目目录下新建会话，完成后挂载到本栏。 */
    createSession?(workspaceId: string, path: string): Promise<{
        id: string;
        title: string;
    }>;
    /** 单栏全屏：把该会话交回产品的主会话视图。 */
    openSingle?(sessionId: string): void;
    /** 1B 跨会话交接：把源会话交接成新会话并挂到对侧栏。 */
    handoffToPane?(sourceSessionId: string, workspaceId: string, path: string): Promise<{
        id: string;
        title: string;
        draftPrompt?: string;
    } | undefined>;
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
        facets?: {
            conversation: true;
        };
    }): SplitSessionReference;
}
export declare function mountFolderSplit(slots: ClientSlotsService, layout: SplitLayout, sessions: SplitSessionService, actions?: SplitPanelActions): {
    show(workspaceId: string, path: string, records: FolderSplitSelection["sessions"], currentId: string, options?: SplitShowOptions): void;
    dispose(): void;
};
