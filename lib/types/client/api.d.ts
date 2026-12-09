/**
 * Client-side spaces API: the fetch face over the host's
 * `/workplace-pro/api/project` routes (`DIRS_API_BASE`; same-origin GUI,
 * loopback-fenced host side).
 * Every call throws {@link SpacesApiError} with the server's error message
 * on a non-2xx response.
 * @module dsh-workplace-pro/client/api
 */
import type { EnvironmentSnapshot, EnvironmentTestResult, EnvironmentTestTarget } from '../environment-probe.ts';
import type { ProjectBoardChange, ProjectBoardSnapshot, ProjectLeadMode, ProjectModelRoute, ProjectOrchestration, ProjectWorkbench } from '../project-board-types.ts';
/** A failed dirs call: HTTP status plus the host's error message. */
export declare class SpacesApiError extends Error {
    readonly status: number;
    constructor(status: number, message: string);
}
/** The project a session sees (mirror of the host's ProjectView). */
export interface ProjectView {
    workspaceId: string;
    /** Canonical main workspace root (== the session cwd). */
    path: string;
    /** Surviving additional writable dirs. */
    dirs: string[];
    /** Configured dirs that no longer exist (stale roots). */
    missingDirs: string[];
}
/** One project-tree row (mirror of the host's ProjectEntry). */
export interface ProjectEntry {
    name: string;
    path: string;
    isDir: boolean;
    hidden: boolean;
    isSymlink: boolean;
    broken: boolean;
    size?: number;
    modifiedAt?: string;
}
/** One listed directory level (mirror of the host's ProjectListing). */
export interface ProjectListing {
    path: string;
    entries: ProjectEntry[];
    truncated: boolean;
}
/** One in-page picker root or subdirectory (folder-picker navigation). */
export interface PickRoot {
    name: string;
    path: string;
}
/** One in-page picker directory level. */
export interface PickLevel {
    path: string;
    /** The absolute parent, or null at a top level. */
    parent: string | null;
    /** Direct subdirectories (dirs-first order). */
    dirs: PickRoot[];
    /** The OS home (jump-to anchor). */
    home: string;
}
/** One recursive project file-name search hit. */
export interface ProjectSearchResult {
    isDir?: boolean;
    size?: number;
    modifiedAt?: string;
    path: string;
    name: string;
}
/** One uploaded file: a relative path under the target dir + base64 content. */
export interface UploadFile {
    /** Relative path under `dir` (posix separators; subdirs allowed). */
    path: string;
    /** Base64-encoded file bytes. */
    contentBase64: string;
}
export type FolderSessionChange = {
    action: 'create';
    handoffFile?: string;
} | {
    action: 'bind' | 'unbind';
    sessionId: string;
}
/**
 * 跨会话交接：宿主把源会话的核心内容整理成交接纪要，在同项目里建一条新会话；
 * `autoSend` 为假时只返回 `draftPrompt`，由 Web 端预填草稿。
 */
 | {
    action: 'handoff-session';
    sourceSessionId: string;
    title?: string;
    route?: ProjectModelRoute;
    note?: string;
    saveFile?: boolean;
    autoSend?: boolean;
};
/** The dirs API surface. */
export interface SpacesApi {
    folderSessions(workspaceId: string, path: string): Promise<{
        ids: string[];
        canCreate: boolean;
        implicitMembers?: boolean;
    }>;
    changeFolderSession(workspaceId: string, path: string, change: FolderSessionChange): Promise<{
        ids: string[];
        sessionId?: string;
        title?: string;
        draftPrompt?: string;
        handoffFile?: string;
    }>;
    /** One workspace's additional dirs. */
    getDirs(workspaceId: string): Promise<string[]>;
    /** Replace one workspace's additional dirs. */
    setDirs(workspaceId: string, dirs: string[]): Promise<string[]>;
    /**
     * Hand one local path to the OS (plugin-owned route — bypasses any openPath
     * interception by other plugins): a directory opens in the file manager, a
     * file opens in its default application.
     */
    openPath(path: string, cwd?: string, action?: 'file' | 'reveal' | 'directory'): Promise<void>;
    /**
     * The in-page folder-picker's navigable roots (drive letters / home).
     */
    /**
     * List one arbitrary absolute directory level for the in-page picker
     * (subdirectories + parent). UNFENCED: lets the user grant any local folder,
     * like the native picker — listings only, never file contents.
     */
    pickList(path: string): Promise<PickLevel>;
    /**
     * The project anchored at a session cwd (main root + shared dirs), or null
     * when no record anchors that cwd (the 项目文件夹 tab's empty state).
     */
    project(cwd: string): Promise<ProjectView | null>;
    /**
     * List one directory level of a project root (fenced to the project's roots
     * on the host). `cwd` resolves the project; `path` is the absolute dir.
     */
    listDir(cwd: string, path: string): Promise<ProjectListing>;
    /**
     * Recursively search the project roots for entries whose name contains
     * `query` (case-insensitive), fenced on the host.
     */
    searchProject(cwd: string, query: string, hideHidden?: boolean): Promise<ProjectSearchResult[]>;
    /**
     * Upload files into `dir` (a project root) — each file's `path` is relative
     * to `dir` and its bytes are base64. Fenced to the project roots on the host.
     * Resolves with the number of files written.
     */
    upload(cwd: string, dir: string, files: UploadFile[]): Promise<number>;
    /**
     * Read a text file (fenced to the project roots). `cwd` resolves the
     * project; `path` is the absolute file. Long files are capped on the host
     * and flagged via `truncated`.
     */
    /** Raw media URL that forces a download disposition. */
    downloadUrl(cwd: string, path: string): string;
}
export declare function fetchEnvironment(refresh?: boolean): Promise<EnvironmentSnapshot>;
export declare function testEnvironmentIntegration(target: EnvironmentTestTarget): Promise<EnvironmentTestResult>;
export declare function createProjectBoardApi(base?: string): {
    preview(scope: ProjectFileScope, path: string, cwd: string): Promise<{
        path: string;
        members: string[];
    }>;
    detail(workspaceId: string, projectId: string, directory?: string): Promise<ProjectWorkbench>;
    calendarTargets(dida?: {
        workspaceId: string;
        projectId: string;
    }): Promise<{
        targets: {
            id: string;
            label: string;
        }[];
    }>;
    leads(): Promise<{
        [sessionId: string]: ProjectLeadMode;
    }>;
    read(workspaceId: string, folder: string, models: boolean): Promise<ProjectBoardSnapshot>;
    change(workspaceId: string, projectPath: string, action: ProjectBoardChange): Promise<{
        sessionId?: string;
        folder?: string;
        orchestration?: ProjectOrchestration;
    }>;
};
export interface ProjectFileScope {
    workspaceId: string;
    projectId: string;
}
/** Create the dirs API client against one base path. */
export declare function createSpacesApi(base?: string, scope?: ProjectFileScope): SpacesApi;
