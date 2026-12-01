import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button, IconChevronLeftOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'

import type { ClientSlotsService } from './context.ts'
import { basename } from './paths.ts'
import { Select } from './profile/index.js'

const PANEL = 'dsh-workplace-pro/folder-split'
const CHAT = 'workplace.folder.conversation'

export interface FolderSplitSelection {
  storageKey: string
  path: string
  sessions: { id: string; title: string }[]
  pair: [string, string]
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
  retain(id: string, options: { source: string }): SplitSessionReference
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
      retained = sessions.retain(id, { source: 'workplaceFolderSplit' })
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

export function mountFolderSplit(slots: ClientSlotsService, layout: SplitLayout, sessions: SplitSessionService) {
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

  function MainPanel(props: MainSlots): ReactNode {
    const selection = useSyncExternalStore(subscribe, snapshot)
    return <section className="dsh-cxp-split" aria-label="文件夹会话分屏">
      <header className="dsh-cxp-split-header">
        <Button size="sm" variant="ghost" className="dsh-cxp-split-back" title="返回单会话" aria-label="返回单会话" onClick={back}>
          <IconChevronLeftOutlineRegular size={16} />
        </Button>
        <h2 title={selection?.path}>{selection === undefined ? '文件夹会话' : basename(selection.path)}</h2>
      </header>
      {selection === undefined ? <p>从项目文件夹选择要分屏的会话。</p> : (
        <div className="dsh-cxp-split-body">
          {selection.pair.map((id, index) => {
            const other = selection.pair[1 - index]
            const title = selection.sessions.find(item => item.id === id)?.title
            return <section key={index} className="dsh-cxp-split-pane" aria-label={index === 0 ? '左侧会话' : '右侧会话'}>
              <div className="dsh-cxp-split-toolbar">
                <Select className="dsh-cxp-split-select" listClassName="dsh-cxp-split-options"
                  aria-label={index === 0 ? '选择左侧会话' : '选择右侧会话'} title={title}
                  value={id} onChange={(event: { target: { value: string } }) => {
                    const next = event.target.value
                    if (next === id || next === other || !selection.sessions.some(item => item.id === next)) return
                    const pair: [string, string] = index === 0 ? [next, selection.pair[1]] : [selection.pair[0], next]
                    update({ ...selection, pair })
                  }}>
                  {selection.sessions.filter(item => item.id !== other).map(item => (
                    <option key={item.id} value={item.id} title={item.title}>{item.title}</option>
                  ))}
                </Select>
              </div>
              <div className="dsh-cxp-split-chat">
                <Pane key={id} {...props} id={id} sessions={sessions} />
              </div>
            </section>
          })}
        </div>
      )}
    </section>
  }

  const disposeMain = slots.inject('main', () =>
    slots.register({ name: 'main', key: PANEL, children: { [CHAT]: { kind: 'single', scope: 'session' } } }, MainPanel))
  const disposeChat = slots.inject(CHAT, () => slots.register({ name: CHAT }, EmbeddedChat))
  return {
    show(workspaceId: string, path: string, records: FolderSplitSelection['sessions'], currentId: string): void {
      const first = records.find(item => item.id === currentId)?.id ?? records[0]?.id
      const second = records.find(item => item.id !== first)?.id
      if (first === undefined || second === undefined) return
      const storageKey = 'dsh-workplace-pro:folder-split:' + JSON.stringify([workspaceId, path])
      let saved: unknown = selected?.storageKey === storageKey ? selected.pair : undefined
      if (saved === undefined) {
        try { saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') } catch { /* use the default pair */ }
      }
      const pair: [string, string] = Array.isArray(saved) && saved.length === 2 && saved[0] !== saved[1]
        && saved.every(id => records.some(item => item.id === id)) ? [saved[0], saved[1]] : [first, second]
      update({ storageKey, path, sessions: records, pair })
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
