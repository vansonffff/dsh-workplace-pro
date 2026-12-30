import { caseViews } from './project-cases.ts'
import type { FolderSessionNavigation } from './folder-sessions.tsx'
import { mountFolderSplit, type SplitLayout, type SplitPanelActions, type SplitSessionService } from './folder-session-split.tsx'
import { mountProjectBoard, projectForPath } from './project-board.tsx'
import { mountLeadSessionMark } from './lead-session-mark.tsx'
import { mountSessionPanelHandoff, type RuntimeQuotaRemote, type RuntimeQuotaSource } from './session-panel-handoff.tsx'
import { OverviewIcon, SplitViewIcon } from './overview-icon.tsx'
import { createProjectBoardApi, type ProjectFileScope } from './api.ts'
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

import { createElement, useMemo } from 'react'

import type {
  ClientSidebarRightService,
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
import { PluginSettingsPage } from './plugin-settings.tsx'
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
// Cordis 4.2: `probeService` reads through `ctx.reflect.get`, which only resolves
// a service this plugin DECLARED. Undeclared ones return `undefined` silently
// (and `ctx.<name>` throws "cannot get property ... without inject"), so the
// optional services this plugin probes must be listed here or every probe is
// undefined and the surfaces guarded by them never mount.
export const inject = [
  'workspaces', 'inputTriggers', 'slots', 'sidebarRightTabs', 'sidebarRight', 'remote', 'locale',
  'layout', 'sessions', 'uiSession', 'uiSession.sessionStatus', 'uiWorkspace',
]

/** Apply claim: a duplicated client injection must not mount a second entry. */
let claimed = false


/** The project tree's tab type id — also the key its body registers under. */
const PROJECT_TYPE_ID = 'dsh-workplace-pro/project'

/** The Session projection's list store, as far as this module reads it. */
interface SessionIndexList {
  getSnapshot(): { byId: Record<string, { displayTitle?: string } | undefined> }
  subscribe(listener: () => void): () => void
}

/** One native workspace 「…」 menu item (the `contextMenus` provider contract). */
interface WorkspaceMenuItem { id: string; label: string; icon?: { key: string }; run(): void }
interface WorkspaceMenuService {
  register(provider: {
    id: string
    target: 'workspace'
    order: number
    resolve(value: { workspaceId: string; path: string; displayTitle: string }): WorkspaceMenuItem[]
  }): () => void
}

/**
 * Client plugin body.
 * @param ctx - the client cordis context (workspaces, slots, right sidebar, remote, locale).
 */
export function apply(ctx: Context): void {
  if (claimed) return
  claimed = true
  ctx.effect(() => () => { claimed = false }, 'dsh-workplace-pro: apply claim')

  const api = createSpacesApi()
  const projectApi = createProjectBoardApi()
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
        () => guarded('插件设置', createElement(PluginSettingsPage, { form: scoped.configForms.get('workplace-pro') }))),
    ), 'dsh-workplace-pro: plugin settings')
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
      projectApi,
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
      const projectDirectoryAction = async (workspaceId: string, path: string) => {
        const board = await projectApi.read(workspaceId, '', false)
        if (projectForPath(board.folders, path)) return 'open' as const
        if (board.settings?.mode === 'multiple' && board.settings.candidates.some(candidate => samePath(candidate.path, path))) return 'register' as const
        if (board.settings?.mode === null) return 'open' as const
      }
      const registerProject = async (workspaceId: string, path: string) => {
        await projectApi.change(workspaceId, path, { action: 'register-project' })
        overview?.show(workspaceId, path)
      }
      if (slots !== undefined) mount('主会话侧栏图标', () => mountLeadSessionMark(slots, projectApi))

      // ── 双列会话 ─────────────────────────────────────────────────────────
      // Mounted BEFORE 工作区总览 so the overview's 「双列对话」/「右栏对照」
      // entries can hand it a project's Session list. Three entry points land
      // here: the workspace 「…」 menu (双列会话), the overview workbench button,
      // and the folder-session 双窗查看 icon in the project tree.
      const layoutService = probeService(ctx, 'layout') as SplitLayout | undefined
      const uiWorkspace = probeService(ctx, 'uiWorkspace') as {
        openSession(target: string | NonNullable<ProjectTask['child']>): void
      } | undefined
      const sessionIndex = probeService(ctx, 'sessions') as { list?: SessionIndexList } | undefined
      const sessionTitle = (id: string): string =>
        sessionIndex?.list?.getSnapshot().byId[id]?.displayTitle?.trim() || '新对话'
      type DraftInput = {
        requestDraftInitialization(binding: unknown, options: { prompt: string; whenDraftExists: 'keep' }): 'applied' | 'preserved' | 'blocked'
      }
      /**
       * 把一段提示预填进某个原生会话的草稿：宿主的 composer 只认「会话绑定」，
       * 所以先 `retain` 这个会话、写入后再释放。宿主缺任一能力时安全跳过。
       * @returns 草稿是否真的写进去了（缺失能力或宿主拒绝时为 false）。
       */
      let conversationInput: DraftInput | undefined
      mount('会话草稿服务', () => {
        const binding = scoped.inject(['conversation'], (owner: {conversation: {input?: DraftInput}}) => {
          conversationInput = owner.conversation.input
          return () => { conversationInput = undefined }
        })
        return () => { void binding.dispose() }
      })
      const fillDraftPrompt = (sessionId: string, prompt: string): boolean => {
        const sessionService = probeService(ctx, 'sessions') as SplitSessionService | undefined
        const input = conversationInput ?? (probeService(ctx, 'conversation') as { input?: DraftInput } | undefined)?.input
        if (typeof sessionService?.retain !== 'function' || typeof input?.requestDraftInitialization !== 'function') return false
        const reference = sessionService.retain(sessionId, { source: 'workplaceFolderHandoff' })
        try {
          void reference.ready.catch(() => {})
          return input.requestDraftInitialization(reference.binding, { prompt, whenDraftExists: 'keep' }) === 'applied'
        } finally {
          reference.release()
        }
      }
      /** 预填草稿并切到该会话：交接弹窗不「立即发送」时的落点。 */
      const openDraftPrompt = (sessionId: string, prompt: string): void => {
        fillDraftPrompt(sessionId, prompt)
        uiWorkspace?.openSession(sessionId)
      }
      /** 工作区自己的会话（工作区右键「双列会话」的候选）。 */
      const workspaceSessions = (workspaceId: string): { id: string; title: string }[] =>
        (ctx.workspaces.list.getSnapshot().items.find(item => item.workspaceId === workspaceId)?.sessionIds ?? [])
          .map(id => ({ id, title: sessionTitle(id) }))
      let split: ReturnType<typeof mountFolderSplit> | undefined
      if (slots !== undefined) mount('文件夹会话双列', () => {
        const sessionService = probeService(ctx, 'sessions') as SplitSessionService | undefined
        if (typeof layoutService?.selectPanel !== 'function' || typeof sessionService?.retain !== 'function') return
        const actions: SplitPanelActions = {
          // 新对话：与项目工作台「新建会话」同一条宿主路由，成功后挂到本栏。
          async createSession(workspaceId, path) {
            const created = await projectApi.change(workspaceId, path, { action: 'new-session' })
            const id = created.sessionId
            if (id === undefined) throw new Error('原生会话已创建，但项目关联尚未完成')
            return { id, title: sessionTitle(id) }
          },
          // 全屏：把这一栏的会话交回产品的主会话视图。
          openSingle: uiWorkspace === undefined ? undefined : id => uiWorkspace.openSession(id),
          // 交接到对侧：在当前目录以原会话为源新建会话，预填交接草稿后挂到对侧栏。
          async handoffToPane(sourceSessionId, workspaceId, path) {
            const created = await api.changeFolderSession(workspaceId, path, {
              action: 'handoff-session', sourceSessionId, saveFile: false, autoSend: false,
            })
            if (created.sessionId === undefined) throw new Error('原生会话已创建，但未能返回会话标识')
            if (created.draftPrompt) fillDraftPrompt(created.sessionId, created.draftPrompt)
            return { id: created.sessionId, title: created.title ?? sessionTitle(created.sessionId) }
          },
        }
        split = mountFolderSplit(slots, layoutService, sessionService, actions)
        return () => { split?.dispose(); split = undefined }
      })
      if (slots !== undefined) mount('工作区总览', () => {
        const layout = layoutService
        const sessions = sessionIndex
        const uiSession = probeService(ctx, 'uiSession') as { sessionStatus?: FolderSessionNavigation['status'] } | undefined
        if (typeof layout?.selectPanel !== 'function' || typeof uiWorkspace?.openSession !== 'function') return
        let pending: AbortController | undefined
        const cancelPreview = () => pending?.abort()
        const cases = caseViews()
        overview = mountProjectBoard(slots, layout, {
          cases, insertCaseDraft: fillDraftPrompt,
          api: projectApi, workspaces: ctx.workspaces.list, sessions: sessions?.list, status: uiSession?.sessionStatus,
          openSession: id => { cancelPreview(); uiWorkspace.openSession(id) },
          openChild: child => { cancelPreview(); uiWorkspace.openSession(child) },
          async unlinkSession(workspaceId, path, sessionId) {
            await api.changeFolderSession(workspaceId, path, { action: 'unbind', sessionId })
          },
          async handoffSession(workspaceId, path, input) {
            const created = await api.changeFolderSession(workspaceId, path, { action: 'handoff-session', ...input })
            if (created.sessionId === undefined) throw new Error('原生会话已创建，但未能返回会话标识')
            cancelPreview()
            if (!input.autoSend && created.draftPrompt) openDraftPrompt(created.sessionId, created.draftPrompt)
            else uiWorkspace.openSession(created.sessionId)
            return {
              sessionId: created.sessionId,
              title: created.title,
              draftPrompt: created.draftPrompt,
              handoffFile: created.handoffFile,
            }
          },
          cancelPreview,
          renderFiles: (workspace, project, openPath) => project.projectId && createElement(WorkbenchFiles, {
            key: project.projectId,
            ctx, scope: { workspaceId: workspace.workspaceId, projectId: project.projectId },
            root: project.path, workspaceRoot: workspace.path, openPath,
          }),
          async openFile(workspace, project, path, request) {
            if (!project.projectId) return
            cancelPreview()
            const controller = new AbortController()
            pending = controller
            const signal = AbortSignal.any([controller.signal, request])
            const scope = { workspaceId: workspace.workspaceId, projectId: project.projectId }
            const fromPanel = layout.panelInfo.getSnapshot().activePanelId
            const systemOpen = (file: string) => createSpacesApi(undefined, scope).openPath(file, project.path, 'file')
            try {
              const verified = await projectApi.preview(scope, path, project.path)
              signal.throwIfAborted()
              if (layout.panelInfo.getSnapshot().activePanelId !== fromPanel) return
              // 任何文件先核对项目范围。Word 和 Markdown 有原生阅读器。
              if (/\.(docx?|md|markdown)$/i.test(verified.path) && sidebar?.mounted) {
                const sessionId = project.lead && verified.members.includes(project.lead) ? project.lead : verified.members[0]
                if (sessionId) {
                  const ready = waitForProjectSidebar(sidebar.mounted, sessionId, signal)
                  uiWorkspace.openSession(sessionId)
                  if (await ready && !signal.aborted && sidebar.mounted.getSnapshot() === sessionId) {
                    sidebar.openResource(productFileAddress(sessionId, verified.path))
                  } else if (!signal.aborted && sidebar.mounted.getSnapshot() === undefined
                      && layout.panelInfo.getSnapshot().activePanelId === null) {
                    await systemOpen(verified.path)
                  }
                  return
                }
              }
              if (!signal.aborted) await systemOpen(verified.path)
            } catch (error) {
              if (!signal.aborted) throw error
            } finally {
              if (pending === controller) pending = undefined
            }
          },
          manageWorkspace: management?.openDialog,
          // 双列一级入口：左取主会话（无主会话时取第一个），右沿用记忆或空白新建态。
          openSplit: split === undefined ? undefined : (workspaceId, path, records, currentId, options) =>
            split?.show(workspaceId, path, records, currentId, options),
        })
        const publisher = scoped.inject([], (owner: { provide(name: string, value: typeof cases): void }) => { owner.provide('workplaceCaseViews', cases) })
        return () => { void publisher.dispose(); overview?.dispose(); overview = undefined }
      })
      if (overview && slots !== undefined) mount('工作区总览右键图标', () =>
        (slots as any).inject?.('contextMenu.icon', () =>
          (slots as any).register({ name: 'contextMenu.icon', key: 'dsh-workplace-pro.overview' }, () => createElement(OverviewIcon)),
        ) ?? (slots as any).register({ name: 'contextMenu.icon', key: 'dsh-workplace-pro.overview' }, () => createElement(OverviewIcon)),
      )
      if (split && slots !== undefined) mount('双列会话右键图标', () =>
        (slots as any).inject?.('contextMenu.icon', () =>
          (slots as any).register({ name: 'contextMenu.icon', key: 'dsh-workplace-pro.split' }, () => createElement(SplitViewIcon)),
        ) ?? (slots as any).register({ name: 'contextMenu.icon', key: 'dsh-workplace-pro.split' }, () => createElement(SplitViewIcon)),
      )
      if (slots !== undefined && typeof uiWorkspace?.openSession === 'function') mount('会话面板「新建与接续」', () => {
        const runtimeQuotaListeners = new Set<() => void>()
        let runtimeQuotaRemote: RuntimeQuotaRemote | undefined
        const setRuntimeQuotaRemote = (next: RuntimeQuotaRemote | undefined): void => {
          if (runtimeQuotaRemote === next) return
          runtimeQuotaRemote = next
          for (const listener of runtimeQuotaListeners) listener()
        }
        const runtimeQuota: RuntimeQuotaSource = {
          getSnapshot: () => runtimeQuotaRemote,
          subscribe: listener => {
            runtimeQuotaListeners.add(listener)
            return () => { runtimeQuotaListeners.delete(listener) }
          },
        }
        const quotaHandle = typeof (ctx as any).inject === 'function'
          ? (ctx as any).inject(['remote', 'remote.runtimeBridge'], (scoped: any) => {
              scoped.effect(() => {
                const bridge = scoped.remote?.runtimeBridge
                if (typeof bridge?.quota !== 'function') return undefined
                setRuntimeQuotaRemote(bridge)
                return () => {
                  if (runtimeQuotaRemote === bridge) setRuntimeQuotaRemote(undefined)
                }
              }, 'dsh-workplace-pro: optional runtimeBridge quota')
            })
          : undefined
        const offSection = mountSessionPanelHandoff(slots, {
          api: projectApi,
          changeFolderSession: api.changeFolderSession,
          workspaces: ctx.workspaces.list,
          sessions: sessionIndex?.list,
          openSession: id => uiWorkspace?.openSession(id),
          fillDraftPrompt,
          openSplit: split === undefined
            ? undefined
            : (workspaceId, path, records, currentId) => split?.show(workspaceId, path, records, currentId),
          openWorkspace: sessionId => {
            const items = ctx.workspaces.list.getSnapshot().items
            const ws = items.find(item => item.sessionIds?.includes(sessionId)) ?? items[0]
            if (ws) management?.openDialog(ws)
          },
          runtimeQuota,
        })
        return () => {
          offSection()
          quotaHandle?.dispose?.()
        }
      })
      if (overview) mount('原生工作区总览菜单', () => {
        const menus = probeService(ctx, 'contextMenus') as WorkspaceMenuService | undefined
        if (menus === undefined) return
        const offOverview = menus.register({
          id: 'dsh-workplace-pro:workspace-overview', target: 'workspace', order: 30,
          resolve(value) {
            const { workspaceId, path } = value
            if (!workspaceId || !path) return []
            return [{ id: 'workspace-overview', label: '工作区总览', icon: { key: 'dsh-workplace-pro.overview' }, run: () => overview?.show(workspaceId, path) }]
          },
        })
        // 双列会话：该工作区自己的会话列表直接进双列面板，左栏取第一条。
        // 没有双列面板（或这个工作区还没有会话）时不出现，避免点了没反应。
        const offSplit = split === undefined ? undefined : menus.register({
          id: 'dsh-workplace-pro:workspace-split', target: 'workspace', order: 35,
          resolve(value) {
            const { workspaceId, path } = value
            if (!workspaceId || !path) return []
            const records = workspaceSessions(workspaceId)
            const [first] = records
            if (first === undefined) return []
            return [{ id: 'workspace-split', label: '双列会话', icon: { key: 'dsh-workplace-pro.split' }, run: () => split?.show(workspaceId, path, records, first.id) }]
          },
        })
        return () => { offOverview(); offSplit?.() }
      })
      if (tabs === undefined || sidebar === undefined || slots === undefined) {
        console.warn('[dsh-workplace-pro] right sidebar services unavailable; 项目文件夹 tab not registered')
        return
      }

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
            projectDirectoryAction,
            registerProject,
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


function WorkbenchFiles({ ctx, scope, root, workspaceRoot, openPath }: {
  ctx: Context; scope: ProjectFileScope; root: string; workspaceRoot: string; openPath(path: string): void
}) {
  const { workspaceId, projectId } = scope
  const api = useMemo(() => createSpacesApi(undefined, { workspaceId, projectId }), [workspaceId, projectId])
  return createElement(ProjectTab, {
    ctx: runtimeContextFor(ctx), api, sessionId: `workbench:${projectId}`, cwd: root,
    mainArea: true, workspaceId, workspaceRoot, resolveWorkspaceId: () => workspaceId,
    openPreview: openPath,
  })
}

export function waitForProjectSidebar(store: NonNullable<ClientSidebarRightService['mounted']>, sessionId: string, signal: AbortSignal): Promise<boolean> {
  return new Promise(resolve => {
    let frame = 0
    let secondFrame = 0
    let timer = 0
    let unsubscribe = () => {}
    const finish = (ready: boolean) => {
      window.clearTimeout(timer)
      window.cancelAnimationFrame(frame)
      window.cancelAnimationFrame(secondFrame)
      signal.removeEventListener('abort', cancel)
      unsubscribe()
      resolve(ready)
    }
    const cancel = () => finish(false)
    const check = () => {
      const mounted = store.getSnapshot()
      if (mounted !== undefined && mounted !== sessionId) { finish(false); return }
      if (mounted !== sessionId || frame !== 0) return
      // mounted 发布早于阅读区 React 提交，等两次绘制再交给原生打开入口。
      frame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => finish(store.getSnapshot() === sessionId))
      })
    }
    if (signal.aborted) { resolve(false); return }
    unsubscribe = store.subscribe(check)
    signal.addEventListener('abort', cancel, { once: true })
    timer = window.setTimeout(cancel, 5000)
    check()
  })
}
