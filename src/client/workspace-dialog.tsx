/**
 * The 管理工作区 dialog: the unified workspace-configuration surface of
 * dsh-workplace-pro (merged 2026-10).
 *
 * One dialog, four horizontal tabs (Design System 4.0 §0.7: transparent tab
 * strip, active = text state + accent underline, the strip's bottom rule is
 * the header/content divider):
 *
 *   目录      — the multi-root half: the workspace's own path plus its
 *               additional writable directories (add via the in-page
 *               FolderPicker, remove per row).
 *   配置/技能/子智能体 — the Workspace Composition half (the former
 *               dsh-workspace-profile settings section), pinned to this
 *               dialog's workspace (`fixedWorkspaceId`) with the dialog's tab
 *               strip driving `controlledTab`.
 *
 * The dialog is also where the two feature switches live: the header's `⋯`
 * menu (页面级维护 → Header ⋯, §4.4) toggles `features.profile` /
 * `features.multiProject` through the host's volatile config — applied live,
 * no restart. A disabled module's tab shows a notice instead of its content;
 * the stored configuration is never touched by the switch.
 *
 * Face: the plugin's own popup (rendered into `document.body`, closed by
 * Escape / outside click / the close button). The profile panels keep their
 * own overlay dialogs (子代理编辑 / 注入预览) on top of this one.
 * @module dsh-workplace-pro/client/workspace-dialog
 */

import { createElement, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button, IconCloseOutlineRegular, IconEllipsisOutlineRegular, IconPlusOutlineRegular, IconTrashOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'

import type { SpacesApi } from './api.ts'
import type { ClientWorkspacesService, ClientWorkspaceView } from './context.ts'
import { FolderPicker } from './folder-picker.tsx'
import { basename, samePath } from './paths.ts'
import {
  SectionBoundary,
  SectionTabs,
  WorkspaceCompositionSection,
  unwrap,
} from './profile/index.js'

/** The dialog's tabs. `workspace` is the profile half's 配置 panel. */
type DialogTab = 'dirs' | 'workspace' | 'skills' | 'subagents'

const TAB_DEFS: ReadonlyArray<{ id: DialogTab; label: string }> = [
  { id: 'dirs', label: '目录' },
  { id: 'workspace', label: '配置' },
  { id: 'skills', label: '技能' },
  { id: 'subagents', label: '子智能体' },
]

const FEATURE_LABEL: Record<'profile' | 'multiProject', string> = {
  profile: '工作区配置',
  multiProject: '多目录',
}

/** The feature flags as the host reports them. */
interface FeatureState {
  profile: boolean
  multiProject: boolean
  revision: number | null
}

/** The profile half's client face, resolved by the caller (Remote may be absent). */
export interface ProfileBridge {
  /** `ctx.remote.workspaceProfile`, or `undefined` when no Gateway is mounted. */
  getRemote(): any
  /** The client locale service. */
  locale: any
}

/** The dialog's injected face. */
export interface WorkspaceDialogProps {
  /** The workspace whose 「…」 menu was clicked. */
  workspace: ClientWorkspaceView
  api: SpacesApi
  workspaces: ClientWorkspacesService
  profile: ProfileBridge
  /** Close the dialog. */
  onClose(): void
}

/** A small state dot for the module menu rows (读懂优先于颜色, §2.4.5 — the label carries the words). */
function StateDot(props: { on: boolean }): ReactNode {
  return createElement('span', {
    'aria-hidden': 'true',
    style: {
      display: 'inline-block',
      width: 8,
      height: 8,
      borderRadius: 8,
      flex: 'none',
      background: props.on ? 'var(--dsw-alias-label-secondary, #61666b)' : 'transparent',
      border: props.on ? 'none' : '1.5px solid var(--dsw-alias-label-tertiary, #81858c)',
    },
  })
}

/**
 * The manage-dialog body.
 * @param props - the workspace, the dirs API, the workspaces service, the profile bridge, and the close callback.
 */
export function WorkspaceDialog(props: WorkspaceDialogProps): ReactNode {
  const { workspace, api, workspaces, profile, onClose } = props
  const [dirs, setDirs] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // When true the in-page folder picker replaces the 目录 tab body.
  const [picking, setPicking] = useState(false)
  const [tab, setTab] = useState<DialogTab>('dirs')
  const [features, setFeatures] = useState<FeatureState | null>(null)
  const [moduleMenuOpen, setModuleMenuOpen] = useState(false)

  // Memoized: `getRemote()` may build a fresh face per call (test fakes do),
  // and an unstable `remote` identity would re-fire the features effect below
  // on every render — a load → setState → render → reload loop.
  const remote = useMemo(() => profile.getRemote(), [profile])

  const refresh = async (): Promise<void> => {
    try {
      setDirs(await api.getDirs(workspace.workspaceId))
      setError(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  useEffect(() => { void refresh() }, [api, workspace.workspaceId])

  // Read the feature switches once per dialog open; the module menu re-reads
  // after every write. `features()` is always-on host-side, so this answers
  // even with both halves off.
  useEffect(() => {
    if (remote === undefined || remote === null) return undefined
    let alive = true
    void (async () => {
      try {
        const value = unwrap(await remote.features())
        if (alive) setFeatures({ profile: value.profile !== false, multiProject: value.multiProject !== false, revision: value.revision ?? null })
      } catch {
        if (alive) setFeatures(null)
      }
    })()
    return () => { alive = false }
  }, [remote])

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

  /** Flip one module switch through the volatile row config (live, no restart). */
  const toggleFeature = async (feature: 'profile' | 'multiProject'): Promise<void> => {
    if (remote === undefined || remote === null || features === null) return
    setBusy(true)
    setError(null)
    try {
      const result = unwrap(await remote.setFeature({
        feature,
        enabled: !features[feature],
        expectedRevision: features.revision,
      }))
      if (result?.saved === true && result.features) {
        window.dispatchEvent(new Event('dsh-workplace-pro:features'))
        setFeatures({
          profile: result.features.profile !== false,
          multiProject: result.features.multiProject !== false,
          revision: result.features.revision ?? result.revision ?? null,
        })
      } else {
        setError(result?.message ?? '模块开关保存失败')
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setBusy(false)
    }
  }

  /** A disabled module's tab body: a notice, never a broken panel. */
  const disabledNotice = (feature: 'profile' | 'multiProject'): ReactNode => (
    <div className="dsh-cxp-dialog-empty" data-dsh-codex-project-feature-off={feature}>
      「{FEATURE_LABEL[feature]}」模块已停用。可在右上角 ⋯ 菜单重新开启；已保存的配置不会丢失。
    </div>
  )

  const moduleMenuItems = useMemo(() => (['multiProject', 'profile'] as const).map((feature) => ({
    id: feature,
    label: `${FEATURE_LABEL[feature]}：${features?.[feature] === false ? '已停用' : '已启用'}`,
    icon: <StateDot on={features?.[feature] !== false} />,
  })), [features])

  const profilePanel = (controlledTab: 'workspace' | 'skills' | 'subagents'): ReactNode => {
    if (features !== null && features.profile === false) return disabledNotice('profile')
    if (remote === undefined || remote === null) {
      return <div className="dsh-cxp-dialog-empty">Remote 通道不可用，无法读取工作区配置。</div>
    }
    return createElement(SectionBoundary, {
      children: createElement(WorkspaceCompositionSection, {
        remote,
        locale: profile.locale,
        validateRoute: (provider: string, model: string, reasoningEffort?: string) =>
          remote.validateRoute({ provider, model, reasoningEffort }),
        fixedWorkspaceId: workspace.workspaceId,
        controlledTab,
      }),
    })
  }

  const dirsTab = (): ReactNode => {
    if (features !== null && features.multiProject === false) return disabledNotice('multiProject')
    return (
      <>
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
    )
  }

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
          <div className="dsh-cxp-dialog-headtext">
            <span className="dsh-cxp-dialog-title">{picking ? '选择附加可写目录' : '管理工作区'}</span>
            {!picking && (
              <span className="dsh-cxp-dialog-context" title={workspace.path}>{workspace.title} · {workspace.path}</span>
            )}
          </div>
          <span style={{ flex: 1 }} />
          {!picking && (
            <Menu
              open={moduleMenuOpen}
              anchor={(
                <button
                  type="button"
                  className="dsh-cxp-icon-btn"
                  data-dsh-codex-project-module-menu
                  title="模块"
                  aria-label="模块开关"
                  aria-haspopup="menu"
                  aria-expanded={moduleMenuOpen}
                  disabled={features === null || busy}
                  onClick={() => { setModuleMenuOpen(value => !value) }}
                >
                  <IconEllipsisOutlineRegular />
                </button>
              )}
              items={moduleMenuItems}
              onSelect={(id) => {
                setModuleMenuOpen(false)
                void toggleFeature(id as 'profile' | 'multiProject')
              }}
              onClose={() => { setModuleMenuOpen(false) }}
              align="end"
              side="bottom"
              portal
              dense
              className="dsh-cxp-module-menu"
            />
          )}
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
        {!picking && (
          <div className="dsh-cxp-dialog-tabs">
            {createElement(SectionTabs, {
              tabs: TAB_DEFS.map(def => ({ id: def.id, label: def.label })),
              activeId: tab,
              onSelect: (next: string) => setTab(next as DialogTab),
            })}
          </div>
        )}
        <div className={`dsh-cxp-dialog-body${picking ? ' dsh-cxp-dialog-picking' : ''}`}>
          {error !== null && <div className="dsh-cxp-panel-error" role="alert">操作失败：{error}</div>}
          {picking ? (
            <FolderPicker
              api={api}
              initialPath={workspace.path}
              onPick={(picked) => { void addPickedDirectory(picked) }}
              onCancel={() => setPicking(false)}
            />
          ) : (
            <>
              <div style={{ display: tab === 'dirs' ? undefined : 'none' }}>{dirsTab()}</div>
              {/* The profile panels stay mounted across tab switches (display,
                  not unmount): their snapshot, drafts and skill rows are kept. */}
              <div style={{ display: tab === 'dirs' ? 'none' : undefined }}>
                {profilePanel(tab === 'dirs' ? 'workspace' : tab)}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
