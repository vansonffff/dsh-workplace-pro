import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Button, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { projectTaskSyncKey } from '../project-board-types.ts'
import type { ProjectSyncResult, ProjectBoardChange, ProjectCalendarEvent, ProjectFile, ProjectTask, ProjectWorkbench } from '../project-board-types.ts'
import type { createProjectBoardApi } from './api.ts'

export const projectPages = [
  ['home', '首页'], ['calendar', '日程'], ['tasks', '任务'], ['review', '审阅与回顾'], ['files', '文件'], ['sessions', '会话'],
] as const
export type ProjectPage = typeof projectPages[number][0]

const projectTimeZone = 'Asia/Shanghai'
const projectDay = new Intl.DateTimeFormat('en-CA', { timeZone: projectTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeLabel = new Intl.DateTimeFormat('zh-CN', { timeZone: projectTimeZone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const week = ['一', '二', '三', '四', '五', '六', '日']
const types = { event: '日程', deadline: '期限', task: '任务' }
export type AgendaItem = { id: string; title: string; date: string; time?: string; kind: keyof typeof types; basis?: string }

function today() { return projectDay.format(new Date()) }
function dateLabel(value: string) { return value === today() ? '今天' : `${Number(value.slice(5, 7))}月${Number(value.slice(8))}日` }
function activityTime(value: string) { return timeLabel.format(new Date(value)) }

// 改编自 LegalWork v0.3.22 calendar-format.ts 的月视图范围。以 UTC 运算日期键。
function calendarDays(month: string): string[] {
  const first = new Date(`${month}-01T00:00:00Z`)
  const offset = (first.getUTCDay() + 6) % 7
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(first)
    day.setUTCDate(day.getUTCDate() - offset + index)
    return day.toISOString().slice(0, 10)
  })
}

function moveMonth(month: string, direction: number) {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + direction)
  return date.toISOString().slice(0, 7)
}

function agendaItems(tasks: ProjectTask[], events: ProjectCalendarEvent[]): AgendaItem[] {
  const taskDates = tasks.flatMap<AgendaItem>(task => task.dueDate && task.state !== 'done'
    ? [{ id: task.id, title: task.title, date: task.dueDate, kind: 'task' as const }]
    : [])
  return [...events, ...taskDates].sort((a, b) =>
    a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title))
}

function Block({ title, button, children }: { title: string; button?: ReactNode; children: ReactNode }) {
  return <section className="dsh-cxp-work-section">
    <header><h4>{title}</h4>{button}</header>
    {children}
  </section>
}

function Entry({ title, meta, onClick, icon }: { title: string; meta?: string; onClick?(): void; icon?: ReactNode }) {
  const inner = <>
    {icon}
    <span className="dsh-cxp-work-entry-copy"><span>{title}</span>{meta && <small>{meta}</small>}</span>
    {onClick && <IconRightUpOutlineRegular size={14} />}
  </>
  return onClick ? <button type="button" className="dsh-cxp-work-entry" onClick={onClick}>{inner}</button>
    : <div className="dsh-cxp-work-entry">{inner}</div>
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="dsh-cxp-work-empty">{children}</p>
}

interface PageProps {
  page: ProjectPage
  detail?: ProjectWorkbench
  detailError?: string
  tasks: ProjectTask[]
  lead?: string
  visibleMembers: string[]
  sessionName(id: string): string
  openSession(id: string): void
  changePage(page: ProjectPage): void
  editTask(task?: ProjectTask): void
  canUpdateTask(task: ProjectTask): boolean
  editEvent(event?: AgendaItem, date?: string): void
  editReview(): void
  syncEvent(item: AgendaItem): void
  openFile?(file: ProjectFile): void
  leadControl: ReactNode
}

export function WorkbenchPages(props: PageProps) {
  const { page, detail, tasks, lead, visibleMembers, changePage, editTask, editEvent, openFile } = props
  const agenda = agendaItems(tasks, detail?.events ?? [])
  const upcoming = agenda.filter(item => item.date >= today()).slice(0, 5)
  const recentFiles = [...(detail?.files ?? [])].filter(file => file.modifiedAt).sort((a, b) =>
    b.modifiedAt!.localeCompare(a.modifiedAt!)).slice(0, 4)
  const nextTasks = [...tasks].filter(task => task.state !== 'done').sort((a, b) =>
    Number(b.state === 'review') - Number(a.state === 'review') || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')).slice(0, 5)
  const visitTask = (task: ProjectTask) => {
    changePage('tasks')
    if (props.canUpdateTask(task)) editTask(task)
  }
  const visitAgenda = (item: AgendaItem) => {
    if (item.kind === 'task') {
      const task = tasks.find(row => row.id === item.id)
      if (task) visitTask(task)
    } else {
      changePage('calendar')
      editEvent(item)
    }
  }
  const taskMeta = (task: ProjectTask) => [
    { todo: '待开始', active: '进行中', review: '待验收', done: '已完成' }[task.state],
    task.dueDate ? dateLabel(task.dueDate) + '到期' : undefined,
  ].filter(Boolean).join(' · ')
  const menu = (label: string, to: ProjectPage) => <Button type="button" size="sm" variant="ghost" onClick={() => changePage(to)}>{label}</Button>

  if (page === 'home') return <div className="dsh-cxp-work-home">
    <Block title="近期截止" button={menu('全部日程', 'calendar')}>
      {upcoming.length === 0 ? <Empty>{props.detailError ? '日程暂时无法读取' : detail ? '近期暂无日程' : '正在读取日程…'}</Empty>
        : upcoming.map(item => <Entry key={`${item.kind}:${item.id}`} title={item.title}
          meta={`${dateLabel(item.date)}${item.time ? ` ${item.time}` : ''} · ${types[item.kind]}`} onClick={() => visitAgenda(item)} />)}
    </Block>
    <Block title="待处理" button={menu('全部任务', 'tasks')}>
      {nextTasks.length ? nextTasks.map(task => <Entry key={`${task.teamRoot ?? ''}:${task.id}`}
        title={task.title} meta={taskMeta(task)} onClick={() => visitTask(task)} />) : <Empty>暂无待处理任务</Empty>}
    </Block>
    <Block title="主会话" button={menu('全部会话', 'sessions')}>
      {lead && <Entry title={props.sessionName(lead)} onClick={() => props.openSession(lead)} />}
      {!lead && <Empty>尚未设置主会话</Empty>}
      {props.leadControl}
    </Block>
    <Block title="最近文件" button={menu('全部文件', 'files')}>
      {recentFiles.length ? recentFiles.map(file => <Entry key={file.path} title={file.name}
        meta={activityTime(file.modifiedAt!)} onClick={openFile ? () => openFile(file) : undefined} />)
        : <Empty>{props.detailError || detail?.fileError || (detail ? '暂无可显示的文件' : '正在读取文件…')}</Empty>}
    </Block>
  </div>

  if (page === 'calendar') return <ProjectCalendar items={agenda} select={visitAgenda} create={date => editEvent(undefined, date)}
    sync={props.syncEvent} results={detail?.syncResults} />

  if (page === 'sessions') return <Block title="关联会话">
    {visibleMembers.length > 0 ? visibleMembers.map(id => <Entry key={id} title={props.sessionName(id)}
      meta={id === lead ? '主会话' : undefined} onClick={() => props.openSession(id)} />) : <Empty>暂无关联会话</Empty>}
  </Block>

  if (page === 'review') {
    const pending = tasks.filter(task => task.state === 'review')
    return <>
      <Block title="待验收" button={<Button type="button" variant="outline" size="sm" onClick={props.editReview}>记录审阅</Button>}>
        {pending.length ? pending.map(task => <Entry key={`${task.teamRoot ?? ''}:${task.id}`} title={task.title}
          meta={taskMeta(task)} onClick={() => visitTask(task)} />) : <Empty>暂无待验收事项</Empty>}
      </Block>
      <Block title="项目回顾">
        {detail?.activity.length ? detail.activity.map(item => {
          const task = item.kind === 'task' ? tasks.find(row => row.id === item.target) : undefined
          const event = item.kind === 'calendar' ? agenda.find(row => row.kind !== 'task' && row.id === item.target) : undefined
          return <Entry key={item.id} title={item.title} meta={activityTime(item.at)} onClick={task ? () => visitTask(task) : event ? () => visitAgenda(event) : undefined} />
        }) : <Empty>{props.detailError || (detail ? '暂无项目记录' : '正在读取项目记录…')}</Empty>}
      </Block>
    </>
  }
  return null
}

function ProjectCalendar({ items, select, create, sync, results }: {
  items: AgendaItem[]; select(item: AgendaItem): void; create(date: string): void; sync(item: AgendaItem): void; results?: ProjectSyncResult[]
}) {
  const now = today()
  const [date, setDate] = useState(now)
  const [month, setMonth] = useState(now.slice(0, 7))
  const days = calendarDays(month)
  const grouped = new Map<string, AgendaItem[]>()
  for (const item of items) grouped.set(item.date, [...(grouped.get(item.date) ?? []), item])
  const chooseMonth = (value: string) => { setMonth(value); setDate(`${value}-01`) }
  return <Block title={`${month.slice(0, 4)}年${Number(month.slice(5))}月`} button={<div className="dsh-cxp-board-actions">
    <Button type="button" size="sm" variant="ghost" onClick={() => chooseMonth(moveMonth(month, -1))}>上月</Button>
    <Button type="button" size="sm" variant="ghost" onClick={() => { setMonth(now.slice(0, 7)); setDate(now) }}>今天</Button>
    <Button type="button" size="sm" variant="ghost" onClick={() => chooseMonth(moveMonth(month, 1))}>下月</Button>
  </div>}>
    <div className="dsh-cxp-work-calendar">
      {week.map(day => <span key={day} className="dsh-cxp-work-weekday">{day}</span>)}
      {days.map(day => {
        const entries = grouped.get(day) ?? []
        return <button type="button" key={day} aria-label={`${day}${entries.length ? `，${entries.length} 项` : ''}`}
          aria-pressed={day === date} aria-current={day === now ? 'date' : undefined}
          data-outside={day.slice(0, 7) !== month || undefined} onClick={() => { setDate(day); setMonth(day.slice(0, 7)) }}>
          <span>{Number(day.slice(8))}</span>{entries.length > 0 && <span className="dsh-cxp-work-calendar-dot" />}
        </button>
      })}
    </div>
    <div className="dsh-cxp-work-agenda">
      <Block title={dateLabel(date)} button={<Button type="button" size="sm" variant="outline" onClick={() => create(date)}>新建</Button>}>
        {(grouped.get(date) ?? []).length ? grouped.get(date)!.map(item => <div key={`${item.kind}:${item.id}`} className="dsh-cxp-work-agenda-row">
          <Entry title={item.title} meta={[item.time, types[item.kind], item.basis].filter(Boolean).join(' · ')} onClick={() => select(item)} />
          {item.kind !== 'task' && <div className="dsh-cxp-board-actions">
            {results?.find(result => result.item === item.id)?.message && <span className="dsh-cxp-board-meta">{results.find(result => result.item === item.id)?.message}</span>}
            <Button type="button" size="sm" variant="outline" onClick={() => sync(item)}>同步…</Button>
          </div>}
        </div>)
          : <Empty>当天暂无安排</Empty>}
      </Block>
    </div>
  </Block>
}

export type ProjectEditor = { kind: 'task'; id: string; task?: ProjectTask }
  | { kind: 'event'; id: string; event?: AgendaItem; date?: string }
  | { kind: 'review'; id: string }

export function WorkbenchEditor({ editor, members, sessionName, onSave, onClose, busy }: {
  editor: ProjectEditor; members: string[]; sessionName(id: string): string
  onSave(action: ProjectBoardChange): void; onClose(): void; busy: boolean
}) {
  const event = editor.kind === 'event' ? editor.event : undefined
  const task = editor.kind === 'task' ? editor.task : undefined
  const title = editor.kind === 'task' ? (task ? '编辑任务' : '新建任务') :
    editor.kind === 'event' ? (event ? '编辑日程' : '新建日程') : '记录审阅'
  const submit = (form: FormEvent<HTMLFormElement>) => {
    form.preventDefault()
    const values = new FormData(form.currentTarget)
    const value = (name: string) => String(values.get(name) ?? '').trim()
    const base = { id: editor.id, title: value('title') }
    if (!base.title) return
    if (editor.kind === 'task') onSave({ action: 'save-task', ...base, dueDate: value('date'), sessionId: value('session') })
    if (editor.kind === 'event') onSave({ action: 'save-event', ...base, date: value('date'), time: value('time'), basis: value('basis'),
      kind: value('type') === 'deadline' ? 'deadline' : 'event' })
    if (editor.kind === 'review') onSave({ action: 'record-review', ...base })
  }
  return <form className="dsh-cxp-board-form dsh-cxp-work-edit" aria-label={title} onSubmit={submit}>
    <h4>{title}</h4>
    <label>{editor.kind === 'review' ? '审阅内容' : '名称'}
      <input name="title" defaultValue={event?.title ?? task?.title} autoFocus required maxLength={editor.kind === 'review' ? 500 : 200} disabled={busy} />
    </label>
    {editor.kind !== 'review' && <div className="dsh-cxp-board-fields">
      <label>{editor.kind === 'task' ? '到期日' : '日期'}
        <input type="date" name="date" defaultValue={task?.dueDate ?? event?.date ?? (editor.kind === 'event' ? editor.date ?? today() : '')}
          required={editor.kind === 'event'} disabled={busy} />
      </label>
      {editor.kind === 'event' ? <label>时间<input type="time" name="time" defaultValue={event?.time} disabled={busy} /></label> :
        <label>关联会话<select name="session" defaultValue={task?.sessionId ?? ''} disabled={busy}>
          <option value="">暂不关联</option>{members.map(id => <option key={id} value={id}>{sessionName(id)}</option>)}
        </select></label>}
    </div>}
    {editor.kind === 'event' && <div className="dsh-cxp-board-fields">
      <label>类别<select name="type" defaultValue={event?.kind ?? 'event'} disabled={busy}><option value="event">日程</option><option value="deadline">期限</option></select></label>
      <label>日期依据<input name="basis" maxLength={2000} defaultValue={event?.basis} disabled={busy} /></label>
    </div>}
    <div className="dsh-cxp-board-actions dsh-cxp-board-form-actions">
      <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>关闭</Button>
      <Button type="submit" variant="primary" disabled={busy}>保存</Button>
    </div>
  </form>
}

const syncMethods = { calendar: 'Apple 日历（含 macOS 已登录的 iCloud）', dida: '滴答清单任务' }
export function WorkbenchSync({ item, api, scope, busy, change, close, results }: {
  item: { id: string; title: string; date?: string; item: 'event' | 'task'; teamRoot?: string }
  api: ReturnType<typeof createProjectBoardApi>
  scope: { workspaceId: string; projectId: string }
  busy: boolean
  change(action: ProjectBoardChange): Promise<boolean>
  close(): void
  results?: ProjectSyncResult[]
}) {
  const [method, setMethod] = useState<keyof typeof syncMethods>()
  const [targets, setTargets] = useState<{ id: string; label: string }[]>()
  const [destination, setDestination] = useState('')
  const [error, setError] = useState('')
  const [syncedLabel, setSyncedLabel] = useState<string>()
  const identity = item.item === 'task' ? projectTaskSyncKey(item) : item.id
  const last = results?.filter(result => result.item === identity && (!method || method === result.method))
    .sort((left, right) => right.at.localeCompare(left.at))[0]
  const lastTarget = targets?.find(target => target.id === last?.target)?.label ?? last?.targetLabel
  const { workspaceId, projectId } = scope
  useEffect(() => {
    if (!method) return
    let active = true
    void api.calendarTargets(method === 'dida' ? { workspaceId, projectId } : undefined).then(
      value => { if (active) setTargets(value.targets) },
      reason => { if (active) setError(reason instanceof Error ? reason.message : '暂时无法读取目标') },
    )
    return () => { active = false }
  }, [api, method, workspaceId, projectId])
  const selectMethod = (next: keyof typeof syncMethods) => {
    if (next === method) return
    setMethod(next)
    setError('')
    setTargets(undefined)
    setDestination('')
    setSyncedLabel(undefined)
  }
  return <form className="dsh-cxp-board-form dsh-cxp-work-edit" aria-label="同步项目事项" onSubmit={async event => {
    event.preventDefault()
    if (!destination || !method) return
    const input = { id: item.id, item: item.item, teamRoot: item.teamRoot }
    const completed = await change(method === 'calendar'
      ? { action: 'sync-calendar', ...input, calendarId: destination }
      : { action: 'sync-dida', ...input, listId: destination })
    setSyncedLabel(completed ? targets?.find(target => target.id === destination)?.label : undefined)
  }}>
    <h4>同步 {item.title}</h4>
    <div className="dsh-cxp-board-actions">
      <Button type="button" variant={method === 'calendar' ? 'primary' : 'outline'} aria-pressed={method === 'calendar'}
        disabled={busy || !item.date} onClick={() => selectMethod('calendar')}>{syncMethods.calendar}</Button>
      <Button type="button" variant={method === 'dida' ? 'primary' : 'outline'} aria-pressed={method === 'dida'}
        disabled={busy} onClick={() => selectMethod('dida')}>{syncMethods.dida}</Button>
    </div>
    {!item.date && <span className="dsh-cxp-board-meta">事项有日期时可同步到 Apple 日历。</span>}
    {method && <label>{method === 'calendar' ? '目标日历' : '目标清单'}
      <select value={destination} disabled={busy || !targets?.length} onChange={event => setDestination(event.target.value)}>
        <option value="">{error ? '目标不可用' : targets?.length === 0 ? '没有可写目标' : targets ? '请选择目标' : '正在读取目标…'}</option>
        {targets?.map(target => <option value={target.id} key={target.id}>{target.label}</option>)}
      </select>
    </label>}
    {error && <p role="alert" className="dsh-cxp-board-notice">{error}</p>}
    {syncedLabel && <span role="status">已同步到 {syncedLabel}</span>}
    {last && <span className="dsh-cxp-board-meta">上次同步 · {syncMethods[last.method]}{lastTarget ? ` · ${lastTarget}` : ''} · {activityTime(last.at)} · {last.message}</span>}
    <div className="dsh-cxp-board-actions dsh-cxp-board-form-actions">
      <Button type="button" variant="ghost" onClick={close} disabled={busy}>关闭</Button>
      <Button type="submit" variant="primary" disabled={busy || !destination}>同步</Button>
    </div>
  </form>
}
