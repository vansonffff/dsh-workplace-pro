import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'

interface FormState {
  value?: { features?: { profile?: boolean; multiProject?: boolean; magpieGateway?: boolean } }
  writable: boolean
  revision?: number
}

/** 宿主 configForms.get 返回的公开读写面。 */
export interface ModuleConfigForm {
  getSnapshot(): FormState
  subscribe(listener: () => void): () => void
  mutate(ops: Array<{ op: 'set'; path: string[]; value: boolean }>, revision?: number): Promise<boolean>
}

const MODULES = [
  { key: 'profile', title: '工作区规则与角色', description: '工作区类型（Profile）、立场视角、预设提示词、技能目录与专家角色模板' },
  { key: 'multiProject', title: '项目工作台与多目录编排', description: '工作区总览（指挥台/会话/文件/日程与任务）、主会话 /lead 编排与自动回流、附加可写目录与项目文件夹' },
] as const

/** 插件详情页的模块开关，保存与 revision 围栏均由宿主表单负责。 */
export function ModuleSettings({ form, embedded = false }: { form: ModuleConfigForm; embedded?: boolean }): ReactNode {
  const state = useSyncExternalStore(callback => form.subscribe(callback), () => form.getSnapshot())
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  // §7.4：保存成功提示 2.5 秒后自动清除，下一次编辑开始时也清除。
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 2500)
    return () => clearTimeout(timer)
  }, [notice])
  const save = async (key: 'profile' | 'multiProject', value: boolean): Promise<void> => {
    if (busy || !state.writable) return
    setBusy(true)
    setNotice('')
    try {
      if (!await form.mutate([{ op: 'set', path: ['features', key], value }], state.revision)) {
        throw new Error('保存未成功，请核对当前状态后重试。')
      }
      window.dispatchEvent(new Event('dsh-workplace-pro:features'))
      setNotice('已保存。已保存的工作区和目录配置会保留。')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="dsh-wp-module-settings" aria-label="模块设置" data-embedded={embedded ? 'true' : undefined}>
      {!embedded && <h4>模块设置</h4>}
      {MODULES.map(item => (
        <div className="dsh-wp-module-settings-row" key={item.key}>
          <div><span>{item.title}</span><p>{item.description}</p></div>
          <Switch checked={state.value?.features?.[item.key] !== false}
            disabled={busy || !state.writable} label={`启用${item.title}`}
            onChange={value => { void save(item.key, value) }} />
        </div>
      ))}
      {notice && <p role="status">{notice}</p>}
    </section>
  )
}
