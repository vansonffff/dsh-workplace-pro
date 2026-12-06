/**
 * The volatile feature gate: each half mounts and withdraws with
 * `features.{profile,multiProject}`, live, without remounting the fiber.
 *
 * What this pins, because every one of them is silent when broken:
 * - both halves mount by default (a missing default would simply erase the
 *   plugin's host seams on upgrade);
 * - `features.multiProject: false` keeps the routes/seam/fs-grant unmounted
 *   while the profile half's Agent hooks stay;
 * - `features.profile: false` keeps the prompt/skill/tool/command seams
 *   unmounted while the multi-root half stays;
 * - a `loader/volatile-update` applies the diff in the running plugin:
 *   withdraw on off, remount on on, data untouched;
 * - the Config schema resolves the switches as volatile refs (`.get()`),
 *   which is the shape `apply` reads.
 */

import { describe, expect, it } from 'vitest'

import { apply, Config } from '../src/index.ts'

/** A volatile ref of the shape the loader resolves (`.get()` reads live). */
function refBox(initial: boolean): { get(): boolean; set(next: boolean): void } {
  let current = initial
  return {
    get: () => current,
    set: (next: boolean) => { current = next },
  }
}

/** A recording fake of the host cordis ctx (only what the merged apply touches). */
function fakeCtx() {
  const ons: Array<[string, (...args: any[]) => unknown]> = []
  const routes: string[] = []
  const unrouted: string[] = []
  const provided = new Map<string, unknown>()
  const ctx: any = {
    logger: { warn: () => {}, info: () => {}, error: () => {} },
    workspaceRegistry: { list: () => [] },
    sessions: { list: () => [] },
    connection: { requestRejection: () => undefined },
    webServer: {
      register: (registration: { path: string }) => {
        routes.push(registration.path)
        return () => { unrouted.push(registration.path) }
      },
    },
    effect: (callback: () => unknown) => {
      const disposer = callback()
      return () => { if (typeof disposer === 'function') (disposer as () => void)() }
    },
    provide: (name: string, value: unknown) => {
      provided.set(name, value)
      return () => { provided.delete(name) }
    },
    get: () => undefined,
    emit: () => {},
    on: (event: string, listener: (...args: any[]) => unknown) => {
      ons.push([event, listener])
      return () => {}
    },
    inject: (deps: string[], callback: (scoped: unknown) => void) => {
      // 模拟依赖服务存在时激活子 fiber，注销时释放子 fiber 的 effects。
      const handles: Array<() => void> = []
      const scoped = Object.create(ctx)
      scoped.effect = (callback: () => unknown) => {
        const disposer = callback()
        const release = () => { if (typeof disposer === 'function') disposer() }
        handles.push(release)
        return release
      }
      if (deps.length === 0 || deps.every(name => name === 'connection')) callback(scoped)
      return { dispose: () => { for (const release of handles.splice(0)) release() } }
    },
  }
  const listeners = (event: string) => ons.filter(([name]) => name === event).map(([, fn]) => fn)
  return { ctx, ons, routes, unrouted, provided, listeners }
}

/** The row config as the loader would resolve it, with volatile feature refs. */
function configWith(profile: boolean, multiProject: boolean) {
  return {
    enabled: true,
    features: {
      profile: refBox(profile),
      multiProject: refBox(multiProject),
    },
  }
}

describe('the volatile feature gate', () => {
  it('the Config schema resolves the switches as volatile refs', () => {
    const value = Config({}) as any
    expect(value.features.profile.get()).toBe(true)
    expect(value.features.multiProject.get()).toBe(true)
    const off = Config({ features: { profile: false } }) as any
    expect(off.features.profile.get()).toBe(false)
    expect(off.features.multiProject.get()).toBe(true)
  })

  it('mounts both halves by default', () => {
    const { ctx, routes, provided, listeners } = fakeCtx()
    apply(ctx, configWith(true, true))
    expect(routes).toContain('/codex-project/api/ping')
    expect(provided.has('workspaceDirs')).toBe(true)
    // The profile half's ensureReady hook and the multi half's reminder fold.
    expect(listeners('agent/pre-step')).toHaveLength(2)
    expect(listeners('agent/created')).toHaveLength(2)
    expect(listeners('session/event')).toHaveLength(1)
  })

  it('keeps the multi-root half unmounted when features.multiProject is false', () => {
    const { ctx, routes, provided, listeners } = fakeCtx()
    apply(ctx, configWith(true, false))
    expect(routes).toHaveLength(0)
    expect(provided.has('workspaceDirs')).toBe(false)
    // Only the profile half's pre-step hook mounts.
    expect(listeners('agent/pre-step')).toHaveLength(1)
    expect(listeners('agent/created')).toHaveLength(1)
    expect(listeners('session/event')).toHaveLength(0)
  })

  it('keeps the profile half unmounted when features.profile is false', () => {
    const { ctx, routes, listeners } = fakeCtx()
    apply(ctx, configWith(false, true))
    expect(routes).toContain('/codex-project/api/ping')
    // 多目录独立挂载编排回流与工作区提示。
    expect(listeners('agent/pre-step')).toHaveLength(1)
    expect(listeners('agent/created')).toHaveLength(1)
  })

  it('applies a volatile flip live: withdraw on off, remount on on', () => {
    const { ctx, routes, unrouted, listeners } = fakeCtx()
    const config = configWith(true, true)
    apply(ctx, config)
    expect(routes).toContain('/codex-project/api/ping')

    const fire = () => { for (const fn of listeners('loader/volatile-update')) fn() }

    config.features.multiProject.set(false)
    fire()
    expect(unrouted).toContain('/codex-project/api/ping')

    config.features.multiProject.set(true)
    fire()
    expect(routes.filter(path => path === '/codex-project/api/ping')).toHaveLength(2)

    // A no-change event is a no-op (no third mount).
    fire()
    expect(routes.filter(path => path === '/codex-project/api/ping')).toHaveLength(2)
  })

  it('withdraws the profile seams on a volatile flip and remounts them on recovery', () => {
    const { ctx, listeners } = fakeCtx()
    // Profile off from the start: no Agent hooks at all.
    const config = configWith(false, false)
    apply(ctx, config)
    expect(listeners('agent/created')).toHaveLength(0)

    const fire = () => { for (const fn of listeners('loader/volatile-update')) fn() }
    config.features.profile.set(true)
    fire()
    expect(listeners('agent/created')).toHaveLength(1)

    config.features.profile.set(false)
    fire()
    // Withdrawal does not re-register; the one mount stays the only one.
    config.features.profile.set(true)
    fire()
    expect(listeners('agent/created')).toHaveLength(2)
  })
})
