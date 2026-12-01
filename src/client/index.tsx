import type { FolderSessionNavigation } from './folder-sessions.tsx'
import { mountFolderSplit, type SplitLayout, type SplitSessionService } from './folder-session-split.tsx'
import { mountProjectBoard } from './project-board.tsx'
import { createProjectBoardApi } from './api.ts'
import type { ProjectTask } from '../project-board-types.ts'
/**
 * dsh-workplace-pro client half (merged 2026-10).
 *
 * Always-on:
 * - the profile client runtime (the `workspaceProfile` Remote namespace +
 *   locale dictionaries) — the manage dialog reads feature flags and stored
 *   configuration through it even with a feature off;
 * - the 管理工作区 / 打开本地目录 entries in the native workspace 「…」 menu
 *   (DOM-level injection, self-healing) — also available from 工作区总览;
 * - the manage dialog itself: four tabs (目录 | 配置 | 技能 | 子智能体) plus
 *   module switches live on the native plugin settings page.
 *
 * Gated live by the volatile `features` row config:
 * - **profile on**: the `@子代理` mention source;
 * - **multiProject on**: the 项目文件夹 right-sidebar tab type + guide capsule,
 *   the Files header `⋯` entry, and the `@` project file source.
 *
 * The right sidebar is the product's: this plugin registers ONE **tab type**
 * (`ctx.sidebarRightTabs`) plus the body that type dispatches to (a keyed
 * `sidebar.right.pane.tab` slot), and navigates through the controller
 * (`ctx.sidebarRight`). Files are not previewed here — a row opens the file at
 * the product's own address and the product's preview tab owns the reading.
 *
 * Failure policy: mounting problems are logged, never thrown — an external
 * plugin must not take the GUI down. Slot bodies are wrapped in an error
 * boundary (`guarded`) because the slot runtime swallows render exceptions.
 * @module dsh-workplace-pro/client
 */

import { createElement } from 'react'

import type {
  ClientSlotsService,
  Context,
  SidebarTabStandardProps,
} from './context.ts'
import { createSpacesApi } from './api.ts'
import { createFileReferenceSource } from './file-reference.ts'
import { mountWorkspaceMenuManageEntry } from './workspace-menu.ts'
import { mountFilesHeaderEntry } from './files-entry.tsx'
import { guarded } from './guarded.tsx'
import { runtimeContextFor } from './runtime-context.ts'
import { PROJECT_KIND_PROJECT, productFileAddress } from './resource-address.ts'
import { samePath } from './paths.ts'
import { ProjectTab } from './project-tab.tsx'
import { ProjectFolderIcon } from './project-folder-icon.tsx'
import { injectStyles } from './styles.ts'
import { ModuleSettings } from './module-settings.tsx'
import { mountProfileMentions, mountProfileRuntime, unwrap } from './profile/index.js'

/** Probe for an optional cordis service without going through the proxy. */
function probeService(ctx: Context, name: string): unknown {
  try { return (ctx as any).reflect.get(name) } catch { return undefined }
}

/**
 * Services required before mounting. `slots` / `sidebarRightTabs` /
 * `sidebarRight` are the product's composition and right-sidebar services;
 * `remote` / `locale` are what the profile half's runtime and panels read.
 */
export const inject = ['workspaces', 'inputTriggers', 'slots', 'sidebarRightTabs', 'sidebarRight', 'remote', 'locale']

/** Apply claim: a duplicated client injection must not mount a second entry. */
let claimed = false


/** The project tree's tab type id — also the key its body registers under. */
const PROJECT_TYPE_ID = 'dsh-workplace-pro/project'

/**
 * Client plugin body.
 * @param ctx - the client cordis context (workspaces, slots, right sidebar, remote, locale).
 */
export function apply(ctx: Context): void {
  if (claimed) return
  claimed = true
  ctx.effect(() => () => { claimed = false }, 'dsh-workplace-pro: apply claim')

  const api = createSpacesApi()
  const disposers: Array<() => void> = []
  const mount = (name: string, install: () => (() => void) | undefined): void => {
    try {
      const dispose = install()
      if (dispose !== undefined) disposers.push(dispose)
    } catch (error) {
      console.error(`[dsh-workplace-pro] ${name} mount failed:`, error)
    }
  }
  mount('styles', () => injectStyles())
  // The always-on profile runtime: the Remote namespace contribution and the
  // locale dictionaries. Everything below talks to the host through this.
  mount('profile runtime', () => { mountProfileRuntime(ctx as any) })
  // 原生插件详情页只提供配置槽位，插件通过公开 configForms 写入，
  // 不另走自定义 Remote 保存开关；两个模块关闭后此入口仍常驻。
  ;(ctx as any).inject(['configForms'], (scoped: any) => {
    scoped.effect(() => scoped.slots.inject('plugins.bundle.config', () =>
      scoped.slots.register({ name: 'plugins.bundle.config', key: 'dsh-workplace-pro' },
        () => guarded('模块设置', createElement(ModuleSettings, { form: scoped.configForms.get('workplace-pro') }))),
    ), 'dsh-workplace-pro: module settings')
  })

  // The Remote namespace, once mounted. Held through a holder because the
  // dialog opens on user click — long after the inject below has fired — and
  // a composition without a Gateway must degrade to a dialog notice, not a
  // poisoned context.
  let profileRemote: any
  ;(ctx as any).inject(['remote.workspaceProfile'], (scoped: any) => {
    profileRemote = scoped.remote.workspaceProfile
  })

  // The unified configuration entry: 打开本地目录 + 管理工作区 in the native
  // workspace 「…」 menu, and the four-tab manage dialog. Always mounted —
  // with both modules off it still shows the preserved workspace and disabled notices.
  let management: ReturnType<typeof mountWorkspaceMenuManageEntry> | undefined
  mount('workspace … menu entry', () => {
    management = mountWorkspaceMenuManageEntry({
      workspaces: ctx.workspaces,
      api,
      profile: { getRemote: () => profileRemote, locale: (ctx as any).locale },
    })
    return management.dispose
  })

  // ── feature-gated surfaces ────────────────────────────────────────────────
  //
  let alive = true
  let request = 0
  let previous = { profile: false, multiProject: false }
  const gatedDisposers: Array<() => void> = []
  let mentionDispose: (() => void) | undefined
  const permanentMount = mount
  const gatedMount = (name: string, install: () => (() => void) | undefined): void => {
    try { const dispose = install(); if (dispose) gatedDisposers.push(dispose) }
    catch (error) { console.error(`[dsh-workplace-pro] ${name} mount failed:`, error) }
  }
  ;(ctx as any).inject(['remote.workspaceProfile'], (scoped: any) => {
    let reading = false
    const refresh = async (): Promise<void> => {
      // 慢通道也保持单次读取，避免轮询不断使尚未返回的响应失效。
      if (!alive || reading || document.visibilityState === 'hidden') return
      reading = true
      const ticket = ++request
      let flags: any
      try { flags = unwrap(await scoped.remote.workspaceProfile.features()) }
      catch (error) { console.error('[dsh-workplace-pro] feature flags read failed:', error); return }
      finally { reading = false }
      if (!alive || ticket !== request) return
      const profileOn = flags?.profile !== false
      const multiOn = flags?.multiProject !== false
      if (profileOn !== previous.profile) {
        mentionDispose?.()
        mentionDispose = undefined
        try { if (profileOn) mentionDispose = mountProfileMentions(ctx as any) }
        catch (error) { console.error('[dsh-workplace-pro] profile mentions mount failed:', error) }
      }
      if (multiOn === previous.multiProject) { previous.profile = profileOn; return }
      previous = { profile: profileOn, multiProject: multiOn }
      for (const dispose of gatedDisposers.splice(0)) dispose()
      const mount = gatedMount
      if (!multiOn) return

      if (ctx.inputTriggers !== undefined) {
        // The project `@` source: the session projection supplies the cwd that
        // anchors the project, so shared dirs outside it are reachable here (core
        // discovery is rooted at the cwd alone).
        const cwdFor = (sessionId: string): string | undefined => {
          try {
            const sessions = probeService(ctx, 'sessions') as {
              list?: { getSnapshot(): { byId: Record<string, { cwd?: string } | undefined> } }
            } | undefined
            return sessions?.list?.getSnapshot().byId[sessionId]?.cwd
          } catch {
            return undefined
          }
        }
        mount('file-reference source', () => ctx.inputTriggers!.registerSource(
          createFileReferenceSource(api, { cwdFor }),
        ))
      }

      const tabs = ctx.sidebarRightTabs
      const sidebar = ctx.sidebarRight
      const slots: ClientSlotsService | undefined = ctx.slots
      let overview: ReturnType<typeof mountProjectBoard> | undefined
      if (slots !== undefined) mount('工作区总览', () => {
        const layout = probeService(ctx, 'layout') as SplitLayout | undefined
        const uiWorkspace = probeService(ctx, 'uiWorkspace') as {
          openSession(target: string | NonNullable<ProjectTask['child']>): void
        } | undefined
        const sessions = probeService(ctx, 'sessions') as { list?: Parameters<typeof mountProjectBoard>[2]['sessions'] } | undefined
        const uiSession = probeService(ctx, 'uiSession') as { sessionStatus?: FolderSessionNavigation['status'] } | undefined
        if (typeof layout?.selectPanel !== 'function' || typeof uiWorkspace?.openSession !== 'function') return
        overview = mountProjectBoard(slots, layout, {
          api: createProjectBoardApi(), workspaces: ctx.workspaces.list, sessions: sessions?.list, status: uiSession?.sessionStatus,
          openSession: id => uiWorkspace.openSession(id),
          openChild: child => uiWorkspace.openSession(child),
          manageWorkspace: management?.openDialog,
        })
        return () => { overview?.dispose(); overview = undefined }
      })
      if (tabs === undefined || sidebar === undefined || slots === undefined) {
        console.warn('[dsh-workplace-pro] right sidebar services unavailable; 项目文件夹 tab not registered')
        return
      }

      let split: ReturnType<typeof mountFolderSplit> | undefined
      mount('文件夹会话双窗', () => {
        const layout = probeService(ctx, 'layout') as SplitLayout | undefined
        const sessions = probeService(ctx, 'sessions') as SplitSessionService | undefined
        if (typeof layout?.selectPanel !== 'function' || typeof sessions?.retain !== 'function') return
        split = mountFolderSplit(slots, layout, sessions)
        return () => { split?.dispose(); split = undefined }
      })

      // --- the project tree page -------------------------------------------
      // A page type: no `patterns`, so it is opened by kind alone.
      mount('项目文件夹 tab type', () => tabs.register({
        id: PROJECT_TYPE_ID,
        kind: PROJECT_KIND_PROJECT,
        title: () => '项目文件夹',
        // One capsule on the column's start page, right after the product's own
        // 工作区文件 (order 10) and ahead of the other plugins' entries.
        guide: [{
          order: 20,
          title: () => '项目文件夹',
          description: () => '主工作区与共享目录的文件树',
          icon: ProjectFolderIcon,
        }],
      }))
      mount('项目文件夹 tab body', () => slots.register(
        { name: 'sidebar.right.pane.tab', key: PROJECT_TYPE_ID },
        (props: SidebarTabStandardProps) => {
          const { useSessions, sessionId } = props
          const cwd = useSessions(sessions => sessions.byId[sessionId]?.cwd)
          const uiWorkspace = probeService(ctx, 'uiWorkspace') as { openSession(id: string): void } | undefined
          const uiSession = probeService(ctx, 'uiSession') as { sessionStatus?: FolderSessionNavigation['status'] } | undefined
          const sessions = probeService(ctx, 'sessions') as SplitSessionService | undefined
          const conversation = probeService(ctx, 'conversation') as {
            input?: { requestDraftInitialization(binding: unknown, options: {
              prompt: string; whenDraftExists: 'keep'
            }): 'applied' | 'preserved' | 'blocked' }
          } | undefined
          const draftInput = conversation?.input
          const sessionNavigation: FolderSessionNavigation | undefined = typeof uiWorkspace?.openSession !== 'function'
            ? undefined
            : {
              openSession: id => uiWorkspace.openSession(id),
              workspaceList: ctx.workspaces.list,
              useSessions,
              openSplit: split?.show,
              openHandoff: typeof sessions?.retain === 'function' && typeof draftInput?.requestDraftInitialization === 'function'
                ? (id, file) => {
                  const reference = sessions.retain(id, { source: 'workplaceFolderHandoff' })
                  try {
                    void reference.ready.catch(() => {})
                    const result = draftInput.requestDraftInitialization(reference.binding, {
                      prompt: `请先阅读当前目录下的交接文件 ${JSON.stringify(file)}，据此继续任务。遇到事实、决定或下一步不明确的地方，请先核对文件或向我确认。`,
                      whenDraftExists: 'keep',
                    })
                    if (result !== 'applied') throw new Error('原生会话已创建，但未能填入交接草稿。可从列表打开该会话。')
                    uiWorkspace.openSession(id)
                  } finally {
                    reference.release()
                  }
                }
                : undefined,
              status: uiSession?.sessionStatus,
            }

          return guarded('项目文件夹', createElement(ProjectTab, {
            // The tree's 引用到对话 inserts into the composer, so it needs the
            // RUNTIME context — not this plugin's service context. See
            // runtime-context.ts for why passing `ctx` here silently broke it.
            ctx: runtimeContextFor(ctx),
            api,
            sessionId,
            cwd,
            sessionNavigation,
            openOverview: overview?.show,
            // The first-time 添加目录 has no record to read an id from, so the id
            // comes from the client workspace registry by path — the same
            // resolution the host does for `/adddir`.
            resolveWorkspaceId: (at: string) =>
              ctx.workspaces.list.getSnapshot().items
                .find(item => samePath(item.path, at))?.workspaceId,
            // Rows open files by ADDRESS, which is what gives one file one tab —
            // and the address is the product's own file scheme, so the product's
            // preview tab owns the loading and dispatches to whichever renderer
            // registered for the extension.
            openPreview: (path: string) => { sidebar.openResource(productFileAddress(sessionId, path)) },
          }))
        },
      ))

      mount('Files header entry', () => mountFilesHeaderEntry({
        openProjectTab: () => { sidebar.openTab(PROJECT_KIND_PROJECT) },
      }))
    }
    void refresh()
    const onFeatures = (): void => { void refresh() }
    document.addEventListener('visibilitychange', onFeatures)
    window.addEventListener('dsh-workplace-pro:features', onFeatures)
    // Also observes writes made in other windows and reconnects, using the
    // always-on public Remote read rather than assuming a broadcast contract.
    const timer = window.setInterval(onFeatures, 2000)
    permanentMount('feature observer', () => () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onFeatures)
      window.removeEventListener('dsh-workplace-pro:features', onFeatures)
    })
  })

  ctx.effect(() => () => {
    alive = false
    request += 1
    mentionDispose?.()
    for (const dispose of gatedDisposers.splice(0)) dispose()
    for (const dispose of disposers.splice(0)) dispose()
  }, 'dsh-workplace-pro: ui mounts')
}
