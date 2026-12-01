import { touchesControl } from './relevant-mutation'
/**
 * The project entry in the native Files tab's header — a `⋯` control beside
 * 刷新 whose dropdown opens the project file tree.
 *
 * Why DOM injection rather than a seat: the product's Files tab owns its header
 * (path + reload) as plain React code with no extension seat, and no slot exists
 * for a tab's own toolbar. The product's file tree is therefore extended the way
 * this plugin already extends the workspace 「…」 menu — an injected host with
 * its own React root, kept in place by a MutationObserver. The header is a
 * React-managed node, so the control is re-inserted whenever a reconcile drops
 * it; the dedup check on `[data-dsh-codex-project-files-entry]` makes that
 * self-healing idempotent.
 *
 * The control's metrics are the native tool button's own (28px circle, 15px
 * glyph, secondary label ink, hover fill), so it reads as part of the header
 * rather than an addition to it. The dropdown is the product's `Menu` primitive,
 * which brings its own positioning, outside-click and Escape handling.
 * @module dsh-workplace-pro/client/files-entry
 */

import { createElement, useCallback, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { IconEllipsisOutlineRegular, IconFolderOpenOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'

/** The injected control's identity (idempotent per-header injection). */
export const FILES_ENTRY_SELECTOR = '[data-dsh-codex-project-files-entry]'

/** The menu row that opens the project tree. */
const OPEN_PROJECT_ID = 'open-project'

/**
 * The injected control: one `⋯` button whose dropdown lists the project entries.
 * @param props.openProject - opens the project file tree in this Session's column.
 */
function FilesEntry(props: { openProject: () => void }): ReactNode {
  const { openProject } = props
  const [open, setOpen] = useState(false)
  const select = useCallback((id: string) => {
    setOpen(false)
    if (id === OPEN_PROJECT_ID) openProject()
  }, [openProject])
  const anchor = (
    <button
      type="button"
      className="dsh-cxp-files-tool"
      data-dsh-codex-project-files-entry
      title="项目"
      aria-label="项目"
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={() => { setOpen(value => !value) }}
    >
      <IconEllipsisOutlineRegular />
    </button>
  )
  return (
    <Menu
      open={open}
      anchor={anchor}
      items={[{ id: OPEN_PROJECT_ID, label: '项目文件夹', icon: <IconFolderOpenOutlineRegular size={14} /> }]}
      onSelect={select}
      onClose={() => { setOpen(false) }}
      align="end"
      side="bottom"
      portal
      dense
      className="dsh-cxp-files-menu"
    />
  )
}

/**
 * Keep the project entry injected beside the native Files tab's reload button.
 * @param deps.openProjectTab - opens the project tree (bound to the sidebar controller by the caller).
 * @returns the disposer (observer off, React root unmounted).
 */
export function mountFilesHeaderEntry(deps: { openProjectTab: () => void }): () => void {
  let host: HTMLDivElement | undefined
  let root: Root | undefined

  // Declared before `ensure` (which calls it): a `const` arrow referenced from a
  // body that runs earlier would be in its temporal dead zone at that moment.
  /** Tear the injected control down (unmounting its root, so the Menu closes with it). */
  const retire = (): void => {
    const mounted = root
    root = undefined
    host?.remove()
    host = undefined
    if (mounted !== undefined) mounted.unmount()
  }

  const ensure = (): void => {
    if (typeof document === 'undefined') return
    const reload = document.querySelector<HTMLElement>('[data-files-reload]')
    const header = reload?.parentElement ?? null
    if (reload === null || header === null) {
      // The Files tab is not mounted (or not the one on screen): drop the host so
      // a later mount starts clean and no detached root lingers.
      retire()
      return
    }
    if (header.querySelector(FILES_ENTRY_SELECTOR) !== null) return
    retire()
    host = document.createElement('div')
    // The header is a flex row: the host must not become a block of its own.
    host.className = 'dsh-cxp-files-entry'
    root = createRoot(host)
    // flushSync: the control must be committed before `ensure()` returns, or the
    // next observer callback (fired by this very insertion) would miss it and
    // inject a second copy.
    flushSync(() => {
      root!.render(createElement(FilesEntry, { openProject: deps.openProjectTab }))
    })
    reload.after(host)
  }

  const startWaitObserver = (): void => {
    if (document.body === null) {
      document.addEventListener('DOMContentLoaded', startWaitObserver, { once: true })
      return
    }
    observer.observe(document.body, { childList: true, subtree: true })
    ensure()
  }
  const observer = new MutationObserver(changes => {
    if (changes.some(change => touchesControl(change, `[data-files-reload], ${FILES_ENTRY_SELECTOR}`))) ensure()
  })
  startWaitObserver()

  return () => {
    observer.disconnect()
    retire()
  }
}
