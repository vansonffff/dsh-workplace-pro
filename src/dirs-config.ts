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

import { copyFileSync, existsSync, mkdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { WORKSPACE_ROOT_FOLDER, type WorkspaceProjectMode } from './project-board-types.ts'
import type { ProjectOrchestration, ProjectOrchestrationChange, ProjectTask } from './project-board-types.ts'

/** One workspace's persisted record: main path + additional writable dirs. */
export interface WorkspaceDirs {
  /** Canonical main workspace directory (the runner's matching anchor). */
  path: string
  /** Additional writable directories (absolute, may cross drives). */
  dirs: string[]
}

/** A resolved match: the owning workspace + its writable root split. */
export interface WorkspaceMatch {
  workspaceId: string
  /** Canonical surviving writable roots: path + existing dirs. */
  roots: string[]
  /** Configured dirs that no longer exist (skipped, never failing). */
  missingDirs: string[]
}

/** The default data file location (`~/.dsh-workplace-pro/dirs.db`). */
export const DEFAULT_DIRS_CONFIG_PATH = join(homedir(), '.dsh-workplace-pro', 'dirs.db')

/**
 * The pre-rename data file (`~/.dsh-codex-project/dirs.db`). Read-only source
 * for the one-way copy in {@link migrateLegacyDirsDb} — never written or
 * deleted by this plugin.
 */
export const LEGACY_DIRS_CONFIG_PATH = join(homedir(), '.dsh-codex-project', 'dirs.db')

/**
 * The data file path: `$DSH_WORKPLACE_PRO_CONFIG` (or the pre-rename
 * `$DSH_CODEX_PROJECT_CONFIG`) when set, else the default.
 */
export function dirsConfigPath(): string {
  return process.env.DSH_WORKPLACE_PRO_CONFIG ?? process.env.DSH_CODEX_PROJECT_CONFIG ?? DEFAULT_DIRS_CONFIG_PATH
}

/** SQLite sidecar files that must travel with the main database file. */
const SQLITE_SIDECARS = ['-wal', '-shm'] as const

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
export function migrateLegacyDirsDb(
  targetPath: string = DEFAULT_DIRS_CONFIG_PATH,
  legacyPath: string = LEGACY_DIRS_CONFIG_PATH,
): boolean {
  // An explicit override means "use that file as it is": never seed it.
  if (process.env.DSH_WORKPLACE_PRO_CONFIG !== undefined || process.env.DSH_CODEX_PROJECT_CONFIG !== undefined) return false
  if (targetPath === legacyPath) return false
  if (existsSync(targetPath) || !existsSync(legacyPath)) return false
  mkdirSync(dirname(targetPath), { recursive: true, mode: 0o700 })
  copyFileSync(legacyPath, targetPath)
  for (const sidecar of SQLITE_SIDECARS) {
    if (existsSync(`${legacyPath}${sidecar}`)) copyFileSync(`${legacyPath}${sidecar}`, `${targetPath}${sidecar}`)
  }
  return true
}

/** The SQLite table backing the record set: one row per workspace. */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS workspaces (
    workspace_id TEXT PRIMARY KEY,
    path         TEXT NOT NULL,
    dirs_json    TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS project_main_roots (
    workspace_id TEXT PRIMARY KEY, path TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS folder_sessions (
    workspace_id TEXT NOT NULL,
    folder       TEXT NOT NULL,
    session_id   TEXT NOT NULL,
    PRIMARY KEY (workspace_id, session_id)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS folder_sessions_by_folder ON folder_sessions(workspace_id, folder);
  CREATE TABLE IF NOT EXISTS project_leads (
    workspace_id TEXT NOT NULL, folder TEXT NOT NULL, session_id TEXT NOT NULL,
    strict_roles INTEGER NOT NULL, PRIMARY KEY (workspace_id, folder)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS project_work (
    workspace_id TEXT NOT NULL, folder TEXT NOT NULL, id TEXT NOT NULL,
    data TEXT NOT NULL, PRIMARY KEY (workspace_id, folder, id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS project_identities (
    id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, folder TEXT NOT NULL,
    UNIQUE (workspace_id, folder)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS project_cases (
    project_id TEXT PRIMARY KEY REFERENCES project_identities(id),
    binding_id TEXT NOT NULL UNIQUE, revision INTEGER NOT NULL,
    folder TEXT NOT NULL, matter_id TEXT NOT NULL, location TEXT NOT NULL,
    source TEXT NOT NULL, confirmed_at TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS workspace_project_modes (
    workspace_id TEXT PRIMARY KEY, mode TEXT NOT NULL CHECK (mode IN ('single', 'multiple'))
  ) STRICT;
  CREATE TABLE IF NOT EXISTS explicit_projects (
    project_id TEXT PRIMARY KEY
  ) STRICT;
  CREATE TABLE IF NOT EXISTS project_entries (
    project_id TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (project_id, kind, id)
  ) STRICT;
`

// A lazily-opened handle keyed by the resolved path. Tests swap
// `DSH_CODEX_PROJECT_CONFIG` between cases (and delete each temp dir), so the
// handle is closed and reopened whenever the resolved path changes.
let connectionPath: string | undefined
let connection: DatabaseSync | undefined

/** The open handle for the current DB path (creating parent/schema on first use). */
function getConnection(): DatabaseSync {
  const path = dirsConfigPath()
  if (connection !== undefined && connectionPath === path) return connection
  closeDirsDb()
  // 首次打开默认路径时把重命名前的旧库复制过来（幂等、不删旧文件）；
  // 迁移是旁路，失败不该让插件不可用——按全新库继续即可。
  try {
    migrateLegacyDirsDb(path)
  } catch {
    // 权限/磁盘问题：跳过迁移，保持“没有记录”的纯透传形态。
  }
  mkdirSync(dirname(path), { recursive: true })
  const next = new DatabaseSync(path)
  try {
    next.exec('PRAGMA busy_timeout = 5000')
    next.exec(SCHEMA)
    migrateOrchestration(next)
  } catch (error) {
    next.close()
    throw error
  }
  connection = next
  connectionPath = path
  return next
}

function migrateOrchestration(db: DatabaseSync): void {
  const version = db.prepare('PRAGMA user_version')
  if (Number(version.get()?.user_version) >= 2) return
  const columns = {
    project_identities: {
      lead_mode: "TEXT NOT NULL DEFAULT 'work' CHECK (lead_mode IN ('work', 'lead'))",
      confirm_before_dispatch: 'INTEGER NOT NULL DEFAULT 1 CHECK (confirm_before_dispatch IN (0, 1))',
      auto_callback: 'INTEGER NOT NULL DEFAULT 1 CHECK (auto_callback IN (0, 1))',
      default_routes: 'TEXT',
      max_concurrency: 'INTEGER NOT NULL DEFAULT 2 CHECK (max_concurrency BETWEEN 1 AND 5)',
    },
    project_work: {
      dispatch_kind: "TEXT CHECK (dispatch_kind IN ('session', 'subagent', 'manual'))",
      runtime_provider: 'TEXT',
      runtime_model: 'TEXT',
      runtime_effort: 'TEXT',
      artifacts_json: 'TEXT',
      callback_pending: 'INTEGER NOT NULL DEFAULT 0 CHECK (callback_pending IN (0, 1))',
      callback_summary: 'TEXT',
    },
  }
  // 写锁覆盖列检查与变更，两个宿主同时打开旧库也只会迁移一次。
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const [table, definitions] of Object.entries(columns)) {
      const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(column => column.name))
      for (const [column, definition] of Object.entries(definitions)) {
        if (!existing.has(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
      }
    }
    db.exec(`CREATE INDEX IF NOT EXISTS project_callback_pending
      ON project_work(json_extract(data, '$.callbackRequestId'), json_extract(data, '$.sessionId')) WHERE callback_pending = 1;
      CREATE INDEX IF NOT EXISTS project_callback_queued
      ON project_work(json_extract(data, '$.parentMainSessionId')) WHERE json_extract(data, '$.callbackQueued') = 1;`)
    db.exec('PRAGMA user_version = 2')
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

/** Close the open handle (idempotent). Tests call this before removing a DB. */
export function closeDirsDb(): void {
  if (connection !== undefined) {
    try {
      connection.close()
    } catch {
      // Already closed or mid-operation; nothing left to do.
    }
    connection = undefined
    connectionPath = undefined
  }
}

/** Whether the resolved DB path currently has an open handle. */
export function isDirsDbOpen(): boolean {
  return connection !== undefined
}

/**
 * Load the configured workspace dirs from the SQLite store. A missing file
 * means none; a row whose `path`/`dirs_json` is not the documented shape is a
 * configuration error and throws.
 * @returns the configured records (possibly empty).
 */
export function loadWorkspaceDirs(): Record<string, WorkspaceDirs> {
  const db = getConnection()
  const rows = db.prepare('SELECT workspace_id, path, dirs_json FROM workspaces').all() as Array<{
    workspace_id: string
    path: string
    dirs_json: string
  }>
  const records: Record<string, WorkspaceDirs> = {}
  for (const row of rows) {
    let dirs: unknown
    try {
      dirs = JSON.parse(row.dirs_json)
    } catch (error) {
      throw new Error(`DSH config row ${row.workspace_id} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`)
    }
    if (typeof row.path !== 'string' || row.path === '') {
      throw new Error(`workspace ${row.workspace_id} must have a non-empty string "path"`)
    }
    if (!Array.isArray(dirs) || dirs.some(dir => typeof dir !== 'string' || dir === '')) {
      throw new Error(`workspace ${row.workspace_id} dirs must be an array of non-empty strings`)
    }
    records[row.workspace_id] = { path: row.path, dirs }
  }
  return records
}

/**
 * Replace the whole record set in one transaction. This is the ONLY write
 * primitive the store uses; a single transaction means the set is never
 * observed half-updated, and it needs no temp file + rename (the Windows-EPERM
 * trap the JSON loader fell into).
 * @param records - the full record map to persist.
 */
export function writeWorkspaceDirs(records: Record<string, WorkspaceDirs>): void {
  const db = getConnection()
  const entries = Object.entries(records).map(([workspace_id, record]) => ({
    workspace_id,
    path: record.path,
    dirs_json: JSON.stringify(record.dirs),
  }))
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare('DELETE FROM workspaces').run()
    const insert = db.prepare('INSERT INTO workspaces (workspace_id, path, dirs_json) VALUES (?, ?, ?)')
    for (const entry of entries) insert.run(entry.workspace_id, entry.path, entry.dirs_json)
    db.exec('COMMIT')
  } catch (error) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // The transaction was already aborted (constraint error); nothing to undo.
    }
    throw error
  }
}

/** Read Session IDs in their original binding order. */
export function listFolderSessions(workspaceId: string, folder: string): string[] {
  const rows = getConnection().prepare(
    'SELECT session_id FROM folder_sessions WHERE workspace_id = ? AND folder = ? ORDER BY rowid',
  ).all(workspaceId, folder) as Array<{ session_id: string }>
  return rows.map(row => row.session_id)
}

/** Each Session belongs to at most one folder within this Workspace. */
export function bindFolderSession(workspaceId: string, folder: string, sessionId: string): boolean {
  const db = getConnection()
  db.prepare(
    'INSERT INTO folder_sessions (workspace_id, folder, session_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
  ).run(workspaceId, folder, sessionId)
  const row = db.prepare('SELECT folder FROM folder_sessions WHERE workspace_id = ? AND session_id = ?')
    .get(workspaceId, sessionId) as { folder: string } | undefined
  return row?.folder === folder
}

export function unbindFolderSession(workspaceId: string, folder: string, sessionId: string): void {
  getConnection().prepare('DELETE FROM folder_sessions WHERE workspace_id = ? AND folder = ? AND session_id = ?')
    .run(workspaceId, folder, sessionId)
}

export function projectFoldersWithRecords(workspaceId: string): string[] {
  const rows = getConnection().prepare(`
    SELECT folder FROM folder_sessions WHERE workspace_id = ?
    UNION SELECT folder FROM project_work WHERE workspace_id = ?
    UNION SELECT folder FROM project_leads WHERE workspace_id = ?
    UNION SELECT i.folder FROM project_identities i JOIN project_entries e ON i.id = e.project_id WHERE i.workspace_id = ?
  `).all(workspaceId, workspaceId, workspaceId, workspaceId) as { folder: string }[]
  return rows.map(row => row.folder)
}

export function projectIdentity(workspaceId: string, folder: string): string {
  const db = getConnection()
  db.prepare(`INSERT INTO project_identities (id, workspace_id, folder) VALUES (?, ?, ?) ON CONFLICT (workspace_id, folder) DO NOTHING`)
    .run(crypto.randomUUID(), workspaceId, folder)
  const row = db.prepare('SELECT id FROM project_identities WHERE workspace_id = ? AND folder = ?')
    .get(workspaceId, folder) as { id: string }
  return row.id
}

export function readProjectOrchestration(workspaceId: string, folder: string): ProjectOrchestration {
  const row = getConnection().prepare(`SELECT lead_mode, confirm_before_dispatch, auto_callback, default_routes, max_concurrency
    FROM project_identities WHERE workspace_id = ? AND folder = ?`).get(workspaceId, folder) as {
      lead_mode: ProjectOrchestration['leadMode']; confirm_before_dispatch: number; auto_callback: number
      default_routes: string | null; max_concurrency: number | null
    } | undefined
  return {
    leadMode: row?.lead_mode ?? 'work',
    confirmBeforeDispatch: row?.confirm_before_dispatch !== 0,
    autoCallback: row?.auto_callback !== 0,
    maxConcurrency: row?.max_concurrency ?? 2,
    ...(row?.default_routes ? { defaultRoutes: JSON.parse(row.default_routes) } : {}),
  }
}

export function listAllProjectLeads(): { workspaceId: string; folder: string; sessionId: string; leadMode: ProjectOrchestration['leadMode'] }[] {
  const rows = getConnection().prepare(`
    SELECT l.workspace_id, l.folder, l.session_id, coalesce(i.lead_mode, 'work') AS lead_mode
    FROM project_leads l
    LEFT JOIN project_identities i ON i.workspace_id = l.workspace_id AND i.folder = l.folder
  `).all() as { workspace_id: string; folder: string; session_id: string; lead_mode: ProjectOrchestration['leadMode'] }[]
  return rows.map(row => ({ workspaceId: row.workspace_id, folder: row.folder, sessionId: row.session_id, leadMode: row.lead_mode }))
}

export function saveProjectOrchestration(workspaceId: string, folder: string, input: ProjectOrchestrationChange): ProjectOrchestration {
  const id = projectIdentity(workspaceId, folder)
  getConnection().prepare(`UPDATE project_identities SET lead_mode = coalesce(?, lead_mode),
    confirm_before_dispatch = coalesce(?, confirm_before_dispatch), auto_callback = coalesce(?, auto_callback),
    max_concurrency = coalesce(?, max_concurrency),
    default_routes = CASE WHEN ? THEN ? ELSE default_routes END WHERE id = ?`).run(
    input.leadMode ?? null, input.confirmBeforeDispatch === undefined ? null : Number(input.confirmBeforeDispatch),
    input.autoCallback === undefined ? null : Number(input.autoCallback),
    input.maxConcurrency === undefined ? null : input.maxConcurrency, Number(input.defaultRoutes !== undefined),
    input.defaultRoutes ? JSON.stringify(input.defaultRoutes) : null, id,
  )
  return readProjectOrchestration(workspaceId, folder)
}

/** Project folders are relative. Never silently move them to a reordered root. */
export function projectRootGuard(): (id: string, path: string) => boolean {
  return (id, path) => {
    const db = getConnection()
    let row = db.prepare('SELECT path FROM project_main_roots WHERE workspace_id=?').get(id)
    if (!row) {
      if (!db.prepare('SELECT 1 FROM workspace_project_modes WHERE workspace_id=? UNION ALL SELECT 1 FROM project_identities WHERE workspace_id=? LIMIT 1').get(id,id)) return true
      const legacy = db.prepare('SELECT path FROM workspaces WHERE workspace_id=?').get(id)
      db.prepare('INSERT OR IGNORE INTO project_main_roots(workspace_id,path) VALUES (?,?)').run(id, String(legacy?.path ?? path))
      row = db.prepare('SELECT path FROM project_main_roots WHERE workspace_id=?').get(id)!
    }
    if (row.path === path) return true
    // 原生主目录可能已从旧父目录的符号链接切换到实体路径。仅在两者均可核实且指向同一目录时更新锚点。
    const previous = String(row.path)
    try {
      const actual = realpathSync.native(path)
      if (actual !== realpathSync.native(previous)) return false
      const a = statSync(previous,{ bigint:true })
      const b = statSync(path,{ bigint:true })
      if (!a.isDirectory() || !b.isDirectory() || a.dev !== b.dev || a.ino !== b.ino) return false
      if (previous === actual) return true
      return db.prepare('UPDATE project_main_roots SET path=? WHERE workspace_id=? AND path=?')
        .run(actual,id,previous).changes === 1
    } catch { return false }
  }
}

export function registeredProjects(workspaceId: string): { id: string; folder: string }[] {
  return getConnection().prepare('SELECT id, folder FROM project_identities WHERE workspace_id = ?')
    .all(workspaceId) as { id: string; folder: string }[]
}

export function workspaceProjectMode(workspaceId: string): WorkspaceProjectMode | null {
  const row = getConnection().prepare('SELECT mode FROM workspace_project_modes WHERE workspace_id = ?')
    .get(workspaceId) as { mode: WorkspaceProjectMode } | undefined
  return row?.mode ?? null
}

export function saveWorkspaceProjectMode(workspaceId: string, mode: WorkspaceProjectMode): void {
  getConnection().prepare(`INSERT INTO workspace_project_modes VALUES (?, ?)
    ON CONFLICT (workspace_id) DO UPDATE SET mode = excluded.mode`).run(workspaceId, mode)
}

export function explicitlyRegisteredFolders(workspaceId: string): string[] {
  const rows = getConnection().prepare(`SELECT folder FROM project_identities JOIN explicit_projects
    ON project_identities.id = explicit_projects.project_id WHERE workspace_id = ?`).all(workspaceId) as { folder: string }[]
  return rows.map(row => row.folder)
}

export function registerProjectFolder(workspaceId: string, folder: string): void {
  const id = projectIdentity(workspaceId, folder)
  getConnection().prepare('INSERT INTO explicit_projects VALUES (?) ON CONFLICT DO NOTHING').run(id)
}

export function projectMemberIds(workspaceId: string, folder: string, nativeIds: readonly string[] = []): string[] {
  return workspaceProjectMode(workspaceId) === 'single' && folder === WORKSPACE_ROOT_FOLDER
    ? [...nativeIds] : listFolderSessions(workspaceId, folder).filter(id => nativeIds.includes(id))
}

/** 移动稳定项目与旧版路径记录。目标已有业务数据时整笔回滚。 */
export function reattachProject(workspaceId: string, projectId: string, source: string, destination: string): boolean {
  const db = getConnection()
  db.exec('BEGIN IMMEDIATE')
  try {
    const registered = registeredProjects(workspaceId)
    if (!registered.some(project => project.id === projectId && project.folder === source)) {
      db.exec('ROLLBACK')
      return false
    }
    const occupied = registered.find(project => project.folder === destination)
    if (projectFoldersWithRecords(workspaceId).includes(destination) || explicitlyRegisteredFolders(workspaceId).includes(destination)) {
      db.exec('ROLLBACK')
      return false
    }
    if (occupied && projectCase(occupied.id)) { db.exec('ROLLBACK'); return false }
    if (occupied) db.prepare('DELETE FROM project_identities WHERE id = ?').run(occupied.id)
    db.prepare('UPDATE folder_sessions SET folder = ? WHERE workspace_id = ? AND folder = ?').run(destination, workspaceId, source)
    db.prepare('UPDATE project_leads SET folder = ? WHERE workspace_id = ? AND folder = ?').run(destination, workspaceId, source)
    db.prepare('UPDATE project_work SET folder = ? WHERE workspace_id = ? AND folder = ?').run(destination, workspaceId, source)
    db.prepare('UPDATE project_identities SET folder = ? WHERE id = ?').run(destination, projectId)
    db.exec('COMMIT')
    return true
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function projectEntries<T>(projectId: string, kind: string): T[] {
  const rows = getConnection().prepare('SELECT data FROM project_entries WHERE project_id = ? AND kind = ? ORDER BY rowid DESC')
    .all(projectId, kind) as { data: string }[]
  return rows.map(row => JSON.parse(row.data) as T)
}

export function saveProjectEntry<T extends { id: string }>(projectId: string, kind: string, entry: T): void {
  getConnection().prepare(`INSERT INTO project_entries VALUES (?, ?, ?, ?)
    ON CONFLICT (project_id, kind, id) DO UPDATE SET data = excluded.data`)
    .run(projectId, kind, entry.id, JSON.stringify(entry))
}

export function readProjectLead(workspaceId: string, folder: string): { sessionId: string; strictRoles: boolean } | undefined {
  const row = getConnection().prepare('SELECT session_id, strict_roles FROM project_leads WHERE workspace_id = ? AND folder = ?')
    .get(workspaceId, folder) as { session_id: string; strict_roles: number } | undefined
  return row === undefined ? undefined : { sessionId: row.session_id, strictRoles: row.strict_roles === 1 }
}

export function findProjectLead(sessionId: string): { workspaceId: string; folder: string; strictRoles: boolean; roleKeys?: string[] } | undefined {
  if (!existsSync(dirsConfigPath())) return undefined
  const row = getConnection().prepare(`
    SELECT leads.workspace_id, leads.folder, strict_roles FROM project_leads AS leads
    LEFT JOIN folder_sessions AS bindings USING (workspace_id, folder, session_id)
    LEFT JOIN workspace_project_modes AS modes USING (workspace_id)
    WHERE leads.session_id = ? AND (
      (modes.mode = 'single' AND leads.folder = '.')
      OR ((modes.mode = 'multiple' AND leads.folder <> '.' OR modes.mode IS NULL) AND bindings.session_id IS NOT NULL)
    )
  `).get(sessionId) as { workspace_id: string; folder: string; strict_roles: number } | undefined
  return row === undefined ? undefined : { workspaceId: row.workspace_id, folder: row.folder, strictRoles: row.strict_roles === 1,
    roleKeys: readProjectRoleKeys(row.workspace_id, row.folder) }
}

export function saveProjectLead(workspaceId: string, folder: string, sessionId: string, strictRoles: boolean, roleKeys?: string[]): void {
  const db = getConnection()
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare(`
      INSERT INTO project_leads VALUES (?, ?, ?, ?)
      ON CONFLICT (workspace_id, folder) DO UPDATE SET session_id = excluded.session_id, strict_roles = excluded.strict_roles
    `).run(workspaceId, folder, sessionId, Number(strictRoles))
    saveProjectWork(workspaceId, folder, { id: `root:${sessionId}`, kind: 'root', sessionId })
    if (roleKeys !== undefined || !strictRoles) saveProjectWork(workspaceId, folder, { id: 'roles', kind: 'roles', keys: roleKeys })
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

const workMetadata = {
  dispatchKind: 'dispatch_kind', runtimeProvider: 'runtime_provider', runtimeModel: 'runtime_model',
  runtimeEffort: 'runtime_effort', artifactsJson: 'artifacts_json', callbackPending: 'callback_pending',
  callbackSummary: 'callback_summary',
} as const
const workFields = Object.entries(workMetadata) as [keyof typeof workMetadata, string][]
const workColumns = workFields.map(([, column]) => column)
type WorkRow = { rowid: number; workspace_id: string; folder: string; data: string } & { [K in typeof workMetadata[keyof typeof workMetadata]]: string | number | null }

function workRecord<T>(row: WorkRow): T {
  const record = JSON.parse(row.data)
  if (record.source !== undefined) {
    for (const [field, column] of workFields) {
      const value = row[column as keyof WorkRow]
      if (value !== null) record[field] = field === 'artifactsJson' ? JSON.parse(value as string) : value
    }
    record.dispatchKind ??= { manual: 'manual', delegated: 'session', team: 'subagent' }[record.source as ProjectTask['source']]
  }
  return record as T
}

export function readProjectWork<T>(workspaceId: string, folder: string): T[] {
  const rows = getConnection().prepare('SELECT * FROM project_work WHERE workspace_id = ? AND folder = ? ORDER BY rowid')
    .all(workspaceId, folder) as unknown as WorkRow[]
  return rows.map(row => workRecord<T>(row))
}

export function readProjectRoleKeys(workspaceId: string, folder: string): string[] | undefined {
  const row = getConnection().prepare("SELECT data FROM project_work WHERE workspace_id = ? AND folder = ? AND id = 'roles'")
    .get(workspaceId, folder) as { data: string } | undefined
  return row === undefined ? undefined : (JSON.parse(row.data) as { keys?: string[] }).keys
}

export function saveProjectWork<T extends { id: string }>(workspaceId: string, folder: string, record: T): void {
  const data: { id: string } & Partial<ProjectTask> = { ...record }
  const values = workFields.map(([field]) => {
    const value = data[field]
    delete data[field]
    return field === 'artifactsJson' && value !== undefined ? JSON.stringify(value)
      : (value as string | number | undefined) ?? (field === 'callbackPending' ? 0 : null)
  })
  getConnection().prepare(`
    INSERT INTO project_work (workspace_id, folder, id, data, ${workColumns.join(', ')})
    VALUES (?, ?, ?, ?, ${workColumns.map(() => '?').join(', ')})
    ON CONFLICT (workspace_id, folder, id) DO UPDATE SET data = excluded.data,
      ${workColumns.map(column => `${column} = excluded.${column}`).join(', ')}
  `).run(workspaceId, folder, record.id, JSON.stringify(data), ...values)
}

/** 删除一条项目工作记录（编排往来日志的保留窗口靠它收敛）。 */
export function deleteProjectWork(workspaceId: string, folder: string, id: string): void {
  getConnection().prepare('DELETE FROM project_work WHERE workspace_id = ? AND folder = ? AND id = ?')
    .run(workspaceId, folder, id)
}

function locatedWork<T>(row: WorkRow) {
  return { workspaceId: row.workspace_id, folder: row.folder, rowId: row.rowid, record: workRecord<T>(row) }
}

export function claimProjectCallback<T>(sessionId: string, requestId: string, summary: string) {
  const row = getConnection().prepare(`UPDATE project_work SET callback_pending = 0, callback_summary = ?
    WHERE callback_pending = 1 AND json_extract(data, '$.callbackRequestId') = ? AND json_extract(data, '$.sessionId') = ?
    RETURNING rowid, *`).get(summary, requestId, sessionId) as unknown as WorkRow | undefined
  return row && locatedWork<T>(row)
}

export function queuedProjectCallbacks<T>(parentId: string) {
  if (!existsSync(dirsConfigPath())) return []
  const rows = getConnection().prepare(`SELECT rowid, * FROM project_work WHERE json_extract(data, '$.callbackQueued') = 1
    AND json_extract(data, '$.parentMainSessionId') = ? ORDER BY rowid`).all(parentId) as unknown as WorkRow[]
  return rows.map(row => locatedWork<T>(row))
}

export function readLocatedProjectWork<T>(rowId: number) {
  const row = getConnection().prepare('SELECT rowid, * FROM project_work WHERE rowid = ?').get(rowId) as unknown as WorkRow | undefined
  return row && locatedWork<T>(row)
}

export function takeQueuedProjectCallback(rowId: number): boolean {
  return getConnection().prepare(`UPDATE project_work SET data = json_remove(data, '$.callbackQueued')
    WHERE rowid = ? AND json_extract(data, '$.callbackQueued') = 1`).run(rowId).changes === 1
}

/** A local existence probe so the match helpers never touch the DB handle. */
function exists(path: string): boolean {
  try {
    statSync(path)
    return true
  } catch {
    return false
  }
}

/**
 * Canonicalize one directory, failing loud when it does not exist.
 * @param label - what the directory is, for the error.
 * @param path - the directory to canonicalize.
 * @returns the canonical path (Windows: the `\\?\` real path).
 */
export function requireCanonicalDirectory(label: string, path: string): string {
  if (!exists(path) || !statSync(path).isDirectory()) {
    throw new Error(`${label} is not an existing directory: ${path}`)
  }
  return realpathSync.native(path)
}

/**
 * Canonicalize one directory without failing: a missing or non-directory path
 * yields `undefined`. A dir that vanished after being configured must never
 * throw — it narrows the writable set instead of failing every match.
 * @param path - the directory to canonicalize.
 * @returns the canonical path, or `undefined` when the path is not a directory.
 */
export function tryCanonicalDirectory(path: string): string | undefined {
  try {
    return requireCanonicalDirectory('dir', path)
  } catch {
    return undefined
  }
}

/** One workspace's additional dirs, split into the survivors and the vanished. */
export interface AdditionalDirs {
  /** Canonical directories that still exist. */
  dirs: string[]
  /** Configured directories that no longer exist (skipped, never failing). */
  missingDirs: string[]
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
export function additionalDirsOf(record: WorkspaceDirs): AdditionalDirs {
  const dirs: string[] = []
  const missingDirs: string[] = []
  for (const dir of record.dirs) {
    const canonical = tryCanonicalDirectory(dir)
    if (canonical === undefined) missingDirs.push(dir)
    else dirs.push(canonical)
  }
  return { dirs, missingDirs }
}

/**
 * The workspace record whose canonical `path` equals the canonical session
 * workspace, if any.
 * @param records - the loaded records.
 * @param canonicalWorkspace - the canonical session cwd.
 * @returns the owner id, or undefined when no record anchors this workspace.
 */
export function matchingWorkspace(
  records: Record<string, WorkspaceDirs>,
  canonicalWorkspace: string,
): WorkspaceMatch | undefined {
  for (const [workspaceId, record] of Object.entries(records)) {
    if (tryCanonicalDirectory(record.path) !== canonicalWorkspace) continue
    const { dirs, missingDirs } = additionalDirsOf(record)
    return { workspaceId, roots: [canonicalWorkspace, ...dirs], missingDirs }
  }
  return undefined
}

/**
 * The canonical directory holding the data file. Exists by the store's
 * guarantee once any record is configured (the store creates the parent);
 * the runner derives the workspace SID from it — see `space-sid.ts`.
 */
export function dirsConfigDirectory(): string {
  return requireCanonicalDirectory('dirs config directory', dirname(resolve(dirsConfigPath())))
}

export interface CaseLocator { matterId: string; path: string; source: string }
export interface CaseBinding extends CaseLocator { id: string; revision: number; folder: string }

export function projectCase(id: string): CaseBinding | undefined {
  return getConnection().prepare('SELECT binding_id AS id, revision, folder, matter_id AS matterId, location AS path, source FROM project_cases WHERE project_id=?')
    .get(id) as CaseBinding | undefined
}

/** 每次确认都轮换关联标识，解除后重建也不会复用旧页面的版本。 */
export function replaceProjectCase(workspace: string, id: string, folder: string, expected: string | null, target: CaseLocator | null) {
  const db = getConnection()
  db.exec('BEGIN IMMEDIATE')
  try {
    const current = projectCase(id)
    if ((current?.id ?? null) !== expected || !db.prepare('SELECT 1 FROM project_identities WHERE workspace_id=? AND id=? AND folder=?').get(workspace,id,folder))
      throw new Error('项目或案件关联已变化，请刷新')
    db.prepare('DELETE FROM project_cases WHERE project_id=?').run(id)
    if (target) db.prepare('INSERT INTO project_cases (project_id,binding_id,revision,folder,matter_id,location,source,confirmed_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(id,crypto.randomUUID(),(current?.revision ?? 0)+1,folder,target.matterId,target.path,target.source,new Date().toISOString())
    const result = projectCase(id)
    db.exec('COMMIT')
    return result
  } catch (error) { db.exec('ROLLBACK'); throw error }
}
