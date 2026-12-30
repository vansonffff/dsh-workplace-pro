import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Button, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular, IconEllipsisOutlineRegular,
  IconRightUpOutlineRegular, IconSearchOutlineRegular, Menu, Tag,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { projectTaskSyncKey } from '../project-board-types.ts'
import type { ProjectSyncResult, ProjectBoardChange, ProjectCalendarEvent, ProjectLeadMode, ProjectTask, ProjectTaskState, ProjectWorkbench } from '../project-board-types.ts'
import { formatIcsCalendar } from '../project-ics.ts'
import type { createProjectBoardApi } from './api.ts'
import type { CaseDashboardData } from './project-cases.ts'
import { basename } from './paths.ts'
import { RuntimeIcon } from './runtime-icon.tsx'
import { Select } from './profile/index.js'

export const projectPages = [
  ['command', '指挥台'], ['sessions', '会话'], ['files', '文件'], ['schedule-tasks', '日程与任务'],
] as const
export type ProjectPage = typeof projectPages[number][0] | 'workpaper'

function stripMarkdown(value: string): string {
  return value
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function FileChipIcon() {
  return <svg className="dsh-wp-work-file-chip-icon" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
    <path d="M4 2.5h5.2L12.5 5.8V13a.8.8 0 0 1-.8.8H4.3a.8.8 0 0 1-.8-.8V3.3a.8.8 0 0 1 .5-.8Z" strokeLinejoin="round" />
    <path d="M9 2.5V6h3.5" strokeLinejoin="round" />
  </svg>
}

function LeadStar({ active }: { active: boolean }) {
  return <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"
    style={{ display: 'block', flex: '0 0 15px', color: active ? 'var(--dsw-alias-state-business-primary, #4D6BFE)' : 'var(--board-secondary)' }}>
    <path d="M12 2.5 14.7 9.3 21.5 12 14.7 14.7 12 21.5 9.3 14.7 2.5 12 9.3 9.3Z"
      fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={active ? 1.2 : 1.7} strokeLinejoin="round" />
  </svg>
}

// 日期与时刻跟随本机系统时区；曾写死 Asia/Shanghai，非东八区会显示错日。
const projectDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
const timeLabel = new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const week = ['一', '二', '三', '四', '五', '六', '日']
const types = { event: '日程', deadline: '期限', task: '任务到期' }
const taskStates: Record<ProjectTaskState, string> = {
  todo: '待开始', active: '进行中', waiting: '待答复', review: '待验收',
  done: '已完成', blocked: '等待前置', interrupted: '已中断', cancelled: '已取消',
}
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
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  const total = Math.ceil((offset + daysInMonth) / 7) * 7
  return Array.from({ length: total }, (_, index) => {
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

export function Block({ title, header, button, children }: { title?: string; header?: ReactNode; button?: ReactNode; children: ReactNode }) {
  return <section className="dsh-wp-work-section">
    <header>{header ?? <h4>{title}</h4>}{button}</header>
    {children}
  </section>
}

function Entry({ title, meta, onClick, badge, icon }: { title: string; meta?: string; onClick?(): void; badge?: string; icon?: ReactNode }) {
  const inner = <>
    <span className="dsh-wp-work-entry-copy">
      <span className="dsh-wp-work-entry-title">
        <span className="dsh-wp-work-entry-name">{title}</span>
        {icon}
        {badge && <Tag tone="neutral" className="dsh-wp-work-entry-badge">{badge}</Tag>}
      </span>
      {meta && <small>{meta}</small>}
    </span>
    {onClick && <IconRightUpOutlineRegular size={14} className="dsh-wp-work-entry-arrow" />}
  </>
  return onClick ? <button type="button" className="dsh-wp-work-entry" onClick={onClick}>{inner}</button>
    : <div className="dsh-wp-work-entry">{inner}</div>
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="dsh-wp-work-empty">{children}</p>
}

/**
 * 「待答复」的子会话提问：正文 + 可选快捷答案 + 行内代答输入。
 *
 * 快捷选项只是把答案**填进输入框**（用户可修改），提交仍须按「直接回复」；答复由
 * 工作台以 `reply-question` 走宿主侧 `replyQuestion`，与主会话用 `project_reply` 答复等价。
 */
function QuestionReply({ question, busy, reply }: {
  question: NonNullable<ProjectTask['pendingQuestion']>
  busy: boolean
  reply(answer: string): Promise<boolean> | void
}) {
  const [answer, setAnswer] = useState('')
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = answer.trim()
    if (value === '' || busy) return
    void reply(value)
  }
  return <section className="dsh-wp-work-question" aria-label="待答复的子会话提问">
    <div className="dsh-wp-work-question-head">
      <span className="dsh-wp-state-pill" data-task-state="waiting">待答复</span>
      <span className="dsh-wp-board-meta">{activityTime(question.askedAt)}</span>
    </div>
    <p className="dsh-wp-work-question-text">{question.text}</p>
    {!!question.options?.length && <div className="dsh-wp-work-question-options">
      {question.options.map(option => <button type="button" key={option} disabled={busy}
        onClick={() => setAnswer(option)}>{option}</button>)}
    </div>}
    <form className="dsh-wp-work-question-reply" onSubmit={submit}>
      <input aria-label="答复子会话提问" placeholder="直接回复子会话…" value={answer} maxLength={16000} disabled={busy}
        onChange={event => setAnswer(event.target.value)} />
      <Button type="submit" size="sm" variant="primary" disabled={busy || answer.trim() === ''}>直接回复</Button>
    </form>
  </section>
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
  /** 「右栏对照」：以该会话作右栏直接开双列；宿主没接双列时不渲染该动作。 */
  compareSession?(id: string): void
  /** 「交接」：把该会话交接成同项目的新会话（弹窗）；宿主没接交接时不渲染该动作。 */
  handoffSession?(id: string): void
  changePage(page: ProjectPage): void
  editTask(task?: ProjectTask): void
  canUpdateTask(task: ProjectTask): boolean
  editEvent(event?: AgendaItem, date?: string): void
  editReview(): void
  syncEvent(item: AgendaItem): void
  openFile?(path: string): void
  openTask?(task: ProjectTask): void
  acceptTask?(task: ProjectTask): void
  /** 工作台代答的子会话提问（`reply-question`）；宿主没接变更入口时不渲染答复框。 */
  change?(action: ProjectBoardChange): Promise<boolean> | void
  files: ReactNode
  newEvent: ReactNode
  taskList: ReactNode
  sessionActions: ReactNode
  leadControl: ReactNode
  projectMeta?: ReactNode
  splitButton?: ReactNode
  newSession?: ReactNode
  caseDashboard?: CaseDashboardData
  openCasePending?(): void
}

function ReviewActions({ task, busy, change }: {
  task: ProjectTask; busy: boolean; change: NonNullable<PageProps['change']>
}) {
  const [note, setNote] = useState<string>()
  const revision = task.revision ?? 0
  if (note !== undefined) return <form className="dsh-wp-work-question-reply" onSubmit={event => {
    event.preventDefault()
    if (note.trim() && !busy) void change({ action: 'reject-gate', id: task.id, revision, note: note.trim() })
  }}>
    <input autoFocus required aria-label="修改意见" placeholder="写明需要修改的内容" maxLength={2000}
      value={note} disabled={busy} onChange={event => setNote(event.target.value)} />
    <Button type="submit" size="sm" variant="primary" disabled={busy || !note.trim()}>发回原会话</Button>
    <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setNote(undefined)}>取消</Button>
  </form>
  return <>
    <Button type="button" size="sm" variant="primary" className="dsh-wp-dispatch-op-btn" disabled={busy}
      onClick={() => void change({ action: 'approve-gate', id: task.id, revision })}>批准放行</Button>
    <Button type="button" size="sm" variant="outline" className="dsh-wp-dispatch-op-btn" disabled={busy}
      onClick={() => setNote('')}>退回修改</Button>
  </>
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

  if (page === 'sessions') return <div className="dsh-wp-work-stack">
    <ProjectSessions rows={props.sessions} lead={lead} actions={props.sessionActions}
      open={props.openSession} configureLead={props.configureLead} unlink={props.unlinkSession} busy={props.busy}
      compare={props.compareSession} handoff={props.handoffSession} />
  </div>

  if (page === 'files') return <div className="dsh-wp-work-stack">
    <section className="dsh-wp-work-section dsh-wp-work-files-card" aria-label="项目文件">{props.files}</section>
  </div>

  if (page === 'schedule-tasks') return <div className="dsh-wp-work-schedule-grid">
    <ProjectCalendar items={agenda} select={visitAgenda} date={props.calendarDate} setDate={props.onCalendarDate}
      sync={props.syncEvent} results={detail?.syncResults} newEvent={props.newEvent} />
    {props.taskList}
  </div>

  const upcoming = agenda.filter(item => item.date >= today()).slice(0, 5)
  const completions = new Map<string, string>()
  for (const item of detail?.activity ?? []) {
    if (item.kind === 'task' && item.target && item.title.startsWith('已完成 · ') && !completions.has(item.target)) {
      completions.set(item.target, item.at)
    }
  }
  const recent = tasks.filter(task => task.state === 'done' && !task.hearingId).reverse().sort((a, b) =>
    (completions.get(b.id) ?? '').localeCompare(completions.get(a.id) ?? '')).slice(0, 3)
  const dispatches = [
    ...tasks.filter(task => task.state === 'waiting'),
    ...tasks.filter(task => task.state === 'review'),
    ...tasks.filter(task => task.state === 'interrupted'),
    ...tasks.filter(task => task.state === 'active'),
    ...tasks.filter(task => task.state === 'blocked'),
    ...recent,
  ]
  const attention = tasks.filter(task => ['waiting', 'review', 'interrupted'].includes(task.state)).length
  const activity = detail?.activity ?? []
  const activityEntry = (item: ProjectWorkbench['activity'][number]) => {
    const task = item.kind === 'task' ? tasks.find(row => row.id === item.target) : undefined
    const event = item.kind === 'calendar' ? agenda.find(row => row.kind !== 'task' && row.id === item.target) : undefined
    return <Entry key={item.id} title={item.title} meta={activityTime(item.at)}
      onClick={task ? () => visitTask(task) : event ? () => visitAgenda(event) : undefined} />
  }
  const inLeadMode = props.leadMode === 'lead'
  const caseDash = props.caseDashboard
  const pendingItems = (caseDash?.pendingItems ?? []).filter(item => !item.done)
  const pendingCount = caseDash ? caseDash.pendingOpenCount : 0
  const recentArtifacts = caseDash?.recentArtifacts ?? []
  const nextEvent = caseDash?.nextEvent?.at ? caseDash.nextEvent : undefined
  const showLeadingSlot = pendingItems.length > 0 && dispatches.length > 0
  const openPendingView = props.openCasePending ?? caseDash?.openPending
  const progressParts = [
    attention ? `${attention} 项待处理` : '',
    pendingCount > 0 ? `${pendingCount} 项待核` : '',
  ].filter(Boolean)
  const progressTitle = progressParts.length ? `项目进展 · ${progressParts.join(' · ')}` : '项目进展'
  return <div className="dsh-wp-work-stack">
    <section className="dsh-wp-work-lead" aria-label="主会话编排">
      <div className="dsh-wp-work-lead-copy">
        <div className="dsh-wp-work-lead-title-row">
          <LeadStar active={Boolean(lead && inLeadMode)} />
          <h4>{lead ? props.sessionName(lead) : '尚未设置主会话'}</h4>
          {lead && <button type="button" className="dsh-wp-mode-pill" data-lead-mode={props.leadMode}
            disabled={props.busy} title={inLeadMode ? '点击切换至一般工作模式 (/work)' : '点击切换至任务拆解模式 (/lead)'}
            onClick={props.toggleLeadMode}>
            <span className="dsh-wp-mode-dot" aria-hidden="true" />
            {inLeadMode ? '任务拆解模式 · /lead' : '一般工作模式 · /work'}
          </button>}
          {lead && props.leadStatus && <span className="dsh-wp-board-meta">{props.leadStatus}</span>}
        </div>
        {lead
          ? props.projectMeta && <span className="dsh-wp-work-lead-sub">{props.projectMeta}</span>
          : <span className="dsh-wp-board-meta">指定一条主会话后，可在此一键切换 /lead 拆解并自动回流产出。{props.projectMeta ? <> · {props.projectMeta}</> : null}</span>}
      </div>
      <div className="dsh-wp-work-lead-control">
        {lead && <Button type="button" size="sm" variant="outline" className="dsh-wp-work-lead-open" onClick={() => props.openSession(lead)}>进入主会话 ↗</Button>}
        {props.splitButton}
        {props.newSession}
        {props.leadControl}
      </div>
    </section>
    <Block title={progressTitle} button={<div className="dsh-wp-work-section-head-actions">
      {openPendingView && pendingItems.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={openPendingView}>全部待核 ↗</Button>}
      <Button type="button" size="sm" variant="ghost" onClick={() => changePage('schedule-tasks')}>全部任务</Button>
    </div>}>
      {(dispatches.length || pendingItems.length) ? <div className="dsh-wp-work-dispatches">{dispatches.map(task => {
        const title = taskTitle(task, props.sessionName)
        const carrier = !!task.hearingId ? '庭审准备' : task.dispatchKind === 'subagent' || task.child ? '子代理'
          : task.dispatchKind === 'session' || task.source === 'delegated' ? '独立会话' : '手动任务'
        const summary = task.callbackSummary ? stripMarkdown(task.callbackSummary) : undefined
        const question = task.state === 'waiting' ? task.pendingQuestion : undefined
        return <article key={projectTaskSyncKey(task)} className="dsh-wp-work-dispatch">
          <div className="dsh-wp-work-dispatch-row">
            <div className="dsh-wp-work-dispatch-title">
              {showLeadingSlot && <span className="dsh-wp-work-lead-slot" data-task-state={task.state} aria-hidden="true">
                <span className="dsh-wp-work-lead-dot" />
              </span>}
              <button type="button" className={task.hearingId ? 'dsh-wp-work-pending-title' : 'dsh-wp-board-task'}
                title={task.hearingId ? title : undefined} onClick={() => visitTask(task)}>{title}</button>
              <RuntimeIcon provider={task.runtimeProvider} />
              {task.decisionGate?.required && task.state === 'review' && !!task.revision &&
                <span className="dsh-wp-run-badge">第 {task.revision} 版</span>}
            </div>
            <div className="dsh-wp-work-dispatch-meta">
              <span className="dsh-wp-work-carrier" title={task.runId ? `批次 ${task.runId}` : undefined}>{carrier}</span>
              <span className="dsh-wp-state-pill" data-task-state={task.state}>{taskStates[task.state]}</span>
              {task.dueDate && <time className="dsh-wp-board-meta" dateTime={task.dueDate}>{dateLabel(task.dueDate)}到期</time>}
            </div>
            <div className="dsh-wp-board-actions dsh-wp-work-dispatch-actions">
              {props.openTask && (task.sessionId || task.child) && <Button type="button" size="sm" variant="outline"
                className="dsh-wp-dispatch-op-btn"
                onClick={() => props.openTask?.(task)}>进入会话</Button>}
              {task.state === 'review' && task.decisionGate?.required && props.change &&
                <ReviewActions key={task.revision ?? 0} task={task} busy={props.busy} change={props.change} />}
              {task.state === 'review' && !task.decisionGate?.required && props.acceptTask
                && (task.source !== 'team' || (task.teamRoot && task.revision !== undefined))
                && <Button type="button" size="sm" variant="outline" className="dsh-wp-dispatch-op-btn dsh-wp-dispatch-accept-btn" disabled={props.busy}
                  onClick={() => props.acceptTask?.(task)}>通过</Button>}
              {(task.state === 'active' || task.state === 'waiting') && task.source === 'delegated' && props.change
                && <Button type="button" size="sm" variant="ghost" className="dsh-wp-dispatch-op-btn" disabled={props.busy}
                  onClick={() => void props.change?.({ action: 'cancel-task', id: task.id })}>取消</Button>}
              {task.state === 'interrupted' && task.source === 'delegated' && props.change
                && <Button type="button" size="sm" variant="primary" className="dsh-wp-dispatch-op-btn" disabled={props.busy}
                  onClick={() => void props.change?.({ action: 'resume-task', id: task.id })}>继续执行</Button>}
            </div>
          </div>
          {task.state === 'review' && task.acceptanceCriteria &&
            <p className="dsh-wp-work-question-text">验收标准 · {task.acceptanceCriteria}</p>}
          {summary && <p className="dsh-wp-work-callback" title={summary}>{summary}</p>}
          {question && (props.change
            ? <QuestionReply key={question.id} question={question} busy={props.busy}
                reply={answer => props.change?.({ action: 'reply-question', id: task.id, askId: question.id, answer })} />
            : <section className="dsh-wp-work-question" aria-label="待答复的子会话提问">
                <div className="dsh-wp-work-question-head">
                  <span className="dsh-wp-state-pill" data-task-state="waiting">待答复</span>
                </div>
                <p className="dsh-wp-work-question-text">{question.text}</p>
              </section>)}
          {(!!task.artifactsJson?.length || task.callbackFullPath) && <div className="dsh-wp-work-artifacts" aria-label="产出文件">
            {(task.artifactsJson ?? []).map(path => openFile
              ? <button type="button" key={path} className="dsh-wp-work-file-chip" title={path} onClick={() => openFile(path)}>
                  <FileChipIcon /><span>{basename(path)}</span>
                </button>
              : <span key={path} className="dsh-wp-work-file-chip" title={path}><FileChipIcon /><span>{basename(path)}</span></span>)}
            {task.callbackFullPath && (openFile
              ? <button type="button" key="callback-full" className="dsh-wp-work-file-chip" title={task.callbackFullPath}
                  onClick={() => openFile(task.callbackFullPath!)}>
                  <FileChipIcon /><span>完整回报 .md</span>
                </button>
              : <span key="callback-full" className="dsh-wp-work-file-chip" title={task.callbackFullPath}>
                  <FileChipIcon /><span>完整回报 .md</span>
                </span>)}
          </div>}
        </article>
      })}{pendingItems.slice(0, 3).map(item => {
        const meta = item.due ? `${item.due.length >= 10 ? dateLabel(item.due.slice(0, 10)) : item.due}到期` : ''
        return <article key={`pending:${item.id}`} className="dsh-wp-work-dispatch dsh-wp-work-pending-row">
          <div className="dsh-wp-work-dispatch-row">
            <div className="dsh-wp-work-dispatch-title">
              {caseDash?.togglePending && <span className="dsh-wp-work-lead-slot">
                <input type="checkbox" className="dsh-wp-work-pending-check"
                  disabled={props.busy} aria-label={`完成待核：${item.title}`}
                  onChange={event => void caseDash.togglePending?.(item.id, event.target.checked)} />
              </span>}
              {openPendingView
                ? <button type="button" className="dsh-wp-work-pending-title" title={item.title} onClick={openPendingView}>{item.title}</button>
                : <span className="dsh-wp-work-pending-title" title={item.title}>{item.title}</span>}
            </div>
            <div className="dsh-wp-work-dispatch-meta">
              <span className="dsh-wp-state-pill" data-task-state="review">待核</span>
              {item.issueRef && <span className="dsh-wp-run-badge">{item.issueRef}</span>}
              {meta && <span className="dsh-wp-board-meta">{meta}</span>}
            </div>
          </div>
        </article>
      })}</div> : <Empty>暂无进行中、待验收或最近完成的任务。</Empty>}
    </Block>
    <div className="dsh-wp-work-columns dsh-wp-work-summaries">
      <Block title="近期截止与日程" button={<Button type="button" size="sm" variant="ghost"
        onClick={() => changePage('schedule-tasks')}>日程与任务 ↗</Button>}>
        {nextEvent && <Entry title={nextEvent.title || '开庭 / 程序节点'} badge="程序节点"
          meta={[nextEvent.at.length >= 10 ? activityTime(nextEvent.at) : nextEvent.at, nextEvent.location].filter(Boolean).join(' · ')}
          onClick={() => changePage('schedule-tasks')} />}
        {!nextEvent && upcoming.length === 0 ? <Empty>{props.detailError ? '日程暂时无法读取' : detail ? '近期暂无日程' : '正在读取日程…'}</Empty>
          : upcoming.map(item => <Entry key={agendaKey(item)} title={item.title}
            meta={`${dateLabel(item.date)}${item.time ? ` ${item.time}` : ''} · ${types[item.kind]}`} onClick={() => visitAgenda(item)} />)}
      </Block>
      <Block title="项目动态与回顾" button={<Button type="button" variant="ghost" size="sm" onClick={props.editReview}>记录审阅</Button>}>
        {recentArtifacts.slice(0, 5).map(item => <Entry key={`art:${item.id}`} title={item.title}
          meta={[item.kind || '案件成果', item.at ? String(item.at).slice(0, 10) : ''].filter(Boolean).join(' · ')}
          onClick={item.path && caseDash?.openArtifact ? () => caseDash.openArtifact?.(item.path!) : undefined} />)}
        {(activity.length || recentArtifacts.length) ? activity.slice(0, 5).map(activityEntry)
          : <Empty>{props.detailError || (detail ? '暂无项目记录' : '正在读取项目记录…')}</Empty>}
        {activity.length > 5 && <details className="dsh-wp-work-history">
          <summary>查看较早动态</summary>
          {activity.slice(5).map(activityEntry)}
        </details>}
      </Block>
    </div>
  </div>
}

function ProjectSessions({ rows, lead, open, configureLead, unlink, busy, actions, compare, handoff }: {
  rows: PageProps['sessions']; lead?: string; open(id: string): void; configureLead: PageProps['configureLead']
  unlink?: PageProps['unlinkSession']; busy: boolean; actions: ReactNode; compare?(id: string): void
  handoff?: PageProps['handoffSession']
}) {
  const [query, setQuery] = useState('')
  const [leadOnly, setLeadOnly] = useState(false)
  const [menu, setMenu] = useState<string>()
  const trigger = useRef<HTMLButtonElement | null>(null)
  const needle = query.trim().toLocaleLowerCase()
  const visible = rows.filter(row => (!leadOnly || row.id === lead) && row.title.toLocaleLowerCase().includes(needle))
  return <section className="dsh-wp-work-section dsh-wp-work-sessions-card" aria-label="项目会话">
    <div className="dsh-wp-work-toolbar">
      <label className="dsh-wp-work-search">
        <IconSearchOutlineRegular size={16} />
        <input type="search" aria-label="搜索会话标题" placeholder="搜索会话标题…" value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <div className="dsh-wp-work-scope" role="group" aria-label="会话筛选">
        <button type="button" aria-pressed={!leadOnly} onClick={() => setLeadOnly(false)}>全部</button>
        <button type="button" aria-pressed={leadOnly} onClick={() => setLeadOnly(true)}>主会话</button>
      </div>
      {actions}
    </div>
    {visible.length ? <div className="dsh-wp-work-sessions-list">{visible.map(row => {
      const label = `${row.title}的会话操作`
      const isLead = row.id === lead
      const time = row.updatedAt && row.updatedAt > 0 ? `更新于 ${activityTime(row.updatedAt)}` : undefined
      return <div className="dsh-wp-work-action-row" key={row.id}>
        <Entry title={row.title} icon={<RuntimeIcon provider={row.runtimeProvider} />} badge={isLead ? '主会话' : undefined} meta={time} onClick={() => open(row.id)} />
        {compare && <button type="button" className="dsh-wp-work-compare" disabled={busy}
          title={`以「${row.title}」为右栏打开双列`} onClick={() => compare(row.id)}>右栏对照</button>}
        {handoff && <button type="button" className="dsh-wp-work-handoff" disabled={busy}
          title={`把「${row.title}」交接成新会话`} onClick={() => handoff(row.id)}>交接</button>}
        <Menu open={menu === row.id} onClose={() => setMenu(undefined)} align="end" portal dense
          anchor={<Button type="button" size="sm" variant="ghost" className="dsh-wp-board-more" aria-label={label} title={label}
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
    })}</div> : <Empty>{rows.length ? '没有符合条件的会话' : '暂无项目会话'}</Empty>}
  </section>
}

function ProjectCalendar({ items, select, date, setDate, sync, results, newEvent }: {
  items: AgendaItem[]; select(item: AgendaItem): void; date: string; setDate(date: string): void
  sync(item: AgendaItem): void; results?: ProjectSyncResult[]; newEvent: ReactNode
}) {
  const now = today()
  const month = date.slice(0, 7)
  const grouped = new Map<string, AgendaItem[]>()
  for (const item of items) {
    const group = grouped.get(item.date)
    if (group) group.push(item)
    else grouped.set(item.date, [item])
  }
  const rows = (entries: AgendaItem[]) => entries.map(item => <div key={agendaKey(item)} className="dsh-wp-work-action-row">
    <Entry title={item.title} meta={[item.time, types[item.kind], item.basis].filter(Boolean).join(' · ')} onClick={() => select(item)} />
    {item.kind !== 'task' && <div className="dsh-wp-board-actions">
      {results?.find(result => result.item === item.id)?.message && <span className="dsh-wp-board-meta">{results.find(result => result.item === item.id)?.message}</span>}
      <Button type="button" size="sm" variant="ghost" onClick={() => sync(item)}>同步…</Button>
    </div>}
  </div>)
  return <section className="dsh-wp-work-section dsh-wp-work-calendar-card" aria-label="项目日程">
    <header className="dsh-wp-work-calendar-head">
      <div className="dsh-wp-work-calendar-nav">
        <h4>{month.slice(0, 4)}年{Number(month.slice(5))}月</h4>
        <div className="dsh-wp-work-calendar-nav-group" role="group" aria-label="切换月份">
          <Button type="button" size="sm" variant="ghost" className="dsh-wp-work-calendar-nav-btn" onClick={() => setDate(`${moveMonth(month, -1)}-01`)}>上月</Button>
          <Button type="button" size="sm" variant="ghost" className="dsh-wp-work-calendar-nav-btn" onClick={() => setDate(now)}>今天</Button>
          <Button type="button" size="sm" variant="ghost" className="dsh-wp-work-calendar-nav-btn" onClick={() => setDate(`${moveMonth(month, 1)}-01`)}>下月</Button>
        </div>
      </div>
      {newEvent}
    </header>
    <div className="dsh-wp-work-calendar">
      {week.map(day => <span key={day} className="dsh-wp-work-weekday">{day}</span>)}
      {calendarDays(month).map(day => {
        const entries = grouped.get(day) ?? []
        return <button type="button" key={day} aria-label={`${day}${entries.length ? `，${entries.length} 项` : ''}`}
          aria-pressed={day === date} aria-current={day === now ? 'date' : undefined}
          data-outside={day.slice(0, 7) !== month || undefined} onClick={() => setDate(day)}>
          <span className="dsh-wp-work-calendar-daynum">{Number(day.slice(8))}</span>
          {entries.slice(0, 2).map(item => <span key={agendaKey(item)} className="dsh-wp-work-calendar-event"
            title={`${types[item.kind]} · ${item.title}`}>{item.title}</span>)}
          {entries.length > 2 && <span className="dsh-wp-work-calendar-count">+{entries.length - 2}</span>}
        </button>
      })}
    </div>
    <div className="dsh-wp-work-calendar-day">
      <h5>{dateLabel(date)}</h5>
      {grouped.get(date)?.length ? rows(grouped.get(date)!) : <Empty>当天暂无安排。可用右上角「新建日程」添加。</Empty>}
    </div>
  </section>
}

function useDatePickerPosition(
  open: boolean,
  anchorRef: { current: HTMLElement | null },
  panelRef: { current: HTMLElement | null },
): { top: number; left: number } {
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  useEffect(() => {
    if (!open) return
    const update = () => {
      const anchor = anchorRef.current
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const panelWidth = panelRef.current?.offsetWidth || 248
      const panelHeight = panelRef.current?.offsetHeight || 280
      const margin = 8
      const gap = 4
      const vw = window.innerWidth || 1024
      const vh = window.innerHeight || 768
      const left = Math.max(margin, Math.min(rect.left, vw - panelWidth - margin))
      const below = rect.bottom + gap
      const above = rect.top - panelHeight - gap
      const top = below + panelHeight <= vh - margin || above < margin
        ? Math.max(margin, Math.min(below, vh - panelHeight - margin))
        : above
      setPos({ top, left })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, anchorRef, panelRef])
  return pos
}

export function WorkbenchDateField({ value, label, required, disabled, change, compact = false }: {
  value: string; label: string; required: boolean; disabled: boolean; change(date: string): void; compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const dialogId = useId()
  const position = useDatePickerPosition(open && !disabled, trigger, panel)
  useEffect(() => {
    if (!open || disabled) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (trigger.current?.contains(target) || panel.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open, disabled])
  useEffect(() => {
    if (!open || disabled) return
    const selected = panel.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    const current = panel.current?.querySelector<HTMLButtonElement>('[aria-current="date"]')
    const focus = selected ?? current
    focus?.focus({ preventScroll: true })
  }, [open, disabled])
  const close = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }
  const choose = (date: string) => { change(date); close() }
  return <div className={compact ? 'dsh-wp-work-date-cell' : 'dsh-wp-board-field'} data-empty={compact && !value ? 'true' : undefined}>{compact ? null : label}
    <button className={compact ? 'dsh-wp-work-date-inline' : 'dsh-wp-board-select dsh-wp-work-date-trigger'} type="button" ref={trigger} disabled={disabled}
      aria-label={`${label}：${value || '请选择日期'}`} aria-haspopup="dialog" aria-expanded={open && !disabled}
      aria-controls={open && !disabled ? dialogId : undefined} onClick={() => {
        setMonth((value || today()).slice(0, 7)); setOpen(value => !value)
      }}>
      <span>{value ? value.replaceAll('-', '/') : compact ? '设到期日' : '请选择日期'}</span>
      {!compact && <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
        <rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M5 2v3m6-3v3M3 7h10" />
      </svg>}
    </button>
    {open && !disabled && createPortal(<div ref={panel} id={dialogId} className="dsh-wp-work-date-picker"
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
      <div className="dsh-wp-work-date-grid">
        {week.map(day => <span key={day}>{day}</span>)}
        {calendarDays(month).map(day => <button type="button" key={day} aria-label={day} aria-pressed={day === value}
          aria-current={day === today() ? 'date' : undefined} data-outside={day.slice(0, 7) !== month || undefined}
          onClick={() => choose(day)}>{Number(day.slice(8))}</button>)}
      </div>
      <footer>
        <Button type="button" size="sm" variant="ghost" onClick={() => choose(today())}>今天</Button>
        {!required && <Button type="button" size="sm" variant="ghost" onClick={() => choose('')}>清除</Button>}
      </footer>
    </div>, document.body)}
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
  return <form className="dsh-wp-board-form dsh-wp-work-edit" aria-label={title} onSubmit={submit}>
    <h4>{title}</h4>
    <label>{editor.kind === 'review' ? '审阅内容' : '名称'}
      <input name="title" defaultValue={event?.title ?? task?.title} autoFocus required maxLength={editor.kind === 'review' ? 500 : 200} disabled={busy} />
    </label>
    {editor.kind !== 'review' && <div className="dsh-wp-board-fields">
      <WorkbenchDateField value={date} label={editor.kind === 'task' ? '到期日' : '日期'}
        required={editor.kind === 'event'} disabled={busy} change={setDate} />
      {editor.kind === 'event' ? <label>时间<input type="time" name="time" defaultValue={event?.time} disabled={busy} /></label> :
        <div className="dsh-wp-board-field">关联会话
          <Select className="dsh-wp-board-select" listClassName="dsh-wp-board-options" aria-label="关联会话" value={session}
            disabled={busy} onChange={(event: { target: { value: string } }) => setSession(event.target.value)}>
            <option value="">暂不关联</option>{members.map(id => <option key={id} value={id}>{sessionName(id)}</option>)}
          </Select>
        </div>}
    </div>}
    {editor.kind === 'event' && <div className="dsh-wp-board-fields">
      <div className="dsh-wp-board-field">类别
        <Select className="dsh-wp-board-select" listClassName="dsh-wp-board-options" aria-label="类别" value={category}
          disabled={busy} onChange={(event: { target: { value: ProjectCalendarEvent['kind'] } }) => setCategory(event.target.value)}>
          <option value="event">日程</option><option value="deadline">期限</option>
        </Select>
      </div>
      <label>日期依据<input name="basis" maxLength={2000} defaultValue={event?.basis} disabled={busy} /></label>
    </div>}
    <div className="dsh-wp-board-actions dsh-wp-board-form-actions">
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
  const [exportedIcs, setExportedIcs] = useState(false)
  const exportIcs = () => {
    if (!item.date) return
    const text = formatIcsCalendar([{ id: identity, title: item.title, date: item.date }])
    const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${item.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || 'event'}.ics`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setExportedIcs(true)
  }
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
  return <form className="dsh-wp-board-form dsh-wp-work-edit" aria-label="同步项目事项" onSubmit={async event => {
    event.preventDefault()
    if (!destination || !method) return
    const input = { id: item.id, item: item.item, teamRoot: item.teamRoot, title: item.title }
    const completed = await change(method === 'calendar'
      ? { action: 'sync-calendar', ...input, calendarId: destination }
      : { action: 'sync-dida', ...input, listId: destination })
    setSyncedLabel(completed ? targets?.find(target => target.id === destination)?.label : undefined)
  }}>
    <h4>同步 {item.title}</h4>
    <div className="dsh-wp-board-actions">
      <Button type="button" variant={method === 'calendar' ? 'primary' : 'outline'} aria-pressed={method === 'calendar'}
        disabled={busy || !item.date} onClick={() => selectMethod('calendar')}>{syncMethods.calendar}</Button>
      <Button type="button" variant={method === 'dida' ? 'primary' : 'outline'} aria-pressed={method === 'dida'}
        disabled={busy} onClick={() => selectMethod('dida')}>{syncMethods.dida}</Button>
      <Button type="button" variant="outline" disabled={busy || !item.date} onClick={exportIcs}>导出 .ics 日历文件</Button>
    </div>
    {!item.date && <span className="dsh-wp-board-meta">事项有日期时可同步到外部日历或导出 .ics。</span>}
    {exportedIcs && <span role="status">已导出 .ics 日历文件，双击即可导入系统日历。</span>}
    {method && <div className="dsh-wp-board-field">{method === 'calendar' ? '目标日历' : '目标清单'}
      <Select className="dsh-wp-board-select" listClassName="dsh-wp-board-options" aria-label={method === 'calendar' ? '目标日历' : '目标清单'}
        value={destination} disabled={busy || !targets?.length} onChange={(event: { target: { value: string } }) => setDestination(event.target.value)}>
        <option value="">{error ? '目标不可用' : targets?.length === 0 ? '没有可写目标' : targets ? '请选择目标' : '正在读取目标…'}</option>
        {targets?.map(target => <option value={target.id} key={target.id}>{target.label}</option>)}
      </Select>
    </div>}
    {error && <p role="alert" className="dsh-wp-board-notice">{error}</p>}
    {syncedLabel && <span role="status">已同步到 {syncedLabel}</span>}
    {last && <span className="dsh-wp-board-meta">上次同步 · {syncMethods[last.method]}{lastTarget ? ` · ${lastTarget}` : ''} · {activityTime(last.at)} · {last.message}</span>}
    <div className="dsh-wp-board-actions dsh-wp-board-form-actions">
      <Button type="button" variant="ghost" onClick={close} disabled={busy}>关闭</Button>
      <Button type="submit" variant="primary" disabled={busy || !destination}>同步</Button>
    </div>
  </form>
}
