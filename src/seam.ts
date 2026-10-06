/**
 * Seam wiring: route `ctx.sandbox.confine` through the dsh-workplace-pro
 * multi-root runner for sessions whose workspace owns an
 * additional-writable-dir record. The wrapping is the plugin's only touch on
 * the core sandbox service — the core's `runnerCommand` config surface is
 * left alone (its static argv cannot carry a dynamically resolved runner
 * path), and everything else the plugin does (config CRUD, UI) composes
 * through its own services.
 *
 * Routing decision per confine call (pure superset of the core seam):
 *  - non-`workspace-write`, an unsupported platform, a session cwd outside
 *    every record, or a record with no dirs → the ORIGINAL confine (core
 *    behavior, bit-identical);
 *  - Windows → the dsh-workplace-pro runner with the bwrap workspace-write
 *    profile argv (the shape the core `bwrapProfileArgs(policy)` builds for
 *    workspace-write, minus the pid-namespace flag the wrapper ignores — the
 *    wrapper parses it back; keep the two in lockstep), which grants a
 *    workspace-level SID on every surviving root and confines under one
 *    restricted token;
 *  - macOS → the core's OWN confine, with one `(allow file-write* (subpath
 *    …))` clause appended to the Seatbelt profile it built, for the record's
 *    shared roots (`src/seatbelt-grant.ts`).
 *
 * A configured dir that vanished narrows the grant to the surviving roots
 * (the canonical match never throws, and a workspace that is no longer an
 * existing directory falls back to the core): the runner materializes grants
 * only on roots that still exist, exactly like the fs fence and the context
 * injection — a dead directory must not poison unrelated sessions.
 *
 * Platform note: Linux keeps the core behavior. Its rungs (bwrap mounts,
 * Landlock grants) are built by the core from the policy, and this plugin
 * cannot widen them without restating a profile it does not own — so a shared
 * root is writable through `ctx.fs` there, but not through a shell. macOS is
 * the platform where the core's profile is a single text blob that can be
 * widened additively, which is what makes the append safe.
 *
 * Cancellation: every path either delegates to the core (which owns the
 * policy/runner resolution in 0.1.7-rc.1 and begins with
 * `signal.throwIfAborted()`) or, on Windows, checks the signal itself before
 * answering — so an aborted or timed-out confine never yields argv.
 * @module dsh-workplace-pro/seam
 */

import type { ConfinedArgv, SandboxPolicy, SandboxProvider } from '@deepseek-ai/dsh-sandbox'

import { loadWorkspaceDirs, matchingWorkspace, requireCanonicalDirectory } from './dirs-config.ts'
import { additionalRoots, widenSeatbeltArgv } from './seatbelt-grant.ts'

/** The runner's failure signature (must match `src/runner.ts`). */
const RUNNER_SIGNATURE = 'codex-project-run: '

/**
 * The bwrap workspace-write profile the wrapper parses: the argv
 * `@deepseek-ai/dsh-sandbox-local`'s `bwrapProfileArgs(policy)` builds for
 * workspace-write, minus `--unshare-pid` (the wrapper only reads the mounts).
 * Keep this and the wrapper's parser in lockstep.
 */
export function bwrapWorkspaceWriteArgs(workspaceRoot: string): string[] {
  return [
    '--ro-bind', '/', '/',
    '--dev', '/dev',
    '--proc', '/proc',
    '--die-with-parent',
    '--tmpfs', '/tmp',
    '--bind', workspaceRoot, workspaceRoot,
  ]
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
export function wrapSandboxConfine(sandbox: SandboxProvider, runnerPath: string): () => void {
  const original = sandbox.confine
  sandbox.confine = async (
    argv: readonly string[],
    policy: SandboxPolicy,
    signal?: AbortSignal,
  ): Promise<ConfinedArgv> => {
    // Core `SandboxProvider.confine` (0.1.7-rc.1) is async and begins with
    // `signal.throwIfAborted()`. Mirror that first, because the Windows branch
    // below answers WITHOUT delegating to the core — an aborted call must not
    // be turned into a confined argv by the plugin.
    signal?.throwIfAborted()
    const core = (): Promise<ConfinedArgv> => Reflect.apply(original, sandbox, [argv, policy, signal])
    // Widening applies to `workspace-write` only, and only on the two
    // platforms that have a grant to add: the Windows runner and the macOS
    // profile append. Everything else is the core's own result.
    if (policy.mode !== 'workspace-write') return core()
    if (process.platform !== 'win32' && process.platform !== 'darwin') return core()
    const grant = workspaceGrant(policy.workspaceRoot)
    if (grant === undefined) return core()
    if (process.platform === 'darwin') {
      const confined = await core()
      const widened = widenSeatbeltArgv(confined.argv, grant.sharedRoots)
      // An unrecognised wrap (another provider's argv, a future core shape) is
      // passed through UNWIDENED: missing a grant costs a denied write, while
      // widening the wrong argv would be a sandbox hole.
      return widened === undefined ? confined : { ...confined, argv: widened }
    }
    return {
      argv: [process.execPath, runnerPath, ...bwrapWorkspaceWriteArgs(grant.canonicalWorkspace), '--', ...argv],
      // Same restricted-token mechanism as the core windows-acl runner, so
      // the same documented Everyone and hard-link boundaries apply.
      enforcement: 'partial',
      // Denied writes surface as Node EPERM text — the same dialect the core
      // seam's runnerCommand branch declares.
      denialSignatures: ['read-only file system', 'permission denied'],
      runnerFailureRules: [{ fatalSignatures: [RUNNER_SIGNATURE] }],
    }
  }
  return () => {
    sandbox.confine = original
  }
}

/** The plugin's grant for one policy: the matched workspace plus the roots its record adds. */
interface WorkspaceGrant {
  /** The session workspace, canonical — the record's first root. */
  canonicalWorkspace: string
  /** The record's canonical shared roots: everything beyond the workspace itself. */
  sharedRoots: string[]
}

/**
 * Resolve the plugin's grant for one confine call.
 * @param workspaceRoot - the policy's workspace root (the session cwd).
 * @returns the grant, or `undefined` when this call is not the plugin's
 *   business — no record for that workspace, or a record that adds no root.
 */
function workspaceGrant(workspaceRoot: string): WorkspaceGrant | undefined {
  let canonicalWorkspace: string
  try {
    canonicalWorkspace = requireCanonicalDirectory('session workspace', workspaceRoot)
  } catch {
    // A workspace that is not an existing directory cannot own a record: fall
    // back to the core instead of failing the command on our way in.
    return undefined
  }
  const match = matchingWorkspace(loadWorkspaceDirs(), canonicalWorkspace)
  if (match === undefined) return undefined
  const sharedRoots = additionalRoots(match.roots, canonicalWorkspace)
  return sharedRoots.length === 0 ? undefined : { canonicalWorkspace, sharedRoots }
}
