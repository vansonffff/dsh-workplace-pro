/**
 * dsh-workplace-pro host half: the add-dir plugin. The persisted model is a
 * workspace → additional-writable-dirs map (`~/.dsh-codex-project/dirs.db`
 * or `$DSH_CODEX_PROJECT_CONFIG`); sessions of a workspace that owns at
 * least one extra dir confine through the multi-root runner (workspace-level
 * SID granted on path + dirs under workspace-write), the model can add dirs
 * via the `add_dir` tool (user-confirmed through the core approval seam),
 * a `<system-reminder>` keeps the current directory list visible and
 * refreshed on changes, and the record set is published read-only as the
 * `workspaceDirs` service for plugins that must know which directories a
 * workspace covers (see `src/workspace-dirs.ts`). Everything outside a recorded
 * workspace (or a record with no dirs) keeps the core sandbox behavior
 * bit-identical (see `src/seam.ts`).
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

/**
 * Plugin body: migrate legacy spaces once, serve the /codex-project/api
 * routes, refresh the session reminder (text-idempotent), register the
 * add-dir tool, and wrap the sandbox confine.
 * @param ctx - the host cordis context (webServer, sessions, workspaceRegistry, tools, approval).
 */
export function apply(ctx: Context): void {
  const store = new DirsStore()

  // Publish the additional-dir model to sibling plugins (read-only). The
  // record set is this plugin's private store, so the derivation of roots from
  // it is offered here rather than duplicated in every consumer that needs to
  // know which directories a workspace covers — `dsh-workspace-profile` reads
  // it to find a CaseBench `matter.yaml` that may live in an added directory.
  // Registration is fiber-scoped: the service leaves with this plugin row.
  provideWorkspaceDirs(ctx)

  // One-time legacy migration (old spaces.json → new dirs structure).
  try {
    migrateLegacySpaces(ctx.workspaceRegistry, (message) => { ctx.logger.warn(message) })
  } catch (error) {
    ctx.logger.warn('dsh-workplace-pro: legacy migration failed: %o', error)
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/codex-project/api',
    handler: async (request: IncomingMessage, response: ServerResponse) => {
      if (!isLoopbackRequest(request)) {
        writeJson(response, 403, { ok: false, error: 'forbidden' })
        return
      }
      const url = new URL(request.url ?? '/', 'http://127.0.0.1')
      const body = await readJsonBody(request)
      // 打开本地目录 / 用默认程序打开: plugin-owned native action (hands the path
      // to the OS). The route NAME stays for contract compatibility; it now
      // accepts files as well as directories.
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
  }), 'dsh-workplace-pro: api routes')

  // Seed/refresh model-facing context: fold a <system-reminder> only when the
  // directory set changed since the last injection (dedup via the real session
  // surface). A fresh session seeds once; add-dir or the manage dialog changes
  // the set and the next user message re-folds.
  ctx.on('agent/pre-step', async ({ agent, messages }, next) => {
    const decision = await next()
    try {
      return foldWorkspaceContext(decision, messages, agent.session)
    } catch (error) {
      ctx.logger.warn('dsh-workplace-pro: session context fold failed: %o', error)
      return decision
    }
  })

  // Register the add_dir model tool (user confirmation via the core
  // approval seam — dialog and audit are dsh core, the plugin only asks).
  //
  // Registration goes through `ctx.inject(['tools'], …)`, NOT `ctx.tools`
  // directly and NOT a static `inject: ['tools']`. Reading a service before it
  // is mounted makes Cordis refuse THIS context's access permanently (`?.`
  // does not save it — AGENTS.md "工具与服务"), and `add_dir` was measured
  // missing from the model's tool table while the same `apply` body's seam and
  // fs patch were live (logs/dsh-workplace-pro.md, 2026-09-15). The deferred
  // form matches every other tool-registering plugin in this workspace
  // (kdocs `src/index.js`, dsh-microsoft-todo `src/plugins/tools.ts`).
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
  ctx.inject(['tools'], (scoped) => {
    scoped.effect(() => scoped.tools.register(tool), 'dsh-workplace-pro: add_dir tool')
  })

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
    ctx.effect(() => commands.register(adddir), 'dsh-workplace-pro: /adddir command')
  } else {
    ctx.logger.warn('dsh-workplace-pro: no commands service; /adddir command not registered')
  }

  // Route sandbox confine through the multi-root runner for recorded workspaces.
  const sandbox = ctx.get('sandbox')
  if (sandbox !== undefined) {
    const runnerPath = fileURLToPath(new URL('../lib/runner.js', import.meta.url))
    ctx.effect(() => wrapSandboxConfine(sandbox, runnerPath), 'dsh-workplace-pro: sandbox confine routing')
  }

  // Grant the record's shared directories to the SESSION's own fs tools by
  // wrapping the mounted service (see fs-patch.ts for why it is wrapped and not
  // replaced). Without this, reads of a shared directory work but mutations stay
  // fenced to the session workspace.
  const fs = ctx.get('fs') as WrappableFileSystem | undefined
  if (fs === undefined) {
    ctx.logger.warn('dsh-workplace-pro: no fs service; additional dirs stay read-only')
  } else {
    ctx.effect(() => applyMultiRootWrites(fs), 'dsh-workplace-pro: multi-root write grant')
  }
}
