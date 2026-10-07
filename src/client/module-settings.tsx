import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'

interface FormState {
  value?: { features?: { profile?: boolean; multiProject?: boolean } }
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
  { key: 'profile', title: '工作区配置', description: 'Profile、视角、技能策略与子智能体' },
  { key: 'multiProject', title: '多目录', description: '附加目录、项目文件夹与多根目录授权' },
] as const

/** 插件详情页的模块开关，保存与 revision 围栏均由宿主表单负责。 */
export function ModuleSettings({ form }: { form: ModuleConfigForm }): ReactNode {
  const state = useSyncExternalStore(callback => form.subscribe(callback), () => form.getSnapshot())
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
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
    <section className="dsh-cxp-module-settings" aria-label="模块设置">
      <h4>模块设置</h4>
      {MODULES.map(item => (
        <div className="dsh-cxp-module-settings-row" key={item.key}>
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
