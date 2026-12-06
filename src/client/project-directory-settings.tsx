import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { WORKSPACE_ROOT_FOLDER, type WorkspaceProjectMode, type WorkspaceProjectSettings, type ProjectWorkbench } from '../project-board-types.ts'
import { createProjectBoardApi } from './api.ts'
import type { ClientWorkspaceView } from './context.ts'

const modes: { id: WorkspaceProjectMode; label: string }[] = [
  { id: 'single', label: '根目录即项目' },
  { id: 'multiple', label: '子文件夹是项目' },
]

export function ProjectModeButtons({ value, busy, select }: {
  value: WorkspaceProjectMode | null; busy: boolean; select(mode: WorkspaceProjectMode): void
}) {
  return <div className="dsh-cxp-segmented" role="group" aria-label="工作区项目模式">
    {modes.map(mode => <button type="button" key={mode.id} className="dsh-cxp-segmented-item"
      aria-pressed={value === mode.id} disabled={busy} onClick={() => { if (value !== mode.id) select(mode.id) }}>{mode.label}</button>)}
  </div>
}

export function ProjectDirectorySettings({ api, workspace, onModeChanged }: {
  api: ReturnType<typeof createProjectBoardApi>; workspace: ClientWorkspaceView; onModeChanged?(): void
}) {
  const [settings, setSettings] = useState<WorkspaceProjectSettings>()
  const [expanded, setExpanded] = useState(false)
  const [archive, setArchive] = useState<{ projectId: string; detail?: ProjectWorkbench; error?: string }>()
  const [status, setStatus] = useState<string>()
  const [busy, setBusy] = useState(false)
  const { workspaceId, path } = workspace
  useEffect(() => {
    let active = true
    void api.read(workspaceId, '', false).then(value => { if (active) setSettings(value.settings) },
      reason => { if (active) setStatus(reason instanceof Error ? reason.message : String(reason)) })
    return () => { active = false }
  }, [api, workspaceId])
  const configure = async (mode: WorkspaceProjectMode) => {
    setBusy(true)
    setStatus(undefined)
    try {
      await api.change(workspaceId, path, { action: 'configure', mode })
      onModeChanged?.()
      setSettings((await api.read(workspaceId, '', false)).settings)
      setArchive(undefined)
      setStatus('项目模式已保存')
    } catch (reason) {
      setStatus(reason instanceof Error ? reason.message : String(reason))
    } finally { setBusy(false) }
  }
  const openArchive = async (projectId: string) => {
    setArchive({ projectId })
    const update = (result: { detail?: ProjectWorkbench; error?: string }) =>
      setArchive(current => current?.projectId === projectId ? { projectId, ...result } : current)
    try { update({ detail: await api.detail(workspaceId, projectId) }) }
    catch (reason) { update({ error: reason instanceof Error ? reason.message : String(reason) }) }
  }
  return <div className="dsh-cxp-settings-group-body">
    <div className="dsh-cxp-settings-row">
      <div className="dsh-cxp-settings-row-copy">
        <span className="dsh-cxp-settings-row-label">工作区项目模式</span>
        <span className="dsh-cxp-settings-row-desc">切换模式会保留原项目的任务、日程和会话记录。</span>
      </div>
      {settings && <ProjectModeButtons value={settings.mode} busy={busy} select={mode => void configure(mode)} />}
    </div>
    {settings && settings.archived.length > 0 && <div className="dsh-cxp-settings-archive">
      <Button type="button" size="sm" variant="outline" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>旧项目记录</Button>
      {expanded && <div className="dsh-cxp-dialog-rows">{settings.archived.map(record => <div key={record.projectId} className="dsh-cxp-dialog-row">
        <div className="dsh-cxp-root-info">
          <Button type="button" variant="ghost" aria-expanded={archive?.projectId === record.projectId}
            onClick={() => archive?.projectId === record.projectId ? setArchive(undefined) : void openArchive(record.projectId)}>
            {record.folder === WORKSPACE_ROOT_FOLDER ? '根目录' : record.folder}
          </Button>
          {archive?.projectId === record.projectId && <div className="dsh-cxp-dialog-hint">
            <p>{record.members.length} 个关联会话{record.missing ? ' · 目录不可用' : ''}</p>
            {record.tasks.filter(task => !task.implicit).map(task => <p key={JSON.stringify([task.teamRoot, task.id])}>{task.title}{task.dueDate ? ` · ${task.dueDate}` : ''}</p>)}
            {archive.detail?.events.map(event => <p key={event.id}>{event.date} · {event.title}</p>)}
            {archive.detail?.activity.map(entry => <p key={entry.id}>{entry.at.slice(0, 10)} · {entry.title}</p>)}
            {archive.error && <p role="alert">{archive.error}</p>}
          </div>}
        </div>
      </div>)}</div>}
    </div>}
    {status && <div role="status" className="dsh-cxp-dialog-hint">{status}</div>}
  </div>
}
