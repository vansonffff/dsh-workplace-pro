/**
 * dsh-workplace-pro configuration access: the additional-writable-dir model.
 * One workspace owns a record `{ path, dirs }` — `path` is the canonical main
 * workspace directory (the matching anchor the runner also uses), `dirs` are
 * the additional writable directories the workspace's sessions may read/write.
 * The directory records determine grants; sessions whose cwd is
 * outside every record, or whose owning record has no dirs, keep the core
 * single-workspace behavior.
 *
 * Records live in a SQLite database at `$DSH_WORKPLACE_PRO_CONFIG` (or the
 * pre-rename `$DSH_CODEX_PROJECT_CONFIG`) when set, else
 * `~/.dsh-workplace-pro/dirs.db`. A one-way, non-destructive copy from the
 * pre-rename `~/.dsh-codex-project/dirs.db` runs on first use when the new file
 * does not exist yet (see {@link migrateLegacyDirsDb}: the old file is never
 * deleted). SQLite commits a config update in one
 * transactional write — it never depends on the temp-file + rename swap that
 * Windows can fail with EPERM when the target is briefly locked. A single
 * `workspaces` table holds one row per directory record; `dirs` is stored as JSON text
 * in `dirs_json`.
 *
 * The driver is Node's built-in `node:sqlite` (`DatabaseSync`): no native
 * module to install or rebuild, so it loads identically in the host, the fs
 * provider, and the confinement runner regardless of the DSH runtime's Node /
 * Electron ABI. This module owns the connection (dirs-store.ts writes through
 * the same one) and the pure matching helpers. The pure helpers
 * (`matchingWorkspace`, `requireCanonicalDirectory`) carry no storage so the
 * fs/runner bundles that import them stay decoupled from the handle mechanics.
 * An absent database means "no records" — the plugin stays a pure pass-through.
 *
 * Matching: a session cwd (canonical) that equals a record's `path` owns that
 * record; the writable root set is `[path, ...surviving dirs]`. A configured
 * dir that vanished narrows the set (a dead directory is physically
 * unwritable), never throwing and never poisoning unrelated sessions or
 * records.
 * @module dsh-workplace-pro/dirs-config
 */
import { type WorkspaceProjectMode } from './project-board-types.ts';
import type { ProjectOrchestration, ProjectOrchestrationChange } from './project-board-types.ts';
/** One workspace's persisted record: main path + additional writable dirs. */
export interface WorkspaceDirs {
    /** Canonical main workspace directory (the runner's matching anchor). */
    path: string;
    /** Additional writable directories (absolute, may cross drives). */
    dirs: string[];
}
/** A resolved match: the owning workspace + its writable root split. */
export interface WorkspaceMatch {
    workspaceId: string;
    /** Canonical surviving writable roots: path + existing dirs. */
    roots: string[];
    /** Configured dirs that no longer exist (skipped, never failing). */
    missingDirs: string[];
}
/** The default data file location (`~/.dsh-workplace-pro/dirs.db`). */
export declare const DEFAULT_DIRS_CONFIG_PATH: string;
/**
 * The pre-rename data file (`~/.dsh-codex-project/dirs.db`). Read-only source
 * for the one-way copy in {@link migrateLegacyDirsDb} — never written or
 * deleted by this plugin.
 */
export declare const LEGACY_DIRS_CONFIG_PATH: string;
/**
 * The data file path: `$DSH_WORKPLACE_PRO_CONFIG` (or the pre-rename
 * `$DSH_CODEX_PROJECT_CONFIG`) when set, else the default.
 */
export declare function dirsConfigPath(): string;
/**
 * Copy the pre-rename database into the default location, once.
 *
 * Runs ONLY when no environment override is in effect (`dirsConfigPath()` is
 * the default), the target does not exist yet and the legacy file does. The
 * legacy file (and its `-wal` / `-shm` sidecars) is copied, never moved or
 * deleted: an older DSH install sharing the same home directory keeps working.
 * Idempotent — a second call sees the target and returns `false`.
 * @param targetPath - destination database (default: the default data file).
 * @param legacyPath - source database (default: the pre-rename data file).
 * @returns whether the copy happened.
 */
export declare function migrateLegacyDirsDb(targetPath?: string, legacyPath?: string): boolean;
/** Close the open handle (idempotent). Tests call this before removing a DB. */
export declare function closeDirsDb(): void;
/** Whether the resolved DB path currently has an open handle. */
export declare function isDirsDbOpen(): boolean;
/**
 * Load the configured workspace dirs from the SQLite store. A missing file
 * means none; a row whose `path`/`dirs_json` is not the documented shape is a
 * configuration error and throws.
 * @returns the configured records (possibly empty).
 */
export declare function loadWorkspaceDirs(): Record<string, WorkspaceDirs>;
/**
 * Replace the whole record set in one transaction. This is the ONLY write
 * primitive the store uses; a single transaction means the set is never
 * observed half-updated, and it needs no temp file + rename (the Windows-EPERM
 * trap the JSON loader fell into).
 * @param records - the full record map to persist.
 */
export declare function writeWorkspaceDirs(records: Record<string, WorkspaceDirs>): void;
/** Read Session IDs in their original binding order. */
export declare function listFolderSessions(workspaceId: string, folder: string): string[];
/** Each Session belongs to at most one folder within this Workspace. */
export declare function bindFolderSession(workspaceId: string, folder: string, sessionId: string): boolean;
export declare function unbindFolderSession(workspaceId: string, folder: string, sessionId: string): void;
export declare function projectFoldersWithRecords(workspaceId: string): string[];
export declare function projectIdentity(workspaceId: string, folder: string): string;
export declare function readProjectOrchestration(workspaceId: string, folder: string): ProjectOrchestration;
export declare function listAllProjectLeads(): {
    workspaceId: string;
    folder: string;
    sessionId: string;
    leadMode: ProjectOrchestration['leadMode'];
}[];
export declare function saveProjectOrchestration(workspaceId: string, folder: string, input: ProjectOrchestrationChange): ProjectOrchestration;
/** Project folders are relative. Never silently move them to a reordered root. */
export declare function projectRootGuard(): (id: string, path: string) => boolean;
export declare function registeredProjects(workspaceId: string): {
    id: string;
    folder: string;
}[];
export declare function workspaceProjectMode(workspaceId: string): WorkspaceProjectMode | null;
export declare function saveWorkspaceProjectMode(workspaceId: string, mode: WorkspaceProjectMode): void;
export declare function explicitlyRegisteredFolders(workspaceId: string): string[];
export declare function registerProjectFolder(workspaceId: string, folder: string): void;
export declare function projectMemberIds(workspaceId: string, folder: string, nativeIds?: readonly string[]): string[];
/** 移动稳定项目与旧版路径记录。目标已有业务数据时整笔回滚。 */
export declare function reattachProject(workspaceId: string, projectId: string, source: string, destination: string): boolean;
export declare function projectEntries<T>(projectId: string, kind: string): T[];
export declare function saveProjectEntry<T extends {
    id: string;
}>(projectId: string, kind: string, entry: T): void;
export declare function readProjectLead(workspaceId: string, folder: string): {
    sessionId: string;
    strictRoles: boolean;
} | undefined;
export declare function findProjectLead(sessionId: string): {
    workspaceId: string;
    folder: string;
    strictRoles: boolean;
    roleKeys?: string[];
} | undefined;
export declare function saveProjectLead(workspaceId: string, folder: string, sessionId: string, strictRoles: boolean, roleKeys?: string[]): void;
export declare function readProjectWork<T>(workspaceId: string, folder: string): T[];
export declare function readProjectRoleKeys(workspaceId: string, folder: string): string[] | undefined;
export declare function saveProjectWork<T extends {
    id: string;
}>(workspaceId: string, folder: string, record: T): void;
/** 删除一条项目工作记录（编排往来日志的保留窗口靠它收敛）。 */
export declare function deleteProjectWork(workspaceId: string, folder: string, id: string): void;
export declare function claimProjectCallback<T>(sessionId: string, requestId: string, summary: string): {
    workspaceId: string;
    folder: string;
    rowId: number;
    record: T;
} | undefined;
export declare function queuedProjectCallbacks<T>(parentId: string): {
    workspaceId: string;
    folder: string;
    rowId: number;
    record: T;
}[];
export declare function readLocatedProjectWork<T>(rowId: number): {
    workspaceId: string;
    folder: string;
    rowId: number;
    record: T;
} | undefined;
export declare function takeQueuedProjectCallback(rowId: number): boolean;
/**
 * Canonicalize one directory, failing loud when it does not exist.
 * @param label - what the directory is, for the error.
 * @param path - the directory to canonicalize.
 * @returns the canonical path (Windows: the `\\?\` real path).
 */
export declare function requireCanonicalDirectory(label: string, path: string): string;
/**
 * Canonicalize one directory without failing: a missing or non-directory path
 * yields `undefined`. A dir that vanished after being configured must never
 * throw — it narrows the writable set instead of failing every match.
 * @param path - the directory to canonicalize.
 * @returns the canonical path, or `undefined` when the path is not a directory.
 */
export declare function tryCanonicalDirectory(path: string): string | undefined;
/** One workspace's additional dirs, split into the survivors and the vanished. */
export interface AdditionalDirs {
    /** Canonical directories that still exist. */
    dirs: string[];
    /** Configured directories that no longer exist (skipped, never failing). */
    missingDirs: string[];
}
/**
 * Split one record's additional dirs into the surviving and the vanished.
 *
 * This is the ONLY derivation of the additional-dir set (AGENTS.md "fence 只改
 * 一处"): the fence, the config API and the read-only `workspaceDirs` face all
 * answer from here, so a rule change cannot reach one of them and miss the
 * others. A dir that vanished narrows the set; it never throws, because a
 * directory removed outside DSH must not poison unrelated work.
 * @param record - the workspace's record.
 * @returns the canonical surviving dirs and the configured-but-missing ones.
 */
export declare function additionalDirsOf(record: WorkspaceDirs): AdditionalDirs;
/**
 * The workspace record whose canonical `path` equals the canonical session
 * workspace, if any.
 * @param records - the loaded records.
 * @param canonicalWorkspace - the canonical session cwd.
 * @returns the owner id, or undefined when no record anchors this workspace.
 */
export declare function matchingWorkspace(records: Record<string, WorkspaceDirs>, canonicalWorkspace: string): WorkspaceMatch | undefined;
/**
 * The canonical directory holding the data file. Exists by the store's
 * guarantee once any record is configured (the store creates the parent);
 * the runner derives the workspace SID from it — see `space-sid.ts`.
 */
export declare function dirsConfigDirectory(): string;
export interface CaseLocator {
    matterId: string;
    path: string;
    source: string;
}
export interface CaseBinding extends CaseLocator {
    id: string;
    revision: number;
    folder: string;
}
export declare function projectCase(id: string): CaseBinding | undefined;
/** 每次确认都轮换关联标识，解除后重建也不会复用旧页面的版本。 */
export declare function replaceProjectCase(workspace: string, id: string, folder: string, expected: string | null, target: CaseLocator | null): CaseBinding | undefined;
