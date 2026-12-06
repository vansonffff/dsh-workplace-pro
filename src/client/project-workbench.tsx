import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Button, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular, IconEllipsisOutlineRegular,
  IconRightUpOutlineRegular, IconSearchOutlineRegular, Menu, MenuSurface, Tag, useAnchoredPosition, useDismissOnOutsidePointer,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { projectTaskSyncKey } from '../project-board-types.ts'
import type { ProjectSyncResult, ProjectBoardChange, ProjectCalendarEvent, ProjectLeadMode, ProjectTask, ProjectWorkbench } from '../project-board-types.ts'
import type { createProjectBoardApi } from './api.ts'
import { basename } from './paths.ts'
import { RuntimeIcon } from './runtime-icon.tsx'
import { Select } from './profile/index.js'

export const projectPages = [
  ['command', '指挥台'], ['sessions-files', '会话与文件'], ['schedule-tasks', '日程与任务'],
] as const
export type ProjectPage = typeof projectPages[number][0]

const projectTimeZone = 'Asia/Shanghai'
const projectDay = new Intl.DateTimeFormat('en-CA', { timeZone: projectTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeLabel = new Intl.DateTimeFormat('zh-CN', { timeZone: projectTimeZone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const week = ['一', '二', '三', '四', '五', '六', '日']
const types = { event: '日程', deadline: '期限', task: '任务到期' }
const taskStates = { todo: '待开始', active: '进行中', review: '待验收', done: '已完成' }
export type AgendaItem = { id: string; title: string; date: string; time?: string; kind: keyof typeof types; basis?: string; teamRoot?: string }

export function today() { return projectDay.format(new Date()) }
function dateLabel(value: string) { return value === today() ? '今天' : `${Number(value.slice(5, 7))}月${Number(value.slice(8))}日` }
export function activityTime(value: string | number) { return timeLabel.format(new Date(value)) }

export function taskTitle(task: ProjectTask, sessionName: (id: string) => string) {
  return task.title?.trim() || (task.sessionId && sessionName(task.sessionId)) || '未命名任务'
}

function agendaKey(item: AgendaItem) {
  return item.kind === 'task' ? projectTaskSyncKey(item) : item.id
}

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

function agendaItems(tasks: ProjectTask[], events: ProjectCalendarEvent[], sessionName: (id: string) => string): AgendaItem[] {
  const taskDates = tasks.flatMap<AgendaItem>(task => task.dueDate && task.state !== 'done'
    ? [{ id: task.id, title: taskTitle(task, sessionName), date: task.dueDate, kind: 'task', teamRoot: task.teamRoot }]
    : [])
  return [...events, ...taskDates].sort((a, b) =>
    a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title))
}

export function Block({ title, button, children }: { title: string; button?: ReactNode; children: ReactNode }) {
  return <section className="dsh-cxp-work-section">
    <header><h4>{title}</h4>{button}</header>
    {children}
  </section>
}

function Entry({ title, meta, onClick, badge, icon }: { title: string; meta?: string; onClick?(): void; badge?: string; icon?: ReactNode }) {
  const inner = <>
    {icon}
    <span className="dsh-cxp-work-entry-copy">
      <span className="dsh-cxp-work-entry-title">{title}{badge && <Tag tone="neutral" className="dsh-cxp-work-entry-badge">{badge}</Tag>}</span>
      {meta && <small>{meta}</small>}
    </span>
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
  leadStatus?: string
  leadMode: ProjectLeadMode
  toggleLeadMode(): void
  calendarDate: string
  onCalendarDate(date: string): void
  sessions: { id: string; title: string; updatedAt?: number; runtimeProvider?: string }[]
  configureLead(id: string, trigger?: HTMLButtonElement): void
  unlinkSession?(id: string): void
  busy: boolean
  sessionName(id: string): string
  openSession(id: string): void
  changePage(page: ProjectPage): void
  editTask(task?: ProjectTask): void
  canUpdateTask(task: ProjectTask): boolean
  editEvent(event?: AgendaItem, date?: string): void
  editReview(): void
  syncEvent(item: AgendaItem): void
  openFile?(path: string): void
  openTask?(task: ProjectTask): void
  acceptTask?(task: ProjectTask): void
  files: ReactNode
  newEvent: ReactNode
  taskList: ReactNode
  sessionActions: ReactNode
  leadControl: ReactNode
}

export function WorkbenchPages(props: PageProps) {
  const { page, detail, tasks, lead, changePage, editTask, editEvent, openFile } = props
  const agenda = agendaItems(tasks, detail?.events ?? [], props.sessionName)
  const visitTask = (task: ProjectTask) => {
    changePage('schedule-tasks')
    if (props.canUpdateTask(task)) editTask(task)
  }
  const visitAgenda = (item: AgendaItem) => {
    if (item.kind === 'task') {
      const task = tasks.find(row => row.id === item.id && row.teamRoot === item.teamRoot)
      if (task) visitTask(task)
    } else {
      changePage('schedule-tasks')
      props.onCalendarDate(item.date)
      editEvent(item)
    }
  }

  if (page === 'sessions-files') return <div className="dsh-cxp-work-columns">
    <ProjectSessions rows={props.sessions} lead={lead} actions={props.sessionActions}
      open={props.openSession} configureLead={props.configureLead} unlink={props.unlinkSession} busy={props.busy} />
    <Block title="项目文件">{props.files}</Block>
  </div>

  if (page === 'schedule-tasks') return <div className="dsh-cxp-work-stack">
    <Block title="项目日程" button={props.newEvent}>
      <ProjectCalendar items={agenda} select={visitAgenda} date={props.calendarDate} setDate={props.onCalendarDate}
        sync={props.syncEvent} results={detail?.syncResults} />
    </Block>
    {props.taskList}
  </div>

  const upcoming = agenda.filter(item => item.date >= today()).slice(0, 5)
  const completions = new Map<string, string>()
  for (const item of detail?.activity ?? []) {
    if (item.kind === 'task' && item.target && item.title.startsWith('已完成 · ') && !completions.has(item.target)) {
      completions.set(item.target, item.at)
    }
  }
  const recent = tasks.filter(task => task.state === 'done').reverse().sort((a, b) =>
    (completions.get(b.id) ?? '').localeCompare(completions.get(a.id) ?? '')).slice(0, 3)
  const dispatches = [...tasks.filter(task => task.state === 'review'), ...tasks.filter(task => task.state === 'active'), ...recent]
  const activity = detail?.activity ?? []
  const activityEntry = (item: ProjectWorkbench['activity'][number]) => {
    const task = item.kind === 'task' ? tasks.find(row => row.id === item.target) : undefined
    const event = item.kind === 'calendar' ? agenda.find(row => row.kind !== 'task' && row.id === item.target) : undefined
    return <Entry key={item.id} title={item.title} meta={activityTime(item.at)}
      onClick={task ? () => visitTask(task) : event ? () => visitAgenda(event) : undefined} />
  }
  const inLeadMode = props.leadMode === 'lead'
  return <div className="dsh-cxp-work-stack">
    <section className="dsh-cxp-work-lead" aria-label="主会话编排">
      <div className="dsh-cxp-work-lead-copy">
        <h4>{lead ? props.sessionName(lead) : '主会话'}</h4>
        {lead ? <div className="dsh-cxp-work-lead-meta">
          <Tag tone="neutral">{inLeadMode ? '● 任务拆解模式（/lead）' : '○ 一般工作模式（/work）'}</Tag>
          {props.leadStatus && <span className="dsh-cxp-board-meta">{props.leadStatus}</span>}
        </div> : <span className="dsh-cxp-board-meta">尚未设置主会话</span>}
      </div>
      <div className="dsh-cxp-work-lead-control">
        {lead && <div className="dsh-cxp-board-actions">
          <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={props.toggleLeadMode}>
            {inLeadMode ? '切换至 /work' : '切换至 /lead'}
          </Button>
          <Button type="button" size="sm" variant="primary" onClick={() => props.openSession(lead)}>进入主会话 ↗</Button>
        </div>}
        {props.leadControl}
      </div>
    </section>
    <Block title="活跃分派流" button={<Button type="button" size="sm" variant="ghost"
      onClick={() => changePage('schedule-tasks')}>全部任务</Button>}>
      {dispatches.length ? <div className="dsh-cxp-work-dispatches">{dispatches.map(task => {
        const title = taskTitle(task, props.sessionName)
        const carrier = task.dispatchKind === 'subagent' || task.child ? '子代理'
          : task.dispatchKind === 'session' || task.source === 'delegated' ? '独立会话' : '手动任务'
        const summary = task.callbackSummary?.replace(/\s+/g, ' ').trim()
        return <article key={projectTaskSyncKey(task)} className="dsh-cxp-work-dispatch">
          <div className="dsh-cxp-work-dispatch-row">
            <div className="dsh-cxp-work-dispatch-title">
              <RuntimeIcon provider={task.runtimeProvider} />
              <button type="button" className="dsh-cxp-board-task" onClick={() => visitTask(task)}>{title}</button>
            </div>
            <div className="dsh-cxp-work-dispatch-meta">
              <span className="dsh-cxp-board-meta">{carrier}</span>
              <Tag tone="neutral">{taskStates[task.state]}</Tag>
              {task.dueDate && <time className="dsh-cxp-board-meta" dateTime={task.dueDate}>{dateLabel(task.dueDate)}到期</time>}
            </div>
            <div className="dsh-cxp-board-actions dsh-cxp-work-dispatch-actions">
              {props.openTask && (task.sessionId || task.child) && <Button type="button" size="sm" variant="ghost"
                onClick={() => props.openTask?.(task)}>进入会话</Button>}
              {task.state === 'review' && props.acceptTask && (task.source !== 'team' || (task.teamRoot && task.revision !== undefined))
                && <Button type="button" size="sm" variant="outline" disabled={props.busy}
                  onClick={() => props.acceptTask?.(task)}>通过</Button>}
            </div>
          </div>
          {summary && <p className="dsh-cxp-work-callback" title={summary}>{summary}</p>}
          {!!task.artifactsJson?.length && <div className="dsh-cxp-work-artifacts" aria-label="产出文件">
            {task.artifactsJson.map(path => openFile
              ? <Button type="button" key={path} size="sm" variant="outline" title={path} onClick={() => openFile(path)}>{basename(path)}</Button>
              : <span key={path} title={path}>{basename(path)}</span>)}
          </div>}
        </article>
      })}</div> : <Empty>暂无进行中、待验收或最近完成的任务。</Empty>}
    </Block>
    <div className="dsh-cxp-work-columns dsh-cxp-work-summaries">
      <Block title="近期截止与日程" button={<Button type="button" size="sm" variant="ghost"
        onClick={() => changePage('schedule-tasks')}>日程与任务 ↗</Button>}>
        {upcoming.length === 0 ? <Empty>{props.detailError ? '日程暂时无法读取' : detail ? '近期暂无日程' : '正在读取日程…'}</Empty>
          : upcoming.map(item => <Entry key={agendaKey(item)} title={item.title}
            meta={`${dateLabel(item.date)}${item.time ? ` ${item.time}` : ''} · ${types[item.kind]}`} onClick={() => visitAgenda(item)} />)}
      </Block>
      <Block title="项目动态与回顾" button={<Button type="button" variant="ghost" size="sm" onClick={props.editReview}>记录审阅</Button>}>
        {activity.length ? activity.slice(0, 5).map(activityEntry)
          : <Empty>{props.detailError || (detail ? '暂无项目记录' : '正在读取项目记录…')}</Empty>}
        {activity.length > 5 && <details className="dsh-cxp-work-history">
          <summary>查看较早动态</summary>
          {activity.slice(5).map(activityEntry)}
        </details>}
      </Block>
    </div>
  </div>
}

function ProjectSessions({ rows, lead, open, configureLead, unlink, busy, actions }: {
  rows: PageProps['sessions']; lead?: string; open(id: string): void; configureLead: PageProps['configureLead']
  unlink?: PageProps['unlinkSession']; busy: boolean; actions: ReactNode
}) {
  const [query, setQuery] = useState('')
  const [leadOnly, setLeadOnly] = useState(false)
  const [menu, setMenu] = useState<string>()
  const trigger = useRef<HTMLButtonElement | null>(null)
  const needle = query.trim().toLocaleLowerCase()
  const visible = rows.filter(row => (!leadOnly || row.id === lead) && row.title.toLocaleLowerCase().includes(needle))
  return <Block title="项目会话" button={actions}>
    <div className="dsh-cxp-work-toolbar">
      <label className="dsh-cxp-work-search">
        <IconSearchOutlineRegular size={16} />
        <input type="search" aria-label="搜索会话标题" placeholder="搜索会话标题…" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <div className="dsh-cxp-work-scope" role="group" aria-label="会话筛选">
        <button type="button" aria-pressed={!leadOnly} onClick={() => setLeadOnly(false)}>全部</button>
        <button type="button" aria-pressed={leadOnly} onClick={() => setLeadOnly(true)}>主会话</button>
      </div>
    </div>
    {visible.length ? visible.map(row => {
      const label = `${row.title}的会话操作`
      const isLead = row.id === lead
      const time = row.updatedAt && row.updatedAt > 0 ? `更新于 ${activityTime(row.updatedAt)}` : undefined
      return <div className="dsh-cxp-work-action-row" key={row.id}>
        <Entry title={row.title} icon={<RuntimeIcon provider={row.runtimeProvider} />} badge={isLead ? '主会话' : undefined} meta={time} onClick={() => open(row.id)} />
        <Menu open={menu === row.id} onClose={() => setMenu(undefined)} align="end" portal dense
          anchor={<Button type="button" size="sm" variant="ghost" className="dsh-cxp-board-more" aria-label={label} title={label}
            aria-haspopup="menu" aria-expanded={menu === row.id} disabled={busy}
            onClick={event => { trigger.current = event.currentTarget; setMenu(menu === row.id ? undefined : row.id) }}><IconEllipsisOutlineRegular size={16} /></Button>}
          items={[
            { id: 'open', label: '打开' },
            { id: 'lead', label: isLead ? '配置主会话' : '设为主会话' },
            ...(!isLead && unlink ? [{ id: 'unlink', label: '解除关联' }] : []),
          ]}
          onSelect={action => {
            setMenu(undefined)
            if (action === 'open') open(row.id)
            if (action === 'lead') configureLead(row.id, trigger.current ?? undefined)
            if (action === 'unlink') unlink?.(row.id)
          }} />
      </div>
    }) : <Empty>{rows.length ? '没有符合条件的会话' : '暂无项目会话'}</Empty>}
  </Block>
}

function ProjectCalendar({ items, select, date, setDate, sync, results }: {
  items: AgendaItem[]; select(item: AgendaItem): void; date: string; setDate(date: string): void
  sync(item: AgendaItem): void; results?: ProjectSyncResult[]
}) {
  const now = today()
  const month = date.slice(0, 7)
  const grouped = new Map<string, AgendaItem[]>()
  for (const item of items) {
    const group = grouped.get(item.date)
    if (group) group.push(item)
    else grouped.set(item.date, [item])
  }
  const rows = (entries: AgendaItem[]) => entries.map(item => <div key={agendaKey(item)} className="dsh-cxp-work-action-row">
    <Entry title={item.title} meta={[item.time, types[item.kind], item.basis].filter(Boolean).join(' · ')} onClick={() => select(item)} />
    {item.kind !== 'task' && <div className="dsh-cxp-board-actions">
      {results?.find(result => result.item === item.id)?.message && <span className="dsh-cxp-board-meta">{results.find(result => result.item === item.id)?.message}</span>}
      <Button type="button" size="sm" variant="ghost" onClick={() => sync(item)}>同步…</Button>
    </div>}
  </div>)
  return <div className="dsh-cxp-work-calendar-page">
    <Block title={`${month.slice(0, 4)}年${Number(month.slice(5))}月`} button={<div className="dsh-cxp-board-actions">
      <Button type="button" size="sm" variant="ghost" onClick={() => setDate(`${moveMonth(month, -1)}-01`)}>上月</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setDate(now)}>今天</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setDate(`${moveMonth(month, 1)}-01`)}>下月</Button>
    </div>}>
      <div className="dsh-cxp-work-calendar">
        {week.map(day => <span key={day} className="dsh-cxp-work-weekday">{day}</span>)}
        {calendarDays(month).map(day => {
          const entries = grouped.get(day) ?? []
          return <button type="button" key={day} aria-label={`${day}${entries.length ? `，${entries.length} 项` : ''}`}
            aria-pressed={day === date} aria-current={day === now ? 'date' : undefined}
            data-outside={day.slice(0, 7) !== month || undefined} onClick={() => setDate(day)}>
            <span>{Number(day.slice(8))}</span>
            {entries.slice(0, 2).map(item => <span key={agendaKey(item)} className="dsh-cxp-work-calendar-event"
              title={`${types[item.kind]} · ${item.title}`}>{item.title}</span>)}
            {entries.length > 2 && <span className="dsh-cxp-work-calendar-count">+{entries.length - 2}</span>}
          </button>
        })}
      </div>
    </Block>
    <Block title={dateLabel(date)}>
      {grouped.get(date)?.length ? rows(grouped.get(date)!) : <Empty>当天暂无安排。可用右上角「新建日程」添加。</Empty>}
    </Block>
  </div>
}

function WorkbenchDateField({ value, label, required, disabled, change }: {
  value: string; label: string; required: boolean; disabled: boolean; change(date: string): void
}) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const dialogId = useId()
  const position = useAnchoredPosition({ open, anchorRef: trigger, panelRef: panel, gap: 4, margin: 8 })
  useDismissOnOutsidePointer(trigger, open, setOpen, panel)
  useEffect(() => {
    if (!open || disabled) return
    const selected = panel.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    const current = panel.current?.querySelector<HTMLButtonElement>('[aria-current="date"]')
    const focus = selected ?? current
    focus?.focus({ preventScroll: true })
  }, [open, disabled])
  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }
  const choose = (date: string) => { change(date); close() }
  return <div className="dsh-cxp-board-field">{label}
    <button className="dsh-cxp-board-select dsh-cxp-work-date-trigger" type="button" ref={trigger} disabled={disabled}
      aria-label={`${label}：${value || '请选择日期'}`} aria-haspopup="dialog" aria-expanded={open && !disabled}
      aria-controls={open && !disabled ? dialogId : undefined} onClick={() => {
        setMonth((value || today()).slice(0, 7)); setOpen(value => !value)
      }}>
      <span>{value ? value.replaceAll('-', '/') : '请选择日期'}</span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
        <rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M5 2v3m6-3v3M3 7h10" />
      </svg>
    </button>
    {open && !disabled && createPortal(<MenuSurface ref={panel} id={dialogId} className="dsh-cxp-work-date-picker"
      role="dialog" aria-label={label} style={{ position: 'fixed', ...position }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== trigger.current) setOpen(false)
      }}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); close() } }}>
      <header>
        <Button type="button" size="sm" variant="ghost" aria-label="上月" title="上月" onClick={() => setMonth(moveMonth(month, -1))}>
          <IconChevronLeftOutlineRegular size={16} />
        </Button>
        <span>{month.slice(0, 4)} 年 {Number(month.slice(5))} 月</span>
        <Button type="button" size="sm" variant="ghost" aria-label="下月" title="下月" onClick={() => setMonth(moveMonth(month, 1))}>
          <IconChevronRightOutlineRegular size={16} />
        </Button>
      </header>
      <div className="dsh-cxp-work-date-grid">
        {week.map(day => <span key={day}>{day}</span>)}
        {calendarDays(month).map(day => <button type="button" key={day} aria-label={day} aria-pressed={day === value}
          aria-current={day === today() ? 'date' : undefined} data-outside={day.slice(0, 7) !== month || undefined}
          onClick={() => choose(day)}>{Number(day.slice(8))}</button>)}
      </div>
      <footer>
        <Button type="button" size="sm" variant="ghost" onClick={() => choose(today())}>今天</Button>
        {!required && <Button type="button" size="sm" variant="ghost" onClick={() => choose('')}>清除</Button>}
      </footer>
    </MenuSurface>, document.body)}
  </div>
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
  const [date, setDate] = useState(task?.dueDate ?? event?.date ?? (editor.kind === 'event' ? editor.date ?? today() : ''))
  const [session, setSession] = useState(task?.sessionId ?? '')
  const [category, setCategory] = useState<ProjectCalendarEvent['kind']>(event?.kind === 'deadline' ? 'deadline' : 'event')
  const title = editor.kind === 'task' ? (task ? '编辑任务' : '新建任务') :
    editor.kind === 'event' ? (event ? '编辑日程' : '新建日程') : '记录审阅'
  const submit = (form: FormEvent<HTMLFormElement>) => {
    form.preventDefault()
    const values = new FormData(form.currentTarget)
    const value = (name: string) => String(values.get(name) ?? '').trim()
    const base = { id: editor.id, title: value('title') }
    if (!base.title) return
    if (editor.kind === 'task') onSave({ action: 'save-task', ...base, dueDate: date, sessionId: session })
    if (editor.kind === 'event') onSave({ action: 'save-event', ...base, date, time: value('time'), basis: value('basis'), kind: category })
    if (editor.kind === 'review') onSave({ action: 'record-review', ...base })
  }
  return <form className="dsh-cxp-board-form dsh-cxp-work-edit" aria-label={title} onSubmit={submit}>
    <h4>{title}</h4>
    <label>{editor.kind === 'review' ? '审阅内容' : '名称'}
      <input name="title" defaultValue={event?.title ?? task?.title} autoFocus required maxLength={editor.kind === 'review' ? 500 : 200} disabled={busy} />
    </label>
    {editor.kind !== 'review' && <div className="dsh-cxp-board-fields">
      <WorkbenchDateField value={date} label={editor.kind === 'task' ? '到期日' : '日期'}
        required={editor.kind === 'event'} disabled={busy} change={setDate} />
      {editor.kind === 'event' ? <label>时间<input type="time" name="time" defaultValue={event?.time} disabled={busy} /></label> :
        <div className="dsh-cxp-board-field">关联会话
          <Select className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options" aria-label="关联会话" value={session}
            disabled={busy} onChange={(event: { target: { value: string } }) => setSession(event.target.value)}>
            <option value="">暂不关联</option>{members.map(id => <option key={id} value={id}>{sessionName(id)}</option>)}
          </Select>
        </div>}
    </div>}
    {editor.kind === 'event' && <div className="dsh-cxp-board-fields">
      <div className="dsh-cxp-board-field">类别
        <Select className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options" aria-label="类别" value={category}
          disabled={busy} onChange={(event: { target: { value: ProjectCalendarEvent['kind'] } }) => setCategory(event.target.value)}>
          <option value="event">日程</option><option value="deadline">期限</option>
        </Select>
      </div>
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
    {method && <div className="dsh-cxp-board-field">{method === 'calendar' ? '目标日历' : '目标清单'}
      <Select className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options" aria-label={method === 'calendar' ? '目标日历' : '目标清单'}
        value={destination} disabled={busy || !targets?.length} onChange={(event: { target: { value: string } }) => setDestination(event.target.value)}>
        <option value="">{error ? '目标不可用' : targets?.length === 0 ? '没有可写目标' : targets ? '请选择目标' : '正在读取目标…'}</option>
        {targets?.map(target => <option value={target.id} key={target.id}>{target.label}</option>)}
      </Select>
    </div>}
    {error && <p role="alert" className="dsh-cxp-board-notice">{error}</p>}
    {syncedLabel && <span role="status">已同步到 {syncedLabel}</span>}
    {last && <span className="dsh-cxp-board-meta">上次同步 · {syncMethods[last.method]}{lastTarget ? ` · ${lastTarget}` : ''} · {activityTime(last.at)} · {last.message}</span>}
    <div className="dsh-cxp-board-actions dsh-cxp-board-form-actions">
      <Button type="button" variant="ghost" onClick={close} disabled={busy}>关闭</Button>
      <Button type="submit" variant="primary" disabled={busy || !destination}>同步</Button>
    </div>
  </form>
}
