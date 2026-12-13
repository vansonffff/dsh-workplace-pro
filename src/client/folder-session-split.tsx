import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button, IconChevronLeftOutlineRegular, IconFullscreenOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'

import type { ClientSlotsService } from './context.ts'
import { basename } from './paths.ts'
import { Select } from './profile/index.js'

const PANEL = 'dsh-workplace-pro/folder-split'
const CHAT = 'workplace.folder.conversation'

export interface FolderSplitSelection {
  workspaceId: string
  storageKey: string
  path: string
  sessions: { id: string; title: string }[]
  /** 左栏必有会话；右栏为 `null` 即空白新建态——单会话也能开双列。 */
  pair: [string, string | null]
}

/** 直接打开某一栏时选中的会话（工作台「右栏对照」等一級入口用）。 */
export interface SplitShowOptions {
  /** 显式指定右栏会话；`null` 表示右栏空白态。 */
  secondaryId?: string | null
}

/**
 * 双列面板对外的三个动作。全部可选：宿主缺少某个能力时对应按钮不渲染，
 * 面板本身仍可切换两侧会话。
 */
export interface SplitPanelActions {
  /** 在指定项目目录下新建会话，完成后挂载到本栏。 */
  createSession?(workspaceId: string, path: string): Promise<{ id: string; title: string }>
  /** 单栏全屏：把该会话交回产品的主会话视图。 */
  openSingle?(sessionId: string): void
  /** 1B 跨会话交接：把源会话交接成新会话并挂到对侧栏。 */
  handoffToPane?(sourceSessionId: string, workspaceId: string, path: string):
    Promise<{ id: string; title: string; draftPrompt?: string } | undefined>
}

export interface SplitLayout {
  selectPanel(id: string | null): void
  panelInfo: { getSnapshot(): { activePanelId: string | null } }
}

export interface SplitSessionReference {
  binding: unknown
  ready: Promise<unknown>
  release(): void
}

export interface SplitSessionService {
  retain(id: string, options: { source: string; facets?: { conversation: true } }): SplitSessionReference
}

interface EmbeddedChatProps {
  sessionId: string
  useSession<T>(selector: (session: {
    blank: boolean; awaitingFirstTurn: boolean; running: boolean; openState: string; promptAttempted: boolean
  }) => T): T
  useConversation<T>(selector: (conversation: { activeTargets: ReadonlySet<unknown> }) => T): T
  renderFactorySlot(
    key: string, props: { variant: 'embedded'; phase: string; hero: boolean },
    options: { slots: { views: (props: { renderSlot(key: string, props: { view: string }): ReactNode }) => ReactNode }; fallback: ReactNode },
  ): ReactNode
}

function ChatOnly({ renderSlot }: { renderSlot(key: string, props: { view: string }): ReactNode }): ReactNode {
  return renderSlot('conversation.session', { view: 'chat' })
}

/** The same native factory and scope pattern used by DSH's embedded subagent conversation. */
function EmbeddedChat({ sessionId, useSession, useConversation, renderFactorySlot }: EmbeddedChatProps): ReactNode {
  const session = useSession(value => value)
  const hasTarget = useConversation(conversation => conversation.activeTargets.size > 0)
  const blank = !hasTarget && (session.blank || session.awaitingFirstTurn)
    && !session.running && !session.promptAttempted
  const hero = blank && session.openState === 'open'
  const phase = blank && session.openState === 'loading' ? 'settling' : hero ? 'hero' : 'active'
  return renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero }, {
    slots: { views: ChatOnly },
    fallback: <div role="alert">当前宿主未提供原生聊天面板（{sessionId}）</div>,
  })
}

interface MainSlots {
  SessionProvider(props: { session: SplitSessionReference; children: ReactNode }): ReactNode
  renderSlot(key: string, props: object): ReactNode
}

function Pane({ id, sessions, SessionProvider, renderSlot }: MainSlots & { id: string; sessions: SplitSessionService }): ReactNode {
  const [reference, setReference] = useState<SplitSessionReference>()
  const [error, setError] = useState<string>()
  useEffect(() => {
    let retained: SplitSessionReference
    try {
      retained = sessions.retain(id, { source: 'workplaceFolderSplit', facets: { conversation: true } })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
      return
    }
    setReference(retained)
    let active = true
    void retained.ready.catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : String(reason))
    })
    return () => { active = false; retained.release() }
  }, [id, sessions])
  if (error !== undefined) return <div role="alert">{error}</div>
  if (reference === undefined) return <div role="status">正在打开会话…</div>
  return <SessionProvider session={reference}>{renderSlot(CHAT, {})}</SessionProvider>
}

/**
 * Resolve one stored/default pair against the sessions that still exist.
 *
 * Rules: the left pane always holds a session; the right pane may be `null`
 * (empty new-chat state). An explicit `options.secondaryId` overrides anything
 * remembered; otherwise a legacy `[string, string]` (or the new
 * `[string, string | null]`) cache entry is honoured when BOTH ids still
 * resolve — a stale right column degrades to `null` instead of a dead pane.
 */
function resolvePair(
  first: string,
  records: FolderSplitSelection['sessions'],
  options: SplitShowOptions | undefined,
  saved: unknown,
): [string, string | null] {
  const exists = (id: unknown): id is string => typeof id === 'string' && records.some(item => item.id === id)
  if (options !== undefined && options.secondaryId !== undefined) {
    const secondary = options.secondaryId
    if (secondary === null) return [first, null]
    return exists(secondary) && secondary !== first ? [first, secondary] : [first, null]
  }
  if (Array.isArray(saved) && saved.length === 2) {
    const left = exists(saved[0]) ? saved[0] : first
    const right = exists(saved[1]) && saved[1] !== left ? saved[1] : null
    return [left, right]
  }
  return [first, records.find(item => item.id !== first)?.id ?? null]
}

export function mountFolderSplit(
  slots: ClientSlotsService,
  layout: SplitLayout,
  sessions: SplitSessionService,
  actions: SplitPanelActions = {},
) {
  let selected: FolderSplitSelection | undefined
  const listeners = new Set<() => void>()
  const snapshot = () => selected
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
  const update = (selection: FolderSplitSelection): void => {
    selected = selection
    try { localStorage.setItem(selection.storageKey, JSON.stringify(selection.pair)) } catch { /* remains available in memory */ }
    for (const listener of listeners) listener()
  }
  const back = () => layout.selectPanel(null)

  /** One column: 会话下拉 + 新对话 + 全屏（+ 可选的对侧交接），下方是会话本体或空态。 */
  function SplitPane(props: MainSlots & { index: 0 | 1; selection: FolderSplitSelection }): ReactNode {
    const { index, selection } = props
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string>()
    const id = selection.pair[index]
    const other = selection.pair[1 - index]
    const label = index === 0 ? '左侧' : '右侧'
    const label2 = index === 0 ? '左栏' : '右栏'
    /** The store is the source of truth: an awaited action must not clobber a newer pair. */
    const latest = (): FolderSplitSelection => selected ?? selection
    const mount = (created: { id: string; title: string }, side: 0 | 1): void => {
      const current = latest()
      const pair: [string, string | null] = side === 0
        ? [created.id, current.pair[1]]
        : [current.pair[0], created.id]
      const list = current.sessions.some(item => item.id === created.id)
        ? current.sessions
        : [...current.sessions, { id: created.id, title: created.title }]
      update({ ...current, sessions: list, pair })
    }
    const run = async (task: () => Promise<{ id: string; title: string } | undefined>, side: 0 | 1): Promise<void> => {
      setBusy(true)
      setError(undefined)
      try {
        const created = await task()
        if (created !== undefined) mount(created, side)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : String(reason))
      } finally { setBusy(false) }
    }
    const createInto = (side: 0 | 1): Promise<void> => run(async () => actions.createSession === undefined
      ? undefined
      : actions.createSession(selection.workspaceId, selection.path), side)
    const handoffInto = (source: string, side: 0 | 1): Promise<void> => run(async () => actions.handoffToPane === undefined
      ? undefined
      : actions.handoffToPane(source, selection.workspaceId, selection.path), side)
    const handoff = actions.handoffToPane
    const left = selection.pair[0]

    return <section className="dsh-wp-split-pane" aria-label={`${label}会话`}>
      <div className="dsh-wp-split-toolbar" role="group" aria-label={`${label2}会话工具条`}>
        <Select className="dsh-wp-split-select" listClassName="dsh-wp-split-options"
          aria-label={index === 0 ? '选择左侧会话' : '选择右侧会话'} title={selection.sessions.find(item => item.id === id)?.title}
          value={id ?? ''} disabled={busy}
          onChange={(event: { target: { value: string } }) => {
            const next = event.target.value
            if (next === '' || next === id || next === other || !selection.sessions.some(item => item.id === next)) return
            const current = latest()
            const pair: [string, string | null] = index === 0 ? [next, current.pair[1]] : [current.pair[0], next]
            update({ ...current, pair })
          }}>
          {id === null && <option value="">未选择会话</option>}
          {selection.sessions.filter(item => item.id !== other).map(item => (
            <option key={item.id} value={item.id} title={item.title}>{item.title}</option>
          ))}
        </Select>
        {actions.createSession !== undefined && <button type="button" className="dsh-wp-split-action" disabled={busy}
          title={`在${label2}新建对话`} onClick={() => void createInto(index)}>+ 新对话</button>}
        {handoff !== undefined && id !== null && <button type="button" className="dsh-wp-split-action" disabled={busy}
          title="把本栏会话交接成对侧的新对话" onClick={() => void handoffInto(id, index === 0 ? 1 : 0)}>交接到对侧</button>}
        {actions.openSingle !== undefined && id !== null && <button type="button" className="dsh-wp-split-icon-btn"
          title="全屏" aria-label={`${label}会话全屏`} disabled={busy}
          onClick={() => { actions.openSingle!(id); back() }}><IconFullscreenOutlineRegular size={16} /></button>}
      </div>
      {error !== undefined && <div role="alert" className="dsh-wp-split-error">{error}</div>}
      {id === null ? <div className="dsh-wp-split-empty" aria-label="右栏空白新建态">
        <p className="dsh-wp-split-empty-title">右栏还没有会话</p>
        <p className="dsh-wp-split-empty-note">在此新建一个对话即可左右对照，也可以从左侧会话交接新建。</p>
        <div className="dsh-wp-split-empty-actions">
          <Button type="button" size="sm" variant="primary" disabled={busy || actions.createSession === undefined}
            onClick={() => void createInto(1)}>在此新建对话</Button>
          {handoff !== undefined && left !== null && <Button type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => void handoffInto(left, 1)}>从左侧会话交接新建</Button>}
        </div>
      </div> : <div className="dsh-wp-split-chat">
        <Pane key={id} id={id} sessions={sessions} SessionProvider={props.SessionProvider} renderSlot={props.renderSlot} />
      </div>}
    </section>
  }

  function MainPanel(props: MainSlots): ReactNode {
    const selection = useSyncExternalStore(subscribe, snapshot)
    return <section className="dsh-wp-split" aria-label="文件夹会话分屏">
      <header className="dsh-wp-split-header">
        <Button size="sm" variant="ghost" className="dsh-wp-split-back" title="返回单会话" aria-label="返回单会话" onClick={back}>
          <IconChevronLeftOutlineRegular size={16} />
        </Button>
        <h2 title={selection?.path}>{selection === undefined ? '文件夹会话' : basename(selection.path)}</h2>
      </header>
      {selection === undefined ? <p>从项目文件夹选择要分屏的会话。</p> : (
        <div className="dsh-wp-split-body">
          <SplitPane key="left" index={0} selection={selection}
            SessionProvider={props.SessionProvider} renderSlot={props.renderSlot} />
          <SplitPane key="right" index={1} selection={selection}
            SessionProvider={props.SessionProvider} renderSlot={props.renderSlot} />
        </div>
      )}
    </section>
  }

  const disposeMain = slots.inject('main', () =>
    slots.register({ name: 'main', key: PANEL, children: { [CHAT]: { kind: 'single', scope: 'session' } } }, MainPanel))
  const disposeChat = slots.inject(CHAT, () => slots.register({ name: CHAT }, EmbeddedChat))
  return {
    show(
      workspaceId: string,
      path: string,
      records: FolderSplitSelection['sessions'],
      currentId: string,
      options?: SplitShowOptions,
    ): void {
      const first = records.find(item => item.id === currentId)?.id ?? records[0]?.id
      if (first === undefined) return
      const storageKey = 'dsh-workplace-pro:folder-split:' + JSON.stringify([workspaceId, path])
      let saved: unknown = selected?.storageKey === storageKey ? selected.pair : undefined
      if (saved === undefined) {
        try { saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') } catch { /* use the default pair */ }
      }
      const pair = resolvePair(first, records, options, saved)
      update({ workspaceId, storageKey, path, sessions: records, pair })
      layout.selectPanel(PANEL)
    },
    dispose(): void {
      if (layout.panelInfo.getSnapshot().activePanelId === PANEL) back()
      disposeChat()
      disposeMain()
      listeners.clear()
    },
  }
}
