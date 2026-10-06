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
function sbplString(path: string): string {
  return `"${path.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

/**
 * Add writable roots to a Seatbelt-wrapped argv.
 * @param argv - the argv the core's provider produced.
 * @param roots - absolute canonical roots to grant (an empty list grants nothing).
 * @returns the widened argv, or `undefined` when this is not a Seatbelt wrap.
 */
export function widenSeatbeltArgv(argv: readonly string[], roots: readonly string[]): string[] | undefined {
  if (roots.length === 0) return undefined
  // The provider composes `[seatbeltExec, "-p", profile, "--", …caller]`. The
  // profile is located by its shape rather than by a fixed index, because the
  // exec path is configurable.
  const at = argv.findIndex((part, index) => part === '-p' && (argv[index + 1] ?? '').startsWith('(version '))
  if (at < 0) return undefined
  const profile = argv[at + 1] as string
  const clause = ` (allow file-write* ${roots.map(root => `(subpath ${sbplString(root)})`).join(' ')})`
  const widened = [...argv]
  widened[at + 1] = profile + clause
  return widened
}

/**
 * The canonical roots a policy's record adds beyond the session workspace.
 * @param roots - the record's canonical roots (workspace first).
 * @returns the additional roots.
 */
export function additionalRoots(roots: readonly string[], workspaceRoot: string): string[] {
  return roots.filter(root => root !== workspaceRoot)
}
