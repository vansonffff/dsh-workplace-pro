/**
 * The RUNTIME context a tree body needs, built from this plugin's own context.
 *
 * The two are not the same object and must not be confused:
 *
 *  - this plugin's `Context` carries the services the plugin registered against
 *    (`workspaces`, `slots`, `sidebarRightTabs`, …);
 *  - the reference insert needs the CLIENT RUNTIME's — `sessions` (to turn a
 *    session id into the scope the composer is keyed by) and `get('conversation')`
 *    (the draft it inserts a chip into).
 *
 * `sessions` is deliberately NOT in this plugin's `inject` list, so reading it
 * through the service proxy yields `undefined`; and because `insertFileReference`
 * guards every step with `?.` and returns silently, that produced a
 * 引用到对话 that did nothing and said nothing. It was introduced when the tree
 * moved from better-sidebar (which handed its tab the runtime context) to the
 * product's own sidebar (which hands the tab nothing but its props).
 *
 * `reflect.get` is the same door `probeService` uses for the `@` source's cwd
 * lookup, and it does not require an inject.
 * @module dsh-workplace-pro/client/runtime-context
 */

import type { ClientRuntimeContext, Context, ClientSessionListState } from './context.ts'

/** The session service face the runtime context forwards. */
interface SessionsFace {
  scope(sessionId: string): unknown
  list?: { getSnapshot(): ClientSessionListState }
}

/**
 * Build the runtime context for a body this plugin renders.
 * @param ctx - this plugin's client context.
 * @returns the runtime context (its members are `undefined` when the runtime does not provide them, which the consumers tolerate).
 */
export function runtimeContextFor(ctx: Context): ClientRuntimeContext {
  let sessions: SessionsFace | undefined
  try {
    sessions = (ctx as unknown as { reflect: { get(name: string): unknown } }).reflect.get('sessions') as SessionsFace | undefined
  } catch {
    sessions = undefined
  }
  return {
    get: (name: string) => ctx.get(name),
    sessions,
  }
}
