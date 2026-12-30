/**
 * The read-only `workspaceDirs` face: what a sibling plugin is told about a
 * workspace's additional dirs, and what it must never be told.
 *
 * The face exists so that no other plugin derives roots from the store itself
 * (AGENTS.md "fence 只改一处"), so the anti-drift test here is the important
 * one: this answer and `matchingWorkspace`'s must come from one derivation.
 *
 * The last case is the one no fake can make: a **real Cordis context** with two
 * plugins on it — this package's registration call and a consumer written the way
 * `dsh-workspace-profile` writes it. A stub context proves the function returns
 * the right object; only a real one proves a sibling can actually *reach* it.
 */

import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Context } from '@deepseek-ai/cordis'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import { additionalDirsOf, matchingWorkspace } from '../src/dirs-config.ts'
import { provideWorkspaceDirs, WORKSPACE_DIRS_SERVICE, type WorkspaceDirsFace } from '../src/workspace-dirs.ts'
import { clearDirs } from './helpers/dirs-test-db.ts'

const base = mkdtempSync(join(tmpdir(), 'dsh-wsdirs-'))
const workspacePath = join(base, 'ws')
const dirA = join(base, 'dir-a')
const dirB = join(base, 'dir-b')
const vanished = join(base, 'vanished')
const configPath = join(base, 'dirs.db')
let resources: string[] | undefined
function native() {
  return {
    list: () => resources ? [{ id: 'w1', defaultEnvironmentId: 'env', sessionIds: [] }] : [],
    environments: {
      mainDirectory: () => workspacePath,
      require: () => ({resources: [workspacePath, ...resources ?? []].map(path => ({kind: 'dir' as const, path}))}),
    },
  }
}
afterEach(() => { resources = undefined })
const previousConfig = process.env.DSH_CODEX_PROJECT_CONFIG

mkdirSync(workspacePath, { recursive: true })
mkdirSync(dirA, { recursive: true })
mkdirSync(dirB, { recursive: true })

/** Canonical spelling, because `/var` and `/private/var` are one directory. */
const canonical = (path: string): string => realpathSync.native(path)

/**
 * A context that records what was provided. Deliberately only `provide`: it is
 * the single member {@link provideWorkspaceDirs} touches, and a fake with more
 * surface would be a wider contract than the runtime call site.
 */
function fakeCtx(): { ctx: never; service: () => WorkspaceDirsFace | undefined; provided: Map<string, unknown> } {
  const provided = new Map<string, unknown>()
  const ctx = {
    workspaceRegistry: native(),
    provide: (name: string, value: unknown) => {
      provided.set(name, value)
      return () => provided.delete(name)
    },
  }
  return { ctx: ctx as never, service: () => provided.get(WORKSPACE_DIRS_SERVICE) as WorkspaceDirsFace | undefined, provided }
}

/** Provide the face against the temp store and return it. */
function face(): WorkspaceDirsFace {
  const { ctx, service } = fakeCtx()
  provideWorkspaceDirs(ctx)
  const provided = service()
  if (provided === undefined) throw new Error('provideWorkspaceDirs did not provide the service')
  return provided
}

afterEach(() => {
  if (previousConfig === undefined) delete process.env.DSH_CODEX_PROJECT_CONFIG
  else process.env.DSH_CODEX_PROJECT_CONFIG = previousConfig
  clearDirs(configPath)
})

afterAll(() => {
  rmSync(base, { recursive: true, force: true })
})

describe('workspaceDirs face', () => {
  it('registers under the published service name', () => {
    const { ctx, provided } = fakeCtx()
    provideWorkspaceDirs(ctx)
    expect([...provided.keys()]).toEqual(['workspaceDirs'])
    expect(typeof (provided.get(WORKSPACE_DIRS_SERVICE) as WorkspaceDirsFace).dirsFor).toBe('function')
  })

  it('answers an anchored workspace with its canonical additional dirs', () => {
    resources = [dirA, dirB]
    expect(face().dirsFor('w1')).toEqual({ dirs: [canonical(dirA), canonical(dirB)], missingDirs: [] })
  })

  it('reports a vanished dir instead of dropping it from the answer', () => {
    resources = [dirA, vanished]
    expect(face().dirsFor('w1')).toEqual({ dirs: [canonical(dirA)], missingDirs: [vanished] })
  })

  it('separates "declared nothing extra" from "unknown workspace"', () => {
    resources = []
    const provided = face()
    expect(provided.dirsFor('w1')).toEqual({ dirs: [], missingDirs: [] })
    expect(provided.dirsFor('w-nobody')).toBeUndefined()
    expect(provided.dirsFor('')).toBeUndefined()
  })

  it('does not create a store in order to answer', () => {
    // The read path must never be the thing that brings a data file into
    // existence: `loadWorkspaceDirs` creates the DB and its parent, which is
    // right for a write and wrong for a lookup.
    process.env.DSH_CODEX_PROJECT_CONFIG = configPath
    expect(existsSync(configPath)).toBe(false)
    expect(face().dirsFor('w1')).toBeUndefined()
    expect(existsSync(configPath)).toBe(false)
  })

  it('carries the additional dirs and nothing else', () => {
    // A regression guard with a reason: echoing the record's own main `path`
    // would create a second answer to "which directory is this workspace", and
    // the registry is the authority for that one. If a future change adds a
    // field here, this test should fail so the duplication is argued for.
    resources = [dirA]
    const answer = face().dirsFor('w1')
    expect(Object.keys(answer ?? {}).sort()).toEqual(['dirs', 'missingDirs'])
  })

  it('agrees with the fence about the root set, because both derive it once', () => {
    resources = [dirA, vanished]
    const answer = face().dirsFor('w1')
    const match = matchingWorkspace(
      { w1: { path: workspacePath, dirs: [dirA, vanished] } },
      canonical(workspacePath),
    )
    expect(match).toBeDefined()
    expect(match?.roots).toEqual([canonical(workspacePath), ...(answer?.dirs ?? [])])
    expect(match?.missingDirs).toEqual(answer?.missingDirs)
  })

  it('derives the split from the record, not from the caller', () => {
    // The pure half, exercised directly: a record whose path is a *file* and
    // whose dirs mix an existing directory, a missing one and a file must split
    // by the same rule the fence uses.
    const existing = canonical(dirA)
    const split = additionalDirsOf({ path: workspacePath, dirs: [dirA, vanished, configPath] })
    expect(split.dirs).toEqual([existing])
    expect(split.missingDirs).toEqual([vanished, configPath])
  })
})

describe('the plugin row publishes the face', () => {
  /**
   * The smallest context `apply` accepts: the members its body reads, with the
   * optional services (tools, commands, sandbox, fs) absent exactly as they are
   * in a composition that does not mount them. `effect` runs its callback
   * immediately and returns a disposer, which is what Cordis does.
   */
  function applyCtx(): { ctx: never; provided: Map<string, unknown> } {
    const provided = new Map<string, unknown>()
    // The fake must honor the two registration shapes the plugin uses: direct
    // `ctx.effect`/`ctx.on`, and `ctx.inject(deps, cb)` sub-fibers (the
    // workspaceDirs service is provided inside one so the feature switch can
    // unpublish it). An inject that never runs its callback hides the whole
    // sub-fiber from the test — exactly the drift this spec guards against.
    const ctx: any = {
      logger: { warn: () => {}, info: () => {}, error: () => {} },
      workspaceRegistry: { list: () => [] },
      effect: (callback: () => unknown) => {
        const disposer = callback()
        return () => {
          if (typeof disposer === 'function') (disposer as () => void)()
        }
      },
      provide: (name: string, value: unknown) => {
        provided.set(name, value)
        return () => provided.delete(name)
      },
      get: () => undefined,
      on: () => {},
      inject: (deps: unknown, callback: (scoped: unknown) => void) => {
        // Cordis only fires the callback once the required services exist.
        // This fake mounts none of them, so only the empty-deps inject (the
        // workspaceDirs provider sub-fiber) runs — anything else firing would
        // fake a service the composition does not have.
        if (Array.isArray(deps) && deps.length === 0) callback(ctx)
        return () => {}
      },
      webServer: { register: () => () => {} },
    }
    return { ctx: ctx as never, provided }
  }

  it('provides workspaceDirs from apply, so deleting the call fails here', async () => {
    const { apply } = await import('../src/index.ts')
    const { ctx, provided } = applyCtx()
    apply(ctx)
    const service = provided.get(WORKSPACE_DIRS_SERVICE) as WorkspaceDirsFace | undefined
    expect(typeof service?.dirsFor).toBe('function')
  })
})

describe('a sibling plugin reaches the face through a real Cordis context', () => {
  it('answers a consumer that injects workspaceDirs', async () => {
    resources = [dirA, vanished]

    const root = new Context()
    root.provide('workspaceRegistry', native())
    await root.plugin({ name: 'provider', apply: (ctx) => { provideWorkspaceDirs(ctx) } })

    /** What the consumer saw, filled in by its inject callback. */
    const seen: unknown[] = []
    // Written the way `dsh-workspace-profile` writes it: take the service through
    // `inject`, then call it. A composition without this plugin never runs the
    // callback at all — which is the degradation the consumer relies on.
    await root.plugin({
      name: 'consumer',
      inject: ['workspaceDirs'],
      apply: (ctx) => {
        seen.push(ctx.workspaceDirs.dirsFor('w1'))
        seen.push(ctx.workspaceDirs.dirsFor('nobody'))
      },
    })

    expect(seen).toEqual([
      { dirs: [canonical(dirA)], missingDirs: [vanished] },
      undefined,
    ])
    await root.fiber.dispose()
  })

  it('never runs the consumer when no provider is mounted', async () => {
    // The other half of the contract: absence is silence, not a throw. A profile
    // without dsh-workplace-pro must keep working — with single-directory
    // Workspaces — rather than refuse to activate the plugin that asks.
    const root = new Context()
    root.provide('workspaceRegistry', native())
    let ran = false
    await root.plugin({
      name: 'consumer',
      inject: ['workspaceDirs'],
      apply: () => { ran = true },
    })
    expect(ran).toBe(false)
    await root.fiber.dispose()
  })
})
