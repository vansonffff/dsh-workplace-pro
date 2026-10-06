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

import type {
  FsEditOutcome,
  FsEditRequest,
  FsTarget,
  FsVersion,
  FsWriteIntent,
  FsWriteOutcome,
} from '@deepseek-ai/dsh-fs'
import type { SandboxExecutionPolicy } from '@deepseek-ai/dsh-sandbox'

import { isPathUnder } from './containment.ts'
import { loadWorkspaceDirs, matchingWorkspace, tryCanonicalDirectory } from './dirs-config.ts'

/**
 * The slice of the mounted fs service this grant reads and wraps. Structural on
 * purpose: the plugin must not import the host's classes (see the module note).
 */
export interface WrappableFileSystem {
  /** Canonicalize a path into the target the mutations take. */
  resolve(path: string, options?: unknown): Promise<FsTarget>
  /** The atomic write; `policy` is the per-call fence. */
  writeText(
    target: FsTarget,
    content: string,
    expected?: FsWriteIntent,
    signal?: AbortSignal,
    policy?: SandboxExecutionPolicy,
  ): Promise<FsWriteOutcome>
  /** The atomic edit; `policy` is the per-call fence. */
  editText(
    target: FsTarget,
    edit: FsEditRequest,
    expected?: { version: FsVersion },
    signal?: AbortSignal,
    policy?: SandboxExecutionPolicy,
  ): Promise<FsEditOutcome>
}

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
async function routedPolicy(
  fs: WrappableFileSystem,
  target: FsTarget,
  policy: SandboxExecutionPolicy | undefined,
): Promise<SandboxExecutionPolicy | undefined> {
  if (policy === undefined || policy.mode !== 'workspace-write') return policy
  try {
    const canonicalWorkspace = tryCanonicalDirectory(policy.workspaceRoot)
    if (canonicalWorkspace === undefined) return policy
    const match = matchingWorkspace(loadWorkspaceDirs(), canonicalWorkspace)
    // No record, or a record with nothing but the workspace itself: the core's
    // single-root semantics are already correct.
    if (match === undefined || match.roots.length <= 1) return policy
    // Re-canonicalize NOW (the core's stance): a target reached through a
    // symlink is judged by where it actually lands.
    const fresh = await fs.resolve(target.displayPath)
    for (const root of match.roots) {
      if (await isPathUnder(String(fresh.targetKey), root)) {
        return { mode: 'workspace-write', workspaceRoot: root }
      }
    }
  } catch {
    // Any failure here is a failure to widen, never a refusal: fall through and
    // let the core decide, so the caller sees the core's own error.
  }
  return policy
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
export function applyMultiRootWrites(fs: WrappableFileSystem): () => void {
  const originalWrite = fs.writeText
  const originalEdit = fs.editText

  fs.writeText = async (target, content, expected, signal, policy) =>
    originalWrite.call(fs, target, content, expected, signal, await routedPolicy(fs, target, policy))

  fs.editText = async (target, edit, expected, signal, policy) =>
    originalEdit.call(fs, target, edit, expected, signal, await routedPolicy(fs, target, policy))

  return () => {
    fs.writeText = originalWrite
    fs.editText = originalEdit
  }
}
