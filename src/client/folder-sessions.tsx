import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'

import {
  Button, IconChevronLeftOutlineRegular, IconCompareSplitOutlineRegular,
  IconEllipsisOutlineRegular, IconRefreshOutlineRegular, Menu,
} from '@deepseek-ai/dsh-client-ui-primitives'

import type { FolderSessionChange, SpacesApi } from './api.ts'
import type { ClientWorkspacesService, SidebarTabStandardProps } from './context.ts'
import type { FolderSplitSelection } from './folder-session-split.tsx'
import { basename } from './paths.ts'

interface Status {
  running?: boolean
  pendingInteraction?: unknown
}

const noStatus = new Map<string, Status>()
const statusFallback = {
  getSnapshot: () => noStatus,
  subscribe: () => () => {},
}

export interface FolderSessionNavigation {
  openSession(id: string): void
  openHandoff?(id: string, file: string): void
  openSplit?(workspaceId: string, path: string, sessions: FolderSplitSelection['sessions'], currentId: string): void
  workspaceList: ClientWorkspacesService['list']
  useSessions: SidebarTabStandardProps['useSessions']
  status?: {
    subscribe(listener: () => void): () => void
    getSnapshot(): ReadonlyMap<string, Status>
  }
}

interface Props {
  api: SpacesApi
  workspaceId: string
  path: string
  isWorkspaceRoot: boolean
  currentSessionId: string
  navigation: FolderSessionNavigation
  onBack(): void
}

export function FolderSessions({ api, workspaceId, path, isWorkspaceRoot, currentSessionId, navigation, onBack }: Props): ReactNode {
  const [data, setData] = useState<Awaited<ReturnType<SpacesApi['folderSessions']>>>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [linking, setLinking] = useState(false)
  const [menu, setMenu] = useState<string | null>(null)
  const [picked, setPicked] = useState('')
  const [handoffFile, setHandoffFile] = useState<string>()
  const [reload, setReload] = useState(0)
  const summaries = navigation.useSessions(state => state.byId)
  const status = navigation.status ?? statusFallback
  const statuses = useSyncExternalStore(status.subscribe, status.getSnapshot)
  const workspaceList = navigation.workspaceList
  const subscribeWorkspaces = useCallback((listener: () => void) => workspaceList.subscribe(listener), [workspaceList])
  const workspaceSnapshot = useCallback(() => workspaceList.getSnapshot(), [workspaceList])
  const workspaces = useSyncExternalStore(subscribeWorkspaces, workspaceSnapshot)
  const members = workspaces.items.find(workspace => workspace.workspaceId === workspaceId)?.sessionIds ?? []
  const title = (id: string): string => summaries[id]?.displayTitle ?? id
  const ids = data?.ids ?? []
  const choices = [...members]
    .filter(id => !ids.includes(id) && summaries[id] !== undefined)
    .sort((a, b) => title(a).localeCompare(title(b)))

  useEffect(() => {
    let active = true
    void api.folderSessions(workspaceId, path).then(
      result => { if (active) { setData(result); setError(undefined); setLoading(false) } },
      reason => {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason))
          setLoading(false)
        }
      },
    )
    return () => { active = false }
  }, [api, workspaceId, path, reload])

  const change = async (operation: FolderSessionChange): Promise<void> => {
    if (data === undefined || busy || loading) return
    setBusy(true)
    setError(undefined)
    try {
      const result = await api.changeFolderSession(workspaceId, path, operation)
      setData({ ...data, ids: result.ids })
      if (operation.action === 'bind') { setPicked(''); setLinking(false) }
      if (operation.action === 'create' && result.sessionId !== undefined) {
        if (operation.handoffFile !== undefined) {
          setHandoffFile(undefined)
          if (result.handoffFile === undefined || navigation.openHandoff === undefined) {
            throw new Error('原生会话已创建，但未能填入交接草稿。可从列表打开该会话。')
          }
          navigation.openHandoff(result.sessionId, result.handoffFile)
        } else navigation.openSession(result.sessionId)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setBusy(false)
    }
  }

  const disabled = busy || loading
  const canLinkCurrent = members.includes(currentSessionId) && !ids.includes(currentSessionId)
  const canHandoff = data?.canCreate && navigation.openHandoff !== undefined
  const reloadList = () => { setLoading(true); setReload(value => value + 1) }

  return (
    <section className="dsh-cxp-folder-sessions" aria-label="文件夹会话">
      <header className="dsh-cxp-folder-sessions-header">
        <button type="button" className="dsh-cxp-tab-icon-btn" title="返回文件夹" aria-label="返回文件夹" onClick={onBack}>
          <IconChevronLeftOutlineRegular size={16} />
        </button>
        <div>
          <h2>文件夹会话</h2>
          <p title={path}>{isWorkspaceRoot ? '根目录' : basename(path)}</p>
        </div>
      </header>
      <div className="dsh-cxp-folder-sessions-body">
        <div className="dsh-cxp-folder-sessions-tools" role="group" aria-label="会话操作">
          {data?.canCreate && <Button variant="primary" size="sm" className="dsh-cxp-folder-session-create" disabled={disabled} onClick={() => void change({ action: 'create' })}>
            在此新建会话
          </Button>}
          {data !== undefined && !data.implicitMembers && (canLinkCurrent || choices.length > 0 || linking) &&
            <Button variant="outline" size="sm" disabled={disabled} aria-expanded={linking} onClick={() => {
              setLinking(!linking); setHandoffFile(undefined)
            }}>关联会话</Button>}
          {ids.length >= 1 && navigation.openSplit !== undefined &&
            <button type="button" className="dsh-cxp-tab-icon-btn" title="双窗查看" aria-label="双窗查看" disabled={disabled}
              onClick={() => {
                try { navigation.openSplit?.(workspaceId, path, ids.map(id => ({ id, title: title(id) })), currentSessionId) }
                catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
              }}><IconCompareSplitOutlineRegular size={16} /></button>}
          <Menu open={menu === 'toolbar'} onClose={() => setMenu(null)} align="end" portal dense
            anchor={<button type="button" className="dsh-cxp-tab-icon-btn" title="更多操作" aria-label="更多操作"
              aria-haspopup="menu" aria-expanded={menu === 'toolbar'} disabled={disabled}
              onClick={() => setMenu(menu === 'toolbar' ? null : 'toolbar')}><IconEllipsisOutlineRegular size={16} /></button>}
            items={[
              ...(canHandoff ? [{ id: 'handoff', label: '从交接文件新建' }] : []),
              { id: 'refresh', label: '刷新', icon: <IconRefreshOutlineRegular size={14} /> },
            ]}
            onSelect={item => {
              setMenu(null)
              if (item === 'refresh') reloadList()
              if (item === 'handoff') { setHandoffFile(''); setLinking(false) }
            }} />
        </div>
        {error !== undefined && <div role="alert" className="dsh-cxp-folder-sessions-error">{error}</div>}
        {loading && <div role="status" className="dsh-cxp-folder-sessions-meta">正在加载会话…</div>}
        {linking && !data?.implicitMembers && <div className="dsh-cxp-folder-sessions-form">
          {canLinkCurrent && <Button size="sm" variant="ghost" disabled={disabled}
            onClick={() => void change({ action: 'bind', sessionId: currentSessionId })}>关联当前会话</Button>}
          {choices.length > 0 && <form onSubmit={event => {
            event.preventDefault()
            if (choices.includes(picked)) void change({ action: 'bind', sessionId: picked })
          }}>
            <select aria-label="选择已有会话" disabled={disabled} value={choices.includes(picked) ? picked : ''}
              onChange={event => setPicked(event.target.value)}>
              <option value="">选择已有会话</option>
              {choices.map(id => <option key={id} value={id}>{title(id)}</option>)}
            </select>
            <Button type="submit" variant="outline" size="sm" disabled={disabled || !choices.includes(picked)}>关联</Button>
          </form>}
        </div>}
        {handoffFile !== undefined && <div className="dsh-cxp-folder-sessions-form">
          <label htmlFor="dsh-cxp-handoff-file">交接文件相对路径</label>
          <form onSubmit={event => {
            event.preventDefault()
            if (handoffFile.trim() !== '') void change({ action: 'create', handoffFile: handoffFile.trim() })
          }}>
            <input id="dsh-cxp-handoff-file" type="text" aria-label="交接文件相对路径" placeholder="例如 过程稿/交接.md" value={handoffFile}
              disabled={disabled} onChange={event => setHandoffFile(event.target.value)} />
            <Button type="submit" variant="outline" size="sm" disabled={disabled || handoffFile.trim() === ''}>打开交接草稿</Button>
            <Button size="sm" disabled={busy} onClick={() => setHandoffFile(undefined)}>取消</Button>
          </form>
        </div>}
        {!loading && data !== undefined && ids.length === 0 &&
          <div className="dsh-cxp-folder-sessions-meta">暂无关联会话</div>}
        {ids.length > 0 && <ul className="dsh-cxp-folder-session-list" aria-label="已关联会话">
          {ids.map(id => {
            const state = statuses.get(id)
            const label = state?.pendingInteraction !== undefined ? '待处理' : state?.running === true ? '运行中' : undefined
            const rowMenu = 'row:' + id
            return <li key={id} data-current={id === currentSessionId || undefined}>
              <button type="button" className="dsh-cxp-folder-session-title" title={title(id)}
                aria-current={id === currentSessionId ? 'true' : undefined} onClick={() => navigation.openSession(id)}>{title(id)}</button>
              {label !== undefined && <span role="status" className="dsh-cxp-folder-sessions-meta">{label}</span>}
              {!data?.implicitMembers && <Menu open={menu === rowMenu} onClose={() => setMenu(null)} align="end" portal dense
                anchor={<button type="button" className="dsh-cxp-tab-icon-btn" title="会话操作" aria-label={`会话操作：${title(id)}`}
                  aria-haspopup="menu" aria-expanded={menu === rowMenu} disabled={disabled}
                  onClick={() => setMenu(menu === rowMenu ? null : rowMenu)}><IconEllipsisOutlineRegular size={16} /></button>}
                items={[{ id: 'unbind', label: '解除关联' }]}
                onSelect={() => { setMenu(null); void change({ action: 'unbind', sessionId: id }) }} />}
            </li>
          })}
        </ul>}
      </div>
    </section>
  )
}
