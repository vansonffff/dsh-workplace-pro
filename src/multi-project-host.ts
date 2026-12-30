import { caseProjects } from './project-case-links.ts'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-user-approval'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { EnvironmentDirs, projectRegistry } from './dirs-store.ts'
import { provideWorkspaceDirs } from './workspace-dirs.ts'
import { mountDirsHttp } from './dirs-http.ts'
import { ProjectBoardHost } from './project-board-host.ts'
import { registerProjectBoardTools } from './project-board-tools.ts'
import { projectModeCommands } from './project-orchestration.ts'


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

export function mountMultiProjectHost(
  ctx: Context,
  options?: { magpieGatewayEnabled?: () => boolean },
): FeatureGate {
  const handles: RegistrationHandle[] = []
  let active = false

  const mount = (): void => {
    const registry = projectRegistry(ctx.workspaceRegistry)
    const store = new EnvironmentDirs(ctx.workspaceRegistry)
    const projectBoard = new ProjectBoardHost(ctx, registry, options)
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
      scoped.provide('workplaceCases', caseProjects(registry))
    }))

    handles.push(mountDirsHttp(ctx, store, registry, projectBoard))
    handles.push(ctx.inject(['tools'], (scoped) => {
      scoped.effect(() => registerProjectBoardTools(scoped, projectBoard), 'dsh-workplace-pro: project delegation tools')
    }))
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
            ctx.logger.warn('dsh-workplace-pro: could not withdraw a project handler: %o', error)
          }
        }
        ctx.logger.info('dsh-workplace-pro: project board withdrawn (records kept)')
        return
      }
      mount()
      ctx.logger.info('dsh-workplace-pro: project board mounted')
    },
    isActive(): boolean {
      return active
    },
  }
}

