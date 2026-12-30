import { createPortal } from 'react-dom'
import { useCaseView, type CaseDashboardData, type HearingList, type caseViews } from './project-cases.ts'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button, IconCompareSplitOutlineRegular, IconEllipsisOutlineRegular, IconFlatListOutlineRegular, IconFolderOpenOutlineRegular, IconPlusOutlineRegular, IconSettingsOutlineRegular, IconWorkspaceTreeOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ProjectBoardChange, ProjectBoardFolder, ProjectBoardSnapshot, ProjectModelRoute, ProjectTask, ProjectTaskState, ProjectWorkbench } from '../project-board-types.ts'
import { WORKSPACE_ROOT_FOLDER, projectTaskSyncKey } from '../project-board-types.ts'
import type { createProjectBoardApi } from './api.ts'
import type { ClientSlotRegistration, ClientSlotsService, ClientWorkspacesService, ClientWorkspaceView } from './context.ts'
import type { SplitLayout } from './folder-session-split.tsx'
import type { FolderSessionNavigation } from './folder-sessions.tsx'
import { guarded } from './guarded.tsx'
import { isPathInside, resolvePath, samePath } from './paths.ts'
import { ProjectFolderIcon } from './project-folder-icon.tsx'
import { OverviewIcon } from './overview-icon.tsx'
import { mountWorkspaceView } from './workspace-view.tsx'
import { ProjectModeButtons } from './project-directory-settings.tsx'
import { Select } from './profile/index.js'
import { HandoffModal } from './handoff-modal.tsx'
import { Block, projectPages, WorkbenchDateField, WorkbenchSync, WorkbenchEditor, WorkbenchPages, taskTitle, today, type AgendaItem, type ProjectEditor, type ProjectPage } from './project-workbench.tsx'

const panel = 'dsh-workplace-pro/project-board'
export type ProjectBoardVariant = 'panel' | 'embedded'
export const projectFolderStorageKey = (workspaceId: string) => `${panel}:${workspaceId}:folder`
const states: { id: ProjectTaskState; label: string }[] = [
  { id: 'todo', label: '待开始' }, { id: 'active', label: '进行中' }, { id: 'review', label: '待验收' }, { id: 'done', label: '已完成' },
]

const emptyStore = { subscribe: () => () => {}, getSnapshot: () => undefined }
type SessionsSnapshot = { byId: Record<string, { displayTitle?: string; updatedAt?: number; running?: boolean; cwd?: string; retainedBy?: { mainView?: number } } | undefined> }
interface SessionList { getSnapshot(): SessionsSnapshot; subscribe(listener: () => void): () => void }

interface OverviewTarget { workspaceId: string; path: string; sequence: number }
interface OverviewNavigation {
  getSnapshot(): OverviewTarget | undefined
  subscribe(listener: () => void): () => void
  consume(target: OverviewTarget): void
}

interface Services {
  cases?: ReturnType<typeof caseViews>
  insertCaseDraft?(sessionId: string, prompt: string): boolean
  api: ReturnType<typeof createProjectBoardApi>
  workspaces: ClientWorkspacesService['list']
  sessions?: SessionList
  status?: FolderSessionNavigation['status']
  openSession(id: string): void
  unlinkSession?(workspaceId: string, path: string, id: string): Promise<void>
  openChild?(child: NonNullable<ProjectTask['child']>): void
  openFile?(workspace: ClientWorkspaceView, project: ProjectBoardFolder, path: string, signal: AbortSignal): Promise<void>
  renderFiles?(workspace: ClientWorkspaceView, project: ProjectBoardFolder, openFile: (path: string) => void): ReactNode
  cancelPreview?(): void
  manageWorkspace?(workspace: ClientWorkspaceView, returnFocus?: HTMLElement): void
  /** 一级入口：直接以项目会话列表唤起双列面板（`secondaryId` 可强制指定右栏）。 */
  openSplit?(workspaceId: string, path: string, sessions: { id: string; title: string }[], currentId: string,
    options?: { secondaryId?: string | null }): void
  /** 跨会话交接：把源会话交接成同项目的新会话（弹窗提交，草稿与打开由宿主侧接管）。 */
  handoffSession?(workspaceId: string, path: string, input: {
    sourceSessionId: string
    title?: string
    route?: ProjectModelRoute
    note?: string
    saveFile?: boolean
    autoSend?: boolean
  }): Promise<{ sessionId: string; title?: string; draftPrompt?: string; handoffFile?: string }>
}

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : String(error) }
function taskKey(task: ProjectTask): string { return JSON.stringify([task.teamRoot, task.id]) }
function getSavedWorkspace(): string { try { return localStorage.getItem(panel) ?? '' } catch { return '' } }
function folderLabel(folder: string): string { return folder === WORKSPACE_ROOT_FOLDER ? '根目录' : folder }
function savedProjectPage(id: string): ProjectPage {
  try {
    const saved = localStorage.getItem(`${panel}:${id}:page`)
    if (saved === 'sessions-files') return 'sessions'
    if (saved === 'calendar' || saved === 'tasks') return 'schedule-tasks'
    if (saved === 'workpaper') return saved
    return projectPages.find(row => row[0] === saved)?.[0] ?? 'command'
  } catch { return 'command' }
}
function canUpdateTask(task: ProjectTask) {
  return !task.hearingId && task.source === 'manual' && !task.implicit && /^[a-zA-Z0-9_-]{8,95}$/.test(task.id)
}
function countTasks(tasks: ProjectTask[]): Record<ProjectTaskState, number> {
  const counts: Record<ProjectTaskState, number> = {
    todo: 0, active: 0, waiting: 0, review: 0, done: 0, blocked: 0, interrupted: 0, cancelled: 0,
  }
  for (const task of tasks) if (!task.implicit) counts[task.state]++
  return counts
}

export function projectForPath(folders: ProjectBoardFolder[], path: string): ProjectBoardFolder | undefined {
  let closest: ProjectBoardFolder | undefined
  for (const folder of folders) {
    if (samePath(folder.path, path)) return folder
    if (!folder.missing && isPathInside(folder.path, path)
      && (!closest || folder.path.length > closest.path.length)) closest = folder
  }
  return closest
}

/** 会话与项目的绑定关系：只认项目成员表，不按会话工作目录猜测。 */
function boundProjectFor(snapshot: ProjectBoardSnapshot | undefined, sessionId: string | undefined): ProjectBoardFolder | undefined {
  if (!snapshot || !sessionId) return undefined
  return snapshot.folders.find(project => project.members.includes(sessionId))
}

function ProjectGridIcon() {
  return <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
  </svg>
}

function ChevronDownIcon() {
  return <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

function ProjectPageTabs({ page, busy, onChange, linked }: { linked: boolean; page: ProjectPage; busy: boolean; onChange(page: ProjectPage): void }) {
  const navRef = useRef<HTMLElement>(null)
  const [indicator, setIndicator] = useState<{ left: number; width: number; animated: boolean } | undefined>(undefined)

  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const measure = (animated: boolean) => {
      const active = nav.querySelector<HTMLButtonElement>('button[aria-current="page"]')
      if (!active || active.offsetWidth === 0) {
        setIndicator(undefined)
        return
      }
      setIndicator(prev => {
        const left = active.offsetLeft
        const width = active.offsetWidth
        if (prev && prev.left === left && prev.width === width) return prev
        return { left, width, animated: animated && Boolean(prev) }
      })
    }
    measure(true)
    nav.querySelector<HTMLButtonElement>('button[aria-current="page"]')?.scrollIntoView?.({ block:'nearest', inline:'nearest' })
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => measure(false))
    observer.observe(nav)
    return () => observer.disconnect()
  }, [page, linked])

  return <nav ref={navRef} aria-label="项目页面" className="dsh-wp-work-tabs"
    data-indicator={indicator ? 'ready' : undefined}>
    {(linked ? [projectPages[0], ['workpaper','底稿'] as const, ...projectPages.slice(1)] : projectPages).map(([id, label]) => <button key={id} type="button" aria-current={id === page ? 'page' : undefined}
      disabled={busy} onClick={() => onChange(id)}>{label}</button>)}
    {indicator && <span aria-hidden="true" className="dsh-wp-work-tab-indicator"
      data-animated={indicator.animated ? 'true' : undefined}
      style={{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }} />}
  </nav>
}

function ProjectBoard({ services, navigation, sessionId, variant }: {
  services: Services; navigation: OverviewNavigation; sessionId?: string; variant: ProjectBoardVariant
}): ReactNode {
  const { workspaces } = services
  const Library = useCaseView(services.cases)
  const registry = useSyncExternalStore(useCallback(fn => workspaces.subscribe(fn), [workspaces]), useCallback(() => workspaces.getSnapshot(), [workspaces]))
  const sessionStore = services.sessions ?? emptyStore
  const sessions = useSyncExternalStore(useCallback(fn => sessionStore.subscribe(fn), [sessionStore]), useCallback(() => sessionStore.getSnapshot(), [sessionStore]))?.byId
  const request = useSyncExternalStore(navigation.subscribe, navigation.getSnapshot)
  const [selection, setSelection] = useState<{ workspaceId: string; target?: OverviewTarget }>()
  const [savedWorkspace] = useState(getSavedWorkspace)
  const [menuOpen, setMenuOpen] = useState(false)
  const moreButton = useRef<HTMLButtonElement>(null)
  const activeFromStore = Object.entries(sessions ?? {}).find(([, item]) => (item?.retainedBy?.mainView ?? 0) > 0)?.[0]
  const active = sessionId ?? activeFromStore
  const prevActiveRef = useRef(active)
  useEffect(() => {
    if (active === prevActiveRef.current) return
    prevActiveRef.current = active
    if (active) setSelection(undefined)
  }, [active])
  const selectedWorkspace = registry.items.find(row => row.workspaceId === (request?.workspaceId ?? selection?.workspaceId))
  const workspace = selectedWorkspace ?? (request ? undefined : registry.items.find(row => active && row.sessionIds?.includes(active))
    ?? registry.items.find(row => row.workspaceId === savedWorkspace) ?? registry.items[0])
  const currentWorkspaceId = workspace?.workspaceId
  const target = request ?? selection?.target
  const projectTarget = target?.workspaceId === currentWorkspaceId ? target : undefined
  useEffect(() => {
    if (!request || !selectedWorkspace) return
    setSelection({ workspaceId: request.workspaceId, target: request })
    setMenuOpen(false)
    navigation.consume(request)
  }, [navigation, request, selectedWorkspace])
  useEffect(() => {
    if (currentWorkspaceId) try { localStorage.setItem(panel, currentWorkspaceId) } catch { /* browser storage is optional */ }
  }, [currentWorkspaceId])
  // 左栏「工作区总览」是全局面板：保留 76px 页标题区与红绿灯净空；
  // 会话内「工作区」标签嵌在对话视图里，不再重复页标题。
  const titlebar = variant === 'panel' && <header className="dsh-wp-board-titlebar">
    <h1>工作区总览</h1>
  </header>
  if (!workspace) {
    return <section className="dsh-wp-board" aria-label="工作区总览" data-variant={variant}>
      {titlebar}
      <div className="dsh-wp-board-empty"><IconWorkspaceTreeOutlineRegular size={24} /><p>暂无工作区</p>{Library && <Library />}</div>
    </section>
  }
  const workspaceSelect = <Select className="dsh-wp-board-select dsh-wp-board-crumb-ws" listClassName="dsh-wp-board-options"
    style={{ height: 32, borderRadius: 7, paddingLeft: 8, paddingRight: 6 }}
    aria-label="切换工作区" title={workspace.title} value={workspace.workspaceId} onChange={(event: { target: { value: string } }) => {
      if (event.target.value !== workspace.workspaceId) {
        services.cancelPreview?.()
        setSelection({ workspaceId: event.target.value })
      }
    }}>
    {registry.items.map(row => <option key={row.workspaceId} value={row.workspaceId} title={row.title}>{row.title}</option>)}
  </Select>
  const workspaceMore = services.manageWorkspace && <Menu open={menuOpen} onClose={() => setMenuOpen(false)} align="end" portal
    anchor={<Button ref={moreButton} type="button" size="sm" variant="ghost" className="dsh-wp-board-more"
      aria-label="工作区更多操作" title="工作区更多操作" aria-haspopup="menu" aria-expanded={menuOpen}
      onClick={() => setMenuOpen(open => !open)}><IconEllipsisOutlineRegular /></Button>}
    items={[{ id: 'manage', label: '管理工作区', icon: <IconSettingsOutlineRegular size={16} /> }]}
    onSelect={() => {
      setMenuOpen(false)
      services.manageWorkspace?.(workspace, moreButton.current ?? undefined)
    }} />
  return <section className="dsh-wp-board" aria-label="工作区总览" data-variant={variant}>
    {titlebar}
    <WorkspaceBoard key={`${workspace.workspaceId}:${projectTarget?.sequence ?? 0}`}
      workspace={workspace} sessions={sessions} services={services} targetPath={projectTarget?.path}
      activeSessionId={active} variant={variant}
      workspaceSelect={workspaceSelect} workspaceMore={workspaceMore} />
  </section>
}

function WorkspaceBoard({ workspace, sessions, services, targetPath, activeSessionId, variant, workspaceSelect, workspaceMore }: {
  workspace: ClientWorkspaceView; sessions?: SessionsSnapshot['byId']; services: Services; targetPath?: string
  activeSessionId?: string; variant: ProjectBoardVariant; workspaceSelect: ReactNode; workspaceMore: ReactNode
}): ReactNode {
  const { api, openSession, openChild } = services
  const { workspaceId } = workspace
  const [data, setData] = useState<ProjectBoardSnapshot>()
  const folderStorageKey = projectFolderStorageKey(workspaceId)
  const [folder, setFolder] = useState<string | undefined>(() => {
    if (targetPath !== undefined) return undefined
    try { return localStorage.getItem(folderStorageKey) ?? '' } catch { return '' }
  })
  const [mode, setMode] = useState<'bind' | 'lead' | 'reattach'>()
  const [member, setMember] = useState('')
  const [strict, setStrict] = useState(false)
  const [roleKeys, setRoleKeys] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [readError, setReadError] = useState<string>()
  const [actionError, setActionError] = useState<string>()
  const [statusMessage, setStatusMessage] = useState<string>()
  const [editor, setEditor] = useState<ProjectEditor>()
  const [syncing, setSyncing] = useState<{ id: string; title: string; date?: string; item: 'task' | 'event'; teamRoot?: string }>()
  const [candidate, setCandidate] = useState('')
  /** 交接弹窗的源会话；`undefined` 即关闭。 */
  const [handoffSource, setHandoffSource] = useState<{ id: string; title: string }>()
  const [registerOpen, setRegisterOpen] = useState(false)
  const registerForm = useRef<HTMLFormElement>(null)
  const [taskFilter, setTaskFilter] = useState<ProjectTaskState | 'all'>('all')
  const [taskScope, setTaskScope] = useState<'tasks' | 'pending'>('tasks')
  const [calendarDate, setCalendarDate] = useState(today)
  const preview = useRef<AbortController>(undefined)
  const [pageState, setPage] = useState<{ id: string; page: ProjectPage }>()
  const [loaded, setLoaded] = useState<{ id: string; value?: ProjectWorkbench; error?: string }>()
  const [reload, setReload] = useState(0)
  const mounted = useRef(true)
  const mutation = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  const formTrigger = useRef<HTMLButtonElement | null>(null)
  const projectList = useRef<HTMLUListElement>(null)
  const [leadMenuOpen, setLeadMenuOpen] = useState(false)
  const leadMenuAnchor = useRef<HTMLButtonElement>(null)
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const projectMenuRef = useRef<HTMLDivElement>(null)
  const followedSessionRef = useRef<string | undefined>(undefined)
  const bindAttemptRef = useRef<string | undefined>(undefined)
  const statusesStore = services.status ?? emptyStore
  const statuses = useSyncExternalStore(useCallback(fn => statusesStore.subscribe(fn), [statusesStore]), useCallback(() => statusesStore.getSnapshot(), [statusesStore]))
  const locatingTarget = folder === undefined && targetPath !== undefined && !samePath(workspace.path, targetPath)
  const requestedProject = locatingTarget && data ? projectForPath(data.folders, targetPath) : undefined
  const requestedFolder = requestedProject?.folder
  const activeSessionInWorkspace = activeSessionId !== undefined && (workspace.sessionIds ?? []).includes(activeSessionId)
  const activeSessionCwd = activeSessionId ? sessions?.[activeSessionId]?.cwd : undefined
  const boundProject = targetPath === undefined && activeSessionInWorkspace ? boundProjectFor(data, activeSessionId) : undefined
  // 会话内点击「工作区」时，未绑定项目的会话不进入任意项目：
  // 只有会话目录确实位于唯一项目内时才自动绑定；工作区根目录的会话不归入任何项目。
  // 其余未绑定情况显示绑定提示，由用户明确选择。
  const requiresSessionBinding = variant === 'embedded' && targetPath === undefined && activeSessionInWorkspace
    && data?.settings?.mode === 'multiple' && boundProject === undefined
  const soleProject = data?.settings?.mode === 'multiple' && data.folders.length === 1 ? data.folders[0] : undefined
  const autoBindProject = requiresSessionBinding && soleProject && activeSessionCwd !== undefined
    && (samePath(soleProject.path, activeSessionCwd) || isPathInside(soleProject.path, activeSessionCwd))
    ? soleProject : undefined
  const autoProject = targetPath === undefined && activeSessionInWorkspace
    && followedSessionRef.current !== activeSessionId ? boundProjectFor(data, activeSessionId) : undefined
  const current = requestedProject ?? autoProject ?? (requiresSessionBinding ? undefined : data?.folders.find(item => item.folder === folder))
    ?? (requiresSessionBinding || data?.settings?.mode === 'multiple' ? undefined : data?.folders[0])
  const currentFolder = current?.folder ?? folder ?? ''
  const projectId = current?.projectId
  const CaseView = useCaseView(services.cases)
  const [associationHost, setAssociationHost] = useState<HTMLSpanElement | null>(null)
  const [caseHeader, setCaseHeader] = useState<{ key:string; binding?:string; name?:string; role?:string; stage?:string }>()
  const [caseDash, setCaseDash] = useState<{ key: string; data: CaseDashboardData }>()
  const [caseMenuOpen, setCaseMenuOpen] = useState(false)
  const caseMenuAnchor = useRef<HTMLButtonElement>(null)
  const [unlink, setUnlink] = useState<{key:string; count:number}>()
  const [hearing, setHearing] = useState<{key:string; list:HearingList}>()
  const [savingHearing, setSavingHearing] = useState(false)
  const scopeKey = JSON.stringify([workspaceId,projectId,activeSessionId,variant])
  const linked = !!CaseView && !current?.missing && caseHeader?.key === scopeKey
  const activeDash = linked && caseDash?.key === scopeKey && caseDash.data.binding === caseHeader?.binding ? caseDash.data : undefined
  const activeTaskScope = activeDash ? taskScope : 'tasks'
  const handleCaseDashboard = useCallback((data?: CaseDashboardData) => {
    setCaseDash(previous => {
      if (!data) return previous?.key === scopeKey ? undefined : previous
      return { key: scopeKey, data }
    })
  }, [scopeKey])
  const savedPage = projectId && pageState?.id === projectId ? pageState.page
    : projectId && targetPath === undefined && data?.settings?.mode !== 'single' ? savedProjectPage(projectId) : 'command'
  const page = savedPage === 'workpaper' && !linked ? 'command' : savedPage
  const detail = projectId === loaded?.id ? loaded?.value : undefined
  const detailError = projectId === loaded?.id ? loaded?.error : undefined
  const changePage = (next: ProjectPage) => {
    if (projectId === undefined) return
    preview.current?.abort()
    setSyncing(undefined)
    setEditor(undefined)
    setMode(undefined)
    setActionError(undefined)
    setStatusMessage(undefined)
    if (next !== page) setTaskFilter('all')
    setPage({ id: projectId, page: next })
    try { localStorage.setItem(`${panel}:${projectId}:page`, next) } catch { /* 可在无浏览器存储时浏览 */ }
  }
  const unavailable = useMemo(() => new Set(data?.folders.flatMap(project => project.members)), [data])
  const sessionName = (id: string) => sessions?.[id]?.displayTitle?.trim() || id
  // 写入滴答/日历的名称：任务标题优先，其次会话标题；两者都没有时不允许同步，避免把会话 id 写出去。
  const syncTitle = (task: ProjectTask) => task.title?.trim() || (task.sessionId ? sessions?.[task.sessionId]?.displayTitle?.trim() ?? '' : '')
  const closeRegister = () => {
    setRegisterOpen(false)
    setCandidate('')
    setActionError(undefined)
  }
  const selectFolder = (name: string) => {
    preview.current?.abort()
    setSyncing(undefined)
    setFolder(name)
    setTaskFilter('all')
    setTaskScope('tasks')
    setCalendarDate(today())
    setMode(undefined)
    setEditor(undefined)
    setStatusMessage(undefined)
    setActionError(undefined)
    setProjectMenuOpen(false)
    setRegisterOpen(false)
    try { localStorage.setItem(folderStorageKey, name) } catch { /* browser storage is optional */ }
  }
  const openForm = (nextMode: NonNullable<typeof mode>, trigger?: HTMLButtonElement) => {
    formTrigger.current = trigger ?? null
    setEditor(undefined)
    setMode(nextMode)
    setActionError(undefined)
  }
  /** 将当前会话绑定到指定项目（仅会话内「工作区」视图会调用）。 */
  const bindSessionTo = async (project: ProjectBoardFolder) => {
    if (mutation.current || activeSessionId === undefined || !activeSessionInWorkspace) return
    mutation.current = true
    setBusy(true)
    setActionError(undefined)
    try {
      await api.change(workspaceId, project.path, { action: 'bind', sessionId: activeSessionId })
      if (!mounted.current) return
      followedSessionRef.current = activeSessionId
      setFolder(project.folder)
      setTaskFilter('all')
      setMode(undefined)
      setEditor(undefined)
      setProjectMenuOpen(false)
      setRegisterOpen(false)
      try { localStorage.setItem(folderStorageKey, project.folder) } catch { /* browser storage is optional */ }
      setReload(value => value + 1)
    } catch (reason) {
      if (mounted.current) setActionError(errorMessage(reason))
    } finally {
      mutation.current = false
      if (mounted.current) setBusy(false)
    }
  }

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    if (!projectMenuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && projectMenuRef.current?.contains(target)) return
      setProjectMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProjectMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [projectMenuOpen])
  useEffect(() => {
    if (!registerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        setRegisterOpen(false)
        setCandidate('')
        setActionError(undefined)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [registerOpen, busy])
  useEffect(() => {
    if (requestedFolder === undefined) return
    setFolder(requestedFolder)
    try { localStorage.setItem(folderStorageKey, requestedFolder) } catch { /* browser storage is optional */ }
    projectList.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [folderStorageKey, requestedFolder])
  useEffect(() => {
    if (targetPath !== undefined || !data || !activeSessionId || !activeSessionInWorkspace
        || followedSessionRef.current === activeSessionId) return
    const bound = boundProjectFor(data, activeSessionId)
    if (!bound) return
    followedSessionRef.current = activeSessionId
    setFolder(bound.folder)
    setTaskFilter('all')
    setMode(undefined)
    setEditor(undefined)
    setProjectMenuOpen(false)
    setRegisterOpen(false)
    try { localStorage.setItem(folderStorageKey, bound.folder) } catch { /* browser storage is optional */ }
  }, [data, activeSessionId, activeSessionInWorkspace, targetPath, folderStorageKey])
  useEffect(() => {
    if (!autoBindProject || !activeSessionId) return
    const attempt = `${workspaceId}:${activeSessionId}:${autoBindProject.folder}`
    if (bindAttemptRef.current === attempt) return
    bindAttemptRef.current = attempt
    void bindSessionTo(autoBindProject)
  }, [activeSessionId, autoBindProject?.folder, autoBindProject?.path, workspaceId])
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    const read = async () => {
      try {
        const snapshot = await api.read(workspaceId, currentFolder, false)
        if (active && !mutation.current) { setData(snapshot); setReadError(undefined) }
      } catch (error) {
        if (active) { setReadError(errorMessage(error)); setData(undefined) }
      } finally {
        if (active) timer = setTimeout(read, 3000)
      }
    }
    void read()
    return () => { active = false; clearTimeout(timer) }
  }, [api, workspaceId, currentFolder, reload])
  useEffect(() => {
    if (mode) form.current?.querySelector<HTMLElement>('[required], [aria-haspopup="listbox"]')?.focus()
  }, [mode])
  useEffect(() => {
    if (registerOpen) registerForm.current?.querySelector<HTMLElement>('[aria-haspopup="listbox"]')?.focus()
  }, [registerOpen])
  useEffect(() => {
    if (!projectId || current?.missing || page === 'files') return
    let active = true
    void api.detail(workspaceId, projectId).then(value => {
      if (active) setLoaded({ id: projectId, value })
    }, error => {
      if (active) setLoaded({ id: projectId, error: errorMessage(error) })
    })
    return () => { active = false }
  }, [api, workspaceId, projectId, page, reload, current?.missing])

  const change = async (action: ProjectBoardChange | { action: 'unlink'; sessionId: string }) => {
    if (mutation.current || !current) return false
    mutation.current = true
    setBusy(true)
    setActionError(undefined)
    setStatusMessage(undefined)
    try {
      let result: Awaited<ReturnType<typeof api.change>> = {}
      if (action.action === 'unlink') {
        if (!services.unlinkSession) return false
        await services.unlinkSession(workspaceId, current.path, action.sessionId)
      } else {
        result = await api.change(workspaceId, current.path, action)
      }
      if (!mounted.current) return false
      const orchestration = result.orchestration
      if (orchestration) setData(snapshot => snapshot && ({
        ...snapshot, folders: snapshot.folders.map(folder => folder.path === current.path ? { ...folder, ...orchestration } : folder),
      }))
      setMode(undefined)
      setEditor(undefined)
      if (result.folder !== undefined) selectFolder(result.folder)
      if (action.action === 'sync-calendar') setStatusMessage('已同步到目标日历')
      if (action.action === 'sync-dida') setStatusMessage('已同步到滴答清单')
      if (result.sessionId) openSession(result.sessionId)
      return true
    } catch (error) {
      if (mounted.current) setActionError(errorMessage(error))
      return false
    } finally {
      mutation.current = false
      if (mounted.current) { setBusy(false); setReload(value => value + 1) }
    }
  }

  const setup = async (path: string, action: Extract<ProjectBoardChange, { action: 'register-project' | 'configure' }>) => {
    if (mutation.current) return
    mutation.current = true
    setBusy(true)
    setActionError(undefined)
    try {
      const result = await api.change(workspaceId, path, action)
      if (result.folder !== undefined) selectFolder(result.folder)
      if (action.action === 'configure') setPage(undefined)
      setCandidate('')
      setRegisterOpen(false)
      setReload(value => value + 1)
    } catch (reason) { setActionError(errorMessage(reason)) }
    finally { mutation.current = false; setBusy(false) }
  }
  const settings = data?.settings
  const choosingMode = settings?.mode === null
  const canRegister = settings?.mode === 'multiple'
  const registerButton = canRegister && <button type="button" className="dsh-wp-board-crumb-icon"
    aria-label="登记项目" title="登记项目" aria-expanded={registerOpen} disabled={busy}
    onClick={() => {
      setRegisterOpen(open => {
        const next = !open
        if (next) {
          setProjectMenuOpen(false)
          setDrawerOpen(false)
        }
        return next
      })
      setCandidate('')
      setActionError(undefined)
    }}>
    <IconPlusOutlineRegular size={16} />
  </button>
  const registerControl = canRegister && registerOpen && <form ref={registerForm} className="dsh-wp-board-form"
    aria-label="登记项目" onSubmit={event => { event.preventDefault(); if (candidate) void setup(candidate, { action: 'register-project' }) }}>
    {settings.candidates.length ? <>
      <div className="dsh-wp-board-field">一级子文件夹
        <Select className="dsh-wp-board-select" listClassName="dsh-wp-board-options" aria-label="选择项目文件夹" value={candidate}
          disabled={busy} onChange={(event: { target: { value: string } }) => setCandidate(event.target.value)}>
          <option value="">选择项目文件夹</option>
          {settings.candidates.map(option => <option value={option.path} key={option.folder}>{option.folder}</option>)}
        </Select>
      </div>
      <div className="dsh-wp-board-actions dsh-wp-board-form-actions">
        <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={closeRegister}>取消</Button>
        <Button type="submit" size="sm" variant="primary" disabled={busy || !candidate}>设为项目</Button>
      </div>
    </> : <div className="dsh-wp-board-register-empty">
      <span className="dsh-wp-board-meta">暂无可登记的一级子文件夹。</span>
      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={closeRegister}>关闭</Button>
    </div>}
  </form>
  const renderSimpleHeader = () => <><header className="dsh-wp-split-header dsh-wp-board-header">
    <div className="dsh-wp-board-breadcrumb">{workspaceSelect}</div>
    <div className="dsh-wp-board-header-actions">{workspaceMore}</div>
  </header>
    {CaseView && !readError && <div className="dsh-wp-board-inner"><CaseView workspaceId={workspaceId} /></div>}
  </>
  if (data && requiresSessionBinding) {
    const sole = data.folders.length === 1 ? data.folders[0] : undefined
    return <>
      {renderSimpleHeader()}
      <div className="dsh-wp-board-inner dsh-wp-board-project-body">
        <div className="dsh-wp-board-projects-heading dsh-wp-board-index-heading"><h3>当前会话尚未绑定项目</h3>{registerButton}</div>
        {registerControl}
        <section className="dsh-wp-board-bind-prompt" aria-label="绑定项目" aria-live="polite">
          <p>{busy && sole
            ? `正在将当前会话绑定到「${folderLabel(sole.folder)}」…`
            : autoBindProject
              ? `当前会话位于项目「${folderLabel(autoBindProject.folder)}」的目录内，正在确认绑定。`
              : data.folders.length > 1
                ? '该工作区有多个项目，请选择一个项目，将当前会话绑定到该项目。'
                : '当前会话尚未绑定项目，请选择要绑定的项目。'}</p>
          {data.folders.length > 0 ? <ul className="dsh-wp-board-project-list dsh-wp-board-project-index" aria-label="绑定项目">
            {data.folders.map(project => {
              const name = folderLabel(project.folder)
              return <li key={project.projectId ?? project.folder}>
                <button type="button" disabled={busy} aria-label={`将当前会话绑定到 ${name}`} onClick={() => { void bindSessionTo(project) }}>
                  <ProjectFolderIcon />
                  <span className="dsh-wp-board-project-name" title={project.folder === WORKSPACE_ROOT_FOLDER ? project.path : project.folder}>{name}</span>
                  <span className="dsh-wp-board-meta">绑定</span>
                  {project.missing && <span className="dsh-wp-board-meta">目录待关联</span>}
                </button>
              </li>
            })}
          </ul> : <p className="dsh-wp-board-meta">工作区里暂时没有项目，请先登记项目文件夹。</p>}
          {actionError && <p role="alert">{actionError}</p>}
        </section>
      </div>
    </>
  }
  if (choosingMode) return <>
    {renderSimpleHeader()}
    <div className="dsh-wp-board-inner dsh-wp-board-project-body">
      <h3>选择工作区项目模式</h3>
      <ProjectModeButtons value={null} busy={busy} select={mode => void setup(workspace.path, { action: 'configure', mode })} />
      {actionError && <p role="alert">{actionError}</p>}
    </div>
  </>
  if (data && settings?.mode === 'multiple' && !current) return <>
    {renderSimpleHeader()}
    <div className="dsh-wp-board-inner dsh-wp-board-project-body">
      <div className="dsh-wp-board-projects-heading dsh-wp-board-index-heading"><h3>项目</h3>{registerButton}</div>
      {registerControl}
      {data.folders.length > 0 ? <ul className="dsh-wp-board-project-list dsh-wp-board-project-index" aria-label="项目文件夹">
        {data.folders.map(project => <li key={project.projectId ?? project.folder}>
          <button type="button" disabled={busy} onClick={() => selectFolder(project.folder)}>
            <ProjectFolderIcon /><span className="dsh-wp-board-project-name" title={project.folder}>{project.folder}</span>
            {project.missing && <span className="dsh-wp-board-meta">目录待关联</span>}
          </button>
        </li>)}
      </ul> : <p className="dsh-wp-board-meta">工作区里暂无项目文件夹</p>}
      {actionError && <p role="alert">{actionError}</p>}
    </div>
  </>
  if (!data || !current) return <>
    {renderSimpleHeader()}
    <div className="dsh-wp-board-empty" role={readError ? 'alert' : 'status'}>
      {data && !readError && <IconWorkspaceTreeOutlineRegular size={24} />}
      <p>{readError || (data ? '工作区里暂无项目文件夹' : '正在读取项目…')}</p>
    </div>
  </>
  const choices = mode === 'lead' ? current.members : (workspace.sessionIds ?? []).filter(id => !unavailable.has(id))
  const liveList = linked && hearing?.key===scopeKey && hearing.list.binding===caseHeader.binding ? hearing.list : undefined
  // 仅供工作台展示，不落入项目任务库或第三方同步队列。
  const hearingRows: ProjectTask[] = (liveList?.items ?? []).map(item=>({
    id:'casebench:'+liveList!.binding+':'+item.id, hearingId:item.id, title:item.title,
    state:item.done?'done':'todo', source:'manual',
    dueDate:typeof item.due==='string' && /^\d{4}-\d{2}-\d{2}$/.test(item.due) ? item.due : undefined,
  }))
  const tasks = [...current.tasks.filter(task => !task.implicit), ...hearingRows]
  const toggleHearing = async (task: ProjectTask, done:boolean) => {
    if (!liveList || !task.hearingId || savingHearing) return
    setSavingHearing(true)
    setActionError(undefined)
    try { await liveList.update(task.hearingId, done) }
    catch (error) { setActionError(errorMessage(error)) }
    finally { setSavingHearing(false) }
  }
  const counts = countTasks(tasks)
  const visibleTasks = taskFilter === 'all' ? tasks : tasks.filter(task => task.state === taskFilter)
  const taskSyncResults = new Map<string, { targets: Set<string>; latestError?: string }>()
  for (const result of detail?.syncResults ?? []) {
    const summary = taskSyncResults.get(result.item) ?? { targets: new Set<string>(), latestError: result.ok ? undefined : result.message }
    if (result.ok) summary.targets.add(result.method === 'calendar' ? 'Apple 日历' : '滴答清单')
    taskSyncResults.set(result.item, summary)
  }
  const sessionRuntimes = new Map(tasks.flatMap(task => task.sessionId && task.runtimeProvider ? [[task.sessionId, task.runtimeProvider] as const] : []))
  const lead = current.lead
  const leadRuntime = lead ? statuses?.get(lead) : undefined
  const leadStatus = leadRuntime?.pendingInteraction !== undefined ? '待处理'
    : leadRuntime?.running || (lead && sessions?.[lead]?.running) ? '运行中' : undefined
  const configureLead = (id?: string, trigger?: HTMLButtonElement) => {
    setMember(id ?? '')
    setStrict(current.strictRoles)
    setRoleKeys(current.roleKeys?.filter(key => data.roles.some(role => role.key === key)) ?? data.roles.map(role => role.key))
    openForm('lead', trigger)
  }
  const leadMeta = [current.teamEnabled && '官方 Team 已启用', current.strictRoles && '限工作区角色'].filter(Boolean).join(' · ')
  const notice = actionError || readError || current.teamError
  const editTask = (task?: ProjectTask) => { setMode(undefined); setSyncing(undefined); setEditor({ kind: 'task', id: task?.id ?? crypto.randomUUID(), task }) }
  const editEvent = (event?: AgendaItem, date?: string) => { setMode(undefined); setSyncing(undefined); setEditor({ kind: 'event', id: event?.id ?? crypto.randomUUID(), event, date }) }
  const openProjectFile = (path: string) => {
    preview.current?.abort()
    const controller = new AbortController()
    preview.current = controller
    void services.openFile?.(workspace, current, path, controller.signal).catch(reason => {
      if (!controller.signal.aborted) setActionError(errorMessage(reason))
    })
  }
  const openTask = (task: ProjectTask) => {
    try {
      if (task.child && services.openChild) services.openChild(task.child)
      else if (task.sessionId && current.members.includes(task.sessionId)) openSession(task.sessionId)
    } catch (error) { setActionError(errorMessage(error)) }
  }
  const newSession = <Button type="button" variant="primary" size="sm" icon={<IconPlusOutlineRegular />}
    disabled={busy || !data.canCreate} onClick={() => void change({ action: 'new-session' })}>新建会话</Button>
  // 双列一级入口：左取主会话（无主会话时取当前/第一个会话），右沿用上次记忆或「空白新建态」。
  const openSplitPanel = (left?: string, options?: { secondaryId?: string | null }) => {
    const openSplit = services.openSplit
    const [fallback] = current.members
    if (openSplit === undefined || fallback === undefined) return
    const preferred = left ?? lead ?? fallback
    const first = current.members.includes(preferred) ? preferred : fallback
    openSplit(workspaceId, current.path,
      current.members.map(id => ({ id, title: sessionName(id) })), first, options)
  }
  const compareSession = (id: string) => {
    // 「右栏对照」：主会话（或该行之外的第一条会话）作左，该行会话强制作右。
    const left = lead !== undefined && lead !== id ? lead : current.members.find(member => member !== id)
    openSplitPanel(left ?? id, { secondaryId: left === undefined ? null : id })
  }
  /** 交接：打开弹窗（宿主没接交接或目录待关联时不提供入口）。 */
  const startHandoff = services.handoffSession === undefined || current.missing
    ? undefined
    : (id: string) => { setHandoffSource({ id, title: sessionName(id) }) }
  const splitButton = services.openSplit !== undefined && current.members.length > 0 &&
    <Button type="button" variant="outline" size="sm" className="dsh-wp-board-split"
      icon={<IconCompareSplitOutlineRegular size={14} />} disabled={busy}
      title="左右对照两个项目会话" onClick={() => openSplitPanel()}>双列对话</Button>
  const leadControl = lead ? <Menu open={leadMenuOpen} onClose={() => setLeadMenuOpen(false)} align="end" portal dense
    anchor={<Button ref={leadMenuAnchor} type="button" size="sm" variant="ghost" className="dsh-wp-board-more"
      aria-label="主会话更多操作" title="主会话更多操作" aria-haspopup="menu" aria-expanded={leadMenuOpen} disabled={busy}
      onClick={() => setLeadMenuOpen(open => !open)}><IconEllipsisOutlineRegular size={16} /></Button>}
    items={[
      { id: 'configure', label: '配置主会话' },
      ...(!current.teamEnabled ? [{ id: 'team', label: '启用官方 Team' }] : []),
    ]}
    onSelect={action => {
      setLeadMenuOpen(false)
      if (action === 'configure') configureLead(lead, leadMenuAnchor.current ?? undefined)
      if (action === 'team') void change({ action: 'enable-team' })
    }} /> : <Button type="button" size="sm" variant="outline" disabled={busy || current.members.length === 0}
      onClick={event => configureLead(lead, event.currentTarget)}>设置主会话</Button>
  const projectMeta = <>{current.members.length} 个项目会话{leadMeta ? ` · ${leadMeta}` : ''}</>
  const ordinaryPage = page === 'workpaper' ? null : (<WorkbenchPages key={projectId ?? currentFolder} page={page} detail={detail} detailError={detailError}
          tasks={tasks} lead={lead} leadStatus={leadStatus} busy={busy}
          leadMode={current.leadMode ?? 'work'}
          toggleLeadMode={() => void change({ action: 'configure-orchestration', leadMode: current.leadMode === 'lead' ? 'work' : 'lead' })}
          calendarDate={calendarDate} onCalendarDate={setCalendarDate}
          sessions={current.members.map(id => ({
            id, title: sessionName(id), updatedAt: sessions?.[id]?.updatedAt, runtimeProvider: sessionRuntimes.get(id),
          }))}
          configureLead={configureLead} unlinkSession={services.unlinkSession && settings?.mode === 'multiple'
            ? id => void change({ action: 'unlink', sessionId: id }) : undefined}
          sessionName={sessionName} openSession={openSession} openTask={openTask} change={change}
          compareSession={services.openSplit !== undefined ? compareSession : undefined}
          handoffSession={startHandoff}
          acceptTask={task => void change({ action: 'state', id: task.id, state: 'done', revision: task.revision, teamRoot: task.teamRoot })}
          changePage={changePage} editTask={editTask} canUpdateTask={canUpdateTask} editEvent={editEvent}
          editReview={() => { setMode(undefined); setSyncing(undefined); setEditor({ kind: 'review', id: crypto.randomUUID() }) }}
          leadControl={leadControl}
          projectMeta={projectMeta}
          splitButton={splitButton}
          newSession={newSession}
          caseDashboard={activeDash}
          openCasePending={activeDash ? () => { setTaskScope('pending'); changePage('schedule-tasks') } : undefined}
          syncEvent={item => { setEditor(undefined); setSyncing({ ...item, item: 'event' }) }}
          openFile={services.openFile ? path => openProjectFile(resolvePath(current.path, path)) : undefined}
          files={page === 'files' ? services.renderFiles?.(workspace, current, openProjectFile) : undefined}
          sessionActions={<div className="dsh-wp-board-actions">
            {activeDash?.openIssues && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={activeDash.openIssues}>引用当前争点</Button>}
            {settings?.mode !== 'single' && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={event => {
              setMember(''); openForm('bind', event.currentTarget)
            }}>关联会话</Button>}
            {newSession}
          </div>}
          newEvent={<Button type="button" size="sm" variant="primary" disabled={busy} icon={<IconPlusOutlineRegular />}
            onClick={() => editEvent(undefined, calendarDate)}>新建日程</Button>}
          taskList={page === 'schedule-tasks' && <Block
            title={activeDash ? undefined : '项目任务'}
            header={activeDash ? <div className="dsh-wp-work-scope" role="group" aria-label="任务范围">
              <button type="button" aria-pressed={activeTaskScope === 'tasks'} onClick={() => setTaskScope('tasks')}>项目任务</button>
              <button type="button" aria-pressed={activeTaskScope === 'pending'} onClick={() => setTaskScope('pending')}>
                案件待核{activeDash.pendingOpenCount > 0 ? ` (${activeDash.pendingOpenCount})` : ''}
              </button>
            </div> : undefined}
            button={activeTaskScope === 'tasks' ? <Button type="button" size="sm" variant="primary"
              disabled={busy || !projectId || editor?.kind === 'task'} icon={<IconPlusOutlineRegular />}
              onClick={() => editTask()}>新建任务</Button> : undefined}>
        {activeTaskScope === 'pending' && activeDash ? (
          activeDash.pendingItems.length === 0 ? <p className="dsh-wp-work-empty">暂无待核事项。</p> :
          <div className="dsh-wp-work-pending-list" aria-label="案件待核清单">
            {activeDash.pendingItems.map(item => {
              const done = Boolean(item.done)
              return <div key={`pend:${item.id}`} className="dsh-wp-work-pending-item">
                {activeDash.togglePending && <input type="checkbox" className="dsh-wp-work-pending-check"
                  checked={done} disabled={busy} aria-label={done ? `恢复待核：${item.title}` : `完成待核：${item.title}`}
                  onChange={event => void activeDash.togglePending?.(item.id, event.target.checked)} />}
                <div className="dsh-wp-work-pending-copy">
                  <span className="dsh-wp-work-pending-full" data-done={done || undefined}>{item.title}</span>
                  <div className="dsh-wp-work-dispatch-meta">
                    <span className="dsh-wp-state-pill" data-task-state={done ? 'done' : 'review'}>{done ? '已完成' : '待核'}</span>
                    {item.issueRef && <span className="dsh-wp-run-badge">{item.issueRef}</span>}
                    {item.due && <span className="dsh-wp-board-meta">{item.due.slice(0, 10)} 到期</span>}
                  </div>
                </div>
              </div>
            })}
          </div>
        ) : <>
        {tasks.length > 0 && <section className="dsh-wp-board-progress">
          <div className="dsh-wp-board-progress-heading"><h4>完成进度</h4><span><strong>{counts.done}</strong> / {tasks.length}</span></div>
          <progress aria-label="任务完成进度" value={counts.done} max={tasks.length} />
          {(counts.active > 0 || counts.review > 0) && <div className="dsh-wp-board-progress-meta dsh-wp-board-meta">
            {counts.active > 0 && <span data-task-state="active">{counts.active} 项进行中</span>}
            {counts.review > 0 && <span data-task-state="review">{counts.review} 项待验收</span>}
          </div>}
        </section>}
        {tasks.length > 0 && <div className="dsh-wp-work-scope" role="group" aria-label="任务状态筛选">
          <button type="button" aria-pressed={taskFilter === 'all'} onClick={() => setTaskFilter('all')}>全部</button>
          {states.map(state => <button type="button" key={state.id} aria-pressed={taskFilter === state.id}
            onClick={() => setTaskFilter(state.id)}>{state.label}</button>)}
        </div>}
        {tasks.length === 0 ? <div className="dsh-wp-board-empty">
          <IconFlatListOutlineRegular size={24} /><p>暂无项目任务。可新建任务来跟进项目事项。</p>
        </div> : !visibleTasks.length ? <p className="dsh-wp-work-empty">当前状态下暂无任务</p> : <div className="dsh-wp-board-table-scroll"><table className="dsh-wp-board-table">
          <thead><tr><th scope="col">任务</th><th className="dsh-wp-board-model-column" scope="col">模型</th>
            <th className="dsh-wp-board-due-column" scope="col">到期日</th><th className="dsh-wp-board-state-column" scope="col">状态</th>
            <th className="dsh-wp-board-sync-column" scope="col">同步</th></tr></thead>
          <tbody>{visibleTasks.map(task => {
            const id = task.sessionId
            const status = id ? statuses?.get(id) : undefined
            const name = taskTitle(task, sessionName)
            const sync = taskSyncResults.get(projectTaskSyncKey(task))
            const source = !!task.hearingId ? '庭审准备 · '+task.hearingId : task.source === 'team' ? '官方 Team' : task.source === 'delegated' ? '主会话交办' : '手动任务'
            const runtime = status?.pendingInteraction !== undefined ? '待处理' : status?.running ? '运行中' : undefined
            const launch = task.hearingId ? liveList?.visit : task.child && openChild ? () => openChild(task.child!) : id && current.members.includes(id) ? () => openSession(id) : undefined
            const taskStates = !!task.hearingId ? states.filter(item=>item.id==='todo'||item.id==='done') : task.source === 'team' ? states.filter(item => item.id === 'review' || item.id === 'done') : states
            const canChange = !task.decisionGate?.required && (task.source !== 'team' || task.state === 'review' || task.state === 'done')
            return <tr key={taskKey(task)}><td>
              {launch ? <button className="dsh-wp-board-task" type="button" onClick={() => { try { launch() } catch (error) { setActionError(errorMessage(error)) } }}>{name}</button>
                : <span className="dsh-wp-board-task-name">{name}</span>}
              <div className="dsh-wp-board-meta dsh-wp-board-task-meta">
                {[source, runtime ?? (task.source === 'team' && !id ? '待分派' : undefined)].filter(Boolean).join(' · ')}
                {task.model && <span className="dsh-wp-board-model-inline"> · {task.model}</span>}
                {task.dueDate && <time className="dsh-wp-board-due-inline" dateTime={task.dueDate}>到期 {task.dueDate}</time>}
              </div>
              {task.error && <div className="dsh-wp-board-task-error">{task.error}</div>}
              {canUpdateTask(task) && <div className="dsh-wp-board-actions dsh-wp-work-task-actions">
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => editTask(task)}>编辑</Button>
                {(!launch || task.error) && <Button type="button" size="sm" variant="ghost" disabled={busy || !data.canCreate}
                  onClick={() => void change({ action: 'start-task', id: task.id })}>{task.error ? '恢复会话' : '创建会话'}</Button>}
              </div>}
            </td><td className="dsh-wp-board-model-column">{task.model || '—'}</td>
            <td className="dsh-wp-board-due-column">{task.implicit || !!task.hearingId || task.source === 'team'
              ? task.dueDate ? <time dateTime={task.dueDate}>{task.dueDate}</time> : '—'
              : <WorkbenchDateField compact label={`到期日 ${name}`} value={task.dueDate ?? ''} required={false} disabled={busy}
                change={dueDate => void change({ action: 'set-task-due', id: task.id, dueDate })} />}</td>
            <td className="dsh-wp-board-state-column">
              <div className="dsh-wp-board-state" data-task-state={task.state}>{canChange ? <Select className="dsh-wp-board-select dsh-wp-board-state-select"
                listClassName="dsh-wp-board-options" aria-label={`${name}的任务状态`} value={task.state} disabled={busy || (!!task.hearingId && savingHearing)}
                onChange={(event: { target: { value: ProjectTaskState } }) => !!task.hearingId ? void toggleHearing(task,event.target.value==='done') : void change({ action: 'state', id: task.id, state: event.target.value, revision: task.revision, teamRoot: task.teamRoot })}>
                {taskStates.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </Select> : <span className="dsh-wp-board-state-label">{states.find(item => item.id === task.state)?.label}</span>}</div>
            </td><td className="dsh-wp-board-sync-column">
              {!!task.hearingId ? <span className="dsh-wp-board-meta">随底稿</span> :
              <button type="button" className="dsh-wp-work-quiet" disabled={busy || !syncTitle(task)}
                aria-label={`同步任务 ${name}`} onClick={() => {
                  setEditor(undefined); setSyncing({ ...task, title: syncTitle(task), date: task.dueDate, item: 'task' })
                }}>同步…</button>}
              {sync && sync.targets.size > 0 && <span className="dsh-wp-board-meta dsh-wp-work-sync-target">{[...sync.targets].join('、')}</span>}
              {sync?.latestError && <span className="dsh-wp-board-meta dsh-wp-work-sync-target" title={sync.latestError}>上次同步失败</span>}
            </td></tr>
          })}</tbody>
        </table></div>}
        </>}
        </Block>} />)
  const projectActions = settings?.mode !== 'single' && <>
    {data.folders.length > 0 && <button type="button" className="dsh-wp-board-crumb-icon"
      aria-label="全部项目进度" title="全部项目进度" aria-pressed={drawerOpen} disabled={busy}
      onClick={() => {
        setDrawerOpen(open => {
          const next = !open
          if (next) setRegisterOpen(false)
          return next
        })
      }}>
      <ProjectGridIcon />
    </button>}
    {registerButton}
  </>
  const paper = linked && page === 'workpaper'
  const sameCaseName = Boolean(linked && caseHeader?.name && caseHeader.name.trim() === folderLabel(current.folder).trim())
  const caseIdentityLabel = linked && caseHeader?.name
    ? (sameCaseName ? `${caseHeader.role} · ${caseHeader.stage}` : `${caseHeader.name} · ${caseHeader.role} · ${caseHeader.stage}`)
    : ''
  return <>
    <header className="dsh-wp-split-header dsh-wp-board-header">
      <div className="dsh-wp-board-breadcrumb">
        {workspaceSelect}
        {settings?.mode !== 'single' && <>
          <span className="dsh-wp-board-slash" aria-hidden="true">/</span>
          <div ref={projectMenuRef} className="dsh-wp-board-crumb-project-wrap">
            <button type="button" className="dsh-wp-board-crumb-project"
              aria-label="切换项目" aria-haspopup="menu" aria-expanded={projectMenuOpen} disabled={busy}
              onClick={() => {
                setProjectMenuOpen(open => {
                  const next = !open
                  if (next) setRegisterOpen(false)
                  return next
                })
              }}>
              <IconFolderOpenOutlineRegular size={16} />
              <span className="dsh-wp-board-project-name" title={current.folder === WORKSPACE_ROOT_FOLDER ? current.path : current.folder}>
                {folderLabel(current.folder)}
              </span>
              {counts.review > 0 && <span className="dsh-wp-board-crumb-dot" data-task-state="review" title={`${counts.review} 项待验收`} />}
              <ChevronDownIcon />
            </button>
            {projectMenuOpen && <div className="dsh-wp-board-project-menu" role="menu" aria-label="项目文件夹">
              <ul ref={projectList} className="dsh-wp-board-project-list">
                {data.folders.map(project => {
                  const projectCounts = project === current ? counts : countTasks(project.tasks)
                  const total = Object.values(projectCounts).reduce((sum, count) => sum + count, 0)
                  return <li key={project.projectId ?? project.folder}><button type="button" disabled={busy} aria-pressed={project.folder === currentFolder}
                    data-subdirectory={project.folder !== WORKSPACE_ROOT_FOLDER || undefined} onClick={() => selectFolder(project.folder)}>
                    <ProjectFolderIcon size={14} />
                    <span className="dsh-wp-board-project-label">
                      <span className="dsh-wp-board-project-name" title={project.folder === WORKSPACE_ROOT_FOLDER ? project.path : project.folder}>
                        <span className="dsh-wp-board-project-name-text">{folderLabel(project.folder)}</span>
                      </span>
                      {project.missing && <span className="dsh-wp-board-meta">目录待关联</span>}
                      {projectCounts.review > 0 && <span className="dsh-wp-board-project-review dsh-wp-board-meta" data-task-state="review">{projectCounts.review} 项待验收</span>}
                    </span>
                    {total > 0 && <span className="dsh-wp-board-meta dsh-wp-board-ratio" aria-label={`已完成 ${projectCounts.done} 项，共 ${total} 项`}>
                      {projectCounts.done}/{total}
                    </span>}
                  </button></li>
                })}
              </ul>
            </div>}
          </div>
        </>}
      </div>
      {linked && caseHeader.name && <div className="dsh-wp-paper-identity">
        <Menu open={caseMenuOpen} onClose={() => setCaseMenuOpen(false)} align="end" portal dense
          anchor={<button ref={caseMenuAnchor} type="button" className="dsh-wp-paper-identity-btn"
            aria-label="案件管理" title={caseHeader.name} aria-haspopup="menu" aria-expanded={caseMenuOpen}
            disabled={savingHearing || busy} onClick={() => setCaseMenuOpen(open => !open)}>
            <span className="dsh-wp-paper-identity-text">{caseIdentityLabel}</span>
            <ChevronDownIcon />
          </button>}
          items={[
            ...(activeDash?.openSwitchCase ? [{ id: 'switch', label: '更换案件' }] : []),
            { id: 'unlink', label: '解除关联' },
          ]}
          onSelect={action => {
            setCaseMenuOpen(false)
            if (action === 'switch') activeDash?.openSwitchCase?.()
            if (action === 'unlink') setUnlink(last => ({ key: scopeKey, count: (last?.count ?? 0) + 1 }))
          }} />
      </div>}
      <div className="dsh-wp-board-header-actions">
        {CaseView && projectId && !current.missing && <span className="dsh-wp-association-host" ref={setAssociationHost} />}
        {projectActions}
        {current.missing && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={event => {
          setMember(''); openForm('reattach', event.currentTarget)
        }}>重新关联目录</Button>}
        {workspaceMore}
      </div>
    </header>
    {drawerOpen && settings?.mode !== 'single' && <section className="dsh-wp-board-project-drawer" aria-label="全部项目进度">
      {data.folders.map(project => {
        const projectCounts = project === current ? counts : countTasks(project.tasks)
        const total = Object.values(projectCounts).reduce((sum, count) => sum + count, 0)
        return <button key={project.projectId ?? project.folder} type="button" className="dsh-wp-board-drawer-card"
          disabled={busy} aria-pressed={project.folder === currentFolder} onClick={() => selectFolder(project.folder)}>
          <div className="dsh-wp-board-drawer-head">
            <span className="dsh-wp-board-drawer-title">
              <ProjectFolderIcon size={14} />
              <span className="dsh-wp-board-project-name" title={project.folder === WORKSPACE_ROOT_FOLDER ? project.path : project.folder}>
                {folderLabel(project.folder)}
              </span>
            </span>
            {total > 0 && <span className="dsh-wp-board-meta dsh-wp-board-ratio">{projectCounts.done}/{total}</span>}
          </div>
          <span className={projectCounts.review > 0 ? 'dsh-wp-board-project-review dsh-wp-board-meta' : 'dsh-wp-board-meta'}
            data-task-state={projectCounts.review > 0 ? 'review' : undefined}>
            {project.missing ? '目录待关联' : projectCounts.review > 0 ? `${projectCounts.review} 项待验收` : `${project.members.length} 个会话`}
          </span>
        </button>
      })}
    </section>}
    {canRegister && registerOpen && <div className="dsh-wp-board-register-bar">{registerControl}</div>}
    <div className="dsh-wp-board-content" data-paper={paper || undefined}>
      {!current.missing && <div className="dsh-wp-board-project-header dsh-wp-board-tabs-bar">
        <div className="dsh-wp-board-inner dsh-wp-board-tabs-inner">
          <ProjectPageTabs linked={linked} page={page} busy={busy} onChange={changePage} />
        </div>
      </div>}
      <div className="dsh-wp-board-inner dsh-wp-board-project-body">
        {notice && <p role="alert" className="dsh-wp-board-notice">{notice}</p>}
        {statusMessage && <p role="status" className="dsh-wp-board-meta">{statusMessage}</p>}
        {locatingTarget && !requestedProject && <p role="status" className="dsh-wp-board-meta">找不到该文件夹对应的项目，已显示列表中的第一个项目。</p>}
        {current.missing && !mode && <p className="dsh-wp-work-empty">原目录暂时不可用。重新关联同一工作区内的目录后，可以继续处理该项目。</p>}
        {editor && <div className="dsh-wp-work-modal-backdrop" onClick={event => { if (event.target === event.currentTarget && !busy) setEditor(undefined) }}>
          <WorkbenchEditor key={`${projectId}:${editor.id}`} editor={editor} members={current.members} sessionName={sessionName}
            busy={busy} onSave={action => void change(action)} onClose={() => setEditor(undefined)} />
        </div>}
        {handoffSource && services.handoffSession && <div className="dsh-wp-work-modal-backdrop"
          onClick={event => { if (event.target === event.currentTarget) setHandoffSource(undefined) }}>
          <HandoffModal key={`${projectId}:${handoffSource.id}`} api={api} workspaceId={workspaceId}
            folder={currentFolder} path={current.path} source={handoffSource} handoff={services.handoffSession}
            close={() => setHandoffSource(undefined)}
            done={() => { setHandoffSource(undefined); setReload(value => value + 1) }} />
        </div>}
        {mode && <div className="dsh-wp-work-modal-backdrop" onClick={event => { if (event.target === event.currentTarget && !busy) { setMode(undefined); setActionError(undefined); formTrigger.current?.focus() } }}>
          <form ref={form} className="dsh-wp-board-form dsh-wp-work-modal-card" aria-label={mode === 'reattach' ? '重新关联目录' : mode === 'bind' ? '关联会话' : '配置主会话'} onSubmit={event => {
          event.preventDefault()
          if (mode === 'reattach' && projectId && member) void change({ action: 'reattach', projectId, destination: member })
          if (mode === 'bind' && choices.includes(member)) void change({ action: 'bind', sessionId: member })
          if (mode === 'lead' && choices.includes(member)) void change({ action: 'lead', sessionId: member, strictRoles: strict, ...(strict ? { roleKeys } : {}) })
        }}>
          {mode === 'reattach' ? <div className="dsh-wp-board-fields">
            <div className="dsh-wp-board-field">新目录
              <Select className="dsh-wp-board-select" listClassName="dsh-wp-board-options" aria-label="选择新目录" value={member}
                disabled={busy} onChange={(event: { target: { value: string } }) => setMember(event.target.value)}>
                <option value="">选择当前工作区的目录</option>
                {(settings?.candidates ?? data.folders.filter(item => !item.missing && item.folder !== WORKSPACE_ROOT_FOLDER)).map(item =>
                  <option key={item.folder} value={item.path}>{folderLabel(item.folder)}</option>)}
              </Select>
            </div>
          </div> : <>
            <div className="dsh-wp-board-field">{mode === 'lead' ? '主会话' : '关联会话'}
              <Select className="dsh-wp-board-select" listClassName="dsh-wp-board-options" aria-label="选择会话" value={member} disabled={busy} onChange={(event: { target: { value: string } }) => setMember(event.target.value)}>
                <option value="">选择会话</option>
                {choices.map(id => <option key={id} value={id}>{sessionName(id)}</option>)}
              </Select>
            </div>
            {mode === 'lead' && data.canRestrict && <label className="dsh-wp-board-check"><input type="checkbox" checked={strict} onChange={event => setStrict(event.target.checked)} disabled={busy} />仅通过工作区角色派遣</label>}
            {mode === 'lead' && strict && <fieldset className="dsh-wp-board-roles"><legend>允许的工作区角色</legend>
              {data.roles.length === 0 && <span>请先在工作区设置启用 DSH 子代理</span>}
              {data.roles.map(role => <label className="dsh-wp-board-check" key={role.key}><input type="checkbox" checked={roleKeys.includes(role.key)} disabled={busy}
                onChange={event => setRoleKeys(keys => event.target.checked ? [...keys, role.key] : keys.filter(key => key !== role.key))} />{role.name}</label>)}
            </fieldset>}
          </>}
          <div className="dsh-wp-board-actions dsh-wp-board-form-actions">
            <Button type="button" disabled={busy} variant="ghost" onClick={() => {
              setMode(undefined); setActionError(undefined); formTrigger.current?.focus()
            }}>取消</Button>
            <Button type="submit" disabled={busy || (mode === 'reattach' ? !member : !choices.includes(member) || (mode === 'lead' && strict && roleKeys.length === 0))} variant="primary">保存</Button>
          </div>
        </form>
        </div>}
        {syncing && projectId && <div className="dsh-wp-work-modal-backdrop" onClick={event => { if (event.target === event.currentTarget && !busy) setSyncing(undefined) }}>
          <WorkbenchSync key={JSON.stringify([syncing.item, syncing.teamRoot, syncing.id])} item={syncing}
            api={api} scope={{ workspaceId, projectId }} busy={busy} close={() => setSyncing(undefined)} change={change}
            results={detail?.syncResults} />
        </div>}
        {!current.missing && (CaseView && projectId
          ? <CaseView key={scopeKey} panel={variant} workspaceId={workspaceId} projectId={projectId}
              sessionId={activeSessionInWorkspace ? activeSessionId : undefined} page={page}
              renderAssociation={(label, open, disabled) => associationHost && createPortal(
                <Button type="button" variant="ghost" size="sm" disabled={busy || disabled} onClick={open}>{label}</Button>,
                associationHost)}
              embeddedHeader picker={Select} unlinkRequest={unlink?.key===scopeKey ? unlink.count : 0}
              onHearing={list=>setHearing(list ? {key:scopeKey,list} : undefined)}
              onDashboard={handleCaseDashboard}
              onLinked={(value, identity) => setCaseHeader(previous => {
                if (!value) return previous?.key === scopeKey ? undefined : previous
                if (previous?.key === scopeKey && previous.binding === identity?.binding && previous.name === identity?.name && previous.role === identity?.role && previous.stage === identity?.stage) return previous
                return { key:scopeKey, ...identity }
              })}
              navigate={changePage} openFile={openProjectFile} insert={services.insertCaseDraft}>
              {ordinaryPage}
            </CaseView>
          : ordinaryPage)}
      </div>
    </div>
  </>
}

export function mountProjectBoard(slots: ClientSlotsService, layout: SplitLayout, services: Services) {
  let request: OverviewTarget | undefined
  let sequence = 0
  const listeners = new Set<() => void>()
  const publish = (next: OverviewTarget | undefined) => {
    request = next
    for (const listener of listeners) listener()
  }
  const navigation: OverviewNavigation = {
    getSnapshot: () => request,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    consume(target) { if (request === target) publish(undefined) },
  }
  const main = slots.inject('main', () => slots.register({ name: 'main', key: panel },
    () => guarded('工作区总览', <ProjectBoard services={services} navigation={navigation} variant="panel" />)))
  const nav = slots.inject('sidebar.panellist', () => slots.register({ name: 'sidebar.panellist', id: panel, order: 30, label: () => '工作区总览' } satisfies ClientSlotRegistration,
    OverviewIcon))
  // 「工作区」作为主会话区域的左侧标签页（与对话/轨迹/上下文/编队同一行），
  // 选中时直接在主区域渲染同一块总览，不往右侧会话头部塞图标。
  const workspaceView = mountWorkspaceView(slots, props =>
    guarded('工作区', <ProjectBoard services={services} navigation={navigation} variant="embedded" sessionId={props?.sessionId} />))
  return {
    show(workspaceId: string, path: string): void {
      services.cancelPreview?.()
      publish({ workspaceId, path, sequence: ++sequence })
      layout.selectPanel(panel)
    },
    dispose(): void {
      if (layout.panelInfo.getSnapshot().activePanelId === panel) layout.selectPanel(null)
      services.cancelPreview?.()
      nav(); main(); workspaceView()
      request = undefined
      listeners.clear()
    },
  }
}
