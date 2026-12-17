/**
 * Apply-level regression test: `apply` mounts the styles, the workspace 「…」
 * menu injection, and the two right-sidebar tab types through the REAL cordis
 * context proxy semantics — the proxy refuses undeclared service access, so this
 * test pins the `inject` declaration (a missing `workspaces` entry would break
 * the menu injection in the live GUI: "cannot get property workspaces without
 * inject"; a missing `sidebarRightTabs` entry would silently lose the project
 * tree).
 *
 * It also pins the registration CONTRACT the product's tab registry imposes:
 * the type is contributed with an id that the body registers under, the file
 * type claims only this package's addresses, the project type contributes no
 * guide entry (the sole guide entry owns the column's default page), and the
 * teardown disposes every registration.
 */

// @vitest-environment jsdom

import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { apply, inject } from '../src/client/index.tsx'
import type { ClientSidebarTabDefinition, Context } from '../src/client/context.ts'

/** One recorded body registration. */
interface BodyRegistration {
  name: string
  key: string | undefined
  component: unknown
}

/** A recording fake of the cordis ctx + the product's slots / right sidebar. */
interface FakeContext extends Context {
  disposers: Array<() => void | (() => void)>
  reflect: { get(name: string): unknown }
  remote: { $mount(...args: any[]): Promise<() => void>; $on(...args: any[]): () => void }
  locale: { register(...args: any[]): () => void; bind(...args: any[]): (key: string) => string; subscribe(...args: any[]): () => void }
  inject(deps: string[], callback: (scoped: unknown) => void): { dispose(): void }
  types: ClientSidebarTabDefinition[]
  typeDisposals: number
  bodies: BodyRegistration[]
  bodyDisposals: number
  opened: string[]
  slotInjects: Array<{ name: string; disposed: boolean }>
}

/** The cordis context proxy semantics the plugin must satisfy. */
function fakeContext(): FakeContext {
  const state = { disposers: [] as Array<() => void | (() => void)> }
  const types: ClientSidebarTabDefinition[] = []
  const bodies: BodyRegistration[] = []
  const opened: string[] = []
  const slotInjects: Array<{ name: string; disposed: boolean }> = []
  const counters = { typeDisposals: 0, bodyDisposals: 0 }
  /** The client runtime's session service: the reference insert's first requirement. */
  const sessionsService = {
    scope: (sessionId: string) => ({ sessionId }),
    list: { getSnapshot: () => ({ byId: {} }) },
  }
  const target: FakeContext = {
    disposers: state.disposers,
    // `reflect.get` is how the plugin reaches a service it does not inject.
    reflect: {
      get: (name: string) => name === 'sessions' ? sessionsService
        : name === 'uiWorkspace' ? { openSession: () => {} } : undefined,
    },
    types,
    bodies,
    opened,
    slotInjects,
    get typeDisposals() { return counters.typeDisposals },
    get bodyDisposals() { return counters.bodyDisposals },
    workspaces: {
      list: {
        // Cached snapshot object: useSyncExternalStore compares references.
        getSnapshot: () => ({ items: [] }),
        subscribe: () => () => {},
      },
      create: async () => ({ workspaceId: 'w1' }),
    },
    slots: {
      register: (options, component) => {
        bodies.push({ name: options.name, key: options.key, component })
        return () => { counters.bodyDisposals += 1 }
      },
      inject: (name: string) => {
        const record = { name, disposed: false }
        slotInjects.push(record)
        return () => { record.disposed = true }
      },
    },
    sidebarRightTabs: {
      register: (definition) => {
        types.push(definition)
        return () => { counters.typeDisposals += 1 }
      },
    },
    sidebarRight: {
      openResource: (address) => { opened.push(address) },
      openTab: (kind) => { opened.push(kind) },
      isExpanded: () => false,
    },
    effect: (callback) => {
      state.disposers.push(callback)
    },
    get: (name: string) => undefined,
    // The always-on profile runtime reads these two; the Remote namespace is
    // what the feature flags and the manage dialog talk through.
    remote: {
      $mount: async () => () => {},
      $on: () => () => {},
    },
    locale: {
      register: () => () => {},
      bind: () => (key: string) => key,
      subscribe: () => () => {},
    },
    // Cordis `ctx.inject`: fires the callback once the required services
    // exist. This fake mounts only `remote.workspaceProfile` (both features
    // on), so the gated mounts run and everything else stays "absent".
    inject: (deps: string[], callback: (scoped: unknown) => void) => {
      if (Array.isArray(deps) && deps.includes('remote.workspaceProfile')) {
        callback({
          remote: {
            workspaceProfile: {
              features: async () => ({ profile: true, multiProject: true, revision: 0, available: true }),
            },
          },
        })
      }
      return { dispose: () => {} }
    },
  }
  // Mirror the cordis proxy: any property access outside the declared
  // inject list and the built-in faces returns undefined for undeclared services.
  const allowed = new Set([...inject, 'effect'])
  return new Proxy(target, {
    get(inner, prop) {
      if (typeof prop === 'string' && !allowed.has(prop) && !(prop in inner)) {
        return undefined
      }
      return Reflect.get(inner, prop)
    },
  }) as FakeContext
}

/** Run every registered teardown (the plugin's own `ctx.effect` bodies). */
function teardown(ctx: FakeContext): void {
  for (const dispose of ctx.disposers.splice(0)) {
    const result = dispose()
    if (typeof result === 'function') result()
  }
}

describe('apply', () => {
  it('开关变化即撤回入口，重新开启只注册一次，卸载后忽略迟到响应', async () => {
    const ctx = fakeContext()
    let multiProject = true
    let resolve: ((value: unknown) => void) | undefined
    ctx.inject = (deps, callback) => {
      if (deps.includes('remote.workspaceProfile')) callback({ remote: {
        workspaceProfile: { features: () => resolve ? new Promise(done => { resolve = done }) : Promise.resolve({ profile: false, multiProject }) },
      } })
      return { dispose() {} }
    }
    apply(ctx)
    await Promise.resolve()
    expect(ctx.types).toHaveLength(1)
    multiProject = false
    window.dispatchEvent(new Event('dsh-workplace-pro:features'))
    await Promise.resolve()
    expect(ctx.typeDisposals).toBe(1)
    expect(ctx.bodyDisposals).toBe(1)
    multiProject = true
    window.dispatchEvent(new Event('dsh-workplace-pro:features'))
    await Promise.resolve()
    expect(ctx.types).toHaveLength(2)
    window.dispatchEvent(new Event('dsh-workplace-pro:features'))
    await Promise.resolve()
    expect(ctx.types).toHaveLength(2)
    resolve = () => {}
    window.dispatchEvent(new Event('dsh-workplace-pro:features'))
    teardown(ctx)
    resolve?.({ profile: true, multiProject: true })
    await Promise.resolve()
    expect(ctx.types).toHaveLength(2)
    expect(ctx.typeDisposals).toBe(2)
  })
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('declares every service the mounts read', () => {
    // `probeService` reads through `ctx.reflect.get`, and cordis 4.2 resolves
    // only DECLARED services there (undeclared ones come back `undefined`
    // silently, instead of throwing like `ctx.<name>` does). A service the
    // mounts probe but do not declare therefore disappears at runtime without
    // an error — that is how the workspace overview entry went missing on DSH
    // 0.3.0-rc.1, so the probed names are part of this declaration.
    expect(inject).toEqual([
      'workspaces', 'inputTriggers', 'slots', 'sidebarRightTabs', 'sidebarRight', 'remote', 'locale',
      'layout', 'sessions', 'uiSession', 'uiSession.sessionStatus', 'uiWorkspace',
    ])
  })

  it('declares every service the mounts probe', () => {
    // Guards the class of bug above: a new `probeService(ctx, 'x')` without a
    // matching `inject` entry fails here instead of silently losing a surface.
    const dir = resolve(process.cwd(), 'src/client')
    const probed = new Set<string>()
    for (const name of readdirSync(dir)) {
      if (!/\.(?:ts|tsx)$/.test(name)) continue
      const source = readFileSync(resolve(dir, name), 'utf8')
      for (const match of source.matchAll(/probeService\(ctx,\s*'([^']+)'/g)) probed.add(match[1]!)
    }
    // Two probes stay deliberately OPTIONAL: they only decorate a surface that
    // degrades cleanly when absent (a draft-prompt handoff that returns false,
    // and a native workspace-menu row the DOM-level entry already covers), so
    // declaring them would trade a working plugin for a missing convenience if a
    // host build ever drops them. Everything else must be declared.
    const OPTIONAL = new Set(['conversation', 'contextMenus'])
    const declared = new Set(inject)
    const missing = [...probed].filter(name => !declared.has(name) && !OPTIONAL.has(name))
    expect(missing).toEqual([])
  })

  it('mounts the menu injection and tears it down', () => {
    const ctx = fakeContext()
    apply(ctx)
    // The observer is live (the injection only materializes while a workspace
    // menu is open — the apply itself must not throw or double-mount).
    teardown(ctx)
  })

  it('registers a project page type and its body under the type id', async () => {
    const ctx = fakeContext()
    apply(ctx)
    // The gated mounts follow the async `features()` read; flush it first.
    await new Promise(resolve => setTimeout(resolve, 0))
    const project = ctx.types.find(definition => definition.kind === 'codex-project:project')
    expect(project).toBeDefined()
    expect(project?.id).toBe('dsh-workplace-pro/project')
    // A page type: opened by kind, so it claims no address.
    expect(project?.patterns).toBeUndefined()
    // Exactly ONE guide capsule: enough to be reachable from the column's start
    // page, and never the sole entry (the product would then make it the landing
    // page — the composition already carries five entries from other plugins).
    expect(project?.guide).toHaveLength(1)
    expect(project?.guide?.[0]?.order).toBe(20)
    expect(project?.guide?.[0]?.title()).toBe('项目文件夹')
    expect(project?.title('sidebar://codex-project:project')).toBe('项目文件夹')
    const glyph = project?.guide?.[0]?.icon as (props: { size?: number; className?: string }) => {
      type: unknown
      props: { width?: number; className?: string; children: { props: { fill?: string } }[] }
    }
    const rendered = glyph({ size: 26, className: 'entryIcon' })
    expect(rendered.type).toBe('svg')
    expect(rendered.props.width).toBe(26)
    expect(rendered.props.className).toBe('entryIcon')
    expect(rendered.props.children.map(path => path.props.fill)).toEqual(['#94ddff', '#72d0fb'])
    expect(ctx.bodies.map(body => body.key)).toContain('dsh-workplace-pro/project')
    teardown(ctx)
  })

  it('hands the tree a runtime context that can reach the composer', async () => {
    // The regression this pins: the tree's 引用到对话 needs `sessions` and
    // `get('conversation')` from the CLIENT RUNTIME. When the tab moved from
    // better-sidebar (which handed its tab the runtime context) to the product's
    // sidebar, the body was given this plugin's own service context instead —
    // `sessions` is not injected there, and `insertFileReference` guards every
    // step with `?.` and returns silently, so the feature did nothing at all.
    const ctx = fakeContext()
    apply(ctx)
    await new Promise(resolve => setTimeout(resolve, 0))
    const body = ctx.bodies.find(entry => entry.key === 'dsh-workplace-pro/project')
    expect(body, 'the project body is registered').toBeDefined()
    // Calling the body factory builds the element without rendering it, so the
    // props the tree will receive can be inspected directly.
    const element = (body!.component as (props: unknown) => any)({
      sessionId: 's1',
      useSessions: () => undefined,
    })
    const treeProps = element.props.children.props
    expect(treeProps.ctx.sessions).toBeDefined()
    expect(treeProps.ctx.sessions.scope('s1')).toEqual({ sessionId: 's1' })
    expect(typeof treeProps.ctx.get).toBe('function')
    teardown(ctx)
  })

  it('contributes exactly one type and one body, and disposes both', async () => {
    const ctx = fakeContext()
    apply(ctx)
    await new Promise(resolve => setTimeout(resolve, 0))
    // One page type, one body. A file is NOT a tab type of this plugin's: a row
    // opens the product's own file address, so the product's preview tab owns
    // the reading and the renderer choice.
    expect(ctx.types).toHaveLength(1)
    expect(ctx.bodies).toHaveLength(1)
    expect(ctx.types[0]?.patterns).toBeUndefined()
    teardown(ctx)
    expect(ctx.typeDisposals).toBe(1)
    expect(ctx.bodyDisposals).toBe(1)
  })

  it('会话面板「新建与接续」分栏随 multiProject 热开关挂载与卸载', async () => {
    const ctx = fakeContext()
    let multiProject = true
    ctx.inject = (deps, callback) => {
      if (deps.includes('remote.workspaceProfile')) {
        callback({ remote: {
          workspaceProfile: { features: async () => ({ profile: true, multiProject, revision: 0, available: true }) },
        } })
      }
      return { dispose: () => {} }
    }
    apply(ctx)
    await new Promise(resolve => setTimeout(resolve, 0))
    const section = () => ctx.slotInjects.find(record => record.name === 'conversation.session.panel.section')
    expect(section()).toBeDefined()
    expect(section()?.disposed).toBe(false)
    expect(ctx.slotInjects.some(record => record.name === 'conversation.session.panel.section.actions')).toBe(false)

    multiProject = false
    window.dispatchEvent(new Event('dsh-workplace-pro:features'))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(section()?.disposed).toBe(true)

    multiProject = true
    window.dispatchEvent(new Event('dsh-workplace-pro:features'))
    await new Promise(resolve => setTimeout(resolve, 0))
    const live = ctx.slotInjects.filter(record => record.name === 'conversation.session.panel.section' && !record.disposed)
    expect(live).toHaveLength(1)
    teardown(ctx)
  })

  it('degrades instead of throwing when the sidebar services are absent', async () => {
    const ctx = fakeContext()
    // A composition without the right sidebar: the proxy answers `undefined`.
    const stripped = new Proxy(ctx, {
      get(inner, prop) {
        if (prop === 'sidebarRightTabs' || prop === 'sidebarRight') return undefined
        return Reflect.get(inner, prop)
      },
    }) as FakeContext
    expect(() => { apply(stripped) }).not.toThrow()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(stripped.types).toHaveLength(0)
    teardown(stripped)
  })
})
