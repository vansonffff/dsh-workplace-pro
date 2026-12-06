import { useEffect, useState, type FormEvent } from 'react'
import { Button, IconPlusOutlineRegular, IconTrashOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type {
  ProjectBoardFolder,
  ProjectBoardSnapshot,
  ProjectDispatchMode,
  ProjectLeadMode,
  ProjectModelRoute,
  ProjectOrchestration,
} from '../project-board-types.ts'
import type { createProjectBoardApi } from './api.ts'
import type { ClientWorkspaceView } from './context.ts'
import { projectFolderStorageKey } from './project-board.tsx'
import { Select } from './profile/index.js'

type ProjectApi = ReturnType<typeof createProjectBoardApi>
type ModelOption = ProjectBoardSnapshot['models'][number]

interface RuleRow {
  uid: string
  scenario: string
  dispatchMode: ProjectDispatchMode
  provider: string
  model: string
  reasoningEffort: string
}

let nextRuleUid = 1
function createUid(): string { return `rule-${nextRuleUid++}` }

const legacyLabels: { [key: string]: string } = {
  longTask: '长任务',
  coding: '编程',
  quickReview: '快速复核',
}

function routesToRows(routes?: { [key: string]: ProjectModelRoute }): RuleRow[] {
  return Object.entries(routes ?? {}).map(([scenario, route]) => ({
    uid: createUid(),
    scenario: legacyLabels[scenario] ?? scenario,
    dispatchMode: route.dispatchMode === 'subagent' ? 'subagent' : 'session',
    provider: route.provider,
    model: route.model,
    reasoningEffort: route.reasoningEffort ?? '',
  }))
}

function SwitchControl({ checked, disabled, label, onChange }: {
  checked: boolean; disabled: boolean; label: string; onChange(next: boolean): void
}) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label}
    disabled={disabled} className="dsh-cxp-switch" onClick={() => onChange(!checked)}>
    <span className="dsh-cxp-switch-thumb" aria-hidden="true" />
  </button>
}

export function ProjectOrchestrationSettings({ api, workspace }: { api: ProjectApi; workspace: ClientWorkspaceView }) {
  const [snapshot, setSnapshot] = useState<ProjectBoardSnapshot>()
  const [folder, setFolder] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [saving, setSaving] = useState(false)
  const { workspaceId } = workspace

  useEffect(() => {
    let active = true
    let previous = ''
    try { previous = localStorage.getItem(projectFolderStorageKey(workspaceId)) ?? '' } catch { /* 浏览器存储可选 */ }
    void api.read(workspaceId, previous, true).then(value => {
      if (!active) return
      const projects = value.folders.filter(project => !project.missing)
      setFolder(projects.some(project => project.folder === previous) ? previous
        : projects.length === 1 ? projects[0]!.folder : '')
      setSnapshot(value)
    }, reason => {
      if (active) setError(reason instanceof Error ? reason.message : String(reason))
    })
    return () => { active = false }
  }, [api, workspaceId, retry])

  const projects = snapshot?.folders.filter(project => !project.missing) ?? []
  const project = projects.find(project => project.folder === folder)
  return <section className="dsh-cxp-orchestration dsh-cxp-settings-stack" aria-label="主会话编排策略">
    {error && <div className="dsh-cxp-panel-error" role="alert">{error}
      <Button type="button" variant="ghost" size="sm" onClick={() => { setError(''); setRetry(value => value + 1) }}>重试</Button>
    </div>}
    {!snapshot && !error && <div className="dsh-cxp-settings-card"><div className="dsh-cxp-dialog-hint" role="status">正在读取项目编排策略…</div></div>}
    {snapshot && projects.length === 0 && <div className="dsh-cxp-settings-card">
      <div className="dsh-cxp-settings-empty-inline">请在「项目与目录」设置项目模式，或在工作区总览登记项目。</div>
    </div>}
    {projects.length > 1 && <section className="dsh-cxp-settings-group" aria-label="配置项目">
      <div className="dsh-cxp-settings-group-head"><h4>配置项目</h4></div>
      <div className="dsh-cxp-settings-card">
        <div className="dsh-cxp-settings-row">
          <div className="dsh-cxp-settings-row-copy">
            <span className="dsh-cxp-settings-row-label">当前项目</span>
            <span className="dsh-cxp-settings-row-desc">编排策略与分流规则按项目独立保存。</span>
          </div>
          <div className="dsh-cxp-settings-control-fit">
            <Select aria-label="配置项目" className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options"
              value={folder} disabled={saving} onChange={(event: { target: { value: string } }) => setFolder(event.target.value)}>
              <option value="">选择项目</option>
              {projects.map(item => <option key={item.folder} value={item.folder}>{item.folder === '.' ? workspace.title : item.folder}</option>)}
            </Select>
          </div>
        </div>
      </div>
    </section>}
    {project && <PolicyForm key={project.projectId ?? project.folder} project={project}
      api={api} workspaceId={workspaceId} models={snapshot?.models ?? []} saving={saving} setSaving={setSaving} />}
  </section>
}

function projectPolicy(project: ProjectBoardFolder): ProjectOrchestration {
  return {
    leadMode: project.leadMode ?? 'work',
    confirmBeforeDispatch: project.confirmBeforeDispatch ?? true,
    autoCallback: project.autoCallback ?? true,
    defaultRoutes: project.defaultRoutes,
  }
}

function PolicyForm({ project, api, workspaceId, models, saving, setSaving }: {
  project: ProjectBoardFolder; api: ProjectApi; workspaceId: string; models: ModelOption[]
  saving: boolean; setSaving(saving: boolean): void
}) {
  const [saved, setSaved] = useState(() => projectPolicy(project))
  const [leadMode, setLeadMode] = useState<ProjectLeadMode>(saved.leadMode)
  const [confirmBeforeDispatch, setConfirmBeforeDispatch] = useState(saved.confirmBeforeDispatch)
  const [autoCallback, setAutoCallback] = useState(saved.autoCallback)
  const [rows, setRows] = useState<RuleRow[]>(() => routesToRows(saved.defaultRoutes))
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  const providerMap = new Map<string, { id: string; label: string; models: ModelOption[] }>()
  for (const item of models) {
    let group = providerMap.get(item.provider)
    if (!group) {
      group = { id: item.provider, label: item.providerLabel ?? item.provider, models: [] }
      providerMap.set(item.provider, group)
    }
    group.models.push(item)
  }
  const providers = [...providerMap.values()]

  const markDirty = () => { setDirty(true); setStatus(''); setError('') }

  const updateRow = (uid: string, patch: Partial<RuleRow>) => {
    setRows(current => current.map(row => row.uid === uid ? { ...row, ...patch } : row))
    markDirty()
  }

  const changeProvider = (uid: string, nextProvider: string) => {
    const group = providerMap.get(nextProvider)
    const firstModel = group?.models[0]
    updateRow(uid, {
      provider: nextProvider,
      model: firstModel?.model ?? '',
      reasoningEffort: '',
    })
  }

  const changeModel = (uid: string, currentRow: RuleRow, nextModel: string) => {
    const info = providerMap.get(currentRow.provider)?.models.find(item => item.model === nextModel)
    const validEffort = info?.efforts?.some(item => item.id === currentRow.reasoningEffort)
      ? currentRow.reasoningEffort
      : ''
    updateRow(uid, { model: nextModel, reasoningEffort: validEffort })
  }

  const addRule = () => {
    const firstGroup = providers[0]
    const firstModel = firstGroup?.models[0]
    setRows(current => [...current, {
      uid: createUid(),
      scenario: '',
      dispatchMode: 'session',
      provider: firstGroup?.id ?? '',
      model: firstModel?.model ?? '',
      reasoningEffort: '',
    }])
    markDirty()
  }

  const removeRule = (uid: string) => {
    setRows(current => current.filter(row => row.uid !== uid))
    markDirty()
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    setError('')
    setStatus('')
    const builtRoutes: { [key: string]: ProjectModelRoute } = {}
    for (const row of rows) {
      const scenario = row.scenario.trim()
      const provider = row.provider.trim()
      const model = row.model.trim()
      const reasoningEffort = row.reasoningEffort.trim() || undefined
      if (!scenario) {
        setError('请为每条自定义规则填写场景名称（例如：债权审查、法条快查）。')
        return
      }
      if (Object.hasOwn(builtRoutes, scenario)) {
        setError(`场景名称「${scenario}」重复，请修改后再保存。`)
        return
      }
      if (!provider || !model) {
        setError(`场景「${scenario}」需要选择执行器与模型。`)
        return
      }
      builtRoutes[scenario] = {
        provider,
        model,
        dispatchMode: row.dispatchMode,
        ...(reasoningEffort ? { reasoningEffort } : {}),
      }
    }
    setSaving(true)
    try {
      const latest = await api.read(workspaceId, project.folder, false)
      const current = latest.folders.find(item => item.folder === project.folder && item.projectId === project.projectId && !item.missing)
      if (!current) throw new Error('项目目录已变更，请重新打开管理工作区。')
      const result = await api.change(workspaceId, project.path, {
        action: 'configure-orchestration',
        leadMode,
        confirmBeforeDispatch,
        autoCallback,
        defaultRoutes: Object.keys(builtRoutes).length > 0 ? builtRoutes : null,
      })
      if (!result.orchestration) throw new Error('未收到服务器保存的编排策略')
      setSaved(result.orchestration)
      setLeadMode(result.orchestration.leadMode)
      setConfirmBeforeDispatch(result.orchestration.confirmBeforeDispatch)
      setAutoCallback(result.orchestration.autoCallback)
      setRows(routesToRows(result.orchestration.defaultRoutes))
      setDirty(false)
      setStatus('已保存编排策略')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally { setSaving(false) }
  }

  return <form className="dsh-cxp-settings-stack dsh-cxp-orchestration-form" aria-label="主会话编排策略" aria-busy={saving} onSubmit={save}>
    <section className="dsh-cxp-settings-group" aria-label="主会话编排">
      <div className="dsh-cxp-settings-group-head"><h4>主会话编排</h4></div>
      <div className="dsh-cxp-settings-card">
        <div className="dsh-cxp-settings-row">
          <div className="dsh-cxp-settings-row-copy">
            <span className="dsh-cxp-settings-row-label">主会话模式</span>
            <span className="dsh-cxp-settings-row-desc">随时可在对话中用 /work 与 /lead 切换。</span>
          </div>
          <div className="dsh-cxp-segmented" role="group" aria-label="主会话模式">
            <button type="button" className="dsh-cxp-segmented-item" aria-pressed={leadMode === 'work'} disabled={saving}
              onClick={() => { setLeadMode('work'); markDirty() }}>一般工作 (/work)</button>
            <button type="button" className="dsh-cxp-segmented-item" aria-pressed={leadMode === 'lead'} disabled={saving}
              onClick={() => { setLeadMode('lead'); markDirty() }}>任务拆解 (/lead)</button>
          </div>
        </div>
        <div className="dsh-cxp-settings-divider" />
        <div className="dsh-cxp-settings-row">
          <div className="dsh-cxp-settings-row-copy">
            <span className="dsh-cxp-settings-row-label">派发前确认</span>
            <span className="dsh-cxp-settings-row-desc">拆解任务后等待你确认再创建新会话或子代理。</span>
          </div>
          <SwitchControl checked={confirmBeforeDispatch} disabled={saving} label="派发前确认"
            onChange={next => { setConfirmBeforeDispatch(next); markDirty() }} />
        </div>
        <div className="dsh-cxp-settings-divider" />
        <div className="dsh-cxp-settings-row">
          <div className="dsh-cxp-settings-row-copy">
            <span className="dsh-cxp-settings-row-label">独立会话自动回流</span>
            <span className="dsh-cxp-settings-row-desc">被派发会话完成后自动汇总结论与产出文件回主会话。</span>
          </div>
          <SwitchControl checked={autoCallback} disabled={saving} label="独立会话自动回流"
            onChange={next => { setAutoCallback(next); markDirty() }} />
        </div>
      </div>
    </section>

    <section className="dsh-cxp-settings-group" aria-label="分流规则">
      <div className="dsh-cxp-settings-group-head">
        <h4>分流规则</h4>
        <Button type="button" variant="outline" size="sm" disabled={saving || rows.length >= 20} onClick={addRule}>
          <IconPlusOutlineRegular size={14} /> 添加规则
        </Button>
      </div>
      <div className="dsh-cxp-settings-card">
        <div className="dsh-cxp-orchestration-builtin">
          <span className="dsh-cxp-settings-row-label">内置分流规则（默认生效）</span>
          <span className="dsh-cxp-settings-row-desc">
            产出正式文件、耗时长或需多轮追问默认走<strong>独立会话</strong>；一次性短平快检索或核对可走<strong>子代理</strong>；支持 <code>+codex</code> / <code>+agy</code> / <code>+wb</code> 快捷指定。自定义规则优先于内置规则。
          </span>
        </div>

        {rows.length > 0 && <div className="dsh-cxp-orchestration-rule-list">
        {rows.map((row, index) => {
          const providerOptions = providers.some(p => p.id === row.provider) || !row.provider
            ? providers
            : [{ id: row.provider, label: row.provider, models: [] }, ...providers]
          const groupModels = providerMap.get(row.provider)?.models ?? []
          const modelOptions = groupModels.some(m => m.model === row.model) || !row.model
            ? groupModels
            : [{ provider: row.provider, model: row.model, label: row.model }, ...groupModels]
          const selectedModel = groupModels.find(m => m.model === row.model)
          const efforts = selectedModel?.efforts ?? []
          const hasEfforts = efforts.length > 0
          const defaultEffortLabel = selectedModel?.defaultEffort
            ? (efforts.find(e => e.id === selectedModel.defaultEffort)?.name ?? selectedModel.defaultEffort)
            : undefined

          return <fieldset key={row.uid} className="dsh-cxp-orchestration-rule-card">
            <div className="dsh-cxp-orchestration-rule-head">
              <input
                type="text"
                className="dsh-cxp-orchestration-scenario"
                aria-label={`规则 ${index + 1} 场景名称`}
                placeholder="场景名称，如：债权审查、法条快查、代码开发"
                maxLength={40}
                disabled={saving}
                value={row.scenario}
                onChange={event => updateRow(row.uid, { scenario: event.target.value })}
              />
              <button type="button" className="dsh-cxp-icon-btn" aria-label={`删除规则 ${row.scenario || index + 1}`}
                title="删除此规则" disabled={saving} onClick={() => removeRule(row.uid)}>
                <IconTrashOutlineRegular size={14} />
              </button>
            </div>
            <div className="dsh-cxp-orchestration-rule-grid">
              <div className="dsh-cxp-board-field">执行方式
                <Select aria-label={`${row.scenario || `规则 ${index + 1}`}执行方式`} className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options"
                  value={row.dispatchMode} disabled={saving}
                  onChange={(event: { target: { value: ProjectDispatchMode } }) => updateRow(row.uid, { dispatchMode: event.target.value })}>
                  <option value="session">独立会话</option>
                  <option value="subagent">子代理</option>
                </Select>
              </div>
              <div className="dsh-cxp-board-field">执行器
                <Select aria-label={`${row.scenario || `规则 ${index + 1}`}执行器`} className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options"
                  value={row.provider} disabled={saving || providerOptions.length === 0}
                  onChange={(event: { target: { value: string } }) => changeProvider(row.uid, event.target.value)}>
                  <option value="">{providerOptions.length ? '选择执行器' : '暂无可用执行器'}</option>
                  {providerOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </Select>
              </div>
              <div className="dsh-cxp-board-field">模型
                <Select aria-label={`${row.scenario || `规则 ${index + 1}`}模型`} className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options"
                  value={row.model} disabled={saving || !row.provider || modelOptions.length === 0}
                  onChange={(event: { target: { value: string } }) => changeModel(row.uid, row, event.target.value)}>
                  <option value="">{row.provider ? '选择模型' : '先选执行器'}</option>
                  {modelOptions.map(item => <option key={item.model} value={item.model}>{item.label}</option>)}
                </Select>
              </div>
              <div className="dsh-cxp-board-field">思考强度
                <Select aria-label={`${row.scenario || `规则 ${index + 1}`}思考强度`} className="dsh-cxp-board-select" listClassName="dsh-cxp-board-options"
                  value={hasEfforts ? row.reasoningEffort : ''} disabled={saving || !hasEfforts}
                  onChange={(event: { target: { value: string } }) => updateRow(row.uid, { reasoningEffort: event.target.value })}>
                  <option value="">{hasEfforts ? (defaultEffortLabel ? `自动（默认：${defaultEffortLabel}）` : '自动（模型默认）') : '模型不支持'}</option>
                  {efforts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </Select>
              </div>
            </div>
          </fieldset>
        })}
      </div>}
      </div>
    </section>

    {error && <div className="dsh-cxp-panel-error" role="alert">{error}</div>}
    <div className="dsh-cxp-settings-footer">
      {status && <span className="dsh-cxp-dialog-hint" role="status">{status}</span>}
      <Button type="submit" variant="primary" disabled={saving || !dirty}>{saving ? '正在保存…' : '保存编排策略'}</Button>
    </div>
  </form>
}
