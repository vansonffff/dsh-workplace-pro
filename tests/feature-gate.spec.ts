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

import { DIRS_API_BASE, ENVIRONMENT_PATH } from '../src/api-paths.ts'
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
  const handlers = new Map<string, (request: any, response: any) => Promise<void>>()
  const provided = new Map<string, unknown>()
  const ctx: any = {
    logger: { warn: () => {}, info: () => {}, error: () => {} },
    workspaceRegistry: { list: () => [] },
    sessions: { list: () => [] },
    connection: { requestRejection: () => undefined },
    webServer: {
      register: (registration: { path: string; handler: (request: any, response: any) => Promise<void> }) => {
        routes.push(registration.path)
        handlers.set(registration.path, registration.handler)
        return () => { handlers.delete(registration.path); unrouted.push(registration.path) }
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
  return { ctx, ons, routes, unrouted, provided, listeners, handlers }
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
    expect(routes).toContain('/workplace-pro/api/project/ping')
    expect(provided.has('workspaceDirs')).toBe(true)
    // Only the profile hook remains. DSH supplies the environment context.
    expect(listeners('agent/pre-step')).toHaveLength(1)
    expect(listeners('agent/created')).toHaveLength(2)
    expect(listeners('session/event')).toHaveLength(1)
  })

  it('keeps the multi-root half unmounted when features.multiProject is false', () => {
    const { ctx, routes, provided, listeners } = fakeCtx()
    apply(ctx, configWith(true, false))
    expect(routes.filter(path => path.startsWith(DIRS_API_BASE))).toHaveLength(0)
    expect(routes).toContain(ENVIRONMENT_PATH)
    expect(provided.has('workspaceDirs')).toBe(false)
    // Only the profile half's pre-step hook mounts.
    expect(listeners('agent/pre-step')).toHaveLength(1)
    expect(listeners('agent/created')).toHaveLength(1)
    expect(listeners('session/event')).toHaveLength(0)
  })

  it('protects the resident route with both host authentication and localhost checks', async () => {
    const { ctx, handlers } = fakeCtx()
    ctx.connection.requestRejection = () => 401
    apply(ctx, configWith(false, false))
    const handler = handlers.get(ENVIRONMENT_PATH)!
    const response = { writeHead: (code: number) => { status = code }, end() {} }
    const request = { method: 'GET', url: ENVIRONMENT_PATH, headers: { host: 'localhost' }, socket: { remoteAddress: '127.0.0.1' } }
    let status = 0
    await handler(request, response)
    expect(status).toBe(401)
    ctx.connection.requestRejection = () => undefined
    await handler({ ...request, socket: { remoteAddress: '192.0.2.1' } }, response)
    expect(status).toBe(403)
    await handler({ ...request, headers: { host: 'localhost', 'sec-fetch-site': 'cross-site' } }, response)
    expect(status).toBe(403)
    await handler({ ...request, method: 'POST' }, response)
    expect(status).toBe(405)
  })

  it('keeps the profile half unmounted when features.profile is false', () => {
    const { ctx, routes, listeners } = fakeCtx()
    apply(ctx, configWith(false, true))
    expect(routes).toContain('/workplace-pro/api/project/ping')
    // Project events still run, without a second context hook.
    expect(listeners('agent/pre-step')).toHaveLength(0)
    expect(listeners('agent/created')).toHaveLength(1)
  })

  it('applies a volatile flip live: withdraw on off, remount on on', () => {
    const { ctx, routes, unrouted, listeners } = fakeCtx()
    const config = configWith(true, true)
    apply(ctx, config)
    expect(routes).toContain('/workplace-pro/api/project/ping')

    const fire = () => { for (const fn of listeners('loader/volatile-update')) fn() }

    config.features.multiProject.set(false)
    fire()
    expect(unrouted).toContain('/workplace-pro/api/project/ping')
    expect(unrouted).not.toContain(ENVIRONMENT_PATH)
    expect(routes.filter(path => path === ENVIRONMENT_PATH)).toHaveLength(1)

    config.features.multiProject.set(true)
    fire()
    expect(routes.filter(path => path === '/workplace-pro/api/project/ping')).toHaveLength(2)

    // A no-change event is a no-op (no third mount).
    fire()
    expect(routes.filter(path => path === '/workplace-pro/api/project/ping')).toHaveLength(2)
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
