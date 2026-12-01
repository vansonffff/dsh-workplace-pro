import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button, IconEllipsisOutlineRegular, IconFlatListOutlineRegular, IconPlusOutlineRegular, IconRightUpOutlineRegular, IconSettingsOutlineRegular, IconWorkspaceTreeOutlineRegular, Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ProjectBoardChange, ProjectBoardFolder, ProjectBoardSnapshot, ProjectTask, ProjectTaskState } from '../project-board-types.ts'
import { WORKSPACE_ROOT_FOLDER } from '../project-board-types.ts'
import type { createProjectBoardApi } from './api.ts'
import type { ClientSlotRegistration, ClientSlotsService, ClientWorkspacesService, ClientWorkspaceView } from './context.ts'
import type { SplitLayout } from './folder-session-split.tsx'
import type { FolderSessionNavigation } from './folder-sessions.tsx'
import { guarded } from './guarded.tsx'
import { isPathInside, samePath } from './paths.ts'
import { ProjectFolderIcon } from './project-folder-icon.tsx'
import { Select } from './profile/index.js'

const panel = 'dsh-workplace-pro/project-board'
const states: { id: ProjectTaskState; label: string }[] = [
  { id: 'todo', label: '待开始' }, { id: 'active', label: '进行中' }, { id: 'review', label: '待验收' }, { id: 'done', label: '已完成' },
]
const emptyStore = { subscribe: () => () => {}, getSnapshot: () => undefined }
type SessionsSnapshot = { byId: Record<string, { displayTitle?: string; retainedBy?: { mainView?: number } } | undefined> }
interface SessionList { getSnapshot(): SessionsSnapshot; subscribe(listener: () => void): () => void }

interface OverviewTarget { workspaceId: string; path: string; sequence: number }
interface OverviewNavigation {
  getSnapshot(): OverviewTarget | undefined
  subscribe(listener: () => void): () => void
  consume(target: OverviewTarget): void
}

interface Services {
  api: ReturnType<typeof createProjectBoardApi>
  workspaces: ClientWorkspacesService['list']
  sessions?: SessionList
  status?: FolderSessionNavigation['status']
  openSession(id: string): void
  openChild?(child: NonNullable<ProjectTask['child']>): void
  manageWorkspace?(workspace: ClientWorkspaceView, returnFocus?: HTMLElement): void
}

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : String(error) }
function taskKey(task: ProjectTask): string { return JSON.stringify([task.teamRoot, task.id]) }
function getSavedWorkspace(): string { try { return localStorage.getItem(panel) ?? '' } catch { return '' } }
function folderLabel(folder: string): string { return folder === WORKSPACE_ROOT_FOLDER ? '根目录' : folder }
function countTasks(tasks: ProjectTask[]): Record<ProjectTaskState, number> {
  const counts = { todo: 0, active: 0, review: 0, done: 0 }
  for (const task of tasks) counts[task.state]++
  return counts
}

function projectForPath(folders: ProjectBoardFolder[], path: string): ProjectBoardFolder | undefined {
  let closest: ProjectBoardFolder | undefined
  for (const folder of folders) {
    if (samePath(folder.path, path)) return folder
    if (folder.folder !== WORKSPACE_ROOT_FOLDER && isPathInside(folder.path, path)
      && (!closest || folder.path.length > closest.path.length)) closest = folder
  }
  return closest
}

function ProjectBoard({ services, navigation }: { services: Services; navigation: OverviewNavigation }): ReactNode {
  const { workspaces } = services
  const registry = useSyncExternalStore(useCallback(fn => workspaces.subscribe(fn), [workspaces]), useCallback(() => workspaces.getSnapshot(), [workspaces]))
  const sessionStore = services.sessions ?? emptyStore
  const sessions = useSyncExternalStore(useCallback(fn => sessionStore.subscribe(fn), [sessionStore]), useCallback(() => sessionStore.getSnapshot(), [sessionStore]))?.byId
  const request = useSyncExternalStore(navigation.subscribe, navigation.getSnapshot)
  const [selection, setSelection] = useState<{ workspaceId: string; target?: OverviewTarget }>()
  const [savedWorkspace] = useState(getSavedWorkspace)
  const [menuOpen, setMenuOpen] = useState(false)
  const moreButton = useRef<HTMLButtonElement>(null)
  const active = Object.entries(sessions ?? {}).find(([, item]) => (item?.retainedBy?.mainView ?? 0) > 0)?.[0]
  const workspace = registry.items.find(row => row.workspaceId === (request?.workspaceId ?? selection?.workspaceId))
    ?? registry.items.find(row => active && row.sessionIds?.includes(active))
    ?? registry.items.find(row => row.workspaceId === savedWorkspace) ?? registry.items[0]
  const currentWorkspaceId = workspace?.workspaceId
  const target = request ?? selection?.target
  const projectTarget = target?.workspaceId === currentWorkspaceId ? target : undefined
  useEffect(() => {
    if (!request) return
    setSelection({ workspaceId: request.workspaceId, target: request })
    setMenuOpen(false)
    navigation.consume(request)
  }, [navigation, request])
  useEffect(() => {
    if (currentWorkspaceId) try { localStorage.setItem(panel, currentWorkspaceId) } catch { /* browser storage is optional */ }
  }, [currentWorkspaceId])
  return <section className="dsh-cxp-board" aria-label="工作区总览">
    <header className="dsh-cxp-split-header dsh-cxp-board-header">
      <h2>工作区总览</h2>
      {workspace && <div className="dsh-cxp-board-header-actions">
        <Select className="dsh-cxp-board-select dsh-cxp-board-workspace" listClassName="dsh-cxp-board-options"
          aria-label="切换工作区" title={workspace.title} value={workspace.workspaceId} onChange={(event: { target: { value: string } }) => {
            if (event.target.value !== workspace.workspaceId) setSelection({ workspaceId: event.target.value })
          }}>
          {registry.items.map(row => <option key={row.workspaceId} value={row.workspaceId} title={row.title}>{row.title}</option>)}
        </Select>
        {services.manageWorkspace && <Menu open={menuOpen} onClose={() => setMenuOpen(false)} align="end" portal
          anchor={<Button ref={moreButton} type="button" size="sm" variant="ghost" className="dsh-cxp-board-more"
            aria-label="工作区更多操作" title="工作区更多操作" aria-haspopup="menu" aria-expanded={menuOpen}
            onClick={() => setMenuOpen(open => !open)}><IconEllipsisOutlineRegular /></Button>}
          items={[{ id: 'manage', label: '管理工作区', icon: <IconSettingsOutlineRegular size={16} /> }]}
          onSelect={() => {
            setMenuOpen(false)
            services.manageWorkspace?.(workspace, moreButton.current ?? undefined)
          }} />}
      </div>}
    </header>
    {workspace ? <WorkspaceBoard key={`${workspace.workspaceId}:${projectTarget?.sequence ?? 0}`}
      workspace={workspace} sessions={sessions} services={services} targetPath={projectTarget?.path} />
      : <div className="dsh-cxp-board-empty"><IconWorkspaceTreeOutlineRegular size={24} /><p>暂无工作区</p></div>}
  </section>
}

function WorkspaceBoard({ workspace, sessions, services, targetPath }: {
  workspace: ClientWorkspaceView; sessions?: SessionsSnapshot['byId']; services: Services; targetPath?: string
}): ReactNode {
  const { api, openSession, openChild } = services
  const { workspaceId } = workspace
  const [data, setData] = useState<ProjectBoardSnapshot>()
  const folderStorageKey = `${panel}:${workspaceId}:folder`
  const [folder, setFolder] = useState<string | undefined>(() => {
    if (targetPath !== undefined) return undefined
    try { return localStorage.getItem(folderStorageKey) ?? '' } catch { return '' }
  })
  const [mode, setMode] = useState<'create' | 'bind' | 'lead'>()
  const [member, setMember] = useState('')
  const [strict, setStrict] = useState(false)
  const [roleKeys, setRoleKeys] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [route, setRoute] = useState('')
  const [models, setModels] = useState<ProjectBoardSnapshot['models']>([])
  const [requestId, setRequestId] = useState('')
  const [busy, setBusy] = useState(false)
  const [readError, setReadError] = useState<string>()
  const [actionError, setActionError] = useState<string>()
  const [reload, setReload] = useState(0)
  const mounted = useRef(true)
  const mutation = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  const formTrigger = useRef<HTMLButtonElement | null>(null)
  const projectList = useRef<HTMLUListElement>(null)
  const statusesStore = services.status ?? emptyStore
  const statuses = useSyncExternalStore(useCallback(fn => statusesStore.subscribe(fn), [statusesStore]), useCallback(() => statusesStore.getSnapshot(), [statusesStore]))
  const locatingTarget = folder === undefined && targetPath !== undefined
  const requestedProject = locatingTarget && data ? projectForPath(data.folders, targetPath) : undefined
  const requestedFolder = requestedProject?.folder
  const current = requestedProject ?? data?.folders.find(item => item.folder === folder) ?? data?.folders[0]
  const currentFolder = current?.folder ?? folder ?? ''
  const unavailable = useMemo(() => new Set(data?.folders.flatMap(project => project.members)), [data])
  const sessionName = (id: string) => sessions?.[id]?.displayTitle ?? id
  const selectFolder = (name: string) => {
    setFolder(name)
    setMode(undefined)
    setActionError(undefined)
    try { localStorage.setItem(folderStorageKey, name) } catch { /* browser storage is optional */ }
  }
  const openForm = (nextMode: NonNullable<typeof mode>, trigger: HTMLButtonElement) => {
    formTrigger.current = trigger
    setMode(nextMode)
    setActionError(undefined)
  }

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  useEffect(() => {
    if (requestedFolder === undefined) return
    setFolder(requestedFolder)
    try { localStorage.setItem(folderStorageKey, requestedFolder) } catch { /* browser storage is optional */ }
    projectList.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [folderStorageKey, requestedFolder])
  useEffect(() => {
    let active = true
    let timer: ReturnType<typeof setTimeout>
    const read = async () => {
      try {
        const snapshot = await api.read(workspaceId, currentFolder, false)
        if (active) { setData(snapshot); setReadError(undefined) }
      } catch (error) {
        if (active) setReadError(errorMessage(error))
      } finally {
        if (active) timer = setTimeout(read, 3000)
      }
    }
    void read()
    return () => { active = false; clearTimeout(timer) }
  }, [api, workspaceId, currentFolder, reload])
  useEffect(() => {
    if (mode) form.current?.querySelector<HTMLElement>('[required], [aria-haspopup="listbox"]')?.focus()
    if (mode !== 'create') return
    let active = true
    void api.read(workspaceId, '', true).then(snapshot => { if (active) setModels(snapshot.models) }, () => {})
    return () => { active = false }
  }, [api, workspaceId, mode])

  const change = async (action: ProjectBoardChange) => {
    if (mutation.current || !current) return
    mutation.current = true
    setBusy(true)
    setActionError(undefined)
    try {
      const result = await api.change(workspaceId, current.path, action)
      if (!mounted.current) return
      setMode(undefined)
      if (result.sessionId) openSession(result.sessionId)
    } catch (error) {
      if (mounted.current) setActionError(errorMessage(error))
    } finally {
      mutation.current = false
      if (mounted.current) { setBusy(false); setReload(value => value + 1) }
    }
  }

  if (!data || !current) return <div className="dsh-cxp-board-empty" role={readError ? 'alert' : 'status'}>
    {data && !readError && <IconWorkspaceTreeOutlineRegular size={24} />}
    <p>{readError || (data ? '工作区里暂无项目文件夹' : '正在读取项目…')}</p>
  </div>
  const choices = mode === 'lead' ? current.members : (workspace.sessionIds ?? []).filter(id => !unavailable.has(id))
  const counts = countTasks(current.tasks)
  const lead = current.lead
  const leadMeta = [current.teamEnabled && '官方 Team 已启用', current.strictRoles && '限工作区角色'].filter(Boolean).join(' · ')
  const notice = actionError || readError || current.teamError
  return <div className="dsh-cxp-board-layout">
    <nav className="dsh-cxp-board-projects" aria-label="项目文件夹">
      <div className="dsh-cxp-board-projects-heading"><h3>项目</h3><span className="dsh-cxp-board-meta">{data.folders.length}</span></div>
      <ul ref={projectList} className="dsh-cxp-board-project-list">
        {data.folders.map(project => {
          const projectCounts = project === current ? counts : countTasks(project.tasks)
          return <li key={project.folder}><button type="button" disabled={busy} aria-pressed={project.folder === currentFolder}
            data-subdirectory={project.folder !== WORKSPACE_ROOT_FOLDER || undefined} onClick={() => selectFolder(project.folder)}>
            <ProjectFolderIcon />
            <span className="dsh-cxp-board-project-label">
              <span className="dsh-cxp-board-project-name" title={project.folder === WORKSPACE_ROOT_FOLDER ? project.path : project.folder}>{folderLabel(project.folder)}</span>
              {projectCounts.review > 0 && <span className="dsh-cxp-board-project-review dsh-cxp-board-meta" data-task-state="review">{projectCounts.review} 项待验收</span>}
            </span>
            {project.tasks.length > 0 && <span className="dsh-cxp-board-meta dsh-cxp-board-ratio" aria-label={`已完成 ${projectCounts.done} 项，共 ${project.tasks.length} 项`}>
              {projectCounts.done}/{project.tasks.length}
            </span>}
          </button></li>
        })}
      </ul>
      <div className="dsh-cxp-board-project-picker">
        <Select className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options dsh-cxp-board-project-options"
          aria-label="切换项目" title={folderLabel(currentFolder)} value={currentFolder} disabled={busy}
          onChange={(event: { target: { value: string } }) => selectFolder(event.target.value)}>
          {data.folders.map(project => <option key={project.folder} value={project.folder} title={folderLabel(project.folder)}>{folderLabel(project.folder)}</option>)}
        </Select>
      </div>
    </nav>
    <div className="dsh-cxp-board-content">
      <div className="dsh-cxp-board-project-header">
        <div className="dsh-cxp-board-inner dsh-cxp-board-project-intro">
          <div className="dsh-cxp-board-project-identity">
            <ProjectFolderIcon size={24} />
            <div><h3>{folderLabel(current.folder)}</h3><p>{current.members.length} 个关联会话</p></div>
          </div>
          <div className="dsh-cxp-board-actions">
            <Button type="button" variant="outline" disabled={busy} onClick={event => {
              setMember(''); openForm('bind', event.currentTarget)
            }}>关联会话</Button>
            <Button type="button" variant={mode ? 'outline' : 'primary'} icon={<IconPlusOutlineRegular />} disabled={busy || !data.canCreate} onClick={event => {
              setTitle(''); setRoute(''); setRequestId(crypto.randomUUID()); openForm('create', event.currentTarget)
            }}>新建任务</Button>
          </div>
        </div>
      </div>
      <div className="dsh-cxp-board-inner dsh-cxp-board-project-body">
        {notice && <p role="alert" className="dsh-cxp-board-notice">{notice}</p>}
        {locatingTarget && !requestedProject && <p role="status" className="dsh-cxp-board-meta">找不到该文件夹对应的项目，已显示列表中的第一个项目。</p>}
        {mode && <form ref={form} className="dsh-cxp-board-form" aria-label={mode === 'create' ? '新建任务' : mode === 'bind' ? '关联会话' : '配置主会话'} onSubmit={event => {
          event.preventDefault()
          if (mode === 'create' && title.trim()) {
            const chosen = models.find(model => JSON.stringify([model.provider, model.model]) === route)
            void change({ action: 'create', id: requestId, title: title.trim(), ...(chosen ? { provider: chosen.provider, model: chosen.model } : {}) })
          }
          if (mode === 'bind' && choices.includes(member)) void change({ action: 'bind', sessionId: member })
          if (mode === 'lead' && choices.includes(member)) void change({ action: 'lead', sessionId: member, strictRoles: strict, ...(strict ? { roleKeys } : {}) })
        }}>
          {mode === 'create' ? <div className="dsh-cxp-board-fields">
            <label>任务名称<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={200} disabled={busy} /></label>
            <div className="dsh-cxp-board-field">任务模型
              <Select className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options" aria-label="任务模型" value={route} disabled={busy} onChange={(event: { target: { value: string } }) => setRoute(event.target.value)}>
                <option value="">默认模型</option>
                {models.map(item => {
                  const key = JSON.stringify([item.provider, item.model]); return <option key={key} value={key}>{item.label} · {item.provider}</option>
                })}
              </Select>
            </div>
          </div> : <>
            <div className="dsh-cxp-board-field">{mode === 'lead' ? '主会话' : '关联会话'}
              <Select className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options" aria-label="选择会话" value={member} disabled={busy} onChange={(event: { target: { value: string } }) => setMember(event.target.value)}>
                <option value="">选择会话</option>
                {choices.map(id => <option key={id} value={id}>{sessionName(id)}</option>)}
              </Select>
            </div>
            {mode === 'lead' && data.canRestrict && <label className="dsh-cxp-board-check"><input type="checkbox" checked={strict} onChange={event => setStrict(event.target.checked)} disabled={busy} />仅通过工作区角色派遣</label>}
            {mode === 'lead' && strict && <fieldset className="dsh-cxp-board-roles"><legend>允许的工作区角色</legend>
              {data.roles.length === 0 && <span>请先在工作区设置启用 DSH 子代理</span>}
              {data.roles.map(role => <label className="dsh-cxp-board-check" key={role.key}><input type="checkbox" checked={roleKeys.includes(role.key)} disabled={busy}
                onChange={event => setRoleKeys(keys => event.target.checked ? [...keys, role.key] : keys.filter(key => key !== role.key))} />{role.name}</label>)}
            </fieldset>}
          </>}
          <div className="dsh-cxp-board-actions dsh-cxp-board-form-actions">
            <Button type="button" disabled={busy} variant="ghost" onClick={() => {
              setMode(undefined); setActionError(undefined); formTrigger.current?.focus()
            }}>取消</Button>
            <Button type="submit" disabled={busy || (mode === 'create' ? !title.trim() : !choices.includes(member) || (mode === 'lead' && strict && roleKeys.length === 0))} variant="primary">{mode === 'create' ? '创建会话' : '保存'}</Button>
          </div>
        </form>}
        {current.tasks.length > 0 && <section className="dsh-cxp-board-progress">
          <div className="dsh-cxp-board-progress-heading"><h4>完成进度</h4><span><strong>{counts.done}</strong> / {current.tasks.length}</span></div>
          <progress aria-label="任务完成进度" value={counts.done} max={current.tasks.length} />
          {(counts.active > 0 || counts.review > 0) && <div className="dsh-cxp-board-progress-meta dsh-cxp-board-meta">
            {counts.active > 0 && <span data-task-state="active">{counts.active} 项进行中</span>}
            {counts.review > 0 && <span data-task-state="review">{counts.review} 项待验收</span>}
          </div>}
        </section>}
        <div className="dsh-cxp-board-lead">
          <div className="dsh-cxp-board-lead-copy">
            <span className="dsh-cxp-board-meta">主会话</span>
            {lead ? <button className="dsh-cxp-board-task dsh-cxp-board-lead-link" type="button" onClick={() => openSession(lead)}>
              <span>{sessionName(lead)}</span><IconRightUpOutlineRegular size={14} />
            </button> : <span className="dsh-cxp-board-unset">未设置</span>}
            {leadMeta && <span className="dsh-cxp-board-meta">{leadMeta}</span>}
          </div>
          <div className="dsh-cxp-board-actions">
            <Button type="button" variant="ghost" disabled={busy || current.members.length === 0} onClick={event => {
              setMember(lead ?? ''); setStrict(current.strictRoles); openForm('lead', event.currentTarget)
              setRoleKeys(current.roleKeys?.filter(key => data.roles.some(role => role.key === key)) ?? data.roles.map(role => role.key))
            }}>{lead ? '配置主会话' : '设置主会话'}</Button>
            {lead && !current.teamEnabled && <Button type="button" variant="outline" disabled={busy} onClick={() => void change({ action: 'enable-team' })}>启用官方 Team</Button>}
          </div>
        </div>
        {current.tasks.length === 0 ? <div className="dsh-cxp-board-empty"><IconFlatListOutlineRegular size={24} /><p>暂无项目任务</p></div> : <table className="dsh-cxp-board-table">
          <thead><tr><th scope="col">任务</th><th className="dsh-cxp-board-model-column" scope="col">模型</th><th className="dsh-cxp-board-state-column" scope="col">状态</th></tr></thead>
          <tbody>{current.tasks.map(task => {
            const id = task.sessionId
            const status = id ? statuses?.get(id) : undefined
            const name = task.title || (id ? sessionName(id) : task.id)
            const source = task.source === 'team' ? '官方 Team' : task.source === 'delegated' ? '主会话交办' : '手动会话'
            const runtime = status?.pendingInteraction !== undefined ? '待处理' : status?.running ? '运行中' : undefined
            const launch = task.child && openChild ? () => openChild(task.child!) : id && current.members.includes(id) ? () => openSession(id) : undefined
            const taskStates = task.source === 'team' ? states.filter(item => item.id === 'review' || item.id === 'done') : states
            const canChange = task.source !== 'team' || task.state === 'review' || task.state === 'done'
            return <tr key={taskKey(task)}><td>
              {launch ? <button className="dsh-cxp-board-task" type="button" onClick={() => { try { launch() } catch (error) { setActionError(errorMessage(error)) } }}>{name}</button>
                : <span className="dsh-cxp-board-task-name">{name}</span>}
              <div className="dsh-cxp-board-meta dsh-cxp-board-task-meta">
                {[source, runtime ?? (task.source === 'team' && !id ? '待分派' : undefined)].filter(Boolean).join(' · ')}
                {task.model && <span className="dsh-cxp-board-model-inline"> · {task.model}</span>}
              </div>
              {task.error && <div className="dsh-cxp-board-task-error">{task.error}</div>}
            </td><td className="dsh-cxp-board-model-column">{task.model || '—'}</td><td className="dsh-cxp-board-state-column">
              <div className="dsh-cxp-board-state" data-task-state={task.state}>{canChange ? <Select className="dsh-cxp-board-select dsh-cxp-board-state-select"
                listClassName="dsh-cxp-board-options" aria-label={`${name}的任务状态`} value={task.state} disabled={busy}
                onChange={(event: { target: { value: ProjectTaskState } }) => void change({ action: 'state', id: task.id, state: event.target.value, revision: task.revision, teamRoot: task.teamRoot })}>
                {taskStates.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </Select> : <span className="dsh-cxp-board-state-label">{states.find(item => item.id === task.state)?.label}</span>}</div>
            </td></tr>
          })}</tbody>
        </table>}
      </div>
    </div>
  </div>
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
    () => guarded('工作区总览', <ProjectBoard services={services} navigation={navigation} />)))
  const nav = slots.inject('sidebar.panellist', () => slots.register({ name: 'sidebar.panellist', id: panel, order: 30, label: () => '工作区总览' } satisfies ClientSlotRegistration,
    IconWorkspaceTreeOutlineRegular))
  return {
    show(workspaceId: string, path: string): void {
      publish({ workspaceId, path, sequence: ++sequence })
      layout.selectPanel(panel)
    },
    dispose(): void {
      if (layout.panelInfo.getSnapshot().activePanelId === panel) layout.selectPanel(null)
      nav(); main()
      request = undefined
      listeners.clear()
    },
  }
}
