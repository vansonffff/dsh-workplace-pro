/**
 * 右上角会话面板「新建与接续」分栏（方案 2A）。
 *
 * 顶部 28px 分段控制选择「空白对话 / 接续当前会话」（默认空白，接续须显式切换）；下方按
 * 「内置与当前模型」「外部 CLI 运行时」两组列出快捷执行器，行结构复用宿主
 * `[data-session-panel-row]` 的原生行样式；外部 CLI 可点 `›` 原地展开模型子项。
 * 底部是「高级接续选项…」（共享 HandoffModal，渲染到 body Portal）与「双列对照」。
 */
import { type ReactNode } from 'react';
import type { createProjectBoardApi, createSpacesApi } from './api.ts';
import type { ClientSlotsService, ClientWorkspaceView } from './context.ts';
import { type HandoffSessionInput } from './handoff-modal.tsx';
export declare const SESSION_HANDOFF_SECTION_ID = "dsh-workplace-pro.session-handoff";
export declare const SESSION_HANDOFF_SECTION_ORDER = 20;
export declare const SESSION_HANDOFF_SECTION_LABEL = "\u65B0\u5EFA\u4E0E\u63A5\u7EED";
/** 运行时额度快照最小结构（来自可选 `remote.runtimeBridge` 服务）。 */
export interface RuntimeQuotaWindowLite {
    remainingPercent?: number | null;
    windowDurationMins?: number;
}
export interface RuntimeQuotaSnapshotLite {
    runtimeId?: string;
    status?: string;
    windows?: readonly RuntimeQuotaWindowLite[];
}
export interface RuntimeQuotaRemote {
    quota(runtimeId: string, forceRefresh?: boolean): Promise<unknown>;
}
export interface RuntimeQuotaSource {
    getSnapshot(): RuntimeQuotaRemote | undefined;
    subscribe(listener: () => void): () => void;
}
/** 工作区列表源（`ctx.workspaces.list`）。 */
export interface ClientWorkspaceListSource {
    getSnapshot(): {
        items: readonly ClientWorkspaceView[];
    };
    subscribe(listener: () => void): () => void;
}
/** 会话列表源（`ctx.sessions.list`）；`projectionsBySession` 只在部分宿主里带完整投影。 */
export interface SessionListSource {
    getSnapshot(): {
        byId: Record<string, {
            displayTitle?: string;
            cwd?: string;
        } | undefined>;
        projectionsBySession?: Record<string, {
            values?: {
                modelSelection?: {
                    next?: {
                        provider?: string;
                        model?: string;
                    } | null;
                };
            };
        } | undefined>;
    };
    subscribe(listener: () => void): () => void;
}
/** 会话面板分栏可用的客户端服务。 */
export interface SessionPanelHandoffServices {
    api: ReturnType<typeof createProjectBoardApi>;
    changeFolderSession: ReturnType<typeof createSpacesApi>['changeFolderSession'];
    workspaces: ClientWorkspaceListSource;
    sessions?: SessionListSource;
    openSession(id: string): void;
    fillDraftPrompt(sessionId: string, prompt: string): boolean;
    openSplit?(workspaceId: string, path: string, sessions: {
        id: string;
        title: string;
    }[], currentId: string): void;
    openWorkspace?(sessionId: string): void;
    runtimeQuota?: RuntimeQuotaSource;
}
/** 宿主会话面板传给 section body 的 owner props + 注入的 `sessionId`。 */
export interface SessionPanelHandoffSlotProps {
    sessionId: string;
    presentation?: 'docked' | 'overlay';
    dismissOverlay?: () => void;
}
/** 将额度快照压缩为无重置时间的轻量单行提示（5h + 周）。 */
export declare function formatInlineQuota(snapshot?: RuntimeQuotaSnapshotLite): {
    text: string;
    tone: 'normal' | 'low' | 'critical';
} | undefined;
interface HandoffModalRequest {
    api: ReturnType<typeof createProjectBoardApi>;
    workspaceId: string;
    folder: string;
    path: string;
    source: {
        id: string;
        title: string;
    };
    handoff: (workspaceId: string, path: string, input: HandoffSessionInput) => Promise<{
        sessionId: string;
        title?: string;
        draftPrompt?: string;
        handoffFile?: string;
    }>;
}
/** 分栏组件本体（导出以便单测直接渲染；正常经 `mountSessionPanelHandoff` 挂载）。 */
export declare function SessionPanelHandoffView({ sessionId, presentation, dismissOverlay, services, openHandoffModal, }: SessionPanelHandoffSlotProps & {
    services: SessionPanelHandoffServices;
    openHandoffModal?: (req: HandoffModalRequest) => void;
}): ReactNode;
/**
 * 注册会话面板分栏；关闭 multiProject 时由上层 disposer 完整卸载。
 */
export declare function mountSessionPanelHandoff(slots: ClientSlotsService, services: SessionPanelHandoffServices): () => void;
export {};
