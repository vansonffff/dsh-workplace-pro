/**
 * The multi-root write grant: a recorded workspace's sessions may write its
 * shared directories too, not only the session workspace.
 *
 * **Applied by WRAPPING the mounted `ctx.fs` service, never by replacing its
 * provider.** That is a correctness requirement, not a style preference: a
 * provider that `extends SandboxedFileSystem` and throws its own `FsError`
 * loads a SECOND copy of those packages (a symlinked plugin resolves to its
 * realpath, so its bare imports come from its own `node_modules`), and the host
 * compares that class across the boundary — `dsh-tool-fs`'s `mapError`
 * decorates a denial only when the error IS its own `FsError` with
 * `FS_SANDBOX_DENIED`. A foreign copy silently loses the sandbox-mode marker
 * and the escalation hint. Measured on this machine: a plugin-local `FsError`
 * fails `instanceof` against the host's.
 *
 * So this module builds no error and refuses nothing itself. It only chooses
 * the policy the CORE fence will see:
 *
 *  - a mutation whose target lies under one of the record's roots is handed to
 *    the core with `workspaceRoot` narrowed to THAT root, so the core's own
 *    fence admits it and the atomic write stays the core's;
 *  - everything else — no record, a single-root record, a read-only call, a
 *    target under no root, or any failure while working the above out — is
 *    handed to the core with the caller's policy UNCHANGED, so the refusal (and
 *    the error class, the marker, and the escalation hint) is the core's own.
 *
 * The core re-canonicalizes immediately before writing (`checkedTarget`), so
 * narrowing the root here cannot widen anything: a target that moved out of the
 * root between this decision and the core's check is refused by the core.
 * @module dsh-workplace-pro/fs-patch
 */
import type { FsEditOutcome, FsEditRequest, FsTarget, FsVersion, FsWriteIntent, FsWriteOutcome } from '@deepseek-ai/dsh-fs';
import type { SandboxExecutionPolicy } from '@deepseek-ai/dsh-sandbox';
/**
 * The slice of the mounted fs service this grant reads and wraps. Structural on
 * purpose: the plugin must not import the host's classes (see the module note).
 */
export interface WrappableFileSystem {
    /** Canonicalize a path into the target the mutations take. */
    resolve(path: string, options?: unknown): Promise<FsTarget>;
    /** The atomic write; `policy` is the per-call fence. */
    writeText(target: FsTarget, content: string, expected?: FsWriteIntent, signal?: AbortSignal, policy?: SandboxExecutionPolicy): Promise<FsWriteOutcome>;
    /** The atomic edit; `policy` is the per-call fence. */
    editText(target: FsTarget, edit: FsEditRequest, expected?: {
        version: FsVersion;
    }, signal?: AbortSignal, policy?: SandboxExecutionPolicy): Promise<FsEditOutcome>;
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
export declare function applyMultiRootWrites(fs: WrappableFileSystem): () => void;
