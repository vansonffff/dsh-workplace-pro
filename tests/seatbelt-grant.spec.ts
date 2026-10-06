/**
 * The macOS shell grant (`src/seatbelt-grant.ts`): the pure argv transform,
 * plus — on macOS only — a REAL kernel proof that the transform is what turns
 * a denied write into an allowed one.
 *
 * The kernel block is a two-direction experiment, so neither direction can
 * pass vacuously: the unwidened profile must fail with Seatbelt's own denial
 * text (`Operation not permitted`, which also proves `sandbox_init` ACCEPTED
 * the profile rather than rejecting it), and the widened argv must then write
 * the same file. Both fixtures live under `tmpdir()` because the outer
 * sandbox of a `workspace-write` session allows exactly `/tmp` and `tmpdir()`
 * — the inner profile can only narrow that, so the denial is the inner
 * profile's own doing.
 */

import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { additionalRoots, widenSeatbeltArgv } from '../src/seatbelt-grant.ts'

/** Quote one path as an SBPL string literal (mirrors the core's own escaping). */
function sbpl(path: string): string {
  return `"${path.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

/**
 * The profile text `@deepseek-ai/dsh-sandbox-local`'s `seatbeltProfileArgs`
 * builds for one workspace-write policy: `(version 1)`, `(allow default)`,
 * `(deny file-write*)`, the `/dev/null` literal, then one subpath clause for
 * every writable root (`writableRoots(policy)` → workspace, `/tmp`, `tmpdir()`),
 * all space-joined into the single `-p` operand. Quoted here rather than
 * imported: the seam must recognise the SHAPE the running core produces, and a
 * drift in that shape has to surface as a failing expectation, not as a
 * silently un-granted write.
 */
function coreShapedProfile(roots: readonly string[]): string {
  const forms = [
    '(version 1)',
    '(allow default)',
    '(deny file-write*)',
    `(allow file-write* (literal ${sbpl('/dev/null')}))`,
  ]
  if (roots.length > 0) forms.push(`(allow file-write* ${roots.map(root => `(subpath ${sbpl(root)})`).join(' ')})`)
  return forms.join(' ')
}

describe('widenSeatbeltArgv', () => {
  const profile = coreShapedProfile(['/ws', '/tmp', '/private/tmp'])
  const core = ['/usr/bin/sandbox-exec', '-p', profile, '--', 'sh', '-c', 'echo hi']

  it('appends one allow clause to the core profile and changes nothing else', () => {
    const widened = widenSeatbeltArgv(core, ['/shared-a', '/shared-b'])
    expect(widened).toBeDefined()
    const text = widened?.[2] as string
    // Prefix-preserving: the core's profile is inherited, never restated.
    expect(text.startsWith(profile)).toBe(true)
    expect(text.slice(profile.length)).toBe(` (allow file-write* (subpath "/shared-a") (subpath "/shared-b"))`)
    // Everything else is the core's argv, verbatim.
    expect(widened?.slice(0, 2)).toEqual(core.slice(0, 2))
    expect(widened?.slice(3)).toEqual(core.slice(3))
  })

  it('finds the profile by shape, not by index', () => {
    const decorated = ['sandbox-exec', '-D', 'HOME=/tmp', '-p', profile, '--', 'true']
    const widened = widenSeatbeltArgv(decorated, ['/shared'])
    expect(widened?.[4]).toBe(`${profile} (allow file-write* (subpath "/shared"))`)
  })

  it('quotes a path containing a quote or a backslash the way the core does', () => {
    const widened = widenSeatbeltArgv(core, ['/odd"dir', '/odd\\dir'])
    expect(widened?.[2]).toContain('(subpath "/odd\\"dir") (subpath "/odd\\\\dir")')
  })

  it('leaves the input argv untouched', () => {
    const before = [...core]
    widenSeatbeltArgv(core, ['/shared'])
    expect(core).toEqual(before)
  })

  // Negative controls: an argv we do not recognise must NOT be widened — the
  // caller passes the core's own result through instead.
  it('returns undefined for an argv that is not a Seatbelt wrap', () => {
    expect(widenSeatbeltArgv(['bwrap', '--ro-bind', '/', '/', '--', 'sh'], ['/shared'])).toBeUndefined()
    expect(widenSeatbeltArgv(['sh', '-c', 'echo hi'], ['/shared'])).toBeUndefined()
  })

  it('returns undefined when -p does not carry a versioned profile', () => {
    expect(widenSeatbeltArgv(['sandbox-exec', '-p', '(allow default)', '--', 'true'], ['/shared'])).toBeUndefined()
  })

  it('returns undefined when there is nothing to grant', () => {
    expect(widenSeatbeltArgv(core, [])).toBeUndefined()
  })
})

describe('additionalRoots', () => {
  it('keeps every root beyond the workspace, in record order', () => {
    expect(additionalRoots(['/ws', '/b', '/a'], '/ws')).toEqual(['/b', '/a'])
  })

  it('drops a shared root that canonicalizes to the workspace itself', () => {
    expect(additionalRoots(['/ws', '/ws'], '/ws')).toEqual([])
  })

  it('yields nothing for a workspace-only record', () => {
    expect(additionalRoots(['/ws'], '/ws')).toEqual([])
  })
})

const isDarwin = process.platform === 'darwin'

describe.skipIf(!isDarwin)('the grant under the real kernel (macOS)', () => {
  /**
   * Probe `sandbox-exec`: exit 0 means the kernel accepted and enforced the
   * profile. The result carries the raw evidence, because a probe that only
   * reports `false` cannot say WHY it is unusable (a rejected profile, a
   * missing binary and a denied spawn all look alike otherwise).
   */
  function probeSeatbelt(): { usable: boolean; detail: string } {
    const probe = spawnSync('sandbox-exec', ['-p', '(version 1) (allow default)', '--', '/usr/bin/true'], {
      encoding: 'utf8',
    })
    return {
      usable: probe.status === 0,
      detail: `status=${probe.status} signal=${probe.signal} error=${probe.error?.message ?? 'none'} stderr=${JSON.stringify(probe.stderr)}`,
    }
  }

  it('turns a Seatbelt-denied write into an allowed one, and only that write', context => {
    const probe = probeSeatbelt()
    if (!probe.usable) {
      // A NESTED profile is refused while the test process is itself sandboxed:
      // running `pnpm test` from a confined agent session yields the kernel's
      // `sandbox_apply: Operation not permitted`, and the grant is then neither
      // proven nor disproven. Report that as a VISIBLE skip carrying the raw
      // evidence, while still failing for every other reason the probe can be
      // unusable (a missing binary, a profile the kernel rejects) — the known
      // environmental limit must not hide a real breakage.
      expect(probe.detail).toContain('sandbox_apply: Operation not permitted')
      context.skip(`needs an unsandboxed test process: ${probe.detail}`)
      return
    }

    const base = mkdtempSync(join(tmpdir(), 'dsh-seatbelt-'))
    const workspace = mkdtempSync(join(base, 'ws-'))
    const shared = mkdtempSync(join(base, 'shared-'))
    const canonicalShared = realpathSync.native(shared)
    const target = join(shared, 'probe.txt')
    const command = `printf probe > ${target}`
    // Core-SHAPED, but listing the workspace alone: the fixtures live inside
    // `tmpdir()`, which the real profile also allows, so leaving `tmpdir()` out
    // is what makes the shared dir outside the allow-list. The core's extra
    // clauses are further allows and change nothing about how an appended
    // clause behaves.
    const profile = coreShapedProfile([workspace])
    const run = (roots: readonly string[]): ReturnType<typeof spawnSync> => {
      const argv = widenSeatbeltArgv(['sandbox-exec', '-p', profile, '--', '/bin/sh', '-c', command], roots)
      expect(argv).toBeDefined()
      return spawnSync(argv?.[0] as string, argv?.slice(1) as string[], { encoding: 'utf8' })
    }
    try {
      // 1. The core-shaped single-root profile: the shared dir is read-only.
      const denied = spawnSync('sandbox-exec', ['-p', profile, '--', '/bin/sh', '-c', command], { encoding: 'utf8' })
      // Seatbelt's own denial text — which also proves `sandbox_init` ACCEPTED
      // the profile (a rejected profile reports `sandbox-exec: …` instead).
      expect(denied.stderr).toMatch(/Operation not permitted/)
      expect(denied.status).not.toBe(0)
      expect(() => readFileSync(target, 'utf8')).toThrow()

      // 2. A grant must carry the CANONICAL root. macOS's `tmpdir()` sits behind
      //    the `/var` → `/private/var` symlink, and Seatbelt matches the real
      //    vnode path, so the un-canonicalized form is silently refused — which
      //    is exactly why the seam passes `matchingWorkspace`'s canonicalized
      //    roots (the same ones the core's own `writableRoots` uses).
      if (canonicalShared !== shared) {
        const stale = run([shared])
        expect(stale.stderr).toMatch(/Operation not permitted/)
        expect(() => readFileSync(target, 'utf8')).toThrow()
      }

      // 3. The canonical root: the same write lands, in the same profile.
      const allowed = run([canonicalShared])
      expect(allowed.stderr).toBe('')
      expect(allowed.status).toBe(0)
      expect(readFileSync(target, 'utf8')).toBe('probe')
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })
})
