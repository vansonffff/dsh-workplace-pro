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
import type { SandboxProvider } from '@deepseek-ai/dsh-sandbox';
/**
 * The bwrap workspace-write profile the wrapper parses: the argv
 * `@deepseek-ai/dsh-sandbox-local`'s `bwrapProfileArgs(policy)` builds for
 * workspace-write, minus `--unshare-pid` (the wrapper only reads the mounts).
 * Keep this and the wrapper's parser in lockstep.
 */
export declare function bwrapWorkspaceWriteArgs(workspaceRoot: string): string[];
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
export declare function wrapSandboxConfine(sandbox: SandboxProvider, runnerPath: string): () => void;
