import { fileURLToPath } from "node:url";
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { defineTool } from "@deepseek-ai/dsh-tools";
import "@deepseek-ai/dsh-user-approval";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import { homedir } from "node:os";
import { dirname, extname, isAbsolute, join, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { open, opendir, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
//#region src/dirs-config.ts
/**
* dsh-workplace-pro configuration access: the additional-writable-dir model.
* One workspace owns a record `{ path, dirs }` — `path` is the canonical main
* workspace directory (the matching anchor the runner also uses), `dirs` are
* the additional writable directories the workspace's sessions may read/write.
* The record set is the plugin's ONLY persisted state; sessions whose cwd is
* outside every record, or whose owning record has no dirs, keep the core
* single-workspace behavior.
*
* Records live in a SQLite database at `$DSH_CODEX_PROJECT_CONFIG` when set,
* else `~/.dsh-codex-project/dirs.db`. SQLite commits a config update in one
* transactional write — it never depends on the temp-file + rename swap that
* Windows can fail with EPERM when the target is briefly locked. A single
* `workspaces` table holds one row per record; `dirs` is stored as JSON text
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
/** The default data file location (`~/.dsh-codex-project/dirs.db`). */
const DEFAULT_DIRS_CONFIG_PATH = join(homedir(), ".dsh-codex-project", "dirs.db");
/** The data file path: `$DSH_CODEX_PROJECT_CONFIG`, else the default. */
function dirsConfigPath() {
	return process.env.DSH_CODEX_PROJECT_CONFIG ?? DEFAULT_DIRS_CONFIG_PATH;
}
/** The SQLite table backing the record set: one row per workspace. */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS workspaces (
    workspace_id TEXT PRIMARY KEY,
    path         TEXT NOT NULL,
    dirs_json    TEXT NOT NULL
  ) STRICT;
`;
let connectionPath;
let connection;
/** The open handle for the current DB path (creating parent/schema on first use). */
function getConnection() {
	const path = dirsConfigPath();
	if (connection !== void 0 && connectionPath === path) return connection;
	closeDirsDb();
	mkdirSync(dirname(path), { recursive: true });
	const next = new DatabaseSync(path);
	next.exec("PRAGMA busy_timeout = 5000");
	next.exec(SCHEMA);
	connection = next;
	connectionPath = path;
	return next;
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
/**
* Replace the whole record set in one transaction. This is the ONLY write
* primitive the store uses; a single transaction means the set is never
* observed half-updated, and it needs no temp file + rename (the Windows-EPERM
* trap the JSON loader fell into).
* @param records - the full record map to persist.
*/
function writeWorkspaceDirs(records) {
	const db = getConnection();
	const entries = Object.entries(records).map(([workspace_id, record]) => ({
		workspace_id,
		path: record.path,
		dirs_json: JSON.stringify(record.dirs)
	}));
	db.exec("BEGIN IMMEDIATE");
	try {
		db.prepare("DELETE FROM workspaces").run();
		const insert = db.prepare("INSERT INTO workspaces (workspace_id, path, dirs_json) VALUES (?, ?, ?)");
		for (const entry of entries) insert.run(entry.workspace_id, entry.path, entry.dirs_json);
		db.exec("COMMIT");
	} catch (error) {
		try {
			db.exec("ROLLBACK");
		} catch {}
		throw error;
	}
}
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
/** The dsh `<system-reminder>` framing convention (agent-instructions, tool-skill). */
const REMINDER_OPEN = "<system-reminder>";
const REMINDER_CLOSE = "</system-reminder>";
/**
* The model-facing `<system-reminder>` text describing one workspace's
* writable set: the main workspace path plus every additional dir, then a
* sentence noting the additional dirs are governed by the same permission as
* the main workspace. Roots are shown in their configured (canonical-ish)
* spelling; the current-workspace marker compares canonical forms. Directory
* list plus the permission hint — no file contents, missing dirs silently
* skipped. English copy on purpose — the reminder is model-facing prompt
* text.
* @param workspaceId - the owning workspace.
* @param record - the workspace's persisted record.
* @param canonicalWorkspace - the canonical session workspace.
* @returns the reminder text, one `<system-reminder>` block.
*/
function composeWorkspaceContextText(workspaceId, record, canonicalWorkspace) {
	const lines = [`- ${record.path}${tryCanonicalDirectory(record.path) === canonicalWorkspace ? " (current session workspace)" : ""}`];
	for (const dir of record.dirs) if (tryCanonicalDirectory(dir) !== void 0) lines.push(`- ${dir}`);
	return [
		REMINDER_OPEN,
		`[Workspace sharing] The current session workspace (${workspaceId}) is associated with these directories:`,
		...lines,
		"The additional directories above are governed by the same permissions as the main workspace.",
		REMINDER_CLOSE
	].join("\n");
}
/**
* Whether the session already carries this exact reminder as the MOST RECENT
* injection from this plugin. Walks the model-visible derived history from the
* tail backwards and stops at the first plugin `user/message` tagged with
* `PLUGIN_NAME`, comparing its content. Because the reminder text is a pure
* function of the directory set, an identical newest reminder means the
* directory set did not change since the last injection → skip; a different
* one (a stale list on a resumed session, or a set that changed after
* add-dir / the manage dialog) means the model is out of date → fold again.
* @param session - the live session (real `Session`: derived messages, not `eventAt`).
* @param message - the reminder message about to be folded in.
* @returns true when an equivalent reminder is already the newest one.
*/
function hasIdenticalInjection(session, message) {
	for (const prior of session.deriveMessages().toReversed()) {
		if (prior.role !== "user") continue;
		if (prior.source.kind !== "plugin:dsh-multi-project") continue;
		return JSON.stringify(prior.content) === JSON.stringify(message.content);
	}
	return false;
}
/**
* Build the reminder for a session cwd, or `undefined` when the workspace is
* outside every record / has no surviving additional dir.
* @param cwd - the session's working directory.
* @returns the reminder user message, or undefined when nothing applies.
*/
function computeWorkspaceReminder(cwd) {
	if (cwd === void 0) return void 0;
	const canonicalWorkspace = requireCanonicalDirectory("session workspace", cwd);
	const match = matchingWorkspace(loadWorkspaceDirs(), canonicalWorkspace);
	if (match === void 0 || match.roots.length <= 1) return void 0;
	const record = loadWorkspaceDirs()[match.workspaceId];
	if (record === void 0) return void 0;
	return createUserMessage({
		content: [{
			type: "text",
			text: composeWorkspaceContextText(match.workspaceId, record, canonicalWorkspace)
		}],
		source: { kind: "plugin:dsh-multi-project" }
	});
}
/**
* Fold the reminder into a proposed step, right after the claimed batch, but
* only when the directory set changed since the last injection — i.e. the
* reminder differs from the newest plugin reminder already on the surface.
* A fresh session seeds once; an unchanged set across later user messages is
* a no-op; add-dir or the manage dialog changes the set and the next user
* message re-folds. No-op when the step is rejected, claims no user
* messages, no record matches, or the identical reminder is already the
* newest one.
* @param decision - the pre-step decision produced so far.
* @param claimed - the messages this step claimed from the inbox.
* @param session - the live session (dedup via `deriveMessages`).
* @returns the (possibly rewritten) decision.
*/
function foldWorkspaceContext(decision, claimed, session) {
	if (decision.kind !== "enter") return decision;
	if (claimed.length === 0) return decision;
	const reminder = computeWorkspaceReminder(session.header.cwd);
	if (reminder === void 0) return decision;
	if (hasIdenticalInjection(session, reminder)) return decision;
	const lastClaimedIndex = decision.messages.findLastIndex((message) => claimed.includes(message));
	const insertAt = lastClaimedIndex >= 0 ? lastClaimedIndex + 1 : decision.messages.length;
	return {
		kind: "enter",
		messages: decision.messages.toSpliced(insertAt, 0, reminder)
	};
}
//#endregion
//#region src/seatbelt-grant.ts
/**
* The macOS shell grant: the record's shared roots, added to the Seatbelt
* profile the CORE already built for this command.
*
* ## Why this exists
*
* On Windows the plugin routes `ctx.sandbox.confine` through its own runner,
* which hands the child a restricted token carrying every writable root. macOS
* has no such runner here, so the shell kept the core's single-root profile and
* a shared directory was writable by the FILE tools (`ctx.fs`, which the write
* grant covers) but not by `bash` — the agent could create a file there and then
* not remove it with `rm`. Measured: `bash: …/.__write_test__: Operation not
* permitted`, exactly what a session in a recorded workspace reports.
*
* ## How it widens, and why this way
*
* The profile is `(allow default) (deny file-write*) (allow file-write* …)`, and
* SBPL resolves conflicts by letting a LATER rule override an earlier one — the
* core's own file already relies on that ordering. So the grant is one more
* `(allow file-write* (subpath …))` clause APPENDED to the core's profile text.
*
* Nothing about the core's profile is restated here: it is read out of the argv
* the core produced, so a change to its base rules (a new deny, a different temp
* root) is inherited rather than drifted from. This module only adds subpaths
* that the plugin's own records declare — the same roots the `ctx.fs` write
* grant already applies — and only for `workspace-write`.
*
* An argv whose shape is not recognised is returned as `undefined`, and the
* caller passes the core's own result through untouched: failing to widen is a
* missing feature, while widening the wrong thing would be a sandbox hole.
* @module dsh-workplace-pro/seatbelt-grant
*/
/** Quote one path as an SBPL string literal (the core's own escaping). */
function sbplString(path) {
	return `"${path.replaceAll("\\", "\\\\").replaceAll("\"", "\\\"")}"`;
}
/**
* Add writable roots to a Seatbelt-wrapped argv.
* @param argv - the argv the core's provider produced.
* @param roots - absolute canonical roots to grant (an empty list grants nothing).
* @returns the widened argv, or `undefined` when this is not a Seatbelt wrap.
*/
function widenSeatbeltArgv(argv, roots) {
	if (roots.length === 0) return void 0;
	const at = argv.findIndex((part, index) => part === "-p" && (argv[index + 1] ?? "").startsWith("(version "));
	if (at < 0) return void 0;
	const profile = argv[at + 1];
	const clause = ` (allow file-write* ${roots.map((root) => `(subpath ${sbplString(root)})`).join(" ")})`;
	const widened = [...argv];
	widened[at + 1] = profile + clause;
	return widened;
}
/**
* The canonical roots a policy's record adds beyond the session workspace.
* @param roots - the record's canonical roots (workspace first).
* @returns the additional roots.
*/
function additionalRoots(roots, workspaceRoot) {
	return roots.filter((root) => root !== workspaceRoot);
}
//#endregion
//#region src/seam.ts
/** The runner's failure signature (must match `src/runner.ts`). */
const RUNNER_SIGNATURE = "codex-project-run: ";
/**
* The bwrap workspace-write profile the wrapper parses: the argv
* `@deepseek-ai/dsh-sandbox-local`'s `bwrapProfileArgs(policy)` builds for
* workspace-write, minus `--unshare-pid` (the wrapper only reads the mounts).
* Keep this and the wrapper's parser in lockstep.
*/
function bwrapWorkspaceWriteArgs(workspaceRoot) {
	return [
		"--ro-bind",
		"/",
		"/",
		"--dev",
		"/dev",
		"--proc",
		"/proc",
		"--die-with-parent",
		"--tmpfs",
		"/tmp",
		"--bind",
		workspaceRoot,
		workspaceRoot
	];
}
/**
* Wrap one sandbox provider's confine in the codex-project routing.
*
* `SandboxProvider.confine` is `(argv, policy, signal?) => Promise<ConfinedArgv>`
* in 0.1.7-rc.1 (verified against the host package's `lib/types/index.d.ts`):
* the wrapper mirrors that signature, forwards the caller's `AbortSignal` to
* the core on every delegating path, and awaits the core on the macOS path
* before widening its result.
* @param sandbox - the sandbox service instance (`ctx.get('sandbox')`).
* @param runnerPath - absolute path of the built `lib/runner.js`.
* @returns a disposer restoring the original confine (fiber teardown; HMR
*   reloads re-apply the whole tree, so a fresh provider gets wrapped again).
*/
function wrapSandboxConfine(sandbox, runnerPath) {
	const original = sandbox.confine;
	sandbox.confine = async (argv, policy, signal) => {
		signal?.throwIfAborted();
		const core = () => Reflect.apply(original, sandbox, [
			argv,
			policy,
			signal
		]);
		if (policy.mode !== "workspace-write") return core();
		if (process.platform !== "win32" && process.platform !== "darwin") return core();
		const grant = workspaceGrant(policy.workspaceRoot);
		if (grant === void 0) return core();
		if (process.platform === "darwin") {
			const confined = await core();
			const widened = widenSeatbeltArgv(confined.argv, grant.sharedRoots);
			return widened === void 0 ? confined : {
				...confined,
				argv: widened
			};
		}
		return {
			argv: [
				process.execPath,
				runnerPath,
				...bwrapWorkspaceWriteArgs(grant.canonicalWorkspace),
				"--",
				...argv
			],
			enforcement: "partial",
			denialSignatures: ["read-only file system", "permission denied"],
			runnerFailureRules: [{ fatalSignatures: [RUNNER_SIGNATURE] }]
		};
	};
	return () => {
		sandbox.confine = original;
	};
}
/**
* Resolve the plugin's grant for one confine call.
* @param workspaceRoot - the policy's workspace root (the session cwd).
* @returns the grant, or `undefined` when this call is not the plugin's
*   business — no record for that workspace, or a record that adds no root.
*/
function workspaceGrant(workspaceRoot) {
	let canonicalWorkspace;
	try {
		canonicalWorkspace = requireCanonicalDirectory("session workspace", workspaceRoot);
	} catch {
		return;
	}
	const match = matchingWorkspace(loadWorkspaceDirs(), canonicalWorkspace);
	if (match === void 0) return void 0;
	const sharedRoots = additionalRoots(match.roots, canonicalWorkspace);
	return sharedRoots.length === 0 ? void 0 : {
		canonicalWorkspace,
		sharedRoots
	};
}
//#endregion
//#region src/containment.ts
const MISSING_CODES = /* @__PURE__ */ new Set(["ENOENT", "ENOTDIR"]);
function isMissing(error) {
	const code = error.code;
	return MISSING_CODES.has(code);
}
function comparablePath(path, caseSensitive) {
	return caseSensitive ? path : path.toLowerCase();
}
function isLexicallyUnder(path, root, caseSensitive) {
	const comparableTarget = comparablePath(path, caseSensitive);
	const comparableRoot = comparablePath(root, caseSensitive);
	if (comparableTarget === comparableRoot) return true;
	const prefix = comparableRoot.endsWith(sep) ? comparableRoot : comparableRoot + sep;
	return comparableTarget.startsWith(prefix);
}
async function statIfPresent(path) {
	try {
		return await stat(path, { bigint: true });
	} catch (error) {
		if (isMissing(error)) return void 0;
		throw error;
	}
}
function sameIdentity(left, right) {
	return left.dev === right.dev && left.ino === right.ino;
}
/**
* Determine whether a canonical target is a writable root or lies beneath it.
* The lexical fast path handles normal canonical spellings. When spellings
* differ, walk the target's existing ancestors and compare filesystem identity
* with the root; this recognizes Windows long-name/8.3 aliases and casing
* without weakening containment to a textual approximation.
* @param path - canonical target key, which may end in a missing suffix.
* @param root - canonical writable root.
* @param caseSensitive - whether lexical comparison preserves case; defaults
*   to the host filesystem convention used by supported platforms.
* @returns whether the target is the root or a descendant of it.
*/
async function isPathUnder(path, root, caseSensitive = process.platform !== "win32") {
	if (isLexicallyUnder(path, root, caseSensitive)) return true;
	const rootInfo = await statIfPresent(root);
	if (!rootInfo) return false;
	let ancestor = path;
	while (true) {
		const ancestorInfo = await statIfPresent(ancestor);
		if (ancestorInfo && sameIdentity(ancestorInfo, rootInfo)) return true;
		const parent = dirname(ancestor);
		if (parent === ancestor) return false;
		ancestor = parent;
	}
}
//#endregion
//#region src/fs-patch.ts
/**
* The policy the core fence must see for one mutation.
*
* Returns the caller's policy unchanged whenever this plugin has no business
* widening the grant — which is also the path a refusal takes, so the core
* produces it.
* @param fs - the mounted service (its `resolve` canonicalizes the target).
* @param target - the mutation target.
* @param policy - the per-call policy the caller passed.
* @returns the policy to pass through.
*/
async function routedPolicy(fs, target, policy) {
	if (policy === void 0 || policy.mode !== "workspace-write") return policy;
	try {
		const canonicalWorkspace = tryCanonicalDirectory(policy.workspaceRoot);
		if (canonicalWorkspace === void 0) return policy;
		const match = matchingWorkspace(loadWorkspaceDirs(), canonicalWorkspace);
		if (match === void 0 || match.roots.length <= 1) return policy;
		const fresh = await fs.resolve(target.displayPath);
		for (const root of match.roots) if (await isPathUnder(String(fresh.targetKey), root)) return {
			mode: "workspace-write",
			workspaceRoot: root
		};
	} catch {}
	return policy;
}
/**
* Install the multi-root write grant over the mounted fs service.
*
* Both mutations are patched on the INSTANCE the host already holds, so every
* existing caller — the read/write/edit tools, the string-replace editor —
* keeps using the core implementation, the core's atomic mechanics, and the
* core's errors. Reads are not touched: they were never root-fenced.
* @param fs - the mounted fs service.
* @returns the disposer, restoring the exact previous methods.
*/
function applyMultiRootWrites(fs) {
	const originalWrite = fs.writeText;
	const originalEdit = fs.editText;
	fs.writeText = async (target, content, expected, signal, policy) => originalWrite.call(fs, target, content, expected, signal, await routedPolicy(fs, target, policy));
	fs.editText = async (target, edit, expected, signal, policy) => originalEdit.call(fs, target, edit, expected, signal, await routedPolicy(fs, target, policy));
	return () => {
		fs.writeText = originalWrite;
		fs.editText = originalEdit;
	};
}
//#endregion
//#region src/open-path.ts
/**
* 用系统默认程序 / 文件管理器打开 — the host-side native action behind the
* tree's row menu (文件行：用默认程序打开；目录行：用文件管理器打开) and the
* workspace menu's 打开本地目录 row. Runs as a plugin-owned route
* (`POST /codex-project/api/open-directory` — the route NAME is kept for
* contract compatibility; it now accepts files as well as directories) that
* hands the path to the OS directly.
* Deliberately NOT `workspaces.openPath`: that method is the chat-side
* file-open funnel, and dsh-better-sidebar wraps it to route opens into its
* sidebar editor — a directory has no meaning there and surfaces as
* `"<path>" is a directory` in the sidebar. A plugin-owned route keeps the
* action independent of any other plugin's interception.
*
* Validation: the payload must carry an absolute path that exists as a file OR
* a directory. The spawn is detached and unref'd, and the child's exit code is
* never consulted (`explorer.exe` reports 1 even on success).
* @module dsh-workplace-pro/open-path
*/
/**
* Which command opens `path` on `platform`. Pure, so the platform matrix is
* testable without spawning anything.
*
* - **macOS**: `open <path>` handles both kinds — a file goes to its default
*   application, a directory opens in Finder.
* - **Windows**: a directory goes to `explorer.exe`; a FILE must go through
*   `cmd /c start "" <path>`, because `explorer.exe <file>` only reveals the
*   containing folder instead of launching the associated program.
*
* @param platform - the platform to build for (`process.platform` in production).
* @param path - the absolute path to open.
* @param kind - whether the path is a file or a directory.
*/
function openerCommand(platform, path, kind) {
	if (platform === "darwin") return {
		command: "open",
		args: [path]
	};
	if (kind === "directory") return {
		command: "explorer.exe",
		args: [path]
	};
	return {
		command: "cmd",
		args: [
			"/c",
			"start",
			"",
			path
		]
	};
}
/** Default opener: hand the path to the OS, detached, never blocking on it. */
const openWithDefaultHandler = (path, kind) => {
	const { command, args } = openerCommand(process.platform, path, kind);
	spawn(command, args, {
		detached: true,
		stdio: "ignore",
		windowsHide: true
	}).unref();
};
/**
* Handle one open request: validate and hand the path to the OS.
* @param body - the JSON request body (`{ path }`).
* @param open - the opener (defaults to the OS default handler).
* @returns the wire result.
*/
function openPathRequest(body, open = openWithDefaultHandler) {
	const candidate = typeof body === "object" && body !== null ? body.path : void 0;
	if (typeof candidate !== "string" || candidate === "") return {
		status: 400,
		body: {
			ok: false,
			error: "missing \"path\""
		}
	};
	if (!isAbsolute(candidate)) return {
		status: 400,
		body: {
			ok: false,
			error: "path must be absolute"
		}
	};
	let kind;
	try {
		const info = statSync(candidate);
		kind = info.isDirectory() ? "directory" : info.isFile() ? "file" : void 0;
	} catch {}
	if (kind === void 0) return {
		status: 404,
		body: {
			ok: false,
			error: `not an existing file or directory: ${candidate}`
		}
	};
	if (process.platform !== "win32" && process.platform !== "darwin") return {
		status: 501,
		body: {
			ok: false,
			error: "opening paths is only supported on Windows and macOS"
		}
	};
	try {
		open(candidate, kind);
	} catch (error) {
		return {
			status: 500,
			body: {
				ok: false,
				error: error instanceof Error ? error.message : String(error)
			}
		};
	}
	return {
		status: 200,
		body: { ok: true }
	};
}
//#endregion
//#region src/dirs-store.ts
/**
* dsh-workplace-pro configuration store: the read-modify-write layer over the
* SQLite dirs database (`$DSH_CODEX_PROJECT_CONFIG` or
* `~/.dsh-codex-project/dirs.db`, owned by `src/dirs-config.ts`). Writes
* replace the whole record set inside one SQLite transaction (no temp file +
* rename, so the Windows EPERM that plagued a JSON config never applies) and
* are serialized through a promise queue so interleaved requests cannot lose
* updates; reads go straight to the shared loader. Every mutation validates
* that each directory exists (a saved dir must be runnable; a dir vanishing
* later merely narrows the grant at confinement time).
* @module dsh-workplace-pro/dirs-store
*/
/** A mutation/query failure: invalid request, unknown workspace, or a fenced path. */
var DirsStoreError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
		this.name = "DirsStoreError";
	}
};
/** Serialize one mutation over the record set, atomically (SQLite transaction). */
var DirsStore = class {
	queue = Promise.resolve();
	enqueue(task) {
		const run = this.queue.then(task, task);
		this.queue = run.catch(() => {});
		return run;
	}
	/** The configured records (shared loader; a malformed row fails loud). */
	async load() {
		return loadWorkspaceDirs();
	}
	/**
	* Replace one workspace's additional dirs. The workspace must already have
	* a record (created by migration or by anchoring a registry workspace).
	* Every dir must exist and be a directory; empty arrays clear the extras.
	* @param workspaceId - the owning workspace.
	* @param dirs - the additional writable dirs (may be empty).
	* @returns the updated record.
	*/
	async setDirs(workspaceId, dirs) {
		return this.enqueue(() => {
			const records = loadWorkspaceDirs();
			const record = records[workspaceId];
			if (record === void 0) throw new DirsStoreError("not-found", `no workspace ${workspaceId}`);
			record.dirs = dedupeDirectionary(dirs);
			writeWorkspaceDirs(records);
			return { ...record };
		});
	}
	/**
	* Anchor a registry workspace (id + canonical path) with the given dirs,
	* creating the record when absent. Idempotent: an existing record keeps
	* its dirs unless `dirs` is provided.
	* @param workspaceId - the owning workspace.
	* @param path - the canonical main workspace path.
	* @param dirs - optional initial additional dirs.
	* @returns the record.
	*/
	async anchor(workspaceId, path, dirs = []) {
		return this.enqueue(() => {
			const records = loadWorkspaceDirs();
			const existing = records[workspaceId];
			if (existing !== void 0) {
				if (dirs.length > 0) existing.dirs = dedupeDirectionary(dirs);
				return { ...existing };
			}
			const record = {
				path,
				dirs: dedupeDirectionary(dirs)
			};
			records[workspaceId] = record;
			writeWorkspaceDirs(records);
			return { ...record };
		});
	}
	/** Remove one workspace's record (add-dir is additive; removal is explicit). */
	async remove(workspaceId) {
		return this.enqueue(() => {
			const records = loadWorkspaceDirs();
			if (!(workspaceId in records)) throw new DirsStoreError("not-found", `no workspace ${workspaceId}`);
			delete records[workspaceId];
			writeWorkspaceDirs(records);
		});
	}
};
/** Preserve insertion order, drop duplicates by canonical comparison. */
function dedupeDirectionary(dirs) {
	const seen = /* @__PURE__ */ new Set();
	const result = [];
	for (const dir of dirs) {
		const canonical = trySignificantPath(dir);
		if (seen.has(canonical)) continue;
		seen.add(canonical);
		result.push(dir);
	}
	return result;
}
/** Canonical-ish identity for dedupe (best effort; fall back to spelling). */
function trySignificantPath(path) {
	try {
		return realpathSync.native(path);
	} catch {
		return path;
	}
}
/**
* Persist the full record map. Retained under its original name because
* `dirs-migration.ts` imports it; the write is a single SQLite transaction.
* @param records - the full record map.
*/
function persistWorkspaceDirs(records) {
	writeWorkspaceDirs(records);
}
//#endregion
//#region src/dirs-migration.ts
/**
* One-time migration from the old "space record" model to the
* additional-writable-dir model. The previous data file
* (`{ "spaces": [{ "id", "workspaceId"?, "title"?, "roots": [...] }] }`) is
* converted to `{ "workspaces": { "<id>": { path, dirs } } }`:
*
*   - `roots[0]` (the main root) becomes the record's `path`;
*   - the remaining roots become `dirs`;
*   - a record whose `workspaceId` is missing is anchored to the registered
*     workspace matching one of its roots; if none matches it is dropped
*     with a warn (its data cannot be attributed).
*
* The migration writes into the SQLite store (at `$DSH_CODEX_PROJECT_CONFIG` /
* `~/.dsh-codex-project/dirs.db`) and leaves the old
* `~/.dsh-codex-project/spaces.json` untouched as a backup. It is
* idempotent: once the store holds any record, it never rewrites.
* @module dsh-workplace-pro/dirs-migration
*/
/** The old default data file (pre-rename location, kept literal). */
const LEGACY_SPACES_PATH = join(homedir(), ".dsh-codex-project", "spaces.json");
/** There is nothing to migrate when the new file already exists. */
function needsMigration() {
	return !existsSync(dirsConfigPath()) && existsSync(LEGACY_SPACES_PATH);
}
function canonicalOr(raw) {
	try {
		return realpathSync.native(raw);
	} catch {
		return raw;
	}
}
function sameDirectory(a, b) {
	const comparable = process.platform === "win32" ? (path) => path.toLowerCase() : (path) => path;
	return comparable(canonicalOr(a)) === comparable(canonicalOr(b));
}
/**
* Attach a legacy record to a registered workspace, preferring the explicit
* anchor then a root that matches a registry path.
* @param record - the legacy record.
* @param workspaces - the registry projection.
* @param warn - a logger for dropped/unattributable records.
* @returns the attributed workspaceId or undefined.
*/
function attribute(record, workspaces) {
	if (record.workspaceId !== void 0 && workspaces.some((w) => w.id === record.workspaceId)) return record.workspaceId;
	return workspaces.find((w) => record.roots.some((root) => sameDirectory(root, w.path)))?.id;
}
/**
* Run the migration, writing the new file exactly once.
* @param registry - the host workspace registry (or a structural fake in tests).
* @param warn - per-record drop notices (defaults to no-op).
* @returns the number of records migrated; 0 when nothing was migrated.
*/
function migrateLegacySpaces(registry, warn = () => {}) {
	if (!needsMigration()) return 0;
	let legacy = {};
	try {
		legacy = JSON.parse(readFileSync(LEGACY_SPACES_PATH, "utf8").replace(/^\uFEFF/, ""));
	} catch {
		warn(`dsh-workplace-pro: legacy ${LEGACY_SPACES_PATH} is unreadable; nothing migrated`);
		return 0;
	}
	if (!legacy || !Array.isArray(legacy.spaces)) {
		warn(`dsh-workplace-pro: legacy ${LEGACY_SPACES_PATH} has no spaces array; nothing migrated`);
		return 0;
	}
	const workspaces = registry.list();
	const result = {};
	let migrated = 0;
	for (const record of legacy.spaces) {
		const workspaceId = attribute(record, workspaces);
		if (workspaceId === void 0) {
			warn(`dsh-workplace-pro: legacy record ${record.id} matches no registered workspace; dropped (backup at ${LEGACY_SPACES_PATH})`);
			continue;
		}
		const [main, ...dirs] = record.roots;
		if (main === void 0) {
			warn(`dsh-workplace-pro: legacy record ${record.id} has no roots; dropped`);
			continue;
		}
		result[workspaceId] = {
			path: main,
			dirs
		};
		migrated++;
	}
	if (migrated > 0) persistWorkspaceDirs(result);
	return migrated;
}
//#endregion
//#region src/workspace-dirs.ts
/**
* The read-only face this plugin offers its siblings: one workspace's declared
* additional writable directories.
*
* ## Why a service, and not a shared file read
*
* The record set lives in this plugin's own SQLite store
* (`~/.dsh-codex-project/dirs.db`), and the derivation of roots from it is
* meant to exist once (AGENTS.md "fence 只改一处"). A consumer that opened the
* database itself would be a second derivation that drifts silently — and would
* break the day the store moves or `$DSH_CODEX_PROJECT_CONFIG` is set. So the
* derivation stays here and is published over Cordis: a composition without this
* plugin has no `workspaceDirs` service at all, and a consumer that treats the
* service as optional degrades to the single directory its own registry knows.
*
* ## Read-only, and deliberately silent about the main directory
*
* `dirsFor` answers with the **additional** dirs only. It does not echo the
* record's own `path`: the workspace registry is the authority for a
* workspace's main directory, and a second copy here could disagree with it
* after a workspace is repointed — two answers to one question is exactly the
* defect this face exists to avoid, not to reproduce.
*
* A configured dir that has vanished is reported in `missingDirs` rather than
* dropped, because "the directory that used to hold the case is gone" is a fact
* the caller may have to show. Nothing here throws for it.
* @module dsh-workplace-pro/workspace-dirs
*/
/** The service name consumers read (`ctx.workspaceDirs`). */
const WORKSPACE_DIRS_SERVICE = "workspaceDirs";
/**
* Publish {@link WorkspaceDirsFace} on the calling fiber.
*
* `ctx.provide` ties the registration to the current fiber, so the service is
* withdrawn with the plugin row and no manual bookkeeping is needed. Called
* from `apply`, the whole read path is synchronous: the store is SQLite-backed
* and the consumer may be assembling text that cannot await.
* @param ctx - the plugin's context.
*/
function provideWorkspaceDirs(ctx) {
	ctx.provide(WORKSPACE_DIRS_SERVICE, { dirsFor(workspaceId) {
		if (typeof workspaceId !== "string" || workspaceId === "") return void 0;
		if (!existsSync(dirsConfigPath())) return void 0;
		const record = loadWorkspaceDirs()[workspaceId];
		if (record === void 0) return void 0;
		return additionalDirsOf(record);
	} });
}
//#endregion
//#region src/project-view.ts
/**
* Project resolution for the 项目文件夹 tab: the single source of truth for
* "which project does a session belong to" — the same anchor matching the
* runner and fs fence use. A session cwd (canonical) that equals a record's
* `path` owns that record; its project is the main root plus every surviving
* shared dir. Configured dirs that vanished are reported separately so the
* tree can flag them `(⚠ directory missing)` without failing the rest.
* @module dsh-workplace-pro/project-view
*/
/** Canonicalize a directory, or `undefined` when it does not exist. */
function canonicalizeDirectory(path) {
	try {
		return realpathSync.native(path);
	} catch {
		return;
	}
}
/**
* Resolve the project anchored at a canonical session cwd.
* @param records - the loaded dirs records.
* @param canonicalCwd - the canonical session working directory.
* @returns the project view, or undefined when no record anchors this cwd.
*/
function projectFor(records, canonicalCwd) {
	const match = matchingWorkspace(records, canonicalCwd);
	if (match === void 0) return void 0;
	const [main, ...dirs] = match.roots;
	return {
		workspaceId: match.workspaceId,
		path: main,
		dirs,
		missingDirs: match.missingDirs
	};
}
//#endregion
//#region src/project-list.ts
/**
* Project folder listing for the 项目文件夹 tab: a self-contained directory
* listing (opendir stream, dirs-first + case-insensitive name sort, symlink
* target probing) plus a fence that only admits paths inside a project's
* roots. Kept local to the plugin — the tab renders its own tree, so it owns
* its listing feed too (mirrors the better-sidebar fs-tree shape so the wire
* is familiar, without importing that plugin's runtime symbols).
* @module dsh-workplace-pro/project-list
*/
/** Directory-first, case-insensitive name ordering (VSCode explorer order). */
function compareEntries(a, b) {
	if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
	return a.name.localeCompare(b.name, void 0, { sensitivity: "base" });
}
/** How many symlink target stats run in flight during one level listing. */
const SYMLINK_PROBE_CONCURRENCY = 32;
/**
* List one directory level.
* @param path - absolute directory path.
* @param maxEntries - row bound of one level (extra rows flag `truncated`).
* @returns the sorted listing.
* @throws when the level is unreadable or not a directory.
*/
async function listProjectDirectory(path, maxEntries = 1e3) {
	const rows = [];
	let overflow = 0;
	const level = await opendir(path);
	try {
		for await (const dirent of level) {
			if (rows.length >= maxEntries) {
				overflow += 1;
				continue;
			}
			rows.push({
				name: dirent.name,
				path: join(path, dirent.name),
				isDir: dirent.isDirectory(),
				isSymlink: dirent.isSymbolicLink(),
				broken: false,
				hidden: dirent.name.startsWith(".")
			});
		}
	} finally {
		await level.close().catch(() => {});
	}
	await probeSymlinkTargets(rows);
	rows.sort(compareEntries);
	return {
		path,
		entries: rows,
		truncated: overflow > 0
	};
}
/** Probe each symlink row's target once (bounded concurrency, order-preserving). */
async function probeSymlinkTargets(rows, concurrency = SYMLINK_PROBE_CONCURRENCY) {
	let next = 0;
	const workers = Array.from({ length: Math.min(concurrency, rows.length) }, async () => {
		for (;;) {
			const index = next;
			next += 1;
			if (index >= rows.length) return;
			const row = rows[index];
			if (!row.isSymlink) continue;
			const info = await stat(row.path).catch(() => void 0);
			row.isDir = info !== void 0 ? info.isDirectory() : row.isDir;
			row.broken = info === void 0;
		}
	});
	await Promise.all(workers);
}
/**
* Whether a target path lies inside any of a project's roots (main root +
* surviving shared dirs). Uses the plugin's containment semantics, so a
* Windows alias/case spelling still fences correctly.
* @param target - the absolute path to test.
* @param roots - the project's writable roots.
* @returns whether the target is a root or a descendant of one.
*/
async function isWithinRoots(target, roots) {
	for (const root of roots) if (await isPathUnder(target, root)) return true;
	return false;
}
//#endregion
//#region src/pick-browse.ts
/**
* 页内目录选择（folder picker）host feed — an UNFENCED directory browser for
* the manage dialog's 添加附加目录 picker. Unlike the fenced project `/list`
* route, this feed must navigate the whole filesystem so the user can grant
* write access to any folder (mirroring the OS FolderBrowserDialog's reach).
*
* Security boundary: the whole `/codex-project/api` prefix is loopback-guarded
* in `src/index.ts`, and this feed is READ-ONLY — it only returns directory
* names and ancestry for navigation, never file contents. It exists solely to
* let the user point the add-dir action at an arbitrary local folder, the same
* trust the native picker already grants.
*
* Path input on Windows accepts BOTH native forms (`C:\`, `C:/Users/...`) and
* Git-Bash / MSYS Linux-style roots (`/c`, `/d`, `/c/Users/...`) via
* {@link normalizePickPath}, so a Win10 user can type `/c` or `/d` to jump to a
* drive root.
*
* Two operations:
*  - roots: the navigable top level — drive letters on Windows, `/` elsewhere
*    (plus the OS home for a convenient anchor).
*  - list: one directory's subdirectories plus its parent path, accepting any
*    of the normalized input forms.
* @module dsh-workplace-pro/pick-browse
*/
/** The navigable root set: every present drive letter + the OS home. */
function pickRoots() {
	const roots = [];
	if (process.platform === "win32") for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
		const root = `${letter}:\\`;
		if (directoryExists(root)) roots.push({
			name: root,
			path: root
		});
	}
	else roots.push({
		name: sep,
		path: sep
	});
	const home = homedir();
	if (!roots.some((entry) => entry.path === home)) roots.push({
		name: `~ (${home})`,
		path: home
	});
	return roots;
}
/**
* Normalize a user-typed path to an absolute Windows path (on win32) or pass
* through an absolute posix path elsewhere.
*
* Accepted forms on Windows (case-insensitive drive letter):
*  - Git-Bash / MSYS Linux-style: `/c`, `/c/Users/foo`, `/d` → `C:\`, `C:\Users\foo`, `D:\`
*  - native drive forms: `C:\`, `C:/Users/foo`, `c:/foo`, `c:`
*
* Returns the normalized absolute path, or `undefined` when the input is not a
* recognizable absolute path for this platform.
* @param input - the raw path the user typed.
* @param platform - the target platform (defaults to the host's), injectable
*   so the win32 Git-Bash mapping is testable on any platform.
* @returns the normalized absolute path, or undefined.
*/
function normalizePickPath(input, platform = process.platform) {
	const raw = input.trim();
	if (raw === "") return void 0;
	if (platform === "win32") {
		const backslash = raw.replace(/\//g, "\\");
		const gitBash = /^\\([a-zA-Z])(?:\\(.*))?$/.exec(backslash);
		if (gitBash !== null) {
			const drive = `${gitBash[1].toUpperCase()}:\\`;
			const rest = gitBash[2];
			return rest === void 0 || rest === "" ? drive : `${drive}${rest}`;
		}
		const native = /^([a-zA-Z]):(\\?)(.*)$/.exec(backslash);
		if (native !== null) {
			const drive = `${native[1].toUpperCase()}:`;
			native[2];
			const rest = native[3];
			if (rest === "") return `${drive}\\`;
			return `${drive}\\${rest}`;
		}
		return;
	}
	return raw.startsWith("/") ? raw : void 0;
}
function directoryExists(path) {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}
/**
* List one directory level for the picker, accepting any of the input forms
* {@link normalizePickPath} understands (`/c`, `/c/Users/foo`, `C:\`, ...).
* @param path - a directory path to browse (native or Git-Bash style).
* @returns the level's subdirectories, parent, and home anchor.
* @throws when the path is not an absolute existing directory.
*/
async function pickLevel(path) {
	const normalized = normalizePickPath(path);
	if (normalized === void 0 || !isAbsolute(normalized)) throw new Error("path must be an absolute directory");
	if (!directoryExists(normalized)) throw new Error(`not an existing directory: ${normalized}`);
	const listing = await listProjectDirectory(normalized, 2e3);
	const home = homedir();
	return {
		path: listing.path,
		parent: topLevelParent(normalized, home),
		home,
		dirs: listing.entries.filter((entry) => entry.isDir).map((entry) => ({
			name: entry.name,
			path: entry.path
		}))
	};
}
/**
* The directory to navigate to when the user goes "up", or null at a top level
* (a Windows drive root or `/`). From a drive root, "up" jumps to the home so
* the user can escape a drive without a dead end.
* @param path - the current absolute directory.
* @param home - the OS home.
* @returns the parent directory, or null at the filesystem root.
*/
function topLevelParent(path, home) {
	if (isDriveRoot(path)) return home === path ? null : home;
	const parent = dirname(path);
	return parent === path ? null : parent;
}
/** Whether `path` is a Windows drive root ("C:\") or the posix root ("/"). */
function isDriveRoot(path) {
	return /^[A-Za-z]:[\\/]$/.test(path) || path === "/" || path === "\\";
}
/**
* Recursively collect project entries whose basename contains `query`
* (lowercased, case-insensitive), bounded by `cap`. Each root's tree is walked
* with read-only `opendir`; symlink directories whose target escapes the root
* are not descended into, and matching symlink files are only reported when
* their target stays under the root. Results are deduped by absolute path in
* case roots nest/overlap.
* @param roots - the project's writable roots (main root + surviving dirs).
* @param query - the needle; an empty/whitespace query returns [].
* @param cap - the total-result bound (further matches are dropped).
* @returns the matching entries.
*/
async function searchProjectFiles(roots, query, cap = 400) {
	const needle = query.trim().toLowerCase();
	if (needle === "") return [];
	const out = [];
	const seen = /* @__PURE__ */ new Set();
	for (const root of roots) {
		if (out.length >= cap) break;
		await walk(root, root, needle, out, seen, cap);
	}
	return out;
}
/**
* Walk one directory's tree under `root`, appending matches until `cap`.
* @param dir - the directory being read.
* @param root - the root this subtree belongs to (containment fence).
* @param needle - the lowercased search needle.
* @param out - the accumulated results.
* @param seen - absolute paths already reported (dedupe across overlapping roots).
* @param cap - the total-result bound.
*/
async function walk(dir, root, needle, out, seen, cap) {
	let level;
	try {
		level = await opendir(dir);
	} catch {
		return;
	}
	try {
		for await (const dirent of level) {
			if (out.length >= cap) return;
			const entryPath = join(dir, dirent.name);
			const isSymlink = dirent.isSymbolicLink();
			if (isSymlink && !await isPathUnder(entryPath, root)) continue;
			if (dirent.name.toLowerCase().includes(needle)) {
				pushMatch(entryPath, dirent.name, out, seen);
				if (out.length >= cap) return;
			}
			if (dirent.isDirectory() && !isSymlink) await walk(entryPath, root, needle, out, seen, cap);
		}
	} finally {
		await level.close().catch(() => {});
	}
}
/** Report one match unless its path was already seen. */
function pushMatch(path, name, out, seen) {
	if (seen.has(path)) return;
	seen.add(path);
	out.push({
		path,
		name
	});
}
//#endregion
//#region src/dirs-api.ts
/**
* The /codex-project/api JSON route logic as a pure function over the store
* — the HTTP adapter in `src/index.ts` only parses the request and calls
* `handle`, so the whole surface is testable without a server.
*
* Routes:
*  - GET    /codex-project/api/ping        → mount smoke
*  - GET    /codex-project/api/dirs        → one workspace's additional dirs
*                                            (?workspaceId=<id>) — a workspace
*                                            with NO recorded dirs returns an
*                                            empty list (never 404: any
*                                            registry workspace can manage its
*                                            additional dirs)
*  - PUT    /codex-project/api/dirs        → replace one workspace's dirs
*                                            ({ workspaceId, dirs }); the
*                                            workspace is anchored first so a
*                                            first-time addition creates its
*                                            record
*  - GET    /codex-project/api/project     → the project anchored at a cwd
*                                            (?cwd=<path>) — { path, dirs,
*                                            missingDirs } or null
*  - GET    /codex-project/api/list        → one project-root directory level
*                                            (?cwd=<path>&path=<abs>), fenced
*                                            to the project's roots
*  - GET    /codex-project/api/read        → one text file's content
*                                            (?cwd=<path>&path=<abs>), fenced;
*                                            capped at READ_CAP bytes with a
*                                            `truncated` flag
*  - POST   /codex-project/api/write       → save a text file
*                                            ({ cwd, path, content }), fenced
*  - GET    /codex-project/api/file        → raw file bytes
*                                            (?cwd=<path>&path=<abs>[&download=1]),
*                                            fenced; download sets an
*                                            attachment disposition
*  - POST   /codex-project/api/open-directory → native-open a path (file: default
*                                              application; directory: file manager)
*  - GET    /codex-project/api/pick-roots     → the in-page picker's navigable
*                                              roots (drive letters / home)
*  - GET    /codex-project/api/pick-list      → one arbitrary absolute directory's
*                                              subdirectories + parent (in-page
*                                              picker; UNFENCED — lets the user
*                                              grant any folder, like the native
*                                              picker, but read-only listings)
*  - GET    /codex-project/api/search         → recursive file-name search over the
*                                              project roots
*                                              (?cwd=<path>&query=<name>), fenced
*  - POST   /codex-project/api/upload         → write uploaded files under the
*                                              project roots
*                                              ({ cwd, dir, files: [{ path, contentBase64 }] }),
*                                              fenced (bounded file count + total bytes)
*
* Errors: 400 for invalid input (bad shape, missing dir, unknown workspace
* cannot be resolved from the registry), 403 for a path outside a project's
* roots, 404 for an unknown workspace, 405 for unknown routes/methods.
* @module dsh-workplace-pro/dirs-api
*/
/** Text reads are capped so a giant file cannot pin the GUI or the bridge. */
const READ_CAP = 4194304;
function json(status, body) {
	return {
		status,
		body
	};
}
function ok(body) {
	return json(200, body);
}
/** Validate a non-empty string field or throw 400. */
function requireString(record, key) {
	const value = record[key];
	if (typeof value !== "string" || value.trim() === "") throw new DirsStoreError("invalid", `${key} must be a non-empty string`);
	return value;
}
/** Parse and shape-validate a PUT body into `{ workspaceId, dirs }`. */
function parsePut(body) {
	if (typeof body !== "object" || body === null) throw new DirsStoreError("invalid", "request body must be an object");
	const record = body;
	const workspaceId = requireString(record, "workspaceId");
	const rawDirs = record.dirs;
	if (!Array.isArray(rawDirs) || rawDirs.some((dir) => typeof dir !== "string" || dir === "")) throw new DirsStoreError("invalid", "dirs must be an array of non-empty strings");
	return {
		workspaceId,
		dirs: rawDirs
	};
}
/**
* Resolve the project a cwd anchors and its writable roots — the main root
* and its surviving shared dirs. With no project config the fence anchors to
* the session's own cwd as a single root (the tab's no-config fallback), so
* every project-facing route shares one fence definition.
* @param store - the persisted store.
* @param cwd - the session's working directory (absolute).
* @returns the canonical cwd and the fence roots.
* @throws 400 when the cwd is not an existing directory.
*/
async function fenceFor(store, cwd) {
	const canonical = canonicalizeDirectory(cwd);
	if (canonical === void 0) throw new DirsStoreError("invalid", "cwd is not an existing directory");
	const project = projectFor(await store.load(), canonical);
	return {
		canonical,
		roots: project === void 0 ? [canonical] : [project.path, ...project.dirs]
	};
}
/** Read a text file up to READ_CAP bytes; longer files flag `truncated`. */
async function readProjectFile(path, maxBytes = READ_CAP) {
	const handle = await open(path, "r");
	try {
		const { size } = await handle.stat();
		const toRead = Math.min(size, maxBytes);
		const buffer = Buffer.alloc(toRead);
		await handle.read(buffer, 0, toRead, 0);
		return {
			content: buffer.toString("utf8"),
			truncated: size > maxBytes
		};
	} finally {
		await handle.close().catch(() => {});
	}
}
/** A small extension → media content-type map for the /file route. */
const CONTENT_TYPES = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".svg": "image/svg+xml",
	".ico": "image/x-icon",
	".bmp": "image/bmp",
	".avif": "image/avif",
	".tif": "image/tiff",
	".tiff": "image/tiff",
	".pdf": "application/pdf"
};
/** Read a raw file, fenced to a project's roots, as a byte response. */
async function readProjectFileRaw(path, download = false) {
	const { readFile } = await import("node:fs/promises");
	const buffer = await readFile(path);
	const contentType = CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
	const headers = {};
	if (download) {
		const name = path.split(/[\\/]/).pop() ?? "file";
		headers["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
	}
	return {
		raw: buffer,
		contentType,
		headers
	};
}
/**
* Dispatch one request.
* @param store - the persisted store.
* @param registry - the host workspace registry (path resolution for anchoring).
* @param method - the HTTP method (uppercased).
* @param pathname - the request path INCLUDING any query
*   (`/codex-project/api/dirs?workspaceId=<id>`).
* @param body - the parsed JSON body (PUT).
* @returns the response.
*/
async function dirsApi(store, registry, method, pathname, body) {
	try {
		if (pathname.startsWith("/codex-project/api/ping")) return ok({
			ok: true,
			plugin: "dsh-workplace-pro"
		});
		if (pathname.split("?")[0] === "/codex-project/api/dirs") {
			if (method === "GET") {
				const requested = new URL(pathname, "http://127.0.0.1").searchParams.get("workspaceId");
				const records = await store.load();
				if (requested !== null) {
					const record = records[requested];
					if (record === void 0 && !isKnownWorkspace(registry, requested)) throw new DirsStoreError("not-found", `no workspace ${requested}`);
					return ok({
						ok: true,
						dirs: record?.dirs ?? []
					});
				}
				return ok({
					ok: true,
					spaces: records
				});
			}
			if (method === "PUT") {
				const { workspaceId, dirs } = parsePut(body);
				const anchored = await store.anchor(workspaceId, resolveRegistryPath(registry, workspaceId));
				return ok({
					ok: true,
					dirs: (await store.setDirs(workspaceId, dirs)).dirs,
					path: anchored.path
				});
			}
			return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
		}
		if (pathname.split("?")[0] === "/codex-project/api/project") {
			if (method !== "GET") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			const cwd = new URL(pathname, "http://127.0.0.1").searchParams.get("cwd");
			if (cwd === null || cwd === "") throw new DirsStoreError("invalid", "cwd query parameter is required");
			const canonical = canonicalizeDirectory(cwd);
			const records = await store.load();
			return ok({
				ok: true,
				project: (canonical === void 0 ? void 0 : projectFor(records, canonical)) ?? null
			});
		}
		if (pathname.split("?")[0] === "/codex-project/api/list") {
			if (method !== "GET") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			const query = new URL(pathname, "http://127.0.0.1").searchParams;
			const cwd = query.get("cwd");
			const rawPath = query.get("path");
			if (cwd === null || cwd === "" || rawPath === null || rawPath === "") throw new DirsStoreError("invalid", "cwd and path query parameters are required");
			const { roots } = await fenceFor(store, cwd);
			if (!await isWithinRoots(rawPath, roots)) throw new DirsStoreError("forbidden", `"${rawPath}" is outside the project roots`);
			try {
				const listing = await listProjectDirectory(rawPath);
				return ok({
					ok: true,
					path: listing.path,
					entries: listing.entries,
					truncated: listing.truncated
				});
			} catch (error) {
				throw new DirsStoreError("invalid", `cannot list "${rawPath}": ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		if (pathname.split("?")[0] === "/codex-project/api/search") {
			if (method !== "GET") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			const query = new URL(pathname, "http://127.0.0.1").searchParams;
			const cwd = query.get("cwd");
			const needle = query.get("query");
			if (cwd === null || cwd === "" || needle === null) throw new DirsStoreError("invalid", "cwd and query query parameters are required");
			const { roots } = await fenceFor(store, cwd);
			return ok({
				ok: true,
				results: await searchProjectFiles(roots, needle)
			});
		}
		if (pathname.split("?")[0] === "/codex-project/api/read") {
			if (method !== "GET") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			const query = new URL(pathname, "http://127.0.0.1").searchParams;
			const cwd = query.get("cwd");
			const rawPath = query.get("path");
			if (cwd === null || cwd === "" || rawPath === null || rawPath === "") throw new DirsStoreError("invalid", "cwd and path query parameters are required");
			const { roots } = await fenceFor(store, cwd);
			if (!await isWithinRoots(rawPath, roots)) throw new DirsStoreError("forbidden", `"${rawPath}" is outside the project roots`);
			try {
				const { content, truncated } = await readProjectFile(rawPath);
				return ok({
					ok: true,
					path: rawPath,
					content,
					truncated
				});
			} catch (error) {
				throw new DirsStoreError("invalid", `cannot read "${rawPath}": ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		if (pathname.split("?")[0] === "/codex-project/api/write") {
			if (method !== "POST") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			if (typeof body !== "object" || body === null) throw new DirsStoreError("invalid", "request body must be an object");
			const record = body;
			const cwd = requireString(record, "cwd");
			const rawPath = requireString(record, "path");
			const content = record.content;
			if (typeof content !== "string") throw new DirsStoreError("invalid", "content must be a string");
			const { roots } = await fenceFor(store, cwd);
			if (!await isWithinRoots(rawPath, roots)) throw new DirsStoreError("forbidden", `"${rawPath}" is outside the project roots`);
			try {
				const { writeFile, mkdir } = await import("node:fs/promises");
				const { dirname } = await import("node:path");
				await mkdir(dirname(rawPath), { recursive: true });
				await writeFile(rawPath, content, "utf8");
				return ok({
					ok: true,
					path: rawPath
				});
			} catch (error) {
				throw new DirsStoreError("invalid", `cannot write "${rawPath}": ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		if (pathname.split("?")[0] === "/codex-project/api/upload") {
			if (method !== "POST") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			if (typeof body !== "object" || body === null) throw new DirsStoreError("invalid", "request body must be an object");
			const record = body;
			const cwd = requireString(record, "cwd");
			const dir = requireString(record, "dir");
			const rawFiles = record.files;
			if (!Array.isArray(rawFiles)) throw new DirsStoreError("invalid", "files must be an array");
			const files = rawFiles.map((entry, index) => {
				const e = entry;
				const rel = typeof e?.path === "string" ? e.path : void 0;
				const data = typeof e?.contentBase64 === "string" ? e.contentBase64 : void 0;
				if (rel === void 0 || data === void 0) throw new DirsStoreError("invalid", `files[${index}] must have a string path and contentBase64`);
				return {
					rel,
					data
				};
			});
			if (files.length > 200) throw new DirsStoreError("invalid", "upload is capped at 200 files");
			const { roots } = await fenceFor(store, cwd);
			if (!await isWithinRoots(dir, roots)) throw new DirsStoreError("forbidden", `"${dir}" is outside the project roots`);
			try {
				const { writeFile, mkdir } = await import("node:fs/promises");
				const { dirname, join } = await import("node:path");
				let totalBytes = 0;
				for (const { rel, data } of files) {
					const segments = rel.split(/[\\/]/).filter((seg) => seg !== "");
					if (segments.some((seg) => seg === "." || seg === "..") || rel.startsWith("/") || /^[A-Za-z]:/.test(rel)) throw new DirsStoreError("invalid", `"${rel}" is not a safe relative path`);
					const target = join(dir, ...segments);
					if (!await isWithinRoots(target, roots)) throw new DirsStoreError("forbidden", `"${target}" is outside the project roots`);
					const bytes = Buffer.from(data, "base64");
					totalBytes += bytes.byteLength;
					if (totalBytes > 104857600) throw new DirsStoreError("invalid", "upload exceeds the 100 MB total cap");
					await mkdir(dirname(target), { recursive: true });
					await writeFile(target, bytes);
				}
				return ok({
					ok: true,
					count: files.length
				});
			} catch (error) {
				if (error instanceof DirsStoreError) throw error;
				throw new DirsStoreError("invalid", `upload failed: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		if (pathname.split("?")[0] === "/codex-project/api/file") {
			if (method !== "GET") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			const query = new URL(pathname, "http://127.0.0.1").searchParams;
			const cwd = query.get("cwd");
			const rawPath = query.get("path");
			if (cwd === null || cwd === "" || rawPath === null || rawPath === "") throw new DirsStoreError("invalid", "cwd and path query parameters are required");
			const { roots } = await fenceFor(store, cwd);
			if (!await isWithinRoots(rawPath, roots)) throw new DirsStoreError("forbidden", `"${rawPath}" is outside the project roots`);
			try {
				const { raw, contentType, headers } = await readProjectFileRaw(rawPath, query.get("download") === "1");
				return {
					status: 200,
					body: void 0,
					raw,
					contentType,
					headers
				};
			} catch (error) {
				throw new DirsStoreError("invalid", `cannot read "${rawPath}": ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		if (pathname.split("?")[0] === "/codex-project/api/pick-roots") {
			if (method !== "GET") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			return ok({
				ok: true,
				roots: pickRoots()
			});
		}
		if (pathname.split("?")[0] === "/codex-project/api/pick-list") {
			if (method !== "GET") return json(405, {
				ok: false,
				error: "method-not-allowed"
			});
			const rawPath = new URL(pathname, "http://127.0.0.1").searchParams.get("path");
			if (rawPath === null || rawPath === "") throw new DirsStoreError("invalid", "path query parameter is required");
			try {
				const level = await pickLevel(rawPath);
				return ok({
					ok: true,
					path: level.path,
					parent: level.parent,
					home: level.home,
					dirs: level.dirs
				});
			} catch (error) {
				throw new DirsStoreError("invalid", `cannot browse "${rawPath}": ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		return json(404, {
			ok: false,
			error: "not-found"
		});
	} catch (error) {
		if (error instanceof DirsStoreError) return json(error.code === "not-found" ? 404 : error.code === "forbidden" ? 403 : 400, {
			ok: false,
			error: error.message
		});
		throw error;
	}
}
/** Whether the id names a registered workspace. */
function isKnownWorkspace(registry, workspaceId) {
	return registry.list().some((candidate) => candidate.id === workspaceId);
}
/** Resolve a workspace's canonical path from the registry (throws 404 when unknown). */
function resolveRegistryPath(registry, workspaceId) {
	const workspace = registry.list().find((candidate) => candidate.id === workspaceId);
	if (workspace === void 0) throw new DirsStoreError("not-found", `no workspace ${workspaceId}`);
	return workspace.path;
}
//#endregion
//#region src/add-dir.ts
/**
* The `add_dir` model tool: the Claude Code `/add-dir` equivalent inside
* dsh. The model requests a directory; the user confirms through the dsh
* approval seam (`ctx.approval.request` — the dialog and audit are core
* capabilities, the plugin only asks); on `'allowed-once'` the directory is
* added to the ADDITIONAL writable dirs of the calling session's workspace
* and persisted. It is a root addition only — no file reads, no command
* execution; everything beyond the write is the model's own work.
*
* Name note: the model tool is `add_dir` (underscore), matching dsh's
* model-tool naming convention (model tools use underscores, e.g.
* `ask_user_question`, `todo_write`); the parallel human command is
* `/adddir`.
* @module dsh-workplace-pro/add-dir
*/
/**
* Build the model-facing `add_dir` tool.
* @param deps - resolution + approval + persistence.
* @returns the tool definition (register with `ctx.tools`).
*/
function defineAddDirTool(deps) {
	return defineTool({
		name: "add_dir",
		description: "Add an additional directory to the current workspace's writable set. After user confirmation, you may READ and WRITE files under the given directory.",
		parameters: { path: {
			type: "string",
			description: "Absolute path of an existing directory to add."
		} },
		output: {
			schema: {
				type: "object",
				properties: {
					ok: {
						type: "boolean",
						required: true
					},
					dirs: {
						type: "array",
						items: { type: "string" }
					},
					reason: { type: "string" }
				},
				additionalProperties: false
			},
			render: (_args, value) => {
				return [{
					type: "text",
					text: JSON.stringify(value)
				}];
			}
		},
		isConcurrencySafe: () => false,
		execute: async ({ path }, exec) => {
			if (typeof path !== "string" || !isAbsolute(path)) return {
				ok: false,
				reason: "path must be an absolute existing directory"
			};
			const agent = exec.agent;
			const cwd = agent?.session.header.cwd;
			if (cwd === void 0) return {
				ok: false,
				reason: "session has no working directory"
			};
			const workspaceId = deps.resolveWorkspaceId(cwd);
			if (workspaceId === void 0) return {
				ok: false,
				reason: "session is not inside a registered workspace"
			};
			let isDirectory = false;
			try {
				isDirectory = statSync(path).isDirectory();
			} catch {}
			if (!isDirectory) return {
				ok: false,
				reason: `not an existing directory: ${path}`
			};
			if (agent === void 0) return {
				ok: false,
				reason: "no caller agent for approval"
			};
			const outcome = await deps.requestApproval(agent, path, exec.signal);
			if (outcome !== "allowed-once") return {
				ok: false,
				reason: `approval ${outcome}`
			};
			try {
				const existing = (await deps.store.load())[workspaceId]?.dirs ?? [];
				const dirs = existing.includes(path) ? existing : [...existing, path];
				return {
					ok: true,
					dirs: (await deps.store.setDirs(workspaceId, dirs)).dirs
				};
			} catch (error) {
				if (error instanceof DirsStoreError) return {
					ok: false,
					reason: error.message
				};
				throw error;
			}
		}
	});
}
//#endregion
//#region src/adddir-command.ts
/**
* The `/adddir` human command: the operator-facing counterpart of the
* `add_dir` model tool. The operator types `/adddir` in the composer, a
* native directory picker opens on the host, and the chosen folder joins the
* ADDITIONAL writable dirs of the active session's workspace — no approval
* prompt (the operator explicitly picked it). Registered through the dsh
* host `commands` service as a plain global command (name `adddir`, no
* leading slash), which is enough for it to appear in the composer `/` menu
* and run (the browser command catalog is pulled live from the host).
*
* Picker: reads the host `ctx.directoryPicker` seam. Only the `native`
* capability (an OS chooser on the host display) fits a no-arg command; a
* `browse` backend or an absent service yields a clear error instead of
* guessing. dsh model tools are `add_dir` (underscore); the matching user
* command is `/adddir`.
* @module dsh-workplace-pro/adddir-command
*/
/** Build the host `/adddir` command. */
function defineAdddirCommand(deps) {
	return {
		name: "adddir",
		description: "Open a directory picker and add the folder to this session's additional writable directories.",
		handler: async ({ agent, signal }) => {
			const cwd = agent?.session.header.cwd;
			if (cwd === void 0) return {
				kind: "error",
				text: "session has no working directory"
			};
			const workspaceId = deps.resolveWorkspaceId(cwd);
			if (workspaceId === void 0) return {
				kind: "error",
				text: "session is not inside a registered workspace"
			};
			const picker = deps.picker();
			if (picker === void 0) return {
				kind: "error",
				text: "no directory picker is available in this session"
			};
			const capability = picker.capability();
			if (capability.kind !== "native") return {
				kind: "error",
				text: `directory picker is not a native chooser (serves ${capability.kind})`
			};
			const native = capability;
			let picked;
			try {
				picked = await native.pick(signal);
			} catch (error) {
				return {
					kind: "error",
					text: `directory picker failed: ${error instanceof Error ? error.message : String(error)}`
				};
			}
			if (picked === null) return {
				kind: "success",
				text: "cancelled"
			};
			if (!isAbsolute(picked)) return {
				kind: "error",
				text: `picked path is not absolute: ${picked}`
			};
			let isDirectory = false;
			try {
				isDirectory = statSync(picked).isDirectory();
			} catch {}
			if (!isDirectory) return {
				kind: "error",
				text: `not an existing directory: ${picked}`
			};
			try {
				const existing = (await deps.store.load())[workspaceId]?.dirs ?? [];
				const dirs = existing.includes(picked) ? existing : [...existing, picked];
				const saved = await deps.store.setDirs(workspaceId, dirs);
				return {
					kind: "success",
					text: `Added ${picked}.\nAdditional writable directories: ${saved.dirs.join(", ") || "(none)"}`
				};
			} catch (error) {
				if (error instanceof DirsStoreError) return {
					kind: "error",
					text: error.message
				};
				throw error;
			}
		}
	};
}
//#endregion
//#region src/index.ts
/** Plugin identity for cordis.yml rows. */
const name = "dsh-workplace-pro";
/**
* Services this row reads directly: the webserver route surface, the workspace
* registry, and the approval seam. `tools` is deliberately NOT here — the
* tool runtime is acquired through `ctx.inject(['tools'], …)` below, so a
* composition without a tool runtime still gets the routes, the seam and the
* fs patch instead of a permanently refused context (see AGENTS.md "工具与服务").
*/
const inject = [
	"webServer",
	"sessions",
	"workspaceRegistry",
	"approval"
];
/** Skeleton trust fence: loopback Host only; the full fence follows the /api gateway's trust source. */
function isLoopbackRequest(request) {
	const hostname = (request.headers.host ?? "").split(":")[0] ?? "";
	return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1";
}
function writeJson(response, status, body) {
	response.writeHead(status, { "content-type": "application/json" });
	response.end(JSON.stringify(body));
}
/** Read one JSON request body (POST/PUT); GET/DELETE carry none. */
async function readJsonBody(request) {
	if (request.method !== "POST" && request.method !== "PUT") return void 0;
	const chunks = [];
	for await (const chunk of request) chunks.push(chunk);
	if (chunks.length === 0) return void 0;
	try {
		return JSON.parse(Buffer.concat(chunks).toString("utf8"));
	} catch {
		return;
	}
}
/** Canonicalize a registry path (vanished → undefined). */
function canonicalOf(path) {
	try {
		return realpathSync.native(path);
	} catch {
		return;
	}
}
/**
* Plugin body: migrate legacy spaces once, serve the /codex-project/api
* routes, refresh the session reminder (text-idempotent), register the
* add-dir tool, and wrap the sandbox confine.
* @param ctx - the host cordis context (webServer, sessions, workspaceRegistry, tools, approval).
*/
function apply(ctx) {
	const store = new DirsStore();
	provideWorkspaceDirs(ctx);
	try {
		migrateLegacySpaces(ctx.workspaceRegistry, (message) => {
			ctx.logger.warn(message);
		});
	} catch (error) {
		ctx.logger.warn("dsh-workplace-pro: legacy migration failed: %o", error);
	}
	ctx.effect(() => ctx.webServer.register({
		kind: "prefix",
		path: "/codex-project/api",
		handler: async (request, response) => {
			if (!isLoopbackRequest(request)) {
				writeJson(response, 403, {
					ok: false,
					error: "forbidden"
				});
				return;
			}
			const url = new URL(request.url ?? "/", "http://127.0.0.1");
			const body = await readJsonBody(request);
			if (url.pathname === "/codex-project/api/open-directory") {
				if (request.method !== "POST") {
					writeJson(response, 405, {
						ok: false,
						error: "method not allowed"
					});
					return;
				}
				const opened = openPathRequest(body);
				writeJson(response, opened.status, opened.body);
				return;
			}
			const result = await dirsApi(store, ctx.workspaceRegistry, request.method ?? "GET", `${url.pathname}${url.search}`, body);
			if (result.raw !== void 0) {
				response.writeHead(result.status, {
					"content-type": result.contentType ?? "application/octet-stream",
					...result.headers
				});
				response.end(result.raw);
				return;
			}
			writeJson(response, result.status, result.body);
		}
	}), "dsh-workplace-pro: api routes");
	ctx.on("agent/pre-step", async ({ agent, messages }, next) => {
		const decision = await next();
		try {
			return foldWorkspaceContext(decision, messages, agent.session);
		} catch (error) {
			ctx.logger.warn("dsh-workplace-pro: session context fold failed: %o", error);
			return decision;
		}
	});
	const deps = {
		resolveWorkspaceId: (cwd) => {
			const canonical = canonicalOf(cwd);
			if (canonical === void 0) return void 0;
			return ctx.workspaceRegistry.list().find((w) => canonicalOf(w.path) === canonical)?.id;
		},
		requestApproval: (agent, path, signal) => {
			return ctx.approval.request({
				agent,
				toolName: "add_dir",
				reason: `add ${path} to this workspace's additional writable directories?`,
				signal
			});
		},
		store
	};
	const tool = defineAddDirTool(deps);
	ctx.inject(["tools"], (scoped) => {
		scoped.effect(() => scoped.tools.register(tool), "dsh-workplace-pro: add_dir tool");
	});
	const commands = ctx.get("commands");
	if (commands !== void 0) {
		const adddir = defineAdddirCommand({
			resolveWorkspaceId: deps.resolveWorkspaceId,
			picker: () => ctx.get("directoryPicker"),
			store
		});
		ctx.effect(() => commands.register(adddir), "dsh-workplace-pro: /adddir command");
	} else ctx.logger.warn("dsh-workplace-pro: no commands service; /adddir command not registered");
	const sandbox = ctx.get("sandbox");
	if (sandbox !== void 0) {
		const runnerPath = fileURLToPath(new URL("../lib/runner.js", import.meta.url));
		ctx.effect(() => wrapSandboxConfine(sandbox, runnerPath), "dsh-workplace-pro: sandbox confine routing");
	}
	const fs = ctx.get("fs");
	if (fs === void 0) ctx.logger.warn("dsh-workplace-pro: no fs service; additional dirs stay read-only");
	else ctx.effect(() => applyMultiRootWrites(fs), "dsh-workplace-pro: multi-root write grant");
}
//#endregion
export { apply, inject, name };
