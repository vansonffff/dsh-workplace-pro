/**
 * The 管理工作区 dialog: the unified workspace-configuration surface of
 * dsh-workplace-pro (merged 2026-10).
 *
 * One dialog, four horizontal tabs (Design System 4.0 §0.7: transparent tab
 * strip, active = text state + accent underline, the strip's bottom rule is
 * the header/content divider):
 *
 *   目录      — the multi-root half: the workspace's own path plus its
 *               additional writable directories (add via the in-page
 *               FolderPicker, remove per row).
 *   配置/技能/子智能体 — the Workspace Composition half (the former
 *               dsh-workspace-profile settings section), pinned to this
 *               dialog's workspace (`fixedWorkspaceId`) with the dialog's tab
 *               strip driving `controlledTab`.
 *
 * The dialog is also where the two feature switches live: the header's `⋯`
 * menu (页面级维护 → Header ⋯, §4.4) toggles `features.profile` /
 * `features.multiProject` through the host's volatile config — applied live,
 * no restart. A disabled module's tab shows a notice instead of its content;
 * the stored configuration is never touched by the switch.
 *
 * Face: the plugin's own popup (rendered into `document.body`, closed by
 * Escape / outside click / the close button). The profile panels keep their
 * own overlay dialogs (子代理编辑 / 注入预览) on top of this one.
 * @module dsh-workplace-pro/client/workspace-dialog
 */
import { type ReactNode } from 'react';
import type { SpacesApi } from './api.ts';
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
