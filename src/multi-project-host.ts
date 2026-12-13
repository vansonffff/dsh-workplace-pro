/** 多目录模块的完整挂载/撤销生命周期。 */
import { fileURLToPath } from 'node:url'
import { realpathSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-user-approval'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ApprovalOutcome } from '@deepseek-ai/dsh-user-approval'

import { foldWorkspaceContext } from './context-injection.ts'
import { wrapSandboxConfine } from './seam.ts'
import { applyMultiRootWrites, type WrappableFileSystem } from './fs-patch.ts'
import { migrateLegacySpaces } from './dirs-migration.ts'
import { DirsStore } from './dirs-store.ts'
import { provideWorkspaceDirs } from './workspace-dirs.ts'
import type { WorkspaceRegistryFace } from './dirs-store.ts'
import { mountDirsHttp } from './dirs-http.ts'
import { defineAddDirTool } from './add-dir.ts'
import type { AddDirToolDeps } from './add-dir.ts'
import { defineAdddirCommand } from './adddir-command.ts'
import type { CommandsServiceFace, DirectoryPickerServiceFace } from './adddir-command.ts'
import { ProjectBoardHost } from './project-board-host.ts'
import { registerProjectBoardTools } from './project-board-tools.ts'
import { projectModeCommands } from './project-orchestration.ts'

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
export function mountMultiProjectHost(
  ctx: Context,
  options?: { magpieGatewayEnabled?: () => boolean },
): FeatureGate {
  const handles: RegistrationHandle[] = []
  let active = false

  const mount = (): void => {
    const store = new DirsStore()
    const projectBoard = new ProjectBoardHost(ctx, ctx.workspaceRegistry, options)
    handles.push(() => projectBoard.dispose())
    const reportCallbackError = (error: unknown) => ctx.logger.warn('dsh-workplace-pro: 项目回流处理失败：%o', error)
    handles.push(ctx.on('session/event', (session, event) => {
      void projectBoard.sessionEvent(session, event).catch(reportCallbackError)
    }))
    handles.push(ctx.on('agent/inbox/claimed', ({ agent, message }) => {
      projectBoard.claimDelegatedMessage(agent.session, message)
    }))
    handles.push(ctx.on('agent/inbox/discarded', ({ agent, message }) => {
      void projectBoard.discardDelegatedMessage(agent.session, message).catch(reportCallbackError)
    }))
    handles.push(ctx.on('agent/status', ({ agent, status }) => {
      if (status === 'idle') void projectBoard.flushCallbacks(agent).catch(reportCallbackError)
    }))
    handles.push(ctx.on('agent/created', ({ agent }) => {
      // 已落库的回执可在暂不可用的主会话重新打开时继续投递。
      queueMicrotask(() => { void projectBoard.flushCallbacks(agent).catch(reportCallbackError) })
      return undefined
    }))
    handles.push(ctx.inject(['commands'], (scoped) => {
      for (const command of projectModeCommands(projectBoard)) scoped.effect(() => scoped.commands.register(command))
    }))
    handles.push(ctx.inject(['systemPrompt'], (scoped) => {
      scoped.effect(() => scoped.systemPrompt.section({
        name: 'dsh-workplace-pro:project-orchestration',
        order: 610,
        interpolate: false,
        text: (context) => {
          const agent = (context as { agent?: Agent }).agent
          try {
            return agent ? projectBoard.leadPrompt(agent.session.id) : ''
          } catch (error) {
            ctx.logger.warn('dsh-workplace-pro: 读取项目编排模式失败：%o', error)
            return ''
          }
        },
      }))
    }))

    // Publish the additional-dir model to sibling plugins (read-only). The
    // record set is this plugin's private store, so the derivation of roots
    // from it is offered here rather than duplicated in every consumer that
    // needs to know which directories a workspace covers. The profile half also
    // checks the current project lead and its role restrictions here.
    // Provided on a dedicated sub-fiber so withdrawal unpublishes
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

    handles.push(mountDirsHttp(ctx, store, ctx.workspaceRegistry, projectBoard))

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
      scoped.effect(() => registerProjectBoardTools(scoped, projectBoard), 'dsh-workplace-pro: project delegation tools')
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

