/**
 * dsh-workplace-pro client half: injects the 管理工作区 entry into the native
 * workspace 「…」 menu (DOM-level, self-healing), mounts the manage dialog it
 * opens, and contributes the 项目文件夹 file tree to the product's own right
 * sidebar.
 *
 * The right sidebar is the product's: this plugin registers ONE **tab type**
 * (`ctx.sidebarRightTabs`) plus the body that type dispatches to (a keyed
 * `sidebar.right.pane.tab` slot), and navigates through the controller
 * (`ctx.sidebarRight`). Nothing about the column — its chips, panes, docking,
 * persistence or lifetime — belongs to this plugin, which is exactly what the
 * earlier better-sidebar integration had to fake.
 *
 * **Files are not previewed here.** A row opens the file at the product's own
 * `dsh-resource://file/session/<sessionId>/<path>` address, so the product's
 * preview tab owns the reading and dispatches to whichever renderer registered
 * for the extension (dsh-office-preview for .docx, dsh-markdown-editor for .md,
 * the shipped image/PDF/HTML/code viewers for the rest). This plugin's only
 * stake in a file is where it lives and whether it may be written.
 *
 * The type contributes ONE guide capsule, so 项目文件夹 is reachable directly from
 * the column's start page instead of only from inside the native Files tab. This
 * does not move the landing page: the product opens a sole guide entry directly
 * and falls back to the guide chooser for zero or several, and this machine's
 * composition already carries five entries from other plugins. The `⋯` control
 * injected into the Files header stays as the in-context entry point.
 *
 * Failure policy: mounting problems are logged, never thrown — an external
 * plugin must not take the GUI down. Slot bodies are wrapped in an error
 * boundary (`guarded`) because the slot runtime swallows render exceptions.
 * @module dsh-workplace-pro/client
 */

import { createElement, type ReactNode } from 'react'
import { FileTypeIcon } from '@deepseek-ai/dsh-client-ui-primitives'

/** 胶囊沿用宿主文件夹图标和颜色，避免另设装饰色。 */
function ProjectFolderGlyph({ size, className }: { size?: number; className?: string }): ReactNode {
  return createElement(FileTypeIcon, { kind: 'folder' as const, size, className })
}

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
import { injectStyles } from './styles.ts'

/** Probe for an optional cordis service without going through the proxy. */
function probeService(ctx: Context, name: string): unknown {
  try { return (ctx as any).reflect.get(name) } catch { return undefined }
}

/**
 * Services required before mounting. `slots` / `sidebarRightTabs` /
 * `sidebarRight` are the product's composition and right-sidebar services: the
 * project tree is delivered through them, so a composition without them has
 * nowhere to put the tree. Each mount is individually guarded anyway — the
 * plugin degrades (and logs) rather than taking the client down.
 */
export const inject = ['workspaces', 'inputTriggers', 'slots', 'sidebarRightTabs', 'sidebarRight']

/** Apply claim: a duplicated client injection must not mount a second entry. */
let claimed = false


/** The project tree's tab type id — also the key its body registers under. */
const PROJECT_TYPE_ID = 'dsh-workplace-pro/project'

/**
 * Client plugin body.
 * @param ctx - the client cordis context (workspaces, slots, right sidebar).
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
  mount('workspace … menu entry', () => mountWorkspaceMenuManageEntry({
    workspaces: ctx.workspaces,
    api,
  }))

  const tabs = ctx.sidebarRightTabs
  const sidebar = ctx.sidebarRight
  const slots: ClientSlotsService | undefined = ctx.slots
  if (tabs === undefined || sidebar === undefined || slots === undefined) {
    console.warn('[dsh-workplace-pro] right sidebar services unavailable; 项目文件夹 tab not registered')
    return
  }

  // --- the project tree page -------------------------------------------------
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
      icon: ProjectFolderGlyph,
    }],
  }))
  mount('项目文件夹 tab body', () => slots.register(
    { name: 'sidebar.right.pane.tab', key: PROJECT_TYPE_ID },
    (props: SidebarTabStandardProps) => {
      const { useSessions, sessionId } = props
      const cwd = useSessions(sessions => sessions.byId[sessionId]?.cwd)
      return guarded('项目文件夹', createElement(ProjectTab, {
        // The tree's 引用到对话 inserts into the composer, so it needs the
        // RUNTIME context — not this plugin's service context. See
        // runtime-context.ts for why passing `ctx` here silently broke it.
        ctx: runtimeContextFor(ctx),
        api,
        sessionId,
        cwd,
        // The first-time 添加目录 has no record to read an id from, so the id
        // comes from the client workspace registry by path — the same
        // resolution the host does for `/adddir`.
        resolveWorkspaceId: (at: string) =>
          ctx.workspaces.list.getSnapshot().items
            .find(item => samePath(item.path, at))?.workspaceId,
        // Rows open files by ADDRESS, which is what gives one file one tab —
        // and the address is the product's own file scheme, so the product's
        // preview tab owns the loading and dispatches to whichever renderer
        // registered for the extension (dsh-office-preview for .docx,
        // dsh-markdown-editor for .md, the shipped viewers for the rest).
        openPreview: (path: string) => { sidebar.openResource(productFileAddress(sessionId, path)) },
      }))
    },
  ))

  mount('Files header entry', () => mountFilesHeaderEntry({
    openProjectTab: () => { sidebar.openTab(PROJECT_KIND_PROJECT) },
  }))

  ctx.effect(() => () => {
    for (const dispose of disposers.splice(0)) dispose()
  }, 'dsh-workplace-pro: ui mounts')
}
