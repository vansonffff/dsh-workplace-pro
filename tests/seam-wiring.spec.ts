/**
 * Seam wiring tests: `wrapSandboxConfine` routes confine calls through the
 * dsh-workplace-pro runner exactly when a session's workspace owns
 * additional dirs, and passes everything else through to the original
 * confine untouched (the pure-superset contract). The wrapper's own
 * end-to-end confinement behavior is proven separately by
 * `scripts/proto-verify.mjs` against real restricted tokens.
 *
 * 0.1.7-rc.1 contract: `SandboxProvider.confine` is
 * `(argv, policy, signal?) => Promise<ConfinedArgv>` (host package
 * `dsh-sandbox/lib/types/index.d.ts`), so every case here awaits the wrapper
 * and the fake core is async like the real one.
 */

import { mkdtempSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { ConfinedArgv, SandboxPolicy, SandboxProvider } from '@deepseek-ai/dsh-sandbox'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import { wrapSandboxConfine } from '../src/seam.ts'
import { clearDirs, seedDirs } from './helpers/dirs-test-db.ts'

const isWin = process.platform === 'win32'
const isDarwin = process.platform === 'darwin'

/** The profile text the core's Seatbelt rung builds (see `tests/seatbelt-grant.spec.ts`). */
const CORE_PROFILE =
  '(version 1) (allow default) (deny file-write*) (allow file-write* (literal "/dev/null")) (allow file-write* (subpath "/ws-a"))'

/**
 * The core enforcement facts the fake reports. Deliberately NON-EMPTY and
 * distinct: the darwin branch rebuilds the result with `{...confined, argv}`,
 * and an empty list would make "the core's facts survived" vacuously true.
 */
const CORE_DENIALS = ['core-dialect-probe'] as const
const CORE_FAILURE_RULES = [{ fatalSignatures: ['core-runner-probe'] }] as const

/**
 * A record-and-passthrough fake of the sandbox service.
 * @param wrap - how the fake core wraps the caller argv (its own backend's
 *   dialect); defaults to the identity, i.e. no wrapper at all.
 */
function fakeSandbox(wrap: (argv: readonly string[]) => string[] = argv => [...argv]): {
  provider: SandboxProvider
  calls: Array<{ argv: readonly string[]; policy: SandboxPolicy; signal?: AbortSignal }>
} {
  const calls: Array<{ argv: readonly string[]; policy: SandboxPolicy; signal?: AbortSignal }> = []
  const provider = {
    confine: async (argv: readonly string[], policy: SandboxPolicy, signal?: AbortSignal): Promise<ConfinedArgv> => {
      calls.push({ argv, policy, signal })
      return {
        argv: wrap(argv),
        enforcement: 'full',
        denialSignatures: [...CORE_DENIALS],
        runnerFailureRules: [...CORE_FAILURE_RULES],
      }
    },
  } as unknown as SandboxProvider
  return { provider, calls }
}

/** The argv the core's Seatbelt rung produces: `[sandbox-exec, -p, profile, --, …caller]`. */
function seatbeltWrap(profile: string): (argv: readonly string[]) => string[] {
  return argv => ['sandbox-exec', '-p', profile, '--', ...argv]
}

function policy(workspaceRoot: string, mode: 'read-only' | 'workspace-write' = 'workspace-write'): SandboxPolicy {
  return { mode, workspaceRoot }
}

describe('wrapSandboxConfine', () => {
  const base = mkdtempSync(join(tmpdir(), 'dsh-seam-'))
  const wsA = join(base, 'ws-a')
  const wsB = join(base, 'ws-b')
  const outside = join(base, 'outside')
  for (const dir of [wsA, wsB, outside]) mkdirSync(dir)
  const configPath = join(base, 'dirs.db')
  const runnerPath = join(base, 'lib', 'runner.js')
  mkdirSync(join(base, 'lib'), { recursive: true })
  writeFileSync(runnerPath, '')
  const previousConfig = process.env.DSH_CODEX_PROJECT_CONFIG

  afterEach(() => {
    if (previousConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
    else process.env.DSH_CODEX_PROJECT_CONFIG = previousConfig
  })

  function writeDirs(workspaces: Record<string, { path: string; dirs: string[] }>): void {
    seedDirs(configPath, workspaces)
  }

  it.runIf(isWin)('routes a workspace-write call inside a recorded workspace through the runner', async () => {
    writeDirs({ w1: { path: wsA, dirs: [wsB] } })
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const result = await provider.confine(['pwsh', '/Command', 'echo hi'], policy(wsA))

    expect(result.argv.slice(0, 2)).toEqual([process.execPath, runnerPath])
    expect(result.argv.slice(2, 11)).toEqual(
      ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--die-with-parent', '--tmpfs'],
    )
    expect(result.argv).toContain('--bind')
    expect(result.argv[result.argv.indexOf('--bind') + 1]).toBe(wsA)
    expect(result.argv[result.argv.indexOf('--bind') + 2]).toBe(wsA)
    expect(result.argv.slice(result.argv.indexOf('--') + 1)).toEqual(['pwsh', '/Command', 'echo hi'])
    expect(result.enforcement).toBe('partial')
    expect(result.denialSignatures).toContain('permission denied')
    expect(result.runnerFailureRules[0]?.fatalSignatures).toContain('codex-project-run: ')
    expect(calls).toHaveLength(0)
    dispose()
  })

  it('passes read-only calls through untouched', async () => {
    writeDirs({ w1: { path: wsA, dirs: [wsB] } })
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const result = await provider.confine(['true'], policy(wsA, 'read-only'))
    expect(result.argv).toEqual(['true'])
    expect(calls).toHaveLength(1)
    dispose()
  })

  it('passes calls outside every record through untouched', async () => {
    writeDirs({ w1: { path: wsA, dirs: [wsB] } })
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const result = await provider.confine(['true'], policy(outside))
    expect(result.argv).toEqual(['true'])
    expect(calls).toHaveLength(1)
    dispose()
  })

  it('passes records without dirs through untouched (core-identical semantics)', async () => {
    writeDirs({ w1: { path: wsA, dirs: [] } })
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const result = await provider.confine(['true'], policy(wsA))
    expect(result.argv).toEqual(['true'])
    expect(calls).toHaveLength(1)
    dispose()
  })

  it('passes single-root records through untouched (core-identical semantics)', async () => {
    writeDirs({ w1: { path: wsA, dirs: [] } })
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const result = await provider.confine(['true'], policy(wsA))
    expect(result.argv).toEqual(['true'])
    expect(calls).toHaveLength(1)
    dispose()
  })

  it.runIf(isWin)('still routes through the runner when some added dirs are missing (narrowing)', async () => {
    writeDirs({ w1: { path: wsA, dirs: [join(base, 'missing'), wsB] } })
    const { provider } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    // Narrowing: a dead dir is skipped, but the surviving dir keeps the
    // multi-root route active.
    const result = await provider.confine(['true'], policy(wsA))
    expect(result.argv.slice(0, 2)).toEqual([process.execPath, runnerPath])
    expect(result.argv[result.argv.indexOf('--bind') + 1]).toBe(wsA)
    dispose()
  })

  it('passes through when all added dirs vanish (single root remains)', async () => {
    writeDirs({ w1: { path: wsA, dirs: [join(base, 'missing')] } })
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    // Narrowing to a single root is core-identical: pass through.
    const result = await provider.confine(['true'], policy(wsA))
    expect(result.argv).toEqual(['true'])
    expect(calls).toHaveLength(1)
    dispose()
  })

  it.runIf(isWin)('unrelated dead records never affect other workspaces', async () => {
    writeDirs({
      dead: { path: join(base, 'dead-path'), dirs: [join(base, 'dead-dir')] },
      w1: { path: wsA, dirs: [wsB] },
    })
    const { provider } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const result = await provider.confine(['true'], policy(wsA))
    expect(result.argv.slice(0, 2)).toEqual([process.execPath, runnerPath])
    dispose()
  })

  it('restores the original confine on dispose', () => {
    writeDirs({ w1: { path: wsA, dirs: [wsB] } })
    const { provider } = fakeSandbox()
    const original = provider.confine
    const dispose = wrapSandboxConfine(provider, runnerPath)
    dispose()
    expect(provider.confine).toBe(original)
  })

  it('does not widen a wrap it cannot recognise (recorded workspace, non-Seatbelt argv)', async () => {
    writeDirs({ w1: { path: wsA, dirs: [wsB] } })
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    // Fail-safe: an argv that is not a Seatbelt wrap is handed back exactly as
    // the core produced it. Missing a grant costs a denied write; widening the
    // wrong argv would be a sandbox hole.
    const result = await provider.confine(['true'], policy(wsA))
    expect(result.argv).toEqual(['true'])
    expect(calls).toHaveLength(1)
    dispose()
  })

  it('forwards the caller signal to the core confine', async () => {
    writeDirs({ w1: { path: wsA, dirs: [wsB] } })
    const { provider, calls } = fakeSandbox(seatbeltWrap(CORE_PROFILE))
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const controller = new AbortController()
    await provider.confine(['true'], policy(wsA), controller.signal)
    // Identity, not a copy: cancellation has to reach the core's own
    // policy/runner resolution (bwrap probing, windows-acl provisioning).
    expect(calls[0]?.signal).toBe(controller.signal)
    dispose()
  })

  it('rejects an already-aborted call without consulting the core', async () => {
    writeDirs({ w1: { path: wsA, dirs: [wsB] } })
    const { provider, calls } = fakeSandbox(seatbeltWrap(CORE_PROFILE))
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const controller = new AbortController()
    const reason = new Error('cancel-probe')
    controller.abort(reason)
    // The plugin's own entry check — the fake core is async and does NOT check
    // the signal, so a regression that drops the wrapper's guard would resolve
    // this call instead of rejecting it.
    await expect(provider.confine(['true'], policy(wsA), controller.signal)).rejects.toThrow('cancel-probe')
    expect(calls).toHaveLength(0)
    dispose()
  })

  describe.runIf(isDarwin)('the macOS grant', () => {
    const canonicalWsB = realpathSync.native(wsB)

    it('appends the record\u2019s shared roots to the core Seatbelt profile', async () => {
      writeDirs({ w1: { path: wsA, dirs: [wsB] } })
      const { provider } = fakeSandbox(seatbeltWrap(CORE_PROFILE))
      const dispose = wrapSandboxConfine(provider, runnerPath)
      const result = await provider.confine(['sh', '-c', 'echo hi'], policy(wsA))

      expect(result.argv[0]).toBe('sandbox-exec')
      expect(result.argv[2]).toBe(`${CORE_PROFILE} (allow file-write* (subpath "${canonicalWsB}"))`)
      // The wrapped command and the core's own enforcement facts survive.
      expect(result.argv.slice(3)).toEqual(['--', 'sh', '-c', 'echo hi'])
      expect(result.enforcement).toBe('full')
      // §1.2 regression guard: the widened result is built with
      // `{...confined, argv}`; rebuilding only `{argv, enforcement}` would drop
      // the core's denial dialect and runner-failure rules, and a failed
      // command would then lose its sandbox markers.
      expect(result.denialSignatures).toEqual([...CORE_DENIALS])
      expect(result.runnerFailureRules).toEqual([...CORE_FAILURE_RULES])
      dispose()
    })

    it('grants only the roots that still exist (narrowing)', async () => {
      writeDirs({ w1: { path: wsA, dirs: [join(base, 'missing'), wsB] } })
      const { provider } = fakeSandbox(seatbeltWrap(CORE_PROFILE))
      const dispose = wrapSandboxConfine(provider, runnerPath)
      const result = await provider.confine(['true'], policy(wsA))

      const text = result.argv[2] as string
      expect(text).toContain(`(subpath "${canonicalWsB}")`)
      expect(text).not.toContain('missing')
      dispose()
    })

    it('leaves a read-only call on the core profile', async () => {
      writeDirs({ w1: { path: wsA, dirs: [wsB] } })
      const { provider } = fakeSandbox(seatbeltWrap(CORE_PROFILE))
      const dispose = wrapSandboxConfine(provider, runnerPath)
      const result = await provider.confine(['true'], policy(wsA, 'read-only'))
      expect(result.argv[2]).toBe(CORE_PROFILE)
      dispose()
    })

    it('leaves a workspace without a record on the core profile', async () => {
      writeDirs({ w1: { path: wsA, dirs: [wsB] } })
      const { provider } = fakeSandbox(seatbeltWrap(CORE_PROFILE))
      const dispose = wrapSandboxConfine(provider, runnerPath)
      const result = await provider.confine(['true'], policy(outside))
      expect(result.argv[2]).toBe(CORE_PROFILE)
      dispose()
    })

    it('leaves a record without dirs on the core profile', async () => {
      writeDirs({ w1: { path: wsA, dirs: [] } })
      const { provider } = fakeSandbox(seatbeltWrap(CORE_PROFILE))
      const dispose = wrapSandboxConfine(provider, runnerPath)
      const result = await provider.confine(['true'], policy(wsA))
      expect(result.argv[2]).toBe(CORE_PROFILE)
      dispose()
    })
  })

  it('keeps pass-through behavior when no records are configured', async () => {
    seedDirs(configPath, {})
    const { provider, calls } = fakeSandbox()
    const dispose = wrapSandboxConfine(provider, runnerPath)
    const result = await provider.confine(['true'], policy(wsA))
    expect(result.argv).toEqual(['true'])
    expect(calls).toHaveLength(1)
    dispose()
  })

  afterAll(() => {
    clearDirs(configPath)
    rmSync(base, { recursive: true, force: true })
  })
})
