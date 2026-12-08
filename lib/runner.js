import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { AclSandbox, AclWriteGrant, tempWriteSid, workspaceWriteSid } from "@deepseek-ai/dsh-sandbox-windows-acl";
import { DatabaseSync } from "node:sqlite";
//#region src/dirs-config.ts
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
/** The default data file location (`~/.dsh-workplace-pro/dirs.db`). */
const DEFAULT_DIRS_CONFIG_PATH = join(homedir(), ".dsh-workplace-pro", "dirs.db");
/**
* The pre-rename data file (`~/.dsh-codex-project/dirs.db`). Read-only source
* for the one-way copy in {@link migrateLegacyDirsDb} — never written or
* deleted by this plugin.
*/
const LEGACY_DIRS_CONFIG_PATH = join(homedir(), ".dsh-codex-project", "dirs.db");
/**
* The data file path: `$DSH_WORKPLACE_PRO_CONFIG` (or the pre-rename
* `$DSH_CODEX_PROJECT_CONFIG`) when set, else the default.
*/
function dirsConfigPath() {
	return process.env.DSH_WORKPLACE_PRO_CONFIG ?? process.env.DSH_CODEX_PROJECT_CONFIG ?? DEFAULT_DIRS_CONFIG_PATH;
}
/** SQLite sidecar files that must travel with the main database file. */
const SQLITE_SIDECARS = ["-wal", "-shm"];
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
function migrateLegacyDirsDb(targetPath = DEFAULT_DIRS_CONFIG_PATH, legacyPath = LEGACY_DIRS_CONFIG_PATH) {
	if (process.env.DSH_WORKPLACE_PRO_CONFIG !== void 0 || process.env.DSH_CODEX_PROJECT_CONFIG !== void 0) return false;
	if (targetPath === legacyPath) return false;
	if (existsSync(targetPath) || !existsSync(legacyPath)) return false;
	mkdirSync(dirname(targetPath), {
		recursive: true,
		mode: 448
	});
	copyFileSync(legacyPath, targetPath);
	for (const sidecar of SQLITE_SIDECARS) if (existsSync(`${legacyPath}${sidecar}`)) copyFileSync(`${legacyPath}${sidecar}`, `${targetPath}${sidecar}`);
	return true;
}
/** The SQLite table backing the record set: one row per workspace. */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS workspaces (
    workspace_id TEXT PRIMARY KEY,
    path         TEXT NOT NULL,
    dirs_json    TEXT NOT NULL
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
`;
let connectionPath;
let connection;
/** The open handle for the current DB path (creating parent/schema on first use). */
function getConnection() {
	const path = dirsConfigPath();
	if (connection !== void 0 && connectionPath === path) return connection;
	closeDirsDb();
	try {
		migrateLegacyDirsDb(path);
	} catch {}
	mkdirSync(dirname(path), { recursive: true });
	const next = new DatabaseSync(path);
	try {
		next.exec("PRAGMA busy_timeout = 5000");
		next.exec(SCHEMA);
		migrateOrchestration(next);
	} catch (error) {
		next.close();
		throw error;
	}
	connection = next;
	connectionPath = path;
	return next;
}
function migrateOrchestration(db) {
	const version = db.prepare("PRAGMA user_version");
	if (Number(version.get()?.user_version) >= 2) return;
	const columns = {
		project_identities: {
			lead_mode: "TEXT NOT NULL DEFAULT 'work' CHECK (lead_mode IN ('work', 'lead'))",
			confirm_before_dispatch: "INTEGER NOT NULL DEFAULT 1 CHECK (confirm_before_dispatch IN (0, 1))",
			auto_callback: "INTEGER NOT NULL DEFAULT 1 CHECK (auto_callback IN (0, 1))",
			default_routes: "TEXT",
			max_concurrency: "INTEGER NOT NULL DEFAULT 2 CHECK (max_concurrency BETWEEN 1 AND 5)"
		},
		project_work: {
			dispatch_kind: "TEXT CHECK (dispatch_kind IN ('session', 'subagent', 'manual'))",
			runtime_provider: "TEXT",
			runtime_model: "TEXT",
			runtime_effort: "TEXT",
			artifacts_json: "TEXT",
			callback_pending: "INTEGER NOT NULL DEFAULT 0 CHECK (callback_pending IN (0, 1))",
			callback_summary: "TEXT"
		}
	};
	db.exec("BEGIN IMMEDIATE");
	try {
		for (const [table, definitions] of Object.entries(columns)) {
			const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name));
			for (const [column, definition] of Object.entries(definitions)) if (!existing.has(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
		}
		db.exec(`CREATE INDEX IF NOT EXISTS project_callback_pending
      ON project_work(json_extract(data, '$.callbackRequestId'), json_extract(data, '$.sessionId')) WHERE callback_pending = 1;
      CREATE INDEX IF NOT EXISTS project_callback_queued
      ON project_work(json_extract(data, '$.parentMainSessionId')) WHERE json_extract(data, '$.callbackQueued') = 1;`);
		db.exec("PRAGMA user_version = 2");
		db.exec("COMMIT");
	} catch (error) {
		db.exec("ROLLBACK");
		throw error;
	}
}
/** Close the open handle (idempotent). Tests call this before removing a DB. */
function closeDirsDb() {
	if (connection !== void 0) {
		try {
			connection.close();
		} catch {}
		connection = void 0;
		connectionPath = void 0;
	}
}
/**
* Load the configured workspace dirs from the SQLite store. A missing file
* means none; a row whose `path`/`dirs_json` is not the documented shape is a
* configuration error and throws.
* @returns the configured records (possibly empty).
*/
function loadWorkspaceDirs() {
	const rows = getConnection().prepare("SELECT workspace_id, path, dirs_json FROM workspaces").all();
	const records = {};
	for (const row of rows) {
		let dirs;
		try {
			dirs = JSON.parse(row.dirs_json);
		} catch (error) {
			throw new Error(`DSH config row ${row.workspace_id} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
		}
		if (typeof row.path !== "string" || row.path === "") throw new Error(`workspace ${row.workspace_id} must have a non-empty string "path"`);
		if (!Array.isArray(dirs) || dirs.some((dir) => typeof dir !== "string" || dir === "")) throw new Error(`workspace ${row.workspace_id} dirs must be an array of non-empty strings`);
		records[row.workspace_id] = {
			path: row.path,
			dirs
		};
	}
	return records;
}
Object.entries({
	dispatchKind: "dispatch_kind",
	runtimeProvider: "runtime_provider",
	runtimeModel: "runtime_model",
	runtimeEffort: "runtime_effort",
	artifactsJson: "artifacts_json",
	callbackPending: "callback_pending",
	callbackSummary: "callback_summary"
}).map(([, column]) => column);
/** A local existence probe so the match helpers never touch the DB handle. */
function exists(path) {
	try {
		statSync(path);
		return true;
	} catch {
		return false;
	}
}
/**
* Canonicalize one directory, failing loud when it does not exist.
* @param label - what the directory is, for the error.
* @param path - the directory to canonicalize.
* @returns the canonical path (Windows: the `\\?\` real path).
*/
function requireCanonicalDirectory(label, path) {
	if (!exists(path) || !statSync(path).isDirectory()) throw new Error(`${label} is not an existing directory: ${path}`);
	return realpathSync.native(path);
}
/**
* Canonicalize one directory without failing: a missing or non-directory path
* yields `undefined`. A dir that vanished after being configured must never
* throw — it narrows the writable set instead of failing every match.
* @param path - the directory to canonicalize.
* @returns the canonical path, or `undefined` when the path is not a directory.
*/
function tryCanonicalDirectory(path) {
	try {
		return requireCanonicalDirectory("dir", path);
	} catch {
		return;
	}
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
function additionalDirsOf(record) {
	const dirs = [];
	const missingDirs = [];
	for (const dir of record.dirs) {
		const canonical = tryCanonicalDirectory(dir);
		if (canonical === void 0) missingDirs.push(dir);
		else dirs.push(canonical);
	}
	return {
		dirs,
		missingDirs
	};
}
/**
* The workspace record whose canonical `path` equals the canonical session
* workspace, if any.
* @param records - the loaded records.
* @param canonicalWorkspace - the canonical session cwd.
* @returns the owner id, or undefined when no record anchors this workspace.
*/
function matchingWorkspace(records, canonicalWorkspace) {
	for (const [workspaceId, record] of Object.entries(records)) {
		if (tryCanonicalDirectory(record.path) !== canonicalWorkspace) continue;
		const { dirs, missingDirs } = additionalDirsOf(record);
		return {
			workspaceId,
			roots: [canonicalWorkspace, ...dirs],
			missingDirs
		};
	}
}
/**
* The canonical directory holding the data file. Exists by the store's
* guarantee once any record is configured (the store creates the parent);
* the runner derives the workspace SID from it — see `space-sid.ts`.
*/
function dirsConfigDirectory() {
	return requireCanonicalDirectory("dirs config directory", dirname(resolve(dirsConfigPath())));
}
//#endregion
//#region src/space-sid.ts
/**
* The workspace's write SID derivation. Kept apart from `dirs-config.ts`
* (which the seam and the fs provider import) so those bundles never pull
* in the windows-acl/koffi dependency — only the confinement runner needs
* the SID.
* @module dsh-workplace-pro/space-sid
*/
/**
* The workspace's write SID: derived from the config file's canonical
* directory plus the workspace id — a distinct identity per workspace that
* never collides with any single root's workspace SID (a core session
* granted only its own workspace SID cannot follow a workspace root's ACE
* into another root of the recorded set).
*/
function workspaceDirsWriteSid(workspaceId) {
	return workspaceWriteSid(join(dirsConfigDirectory(), "workspaces", workspaceId));
}
//#endregion
//#region src/runner.ts
/**
* The dsh-workplace-pro confinement runner: the argv-prefix wrapper the
* codex-project seam spawns in place of the Linux bwrap profile when a
* session runs inside a workspace that owns additional writable dirs on
* Windows. It reads the bwrap-style argv, resolves the workspace whose
* canonical `path` equals the bind root, and confines the wrapped command
* under the `@deepseek-ai/dsh-sandbox-windows-acl` restricted token with a
* WORKSPACE-level write SID granted on EVERY surviving root (`path` + dirs)
* — the official AclSandbox multi-writable-dir shape, one token, N ACEs,
* still under workspace-write permission. Sessions outside any recorded
* workspace (or with a record that has no dirs) keep the core behavior:
* workspace-write delegates to the core windows-acl runner with the seam's
* exact grant + argv contract (per-workspace SID), and read-only confines
* wrapper-locally (no grants exist to share).
*
* Stable argv contract (bwrap-compatible subset; the seam builds it):
*   [node, runner.js, '--ro-bind', '/', '/', '--dev', '/dev',
*    '--proc', '/proc', '--die-with-parent', '--tmpfs', '/tmp',
*    '--bind', <root>, <root>, '--', <argv...>]
* `--ro-bind`/`--dev`/`--proc`/`--die-with-parent` are accepted no-ops
* (Linux profile markers with no Windows effect). `--tmpfs` selects
* workspace-write mode; `--bind <src> <dst>` (src === dst only) names the
* workspace root. Everything after `--` is the confined command.
*
* Branches:
*  - workspace-write + workspace match (the bind root is the canonical
*    `path` of a record with at least one dir): `AclSandbox({
*    writableDirs: roots, tempDir, writeSid: workspaceDirsWriteSid(id),
*    tempWriteSid, mode: 'workspace-write' })` with `manageDacls: true` —
*    init() materializes the workspace SID's Write ACE on every surviving
*    root (STANDING, the cross-session reuse cache, exactly like a core
*    workspace grant) plus the revocable private-temp ACE, spawns with
*    stdio inherited, and dispose() revokes only the temp ACE. The child's
*    token carries [workspaceSid, tempSid], so writes pass exactly where a
*    root or the private temp carries the capability.
*  - workspace-write otherwise (no record match, or a record with no dirs):
*    materialize the per-workspace grants (workspace standing, temp
*    revocable — the core seam's `manageDacls: false` contract) and delegate
*    to the core runner at `@deepseek-ai/dsh-sandbox-windows-acl/runner`
*    with its exact argv. Bit-identical to the core seam.
*  - read-only: `AclSandbox({ writableDirs: [], tempDir: null, mode:
*    'read-only' })` — the official restricting-list-I token, no capability
*    SIDs, no grants, ambient temp untouched. (The read-only bwrap profile
*    carries no workspace root, so there is nothing to delegate.)
*
* Workspace discovery: `DSH_CODEX_PROJECT_CONFIG` names a JSON file
* `{ "workspaces": { "<id>": { path, dirs } } }` (the plugin seam will
* point it at its data store; the prototype reads it directly). The bind
* root and each record's `path` are matched in canonical form; a record
* whose configured dir vanished narrows to the surviving roots — the
* token's Write ACEs materialize only on roots that still exist, and
* writes to the dead dir fail naturally (the directory is gone), so a dead
* dir never poisons unrelated sessions.
*
* The workspace SID derives from the config file's canonical directory plus
* the workspace id via workspaceWriteSid(), NOT from any single root: a
* workspace SID is a distinct identity, so a core session granted only its
* own workspace SID cannot follow a workspace root's ACE into another root
* of the recorded set, and a recorded-workspace session's token cannot use
* one root's core ACE for a root it was not granted. (Same 2-subauthority
* shape, different digest input.)
*
* Failure contract (mirrors the core runner): every runner-side failure
* prints `codex-project-run: <detail>` to stderr and exits 127; the confined
* child is NEVER spawned unrestricted. The wrapper survives a console
* CTRL+C via no-op signal listeners so the child's exit and the revocations
* still run — a native-exe wrapper would use the core runner's
* SetConsoleCtrlHandler instead (prototype limitation).
* @module dsh-workplace-pro/runner
*/
const RUNNER_SIGNATURE = "codex-project-run";
const RUNNER_FAILURE_EXIT = 127;
var RunnerFailure = class extends Error {};
/** Print the runner-failure signature line and unwind. */
function fail(detail) {
	process.stderr.write(`${RUNNER_SIGNATURE}: ${detail}\n`);
	throw new RunnerFailure(detail);
}
function parseArgs(raw) {
	let workspace;
	let sawTmpfs = false;
	let index = 0;
	for (; index < raw.length; index++) {
		const token = raw[index];
		if (token === void 0) break;
		if (token === "--") {
			index++;
			break;
		}
		switch (token) {
			case "--ro-bind":
				if (raw[index + 2] === void 0) fail("missing value after --ro-bind");
				index += 2;
				break;
			case "--dev":
			case "--proc":
			case "--tmpfs":
				if (raw[index + 1] === void 0) fail(`missing value after ${token}`);
				if (token === "--tmpfs") sawTmpfs = true;
				index += 1;
				break;
			case "--die-with-parent": break;
			case "--bind": {
				const src = raw[index + 1];
				const dst = raw[index + 2];
				if (src === void 0 || dst === void 0) fail("missing value after --bind");
				if (workspace !== void 0) fail("multiple --bind entries are not supported");
				if (src !== dst) fail("--bind src/dst mismatch is not supported");
				workspace = src;
				index += 2;
				break;
			}
			default: fail(`unknown argument: ${token}`);
		}
	}
	const mode = sawTmpfs ? "workspace-write" : "read-only";
	if (mode === "workspace-write" && workspace === void 0) fail("workspace-write requires --bind <root> <root>");
	if (mode === "read-only" && workspace !== void 0) fail("read-only does not accept --bind");
	const argv = raw.slice(index);
	const command = argv[0];
	if (command === void 0) fail("missing command after --");
	return {
		workspace,
		mode,
		command,
		args: argv.slice(1)
	};
}
/** The private temp directory (caller-owned by construction), removed with the run. */
function createPrivateTempDir() {
	return mkdtempSync(join(tmpdir(), "dsh-space-"));
}
/** Rewrite TMP/TEMP in this process's environment so the confined child inherits the private temp. */
function redirectTempEnv(privateTempDir) {
	process.env.TMP = privateTempDir;
	process.env.TEMP = privateTempDir;
}
/** Run the core windows-acl runner with inherited stdio and mirror its exit code. */
function runCoreRunner(coreRunner, args) {
	return new Promise((resolvePromise, reject) => {
		const child = spawn(process.execPath, [coreRunner, ...args], { stdio: "inherit" });
		child.once("error", reject);
		child.once("exit", (code) => {
			resolvePromise(code ?? RUNNER_FAILURE_EXIT);
		});
	});
}
/**
* The wrapper-local confine skeleton: init the sandbox (fail-closed), spawn
* the command with the caller's stdio inherited, mirror the exit code, and
* always dispose (revoking the revocable temp grant; standing space-root
* ACEs stay as the reuse cache). Cleanup failures are reported without
* masking the child's exit code.
*/
async function confine(sandbox, command, args) {
	let initialized = false;
	try {
		await sandbox.init();
		initialized = true;
		return (await sandbox.spawn({
			command,
			args,
			stdio: "inherit"
		}).wait()).exitCode;
	} finally {
		if (initialized) try {
			sandbox.dispose();
		} catch (error) {
			process.stderr.write(`${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`);
		}
	}
}
/**
* The core-seam-equivalent branch: materialize the per-workspace grants
* (workspace standing, private temp revocable) and delegate to the core
* runner with the seam's exact argv contract.
*/
async function runDelegation(parsed, canonicalWorkspace) {
	const coreRunner = createRequire(import.meta.url).resolve("@deepseek-ai/dsh-sandbox-windows-acl/runner");
	const privateTempDir = createPrivateTempDir();
	const writeSid = workspaceWriteSid(canonicalWorkspace);
	const privateTempSid = tempWriteSid(privateTempDir);
	const grant = AclWriteGrant.create(writeSid);
	try {
		grant.add(canonicalWorkspace, true);
		grant.add(privateTempDir, false);
		return await runCoreRunner(coreRunner, [
			"--workspace",
			canonicalWorkspace,
			"--temp",
			privateTempDir,
			"--mode",
			"workspace-write",
			"--write-sid",
			writeSid,
			"--temp-write-sid",
			privateTempSid,
			"--",
			parsed.command,
			...parsed.args
		]);
	} finally {
		try {
			grant.dispose();
		} catch (error) {
			process.stderr.write(`${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`);
		}
		try {
			rmSync(privateTempDir, {
				recursive: true,
				force: true
			});
		} catch (error) {
			process.stderr.write(`${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`);
		}
	}
}
/**
* The multi-dir workspace branch: one workspace-level SID, one restricted
* token, Write ACEs on every SURVIVING root (`path` + existing dirs)
* (standing) plus the private temp (revocable), spawned with the caller's
* stdio inherited. A configured dir that vanished is skipped — the token
* never grants a dead directory.
*/
async function runDirsBranch(parsed, match) {
	const privateTempDir = createPrivateTempDir();
	const sandbox = new AclSandbox({
		writableDirs: match.roots,
		tempDir: privateTempDir,
		writeSid: workspaceDirsWriteSid(match.workspaceId),
		tempWriteSid: tempWriteSid(privateTempDir),
		mode: "workspace-write",
		manageDacls: true
	});
	try {
		redirectTempEnv(privateTempDir);
		return await confine(sandbox, parsed.command, parsed.args);
	} finally {
		try {
			rmSync(privateTempDir, {
				recursive: true,
				force: true
			});
		} catch (error) {
			process.stderr.write(`${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`);
		}
	}
}
/**
* The read-only branch: the official restricting-list-I token, no capability
* SIDs, no grants, ambient temp untouched. (The read-only bwrap profile
* carries no workspace root, so there is nothing to delegate.)
*/
async function runReadOnly(parsed) {
	return confine(new AclSandbox({
		writableDirs: [],
		tempDir: null,
		mode: "read-only",
		manageDacls: true
	}), parsed.command, parsed.args);
}
async function main() {
	if (process.platform !== "win32") fail("codex-project-run only supports win32");
	process.on("SIGINT", () => {});
	process.on("SIGBREAK", () => {});
	const parsed = parseArgs(process.argv.slice(2));
	if (parsed.mode === "read-only") return runReadOnly(parsed);
	const canonicalWorkspace = requireCanonicalDirectory("--bind workspace", parsed.workspace);
	const match = matchingWorkspace(loadWorkspaceDirs(), canonicalWorkspace);
	if (match !== void 0 && match.roots.length > 1) return runDirsBranch(parsed, match);
	return runDelegation(parsed, canonicalWorkspace);
}
main().then((exitCode) => {
	process.exitCode = exitCode;
}, (error) => {
	if (!(error instanceof RunnerFailure)) process.stderr.write(`${RUNNER_SIGNATURE}: ${error instanceof Error ? error.message : String(error)}\n`);
	process.exitCode = RUNNER_FAILURE_EXIT;
});
//#endregion
export {};
