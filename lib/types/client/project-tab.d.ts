/**
 * 项目文件夹 tab (registered into better-sidebar): a FILE-TREE-ONLY panel of
 * the project anchored at the current session's cwd — the main workspace root
 * plus every shared additional dir (cross-drive). It mirrors the better-sidebar
 * Files-tab explorer look: a toolbar with a file-name SEARCH box + refresh +
 * upload-files + upload-folder, above a lazy directory tree whose folder rows
 * expand in place and whose file rows open their preview in a SEPARATE sidebar
 * tab (the plugin's `codex-project:file` tab, which reads through the plugin's
 * multi-root routes — so cross-drive shared dirs preview fine). No inline
 * preview/editor pane lives in this tab; clicking a file hands it to
 * `openPreview`. The search box runs a debounced recursive file-name search
 * over the project roots and shows a flat result list (each opens the preview
 * tab); uploads write files/folders into the project's main root via the
 * plugin's fenced /upload route.
 *
 * With no shared config the tab falls back to the session's own working
 * directory as a single root, so the tree always has content. The tree is
 * self-contained (the client bundle's purity gate forbids value-importing
 * better-sidebar's FileTree): each directory loads its level lazily through the
 * plugin's own /list route, fenced to the project roots on the host.
 *
 * Metrics follow DSH-PLUGIN-DESIGN-SYSTEM 2.0 (Compact + Object List / Search
 * patterns): toolbar Search 36px, rows are Nav Rows (40px, 14/22), the icon
 * lives in a 20px Leading Rail, and行文字 land on the Content Rail (16px page
 * gutter) while the Hover/Selected surface bleeds 8px outward without moving
 * the text. The stylesheet owns these values; this module only hands it the
 * leading-rail indent per depth.
 *
 * Row interactions: expand/collapse a directory; open a file in the preview
 * tab; right-click a row for a context menu — 引用到对话 (file or directory),
 * a file offers 下载, a directory offers 用文件管理器打开 / 上传到此处 (upload files
 * into that folder), and every row can copy its relative / absolute path. The
 * old hover-revealed `@` button was removed — referencing lives in the context
 * menu now.
 * @module dsh-workplace-pro/client/project-tab
 */
import { type ReactNode } from 'react';
import type { SpacesApi } from './api.ts';
import type { ClientRuntimeContext } from './context.ts';
import { type FolderSessionNavigation } from './folder-sessions.tsx';
/** The tab's render props: the client ctx, the dirs API, the Session it belongs
 *  to, and how to open a file's preview (into a separate sidebar tab). */
export interface ProjectTabProps {
    ctx: ClientRuntimeContext;
    api: SpacesApi;
    /** The Session whose project the tree shows (the resource addresses carry it). */
    sessionId: string;
    /** That Session's working directory — the tree's main root; absent while the projection is cold. */
    cwd: string | undefined;
    /** Open a file's preview in its own sidebar tab. */
    openPreview: (path: string) => void;
    /** This Session's workspace id, for the first-time 添加目录 (before any record exists). */
    resolveWorkspaceId: (cwd: string) => string | undefined;
    sessionNavigation?: FolderSessionNavigation;
    openOverview?: (workspaceId: string, path: string) => void;
    projectDirectoryAction?: (workspaceId: string, path: string) => Promise<'open' | 'register' | undefined>;
    registerProject?: (workspaceId: string, path: string) => Promise<void>;
    mainArea?: boolean;
    workspaceId?: string;
    workspaceRoot?: string;
}
/**
 * The 项目文件夹 tree-only tab body.
 * @param props - the client ctx, the dirs API, the Session identity, and openPreview.
 */
export declare function ProjectTab(props: ProjectTabProps): ReactNode;
