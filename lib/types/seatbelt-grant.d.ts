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
/**
 * Add writable roots to a Seatbelt-wrapped argv.
 * @param argv - the argv the core's provider produced.
 * @param roots - absolute canonical roots to grant (an empty list grants nothing).
 * @returns the widened argv, or `undefined` when this is not a Seatbelt wrap.
 */
export declare function widenSeatbeltArgv(argv: readonly string[], roots: readonly string[]): string[] | undefined;
/**
 * The canonical roots a policy's record adds beyond the session workspace.
 * @param roots - the record's canonical roots (workspace first).
 * @returns the additional roots.
 */
export declare function additionalRoots(roots: readonly string[], workspaceRoot: string): string[];
