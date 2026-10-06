/**
 * The multi-root write grant.
 *
 * Two layers, on purpose:
 *
 *  - **End to end** — a REAL `SandboxedFileSystem` (the mounted provider's own
 *    class), patched exactly as the plugin patches the live service, writing
 *    real files through the core's fence and atomic write. This is the layer
 *    that proves the grant works and that a refusal is the CORE's.
 *  - **Routing** — a recording stand-in for the core, asserting which policy
 *    reaches it. Widening must be invisible to every caller and every case this
 *    plugin has no business touching, and only a policy-level assertion can
 *    show that.
 *
 * The regression this file exists to prevent: the previous design REPLACED the
 * provider and threw its own `FsError`, which the host does not recognise across
 * the plugin boundary (a symlinked plugin resolves to its realpath, so its bare
 * imports come from its own `node_modules`). `dsh-tool-fs` decorates a denial
 * only when the error IS its own `FsError`; a foreign one silently loses the
 * sandbox-mode marker and the escalation hint. The identity assertions below
 * are that bug's guard.
 *
 * Test directories live under the repository (not `$HOME`, not the ambient temp
 * root): the session file sandbox denies writes into `$HOME`'s root, and the
 * core's writable set always includes the temp root — a denial assertion inside
 * it would be granted by that root instead of by the record under test.
 */

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Context } from '@deepseek-ai/cordis'
import { FsError } from '@deepseek-ai/dsh-fs'
import { SandboxedFileSystem } from '@deepseek-ai/dsh-fs-sandbox'
import type { FsTarget } from '@deepseek-ai/dsh-fs'
import type { SandboxExecutionPolicy } from '@deepseek-ai/dsh-sandbox'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'

import { applyMultiRootWrites, type WrappableFileSystem } from '../src/fs-patch.ts'
import { clearDirs, seedDirs } from './helpers/dirs-test-db.ts'

/** The repository root: writable under the session sandbox, outside the temp root. */
const base = mkdtempSync(join(process.cwd(), '.fs-patch-'))
const workspace = join(base, 'workspace')
const extraA = join(base, 'extra-a')
const extraB = join(base, 'extra-b')
const outside = join(base, 'outside')
for (const dir of [workspace, extraA, extraB, outside]) mkdirSync(dir)

const configPath = join(base, 'dirs.db')
const previousConfig = process.env.DSH_CODEX_PROJECT_CONFIG

/** A real provider instance, built the way the host's loader would build one. */
function mountCore(): WrappableFileSystem {
  const ctx = new Context()
  ctx.provide('sandboxPolicy', {
    defaultMode: 'workspace-write',
    resolve: () => ({ mode: 'workspace-write', workspaceRoot: base }),
  })
  return new SandboxedFileSystem(ctx, {
    cwd: base,
    diffBasisMaxBytes: 10 * 1024 * 1024,
  }) as unknown as WrappableFileSystem
}

function policy(
  workspaceRoot: string = workspace,
  mode: 'read-only' | 'workspace-write' | 'danger-full-access' = 'workspace-write',
): SandboxExecutionPolicy {
  return { mode, workspaceRoot }
}

function writeConfig(workspaces: Record<string, { path: string; dirs: string[] }>): void {
  seedDirs(configPath, workspaces)
}

process.env.DSH_CODEX_PROJECT_CONFIG = configPath

/** Write `probe` through the core and report the outcome. */
async function write(
  fs: WrappableFileSystem,
  path: string,
  mode: 'read-only' | 'workspace-write' | 'danger-full-access' = 'workspace-write',
): Promise<{ ok: boolean; code?: string; error?: unknown }> {
  const target = await fs.resolve(path)
  try {
    await fs.writeText(target, 'probe', undefined, undefined, policy(workspace, mode))
    return { ok: true }
  } catch (error) {
    return { ok: false, code: (error as { code?: string }).code, error }
  }
}

afterEach(() => {
  clearDirs(configPath)
})

afterAll(() => {
  if (previousConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
  else process.env.DSH_CODEX_PROJECT_CONFIG = previousConfig
  rmSync(base, { recursive: true, force: true })
})

describe('applyMultiRootWrites — end to end over the real provider', () => {
  it('grants the workspace path and every added dir of a recorded workspace', async () => {
    writeConfig({ w1: { path: workspace, dirs: [extraA, extraB] } })
    const fs = mountCore()
    applyMultiRootWrites(fs)
    expect(await write(fs, join(workspace, 'main.txt'))).toEqual({ ok: true })
    expect(await write(fs, join(extraA, 'probe.txt'))).toEqual({ ok: true })
    expect(await write(fs, join(extraB, 'deep', 'nested', 'file.txt'))).toEqual({ ok: true })
  })

  it('is the grant that made the added dir writable (negative control)', async () => {
    // The same target, the same record, the SAME provider instance — only the
    // patch differs. Without it the core's single-root fence refuses.
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const fs = mountCore()
    const before = await write(fs, join(extraA, 'control.txt'))
    expect(before.ok).toBe(false)
    applyMultiRootWrites(fs)
    expect(await write(fs, join(extraA, 'control.txt'))).toEqual({ ok: true })
  })

  it('refuses outside every root with the CORE error, not one of ours', async () => {
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const fs = mountCore()
    applyMultiRootWrites(fs)
    const denied = await write(fs, join(outside, 'file.txt'))
    expect(denied.ok).toBe(false)
    expect(denied.code).toBe('FS_SANDBOX_DENIED')
    // The identity guard: the refusal is the provider's own error class, so the
    // host's `instanceof FsError` check (and the escalation hint it drives) holds.
    expect(denied.error).toBeInstanceOf(FsError)
  })

  it('keeps the core single-root semantics for a record without dirs', async () => {
    writeConfig({ w1: { path: workspace, dirs: [] } })
    const fs = mountCore()
    applyMultiRootWrites(fs)
    expect(await write(fs, join(workspace, 'file.txt'))).toEqual({ ok: true })
    const denied = await write(fs, join(extraA, 'file.txt'))
    expect(denied.ok).toBe(false)
    expect(denied.code).toBe('FS_SANDBOX_DENIED')
    expect(denied.error).toBeInstanceOf(FsError)
  })

  it('keeps the core single-root semantics outside every record', async () => {
    writeConfig({})
    const fs = mountCore()
    applyMultiRootWrites(fs)
    expect(await write(fs, join(workspace, 'file.txt'))).toEqual({ ok: true })
    expect((await write(fs, join(extraA, 'file.txt'))).ok).toBe(false)
  })

  it('keeps the core temp-area writability', async () => {
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const fs = mountCore()
    applyMultiRootWrites(fs)
    const tempDir = join(tmpdir(), `dsh-workplace-pro-temp-${process.pid}`)
    mkdirSync(tempDir, { recursive: true })
    expect(await write(fs, join(tempDir, 'file.txt'))).toEqual({ ok: true })
    rmSync(tempDir, { recursive: true, force: true })
  })

  it('denies every mutation under read-only', async () => {
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const fs = mountCore()
    applyMultiRootWrites(fs)
    const denied = await write(fs, join(extraA, 'file.txt'), 'read-only')
    expect(denied.ok).toBe(false)
    expect(denied.code).toBe('FS_SANDBOX_DENIED')
    expect(denied.error).toBeInstanceOf(FsError)
  })

  it('passes unfenced under danger-full-access', async () => {
    writeConfig({})
    const fs = mountCore()
    applyMultiRootWrites(fs)
    expect(await write(fs, join(outside, 'file.txt'), 'danger-full-access')).toEqual({ ok: true })
  })

  it('narrows silently when an added dir vanishes, and self-heals when it returns', async () => {
    const transient = join(base, 'transient')
    mkdirSync(transient)
    writeConfig({ w1: { path: workspace, dirs: [transient, extraA] } })
    const fs = mountCore()
    applyMultiRootWrites(fs)
    expect(await write(fs, join(transient, 'file.txt'))).toEqual({ ok: true })
    rmSync(transient, { recursive: true, force: true })
    // The surviving roots stay writable; the vanished one is simply not a root
    // any more, and the write fails as a write into a missing directory.
    expect(await write(fs, join(extraA, 'file.txt'))).toEqual({ ok: true })
    expect(await write(fs, join(workspace, 'file.txt'))).toEqual({ ok: true })
    // No restart needed: the record is read per call.
    mkdirSync(transient)
    expect(await write(fs, join(transient, 'file.txt'))).toEqual({ ok: true })
  })

  it('never lets an unrelated record grant a directory', async () => {
    writeConfig({
      w1: { path: workspace, dirs: [extraA] },
      w2: { path: extraB, dirs: [] },
    })
    const fs = mountCore()
    applyMultiRootWrites(fs)
    expect(await write(fs, join(extraA, 'file.txt'))).toEqual({ ok: true })
    // The policy's workspace is `workspace`, so only w1's roots apply: extraB is
    // w2's workspace and stays outside this session's writable set.
    expect((await write(fs, join(extraB, 'file.txt'))).code).toBe('FS_SANDBOX_DENIED')
    expect((await write(fs, join(outside, 'file.txt'))).code).toBe('FS_SANDBOX_DENIED')
  })
})

describe('applyMultiRootWrites — the policy the core is handed', () => {
  /** A recording core that keeps the policy it was called with. */
  function recordingCore(): { fs: WrappableFileSystem; seen: Array<SandboxExecutionPolicy | undefined> } {
    const seen: Array<SandboxExecutionPolicy | undefined> = []
    const fs = {
      resolve: async (path: string): Promise<FsTarget> => ({
        targetKey: path as FsTarget['targetKey'],
        displayPath: path,
      }),
      writeText: async (...args: unknown[]) => {
        seen.push(args[4] as SandboxExecutionPolicy | undefined)
        return { version: 'v1' } as never
      },
      editText: async (...args: unknown[]) => {
        seen.push(args[4] as SandboxExecutionPolicy | undefined)
        return { version: 'v1' } as never
      },
    } as unknown as WrappableFileSystem
    return { fs, seen }
  }

  beforeEach(() => {
    clearDirs(configPath)
  })

  it('narrows workspaceRoot to the root that actually contains the target', async () => {
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const { fs, seen } = recordingCore()
    applyMultiRootWrites(fs)
    await fs.writeText(await fs.resolve(join(extraA, 'a.txt')), 'x', undefined, undefined, policy(workspace))
    expect(seen).toEqual([{ mode: 'workspace-write', workspaceRoot: extraA }])
  })

  it('passes the caller policy through by identity when the target is outside every root', async () => {
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const { fs, seen } = recordingCore()
    applyMultiRootWrites(fs)
    const caller = policy(workspace)
    await fs.writeText(await fs.resolve(join(outside, 'a.txt')), 'x', undefined, undefined, caller)
    // Unchanged BY IDENTITY: the refusal must be the core's own.
    expect(seen).toEqual([caller])
  })

  it('passes read-only through untouched', async () => {
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const { fs, seen } = recordingCore()
    applyMultiRootWrites(fs)
    const caller = policy(workspace, 'read-only')
    await fs.writeText(await fs.resolve(join(extraA, 'a.txt')), 'x', undefined, undefined, caller)
    expect(seen).toEqual([caller])
  })

  it('touches nothing for a dirless record', async () => {
    writeConfig({ w1: { path: workspace, dirs: [] } })
    const { fs, seen } = recordingCore()
    applyMultiRootWrites(fs)
    const caller = policy(workspace)
    await fs.writeText(await fs.resolve(join(extraA, 'a.txt')), 'x', undefined, undefined, caller)
    expect(seen).toEqual([caller])
  })

  it('widens nothing when the workspace root cannot be canonicalized', async () => {
    // A policy naming a directory that does not exist must degrade to the core's
    // decision instead of throwing from the wrapper.
    writeConfig({ w1: { path: workspace, dirs: [extraA] } })
    const { fs, seen } = recordingCore()
    applyMultiRootWrites(fs)
    const caller = policy(join(base, 'no-such-workspace'))
    await expect(
      fs.writeText(await fs.resolve(join(extraA, 'a.txt')), 'x', undefined, undefined, caller),
    ).resolves.toBeDefined()
    expect(seen).toEqual([caller])
  })

  it('restores the exact previous methods on dispose', () => {
    const { fs } = recordingCore()
    const write = fs.writeText
    const edit = fs.editText
    const dispose = applyMultiRootWrites(fs)
    expect(fs.writeText).not.toBe(write)
    expect(fs.editText).not.toBe(edit)
    dispose()
    expect(fs.writeText).toBe(write)
    expect(fs.editText).toBe(edit)
  })
})
