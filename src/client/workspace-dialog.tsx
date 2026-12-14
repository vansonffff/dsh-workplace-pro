/**
 * The 管理工作区 dialog: the unified workspace-configuration surface of
 * dsh-workplace-pro (merged 2026-10).
 *
 * 项目与目录管理项目模式和附加可写目录，规则与技能承接工作区配置，
 * 编排与执行器管理项目策略及工作区专家模板。
 *
 * 模块开关位于插件设置页。停用模块的 tab 显示提示，已保存的数据保留。
 *
 * Face: the plugin's own popup (rendered into `document.body`, closed by
 * Escape / outside click / the close button). The profile panels keep their
 * own overlay dialogs (子代理编辑 / 注入预览) on top of this one.
 * @module dsh-workplace-pro/client/workspace-dialog
 */

import { createElement, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, IconCloseOutlineRegular, IconPlusOutlineRegular, IconTrashOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'

import type { createProjectBoardApi, SpacesApi } from './api.ts'
import type { ClientWorkspacesService, ClientWorkspaceView } from './context.ts'
import { workspaceRecordId } from './context.ts'
import { ProjectDirectorySettings } from './project-directory-settings.tsx'
import { ProjectOrchestrationSettings } from './project-orchestration-settings.tsx'
import { FolderPicker } from './folder-picker.tsx'
import { basename, samePath } from './paths.ts'
import {
  SectionBoundary,
  SectionTabs,
  WorkspaceCompositionSection,
  unwrap,
} from './profile/index.js'

type DialogTab = 'dirs' | 'rules' | 'orchestration'

const TAB_DEFS: ReadonlyArray<{ id: DialogTab; label: string }> = [
  { id: 'dirs', label: '项目与目录' },
  { id: 'rules', label: '规则与技能' },
  { id: 'orchestration', label: '编排与多智能体' },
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
  projectApi?: ReturnType<typeof createProjectBoardApi>
  workspaces: ClientWorkspacesService
  profile: ProfileBridge
  /** Close the dialog. */
  onClose(): void
}

/**
 * The manage-dialog body.
 * @param props - the workspace, the dirs API, the workspaces service, the profile bridge, and the close callback.
 */
export function WorkspaceDialog(props: WorkspaceDialogProps): ReactNode {
  const { workspace, api, workspaces, profile, onClose } = props
  // Host routes key their writes on the record id; resolve it through the
  // tolerant reader so a renamed wire field cannot turn a save into a bare 400.
  const workspaceId = workspaceRecordId(workspace)
  const [dirs, setDirs] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // When true the in-page folder picker replaces the 目录 tab body.
  const [picking, setPicking] = useState(false)
  const [tab, setTab] = useState<DialogTab>('dirs')
  const [projectModeRevision, setProjectModeRevision] = useState(0)
  const [orchestrationVisited, setOrchestrationVisited] = useState(false)
  const [features, setFeatures] = useState<FeatureState | null>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const tabsWrapRef = useRef<HTMLDivElement>(null)
  const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number; animated: boolean } | undefined>(undefined)
  useEffect(() => { closeButton.current?.focus({ preventScroll: true }) }, [])
  useLayoutEffect(() => {
    if (picking) return
    const host = tabsWrapRef.current
    if (!host) return
    const measure = (animated: boolean) => {
      const list = host.querySelector<HTMLElement>('[role="tablist"]')
      const active = host.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      if (!list || !active || active.offsetWidth === 0) {
        setTabIndicator(undefined)
        return
      }
      const hostRect = host.getBoundingClientRect()
      const activeRect = active.getBoundingClientRect()
      const left = activeRect.left - hostRect.left
      const width = activeRect.width
      setTabIndicator(prev => {
        if (prev && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.width - width) < 0.5) return prev
        return { left, width, animated: animated && Boolean(prev) }
      })
    }
    measure(true)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => measure(false))
    observer.observe(host)
    return () => observer.disconnect()
  }, [tab, picking])

  // Memoized: `getRemote()` may build a fresh face per call (test fakes do),
  // and an unstable `remote` identity would re-fire the features effect below
  // on every render — a load → setState → render → reload loop.
  const remote = useMemo(() => profile.getRemote(), [profile])

  const refresh = async (): Promise<void> => {
    if (workspaceId === undefined) {
      setError('无法识别这个工作区的记录 ID，请关闭对话框后重新打开。')
      return
    }
    try {
      setDirs(await api.getDirs(workspaceId))
      setError(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  useEffect(() => { void refresh() }, [api, workspaceId])

  // 打开对话框时读取插件设置页保存的模块状态。 `features()` is always-on host-side, so this answers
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
    if (workspaceId === undefined) throw new Error('无法识别这个工作区的记录 ID，请关闭对话框后重新打开。')
    await api.setDirs(workspaceId, [...current, picked])
  })

  const removeDirectory = (root: string): Promise<void> => run(async () => {
    const current = dirs ?? []
    if (workspaceId === undefined) throw new Error('无法识别这个工作区的记录 ID，请关闭对话框后重新打开。')
    await api.setDirs(workspaceId, current.filter(candidate => !samePath(candidate, root)))
  })

  /** 停用模块仍保留工作区数据，在插件设置页可以重新开启。 */
  const disabledNotice = (feature: 'profile' | 'multiProject'): ReactNode => (
    <div className="dsh-wp-dialog-empty" data-dsh-workplace-feature-off={feature}>
      「{FEATURE_LABEL[feature]}」模块已停用。可在插件 → dsh-workplace-pro 的设置页面重新开启；已保存的配置不会丢失。
    </div>
  )

  const profilePanel = (controlledTab: 'rules' | 'subagents', active: boolean): ReactNode => {
    if (features !== null && features.profile === false) return disabledNotice('profile')
    if (remote === undefined || remote === null) {
      return <div className="dsh-wp-dialog-empty">Remote 通道不可用，无法读取工作区配置。</div>
    }
    return createElement(SectionBoundary, {
      children: createElement(WorkspaceCompositionSection, {
        remote,
        locale: profile.locale,
        validateRoute: (provider: string, model: string, reasoningEffort?: string) =>
          remote.validateRoute({ provider, model, reasoningEffort }),
        fixedWorkspaceId: workspaceId,
        controlledTab,
        active,
      }),
    })
  }

  const dirsTab = (): ReactNode => {
    if (features !== null && features.multiProject === false) return disabledNotice('multiProject')
    return (
      <>
        {dirs === null && <div className="dsh-wp-dialog-empty">加载中…</div>}

        {dirs !== null && (
          <div className="dsh-wp-dialog-content dsh-wp-settings-stack" aria-busy={busy}>
            <section className="dsh-wp-settings-group" aria-label="工作区与项目模式">
              <div className="dsh-wp-settings-group-head">
                <h4>工作区与项目模式</h4>
              </div>
              <div className="dsh-wp-settings-card">
                <div className="dsh-wp-primary-directory">
                  <div className="dsh-wp-root-info">
                    <span className="dsh-wp-root-label">{workspace.title} · 主目录</span>
                    <span className="dsh-wp-root-path">{workspace.path}</span>
                  </div>
                </div>
                {props.projectApi && <>
                  <div className="dsh-wp-settings-divider" />
                  <ProjectDirectorySettings api={props.projectApi} workspace={workspace}
                    onModeChanged={() => setProjectModeRevision(value => value + 1)} />
                </>}
              </div>
            </section>

            <section className="dsh-wp-settings-group" aria-label="附加可写目录">
              <div className="dsh-wp-settings-group-head">
                <h4>附加可写目录</h4>
                <Button variant="outline" size="sm" className="dsh-wp-dialog-add dsh-wp-dialog-add-compact" disabled={busy} onClick={() => setPicking(true)}>
                  <IconPlusOutlineRegular size={13} /> 添加附加目录
                </Button>
              </div>
              <div className="dsh-wp-settings-card">
                <span className="dsh-wp-settings-row-desc">当前工作区内的会话可读写这些目录。</span>
                {dirs.length > 0 && <div className="dsh-wp-dialog-rows">
                  {dirs.map(root => (
                    <div key={root} className="dsh-wp-dialog-row">
                      <div className="dsh-wp-root-info">
                        <span className="dsh-wp-root-label">{basename(root)}</span>
                        <span className="dsh-wp-root-path">{root}</span>
                      </div>
                      <button
                        type="button"
                        className="dsh-wp-icon-btn"
                        title="移除附加目录"
                        aria-label={`移除附加目录 ${basename(root)}`}
                        disabled={busy}
                        onClick={() => { void removeDirectory(root) }}
                      >
                        <IconTrashOutlineRegular />
                      </button>
                    </div>
                  ))}
                </div>}
                {busy && <div role="status" className="dsh-wp-dialog-hint">正在更新目录…</div>}
              </div>
            </section>
          </div>
        )}
      </>
    )
  }

  return (
    <div
      className="dsh-wp-dialog-overlay"
      data-dsh-workplace-dialog
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          if (picking) setPicking(false)
          else onClose()
        }
      }}
    >
      <div className="dsh-wp-dialog" role="dialog" aria-modal="true" aria-label={`管理工作区：${workspace.title}`}>
        <div className="dsh-wp-dialog-header">
          <div className="dsh-wp-dialog-headtext">
            <span className="dsh-wp-dialog-title">{picking ? '选择附加可写目录' : '管理工作区'}</span>
            {!picking && (
              <span className="dsh-wp-dialog-context" title={workspace.path}>{workspace.title} · {workspace.path}</span>
            )}
          </div>
          <span style={{ flex: 1 }} />
          <Button
            ref={closeButton}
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
          <div ref={tabsWrapRef} className="dsh-wp-dialog-tabs" data-indicator={tabIndicator ? 'ready' : undefined}>
            {createElement(SectionTabs, {
              tabs: TAB_DEFS.map(def => ({ id: def.id, label: def.label })),
              activeId: tab,
              onSelect: (next: string) => {
                setTab(next as DialogTab)
                if (next === 'orchestration') setOrchestrationVisited(true)
              },
            })}
            {tabIndicator && <span aria-hidden="true" className="dsh-wp-dialog-tab-indicator"
              data-animated={tabIndicator.animated ? 'true' : undefined}
              style={{ transform: `translateX(${tabIndicator.left}px)`, width: `${tabIndicator.width}px` }} />}
          </div>
        )}
        <div className={`dsh-wp-dialog-body${picking ? ' dsh-wp-dialog-picking' : ''}`}>
          {error !== null && <div className="dsh-wp-panel-error" role="alert">操作失败：{error}</div>}
          {picking ? (
            <FolderPicker
              api={api}
              initialPath={workspace.path}
              onPick={(picked) => { void addPickedDirectory(picked) }}
              onCancel={() => setPicking(false)}
            />
          ) : (
            <>
              <div role="tabpanel" id="workspace-profile-panel-dirs" aria-labelledby="workspace-profile-tab-dirs" hidden={tab !== 'dirs'}>
                {dirsTab()}
              </div>
              <div id={tab === 'orchestration' ? 'workspace-profile-panel-rules' : 'workspace-profile-panel-orchestration'} hidden />
              <div role="tabpanel" id={`workspace-profile-panel-${tab === 'orchestration' ? 'orchestration' : 'rules'}`}
                aria-labelledby={`workspace-profile-tab-${tab === 'orchestration' ? 'orchestration' : 'rules'}`} hidden={tab === 'dirs'}>
                <div className="dsh-wp-dialog-orchestration" hidden={tab !== 'orchestration'}>
                  {orchestrationVisited && (features?.multiProject === false ? disabledNotice('multiProject')
                    : props.projectApi ? <ProjectOrchestrationSettings key={projectModeRevision} api={props.projectApi} workspace={workspace} />
                      : <div className="dsh-wp-dialog-empty">项目编排服务不可用。</div>)}
                </div>
                <div className="dsh-wp-dialog-profile">
                  {profilePanel(tab === 'orchestration' ? 'subagents' : 'rules', tab === 'rules')}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
