import type { createProjectBoardApi, SpacesApi } from './api.ts';
import type { ClientWorkspaceView, ClientWorkspacesService } from './context.ts';
import { type ProfileBridge } from './workspace-dialog.tsx';
/** The injected block's identity (idempotent per-popup injection). */
export declare const MENU_ACTIONS_SELECTOR = "[data-dsh-codex-project-menu-actions]";
/** The 管理工作区 row (kept for tests and direct queries). */
export declare const MENU_MANAGE_SELECTOR = "[data-dsh-codex-project-menu-manage]";
/** The 打开本地目录 row. */
export declare const MENU_OPEN_DIRECTORY_SELECTOR = "[data-dsh-codex-project-menu-open-directory]";
/** The dialog host's identity (one dialog at a time). */
export declare const DIALOG_SELECTOR = "[data-dsh-codex-project-dialog]";
/**
 * Mount the 「…」 menu injection (打开本地目录 + 管理工作区) and its manage
 * dialog.
 * @param deps - the workspaces service (identity), the spaces API, and the
 *   profile bridge the dialog needs for the 配置/技能/子智能体 tabs.
 * @returns the shared dialog opener and the disposer.
 */
export declare function mountWorkspaceMenuManageEntry(deps: {
    workspaces: ClientWorkspacesService;
    api: SpacesApi;
    projectApi?: ReturnType<typeof createProjectBoardApi>;
    profile: ProfileBridge;
}): {
    openDialog(workspace: ClientWorkspaceView, returnFocus?: HTMLElement): void;
    dispose(): void;
};
