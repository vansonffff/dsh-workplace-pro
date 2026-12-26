/**
 * 共享的「交接会话」弹窗：新会话标题 + 目标模型 + 补充说明 + 保存纪要 / 立即发送。
 *
 * 从 `project-board.tsx` 抽出，供「高级接续选项…」与会话面板共用；提交只走调用方给的
 * `handoff`（宿主生成纪要、建会话、可选切模型）。
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ProjectBoardSnapshot, ProjectModelRoute } from '../project-board-types.ts'
import type { createProjectBoardApi } from './api.ts'
import { Select } from './profile/index.js'

/** 会话交接入参（与宿主 folder-sessions 接口一致）。 */
export interface HandoffSessionInput {
  sourceSessionId: string
  title?: string
  route?: ProjectModelRoute
  note?: string
  saveFile?: boolean
  autoSend?: boolean
}

/** 由调用方接管「建会话并打开新会话」的交接函数。 */
export type HandoffSessionFn = (
  workspaceId: string,
  path: string,
  input: HandoffSessionInput,
) => Promise<{ sessionId: string; title?: string; draftPrompt?: string; handoffFile?: string }>

/** 模型选项的取值编码：`provider + NUL + model`，避免两个字段互相包含时撞车。 */
export const routeKey = (provider: string, model: string): string => `${provider}\u0000${model}`

export function errorMessage(error: unknown): string { return error instanceof Error ? error.message : String(error) }

/**
 * 交接弹窗：新会话标题 + 目标模型 + 补充说明 + 「保存纪要」「立即发送」两个开关。
 *
 * 模型清单在打开时按需再读一次带 models 的快照——项目总览的常驻轮询不带模型。
 */
export function HandoffModal({ api, workspaceId, folder, path, source, handoff, close, done }: {
  api: ReturnType<typeof createProjectBoardApi>
  workspaceId: string
  folder: string
  path: string
  source: { id: string; title: string }
  handoff: HandoffSessionFn
  close(): void
  done(): void
}): ReactNode {
  const [title, setTitle] = useState(() => `交接 · ${source.title}`.slice(0, 120))
  const [models, setModels] = useState<ProjectBoardSnapshot['models']>()
  const [route, setRoute] = useState('')
  const [note, setNote] = useState('')
  const [saveFile, setSaveFile] = useState(true)
  const [autoSend, setAutoSend] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const titleField = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let active = true
    void api.read(workspaceId, folder, true).then(snapshot => {
      if (active) setModels(snapshot.models)
    }, () => { if (active) setModels([]) })
    return () => { active = false }
  }, [api, workspaceId, folder])
  useEffect(() => { titleField.current?.focus() }, [])
  const chosen = models?.find(item => routeKey(item.provider, item.model) === route)
  const submit = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(undefined)
    try {
      await handoff(workspaceId, path, {
        sourceSessionId: source.id,
        ...(title.trim() === '' ? {} : { title: title.trim() }),
        ...(chosen === undefined ? {} : {
          route: {
            provider: chosen.provider, model: chosen.model,
            ...(chosen.defaultEffort ? { reasoningEffort: chosen.defaultEffort } : {}),
          },
        }),
        ...(note.trim() === '' ? {} : { note: note.trim() }),
        saveFile, autoSend,
      })
      done()
    } catch (reason) {
      setError(errorMessage(reason))
    } finally { setBusy(false) }
  }
  return <form className="dsh-wp-handoff-modal" aria-label="交接会话" aria-busy={busy || undefined}
    onSubmit={event => { event.preventDefault(); void submit() }}>
    <div className="dsh-wp-handoff-head">
      <h3 className="dsh-wp-handoff-title">交接会话</h3>
      <p className="dsh-wp-handoff-note">把「{source.title}」的核心内容整理成交接纪要，交给同项目的新会话继续。</p>
    </div>
    <div className="dsh-wp-handoff-field">新会话标题
      <input ref={titleField} type="text" aria-label="新会话标题" value={title} maxLength={120} disabled={busy}
        placeholder="交接 · 原会话标题" onChange={event => setTitle(event.target.value)} />
    </div>
    <div className="dsh-wp-handoff-field">目标模型
      <Select className="dsh-wp-board-select" listClassName="dsh-wp-board-options" aria-label="目标模型"
        value={route} disabled={busy || models === undefined}
        onChange={(event: { target: { value: string } }) => setRoute(event.target.value)}>
        <option value="">沿用当前会话模型</option>
        {(models ?? []).map(item => <option key={routeKey(item.provider, item.model)}
          value={routeKey(item.provider, item.model)} title={item.label}>
          {item.providerLabel ?? item.provider} · {item.label}
        </option>)}
      </Select>
    </div>
    <div className="dsh-wp-handoff-field">补充说明
      <textarea aria-label="补充说明" rows={3} value={note} disabled={busy}
        placeholder="可选：交接重点、下一步要求" onChange={event => setNote(event.target.value)} />
    </div>
    <div className="dsh-wp-handoff-options">
      <label className="dsh-wp-handoff-check"><input type="checkbox" checked={saveFile} disabled={busy}
        onChange={event => setSaveFile(event.target.checked)} />同时保存交接纪要到 Agents/过程稿/</label>
      <label className="dsh-wp-handoff-check"><input type="checkbox" checked={autoSend} disabled={busy}
        onChange={event => setAutoSend(event.target.checked)} />创建后立即发送（否则预填草稿）</label>
    </div>
    {error !== undefined && <p role="alert" className="dsh-wp-handoff-error">{error}</p>}
    <div className="dsh-wp-board-actions dsh-wp-handoff-actions">
      <Button type="button" variant="ghost" disabled={busy} onClick={close}>取消</Button>
      <Button type="submit" variant="primary" disabled={busy}>{busy ? '正在创建…' : '创建新会话'}</Button>
    </div>
  </form>
}
