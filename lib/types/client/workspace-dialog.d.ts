/**
 * The 管理工作区 dialog: the unified workspace-configuration surface of
 * dsh-workplace-pro (merged 2026-10).
 *
 * 项目与目录管理项目模式和附加可写目录，规则与技能承接工作区配置，
 * 编排与执行器管理项目策略及工作区专家模板。
 *
 * 模块开关位于插件设置页。停用模块的 tab 显示提示，已保存的数据保留。
 *
 * Face: the plugin's own popup (rendered into `document.body`, closed by
 * Escape / outside click / the close button). The profile panels keep their
 * own overlay dialogs (子代理编辑 / 注入预览) on top of this one.
 * @module dsh-workplace-pro/client/workspace-dialog
 */
import { type ReactNode } from 'react';
import type { createProjectBoardApi, SpacesApi } from './api.ts';
import type { ClientWorkspacesService, ClientWorkspaceView } from './context.ts';
/** The profile half's client face, resolved by the caller (Remote may be absent). */
export interface ProfileBridge {
    /** `ctx.remote.workspaceProfile`, or `undefined` when no Gateway is mounted. */
    getRemote(): any;
    /** The client locale service. */
    locale: any;
}
/** The dialog's injected face. */
export interface WorkspaceDialogProps {
    /** The workspace whose 「…」 menu was clicked. */
    workspace: ClientWorkspaceView;
    api: SpacesApi;
    projectApi?: ReturnType<typeof createProjectBoardApi>;
    workspaces: ClientWorkspacesService;
    profile: ProfileBridge;
    /** Close the dialog. */
    onClose(): void;
}
/**
 * The manage-dialog body.
 * @param props - the workspace, the dirs API, the workspaces service, the profile bridge, and the close callback.
 */
export declare function WorkspaceDialog(props: WorkspaceDialogProps): ReactNode;
