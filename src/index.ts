/**
 * dsh-workplace-pro host half: the merged Workspace plugin.
 *
 * Two halves behind one loader row, each switchable at runtime through the
 * volatile `features` row config (no fiber remount — `loader/volatile-update`
 * carries the change into the running plugin, and the halves mount/withdraw
 * their seams on the diff):
 *
 * - **profile** (the former dsh-workspace-profile): Workspace Composition —
 *   Profile/Perspective prompt sections, per-Workspace Skill policy, the
 *   `workspace_subagent` tool, `/agent` `/perspective` commands, and the
 *   Typert remote the manage dialog reads. Its settings store and remote
 *   service are ALWAYS-ON so the stored configuration survives the switch.
 * - **multiProject** (the former dsh-multi-project): additional writable
 *   directories — `/codex-project/api` routes, the `add_dir` tool, the
 *   `/adddir` command, the sandbox seam, the fs write grant, the context
 *   reminder, and the read-only `workspaceDirs` service.
 *
 * Registration order preserves the two-row past: the profile half's Agent
 * hooks mount before the multi-root half's, matching the hook order the
 * composition had when these were two plugin rows.
 *
 * Everything outside a recorded workspace (or a record with no dirs) keeps
 * the core sandbox behavior bit-identical (see `src/seam.ts`).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'
import { realpathSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-session'
import '@deepseek-ai/dsh-tools'
import '@deepseek-ai/dsh-user-approval'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ApprovalOutcome } from '@deepseek-ai/dsh-user-approval'
import Schema from '@deepseek-ai/schemastery'

import { foldWorkspaceContext } from './context-injection.ts'
import { wrapSandboxConfine } from './seam.ts'
import { applyMultiRootWrites, type WrappableFileSystem } from './fs-patch.ts'
import { openPathRequest } from './open-path.ts'
import { migrateLegacySpaces } from './dirs-migration.ts'
import { DirsStore } from './dirs-store.ts'
import { provideWorkspaceDirs } from './workspace-dirs.ts'
import type { WorkspaceRegistryFace } from './dirs-store.ts'
import { dirsApi } from './dirs-api.ts'
import { defineAddDirTool } from './add-dir.ts'
import type { AddDirToolDeps } from './add-dir.ts'
import { defineAdddirCommand } from './adddir-command.ts'
import type { CommandsServiceFace, DirectoryPickerServiceFace } from './adddir-command.ts'
import { mountProfileHost } from './profile/index.js'

/** Plugin identity for cordis.yml rows. */
export const name = 'dsh-workplace-pro'

/**
 * Services this row reads directly: the webserver route surface, the workspace
 * registry, and the approval seam. `tools` is deliberately NOT here — the
 * tool runtime is acquired through `ctx.inject(['tools'], …)` below, so a
 * composition without a tool runtime still gets the routes, the seam and the
 * fs patch instead of a permanently refused context (see AGENTS.md "工具与服务").
 */
export const inject = ['webServer', 'sessions', 'workspaceRegistry', 'approval']

/**
 * Row configuration.
 *
 * - `enabled` — the whole-plugin switch; off withdraws both halves while the
 *   stored configuration stays put. Non-volatile: flipping it remounts the
 *   plugin fiber.
 * - `features.profile` / `features.multiProject` — the per-half switches.
 *   VOLATILE on purpose: a volatile edit commits into the running fiber and
 *   fires `loader/volatile-update` instead of remounting it, so the dialog's
 *   module switches take effect without a restart. The dsh-settings write
 *   face (`mutate`) only accepts volatile paths, which is the same reason.
 * - `document` — the Workspace Composition policy document (volatile),
 *   inherited from dsh-workspace-profile. The settings namespace is the row
 *   id (`workplace-pro`); the install migration carries the old row's
 *   document over.
 */
export const Config = Schema.object({
  /** Whether the plugin activates at all. */
  enabled: Schema.boolean().default(true),
  /** Per-half runtime switches (volatile: applied live, no remount). */
  features: Schema.object({
    /** Workspace Composition: prompt sections, skill policy, subagent tool/commands, dialog tabs 2-4. */
    profile: Schema.boolean().default(true).volatile(),
    /** Multi-root sharing: routes, add_dir, /adddir, seam, fs grant, reminder, 目录 tab. */
    multiProject: Schema.boolean().default(true).volatile(),
  }),
  /** Workspace policy document (volatile), served through dsh-settings. */
  document: Schema.any().volatile(),
})

/** Structural mirror of the workspace registry (see dirs-store.ts). */
declare module '@deepseek-ai/cordis' {
  interface Context {
    workspaceRegistry: WorkspaceRegistryFace
  }
}


/** Skeleton trust fence: loopback Host only; the full fence follows the /api gateway's trust source. */
function isLoopbackRequest(request: IncomingMessage): boolean {
  const host = request.headers.host ?? ''
  const hostname = host.split(':')[0] ?? ''
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1'
}

function writeJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

/** Read one JSON request body (POST/PUT); GET/DELETE carry none. */
async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  if (request.method !== 'POST' && request.method !== 'PUT') return undefined
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  if (chunks.length === 0) return undefined
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return undefined
  }
}

/** Canonicalize a registry path (vanished → undefined). */
function canonicalOf(path: string): string | undefined {
  try {
    return realpathSync.native(path)
  } catch {
    return undefined
  }
}

/** One registration handle: a disposer function, or a Fiber with dispose(). */
type RegistrationHandle = (() => void) | { dispose(): void }

function disposeHandle(handle: RegistrationHandle): void {
  if (typeof handle === 'function') handle()
  else handle.dispose()
}

/** A switchable plugin half. */
interface FeatureGate {
  setActive(active: boolean): void
  isActive(): boolean
}

/**
 * The multi-root half, mountable and withdrawable as one unit. Every
 * registration it makes is collected and disposed on withdrawal, so the
 * volatile `features.multiProject` switch removes the routes, the tool, the
 * command, the seam, the fs grant, the reminder and the `workspaceDirs`
 * service together — and bringing them back is the same path as the first
 * mount.
 * @param ctx - the host cordis context (webServer, sessions, workspaceRegistry, tools, approval).
 */
function mountMultiProjectHost(ctx: Context): FeatureGate {
  const handles: RegistrationHandle[] = []
  let active = false

  const mount = (): void => {
    const store = new DirsStore()

    // Publish the additional-dir model to sibling plugins (read-only). The
    // record set is this plugin's private store, so the derivation of roots
    // from it is offered here rather than duplicated in every consumer that
    // needs to know which directories a workspace covers — the profile half
    // reads it to find a CaseBench `matter.yaml` that may live in an added
    // directory. Provided on a dedicated sub-fiber so withdrawal unpublishes
    // the service (ctx.provide ties the registration to the owning fiber).
    handles.push(ctx.inject([], (scoped) => {
      provideWorkspaceDirs(scoped)
    }))

    // One-time legacy migration (old spaces.json → new dirs structure).
    try {
      migrateLegacySpaces(ctx.workspaceRegistry, (message) => { ctx.logger.warn(message) })
    } catch (error) {
      ctx.logger.warn('dsh-workplace-pro: legacy migration failed: %o', error)
    }

    handles.push(ctx.effect(() => ctx.webServer.register({
      kind: 'prefix',
      path: '/codex-project/api',
      handler: async (request: IncomingMessage, response: ServerResponse) => {
        if (!isLoopbackRequest(request)) {
          writeJson(response, 403, { ok: false, error: 'forbidden' })
          return
        }
        const url = new URL(request.url ?? '/', 'http://127.0.0.1')
        const body = await readJsonBody(request)
        // 打开本地目录 / 用默认程序打开: plugin-owned native action (hands the
        // path to the OS). The route NAME stays for contract compatibility; it
        // now accepts files as well as directories.
        if (url.pathname === '/codex-project/api/open-directory') {
          if (request.method !== 'POST') {
            writeJson(response, 405, { ok: false, error: 'method not allowed' })
            return
          }
          const opened = openPathRequest(body)
          writeJson(response, opened.status, opened.body)
          return
        }
        const result = await dirsApi(store, ctx.workspaceRegistry, request.method ?? 'GET', `${url.pathname}${url.search}`, body)
        if (result.raw !== undefined) {
          response.writeHead(result.status, {
            'content-type': result.contentType ?? 'application/octet-stream',
            ...result.headers,
          })
          response.end(result.raw)
          return
        }
        writeJson(response, result.status, result.body)
      },
    }), 'dsh-workplace-pro: api routes'))

    // Seed/refresh model-facing context: fold a <system-reminder> only when
    // the directory set changed since the last injection (dedup via the real
    // session surface). A fresh session seeds once; add-dir or the manage
    // dialog changes the set and the next user message re-folds.
    handles.push(ctx.on('agent/pre-step', async ({ agent, messages }: any, next: () => Promise<any>) => {
      const decision = await next()
      try {
        return foldWorkspaceContext(decision, messages, agent.session)
      } catch (error) {
        ctx.logger.warn('dsh-workplace-pro: session context fold failed: %o', error)
        return decision
      }
    }))

    // Register the add_dir model tool (user confirmation via the core
    // approval seam — dialog and audit are dsh core, the plugin only asks).
    //
    // Registration goes through `ctx.inject(['tools'], …)`, NOT `ctx.tools`
    // directly and NOT a static `inject: ['tools']` (see AGENTS.md
    // "工具与服务" and logs/dsh-multi-project.md, 2026-09-15).
    const deps: AddDirToolDeps = {
      resolveWorkspaceId: (cwd) => {
        const canonical = canonicalOf(cwd)
        if (canonical === undefined) return undefined
        return ctx.workspaceRegistry.list()
          .find(w => canonicalOf(w.path) === canonical)?.id
      },
      requestApproval: (agent: Agent, path: string, signal: AbortSignal): Promise<ApprovalOutcome> => {
        return ctx.approval.request({
          agent,
          toolName: 'add_dir',
          reason: `add ${path} to this workspace's additional writable directories?`,
          signal,
        })
      },
      store,
    }
    const tool = defineAddDirTool(deps)
    handles.push(ctx.inject(['tools'], (scoped) => {
      scoped.effect(() => scoped.tools.register(tool), 'dsh-workplace-pro: add_dir tool')
    }))

    // Register the /adddir human command (the add_dir tool's operator-facing
    // twin): opens a native picker and adds the chosen folder to the active
    // session's workspace. Requires the dsh `commands` service and a native
    // `directoryPicker`; when either is absent (unusual compositions), the
    // command simply does not register — the model tool and GUI still work.
    const commands = ctx.get('commands') as CommandsServiceFace | undefined
    if (commands !== undefined) {
      const adddir = defineAdddirCommand({
        resolveWorkspaceId: deps.resolveWorkspaceId,
        picker: () => ctx.get('directoryPicker') as DirectoryPickerServiceFace | undefined,
        store,
      })
      handles.push(ctx.effect(() => commands.register(adddir), 'dsh-workplace-pro: /adddir command'))
    } else {
      ctx.logger.warn('dsh-workplace-pro: no commands service; /adddir command not registered')
    }

    // Route sandbox confine through the multi-root runner for recorded workspaces.
    const sandbox = ctx.get('sandbox')
    if (sandbox !== undefined) {
      const runnerPath = fileURLToPath(new URL('../lib/runner.js', import.meta.url))
      handles.push(ctx.effect(() => wrapSandboxConfine(sandbox, runnerPath), 'dsh-workplace-pro: sandbox confine routing'))
    }

    // Grant the record's shared directories to the SESSION's own fs tools by
    // wrapping the mounted service (see fs-patch.ts for why it is wrapped and
    // not replaced). Without this, reads of a shared directory work but
    // mutations stay fenced to the session workspace.
    const fs = ctx.get('fs') as WrappableFileSystem | undefined
    if (fs === undefined) {
      ctx.logger.warn('dsh-workplace-pro: no fs service; additional dirs stay read-only')
    } else {
      handles.push(ctx.effect(() => applyMultiRootWrites(fs), 'dsh-workplace-pro: multi-root write grant'))
    }
  }

  return {
    setActive(next: boolean): void {
      const want = Boolean(next)
      if (want === active) return
      active = want
      if (!active) {
        for (const handle of handles.splice(0)) {
          try {
            disposeHandle(handle)
          } catch (error) {
            ctx.logger.warn('dsh-workplace-pro: could not withdraw a multi-root seam: %o', error)
          }
        }
        ctx.logger.info('dsh-workplace-pro: multi-root half withdrawn (records kept)')
        return
      }
      mount()
      ctx.logger.info('dsh-workplace-pro: multi-root half mounted')
    },
    isActive(): boolean {
      return active
    },
  }
}

/** The volatile feature flags, with "absent means on" semantics. */
interface FeatureFlags {
  profile: boolean
  multiProject: boolean
}

/**
 * Read a possibly-volatile config leaf. Volatile fields resolve to a ref
 * object (`{ get() }`, wired to the fiber's config store so `get()` keeps
 * answering the CURRENT value after a volatile commit); plain fields are
 * returned as they are.
 */
function volatileLeaf<T>(field: any, fallback: T): T {
  const value = field !== null && typeof field === 'object' && typeof field.get === 'function'
    ? field.get()
    : field
  return value === undefined || value === null ? fallback : value
}

/** Read the flags from the row config (defaults on; volatile refs unwrapped live). */
function featuresOfConfig(config: any): FeatureFlags {
  return {
    profile: volatileLeaf<boolean>(config?.features?.profile, true) !== false,
    multiProject: volatileLeaf<boolean>(config?.features?.multiProject, true) !== false,
  }
}

/**
 * Plugin body: mount the always-on profile host, then apply the feature
 * flags — initially from the row config, later from `loader/volatile-update`
 * (the dsh-settings write face commits volatile edits into the running fiber
 * and emits that event).
 *
 * The flags are read through the volatile refs of the resolved config: a
 * volatile commit writes through the ref, so `get()` keeps answering the
 * current value and the handler never needs a second source.
 * @param ctx - the host cordis context.
 * @param config - the row configuration (validated against {@link Config}).
 */
export function apply(ctx: Context, config?: any): void {
  if (config?.enabled === false) {
    ctx.logger.info('dsh-workplace-pro: disabled by configuration')
    return
  }

  // Absolute package root for the profile texts: this entry bundles to
  // lib/index.js, so the package root is one level up. Passed in because the
  // profile half's own import.meta.url fallback no longer sits next to
  // `profiles/` after bundling.
  const packageRoot = fileURLToPath(new URL('..', import.meta.url))

  const profile = mountProfileHost(ctx, config ?? {}, { packageRoot })
  const multi = mountMultiProjectHost(ctx)

  const active = featuresOfConfig(config)
  // The profile half's Agent hooks mount first, matching the hook order of
  // the two-row past (workspace-profile's row preceded multi-project's).
  profile.setActive(active.profile)
  multi.setActive(active.multiProject)

  ctx.on('loader/volatile-update' as never, (() => {
    const next = featuresOfConfig(config)
    if (next.profile === active.profile && next.multiProject === active.multiProject) return
    if (next.profile !== active.profile) profile.setActive(next.profile)
    if (next.multiProject !== active.multiProject) multi.setActive(next.multiProject)
    ctx.logger.info(
      `dsh-workplace-pro: features now profile=${next.profile ? 'on' : 'off'} multiProject=${next.multiProject ? 'on' : 'off'}`,
    )
    active.profile = next.profile
    active.multiProject = next.multiProject
  }) as never)

  ctx.logger.info('dsh-workplace-pro: activated')
}
