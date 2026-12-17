/**
 * 共享的「交接会话」弹窗：新会话标题 + 目标模型 + 补充说明 + 保存纪要 / 立即发送。
 *
 * 从 `project-board.tsx` 抽出，供「高级接续选项…」与会话面板共用；提交只走调用方给的
 * `handoff`（宿主生成纪要、建会话、可选切模型）。
 */
import { type ReactNode } from 'react';
import type { ProjectModelRoute } from '../project-board-types.ts';
import type { createProjectBoardApi } from './api.ts';
/** 会话交接入参（与宿主 folder-sessions 接口一致）。 */
export interface HandoffSessionInput {
    sourceSessionId: string;
    title?: string;
    route?: ProjectModelRoute;
    note?: string;
    saveFile?: boolean;
    autoSend?: boolean;
}
/** 由调用方接管「建会话并打开新会话」的交接函数。 */
export type HandoffSessionFn = (workspaceId: string, path: string, input: HandoffSessionInput) => Promise<{
    sessionId: string;
    title?: string;
    draftPrompt?: string;
    handoffFile?: string;
}>;
/** 模型选项的取值编码：`provider + NUL + model`，避免两个字段互相包含时撞车。 */
export declare const routeKey: (provider: string, model: string) => string;
export declare function errorMessage(error: unknown): string;
/**
 * 交接弹窗：新会话标题 + 目标模型 + 补充说明 + 「保存纪要」「立即发送」两个开关。
 *
 * 模型清单在打开时按需再读一次带 models 的快照——项目总览的常驻轮询不带模型。
 */
export declare function HandoffModal({ api, workspaceId, folder, path, source, handoff, close, done }: {
    api: ReturnType<typeof createProjectBoardApi>;
    workspaceId: string;
    folder: string;
    path: string;
    source: {
        id: string;
        title: string;
    };
    handoff: HandoffSessionFn;
    close(): void;
    done(): void;
}): ReactNode;
