/**
 * The 管理工作区 dialog: the plugin's own small popup (rendered into
 * `document.body`, closed by Escape / outside click / the close button) that
 * manages one workspace's ADDITIONAL writable directories.
 *
 * Face: shows the workspace's own path (read-only) plus its additional-dir
 * list (each removable) and an 添加 button that opens an IN-PAGE folder picker
 * (`FolderPicker`). The picker replaces any OS-native folder dialog: native
 * dialogs spawned by the background dsh web process never grab the foreground
 * (they open behind the browser), so the selection is rendered in-page, where
 * it is always on top of the GUI and focused.
 * @module dsh-workplace-pro/client/workspace-dialog
 */

import { useEffect, useState, type ReactNode } from 'react'
import { Button, IconCloseOutlineRegular, IconPlusOutlineRegular, IconTrashOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'

import type { SpacesApi } from './api.ts'
import type { ClientWorkspacesService, ClientWorkspaceView } from './context.ts'
import { FolderPicker } from './folder-picker.tsx'
import { basename, samePath } from './paths.ts'

/** The dialog's injected face. */
export interface WorkspaceDialogProps {
  /** The workspace whose 「…」 menu was clicked. */
  workspace: ClientWorkspaceView
  api: SpacesApi
  workspaces: ClientWorkspacesService
  /** Close the dialog. */
  onClose(): void
}

/**
 * The manage-dialog body.
 * @param props - the workspace, the dirs API, the workspaces service, and the close callback.
 */
export function WorkspaceDialog(props: WorkspaceDialogProps): ReactNode {
  const { workspace, api, workspaces, onClose } = props
  const [dirs, setDirs] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // When true the in-page folder picker replaces the list body.
  const [picking, setPicking] = useState(false)

  const refresh = async (): Promise<void> => {
    try {
      setDirs(await api.getDirs(workspace.workspaceId))
      setError(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  useEffect(() => { void refresh() }, [api, workspace.workspaceId])

  // Escape closes the dialog (native listener, like the workspace menus). When
  // the picker is open, Escape first closes the picker back to the list.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      if (picking) setPicking(false)
      else onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [picking, onClose])

  const run = async (operation: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await operation()
      await refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setBusy(false)
    }
  }

  const addPickedDirectory = (picked: string): Promise<void> => run(async () => {
    setPicking(false)
    const current = dirs ?? []
    if (current.some(candidate => samePath(candidate, picked))) return
    await api.setDirs(workspace.workspaceId, [...current, picked])
  })

  const removeDirectory = (root: string): Promise<void> => run(async () => {
    const current = dirs ?? []
    await api.setDirs(workspace.workspaceId, current.filter(candidate => !samePath(candidate, root)))
  })

  return (
    <div
      className="dsh-cxp-dialog-overlay"
      data-dsh-codex-project-dialog
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          if (picking) setPicking(false)
          else onClose()
        }
      }}
    >
      <div className="dsh-cxp-dialog" role="dialog" aria-modal="true" aria-label={`管理工作区：${workspace.title}`}>
        <div className="dsh-cxp-dialog-header">
          <span className="dsh-cxp-dialog-title">{picking ? '选择附加可写目录' : `管理工作区「${workspace.title}」`}</span>
          <span style={{ flex: 1 }} />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => { if (picking) setPicking(false); else onClose() }}
            aria-label={picking ? '返回' : '关闭'}
            title={picking ? '返回' : '关闭'}
          >
            <IconCloseOutlineRegular />
          </Button>
        </div>
        <div className={`dsh-cxp-dialog-body${picking ? ' dsh-cxp-dialog-picking' : ''}`}>
          {picking ? (
            <FolderPicker
              api={api}
              initialPath={workspace.path}
              onPick={(picked) => { void addPickedDirectory(picked) }}
              onCancel={() => setPicking(false)}
            />
          ) : (
            <>
              {error !== null && <div className="dsh-cxp-panel-error" role="alert">操作失败：{error}</div>}
              {dirs === null && <div className="dsh-cxp-dialog-empty">加载中…</div>}

              {dirs !== null && (
                <div className="dsh-cxp-dialog-content" aria-busy={busy}>
                  <div className="dsh-cxp-dialog-section">工作区</div>
                  <div className="dsh-cxp-primary-directory">
                    <div className="dsh-cxp-root-info">
                      <span className="dsh-cxp-root-label">{workspace.title} · 主目录</span>
                      <span className="dsh-cxp-root-path">{workspace.path}</span>
                    </div>
                  </div>
                  <div className="dsh-cxp-dialog-section">附加可写目录</div>
                  <div className="dsh-cxp-dialog-hint">当前工作区内的会话可读写这些目录。</div>
                  {/* 附加目录是连续同类对象：Row 序列（行间 4px），不逐项套 Card。 */}
                  <div className="dsh-cxp-dialog-rows">
                    {dirs.map(root => (
                      <div key={root} className="dsh-cxp-dialog-row">
                        <div className="dsh-cxp-root-info">
                          <span className="dsh-cxp-root-label">{basename(root)}</span>
                          <span className="dsh-cxp-root-path">{root}</span>
                        </div>
                        <button
                          type="button"
                          className="dsh-cxp-icon-btn"
                          title="移除附加目录"
                          aria-label={`移除附加目录 ${basename(root)}`}
                          disabled={busy}
                          onClick={() => { void removeDirectory(root) }}
                        >
                          <IconTrashOutlineRegular />
                        </button>
                      </div>
                    ))}
                  </div>
                  {busy && <div role="status" className="dsh-cxp-dialog-hint">正在更新目录…</div>}
                  {dirs.length === 0 && (
                    <div className="dsh-cxp-dialog-empty">还没有附加可写目录。</div>
                  )}
                  <Button variant="primary" className="dsh-cxp-dialog-add" disabled={busy} onClick={() => setPicking(true)}>
                    <IconPlusOutlineRegular /> 添加附加目录
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
