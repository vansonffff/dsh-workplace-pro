/** @vitest-environment jsdom */
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EnvironmentSnapshot } from '../src/environment-probe.ts'
import { fetchEnvironment } from '../src/client/api.ts'
import { PluginSettingsPage, shortPath } from '../src/client/plugin-settings.tsx'
import type { ModuleConfigForm } from '../src/client/module-settings.tsx'

;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true

const base: EnvironmentSnapshot = {
  checkedAt: '2026-12-06T12:34:56Z', pluginVersion: '0.2.0-rc.2', dataPathOverridden: false,
  platform: { os: 'darwin', arch: 'arm64', nodeVersion: '22.12.0', timeZone: 'Asia/Shanghai' },
  host: {
    modelStatus: 'ok', modelsAvailable: true, providerCount: 2, modelCount: 3, nativeModelCount: 2,
    providers: [{ id: 'native', name: '原生模型', modelCount: 2 }, { id: 'codex-runtime', name: 'Codex', modelCount: 1 }],
    subagentStatus: 'ok', subagentsAvailable: true, spawnProvider: true, subagentProviders: ['spawn', 'codex'],
  },
  clis: [
    {
      id: 'codex', displayName: 'Codex', binaryNames: ['codex'], providerId: 'codex-runtime',
      localStatus: 'found', executablePath: '/opt/' + 'long-directory/'.repeat(12) + 'codex', pathSource: 'fallback',
      version: 'v1.2.3', bridgeStatus: 'registered', bridgeModelCount: 1, subagentRegistered: true,
    },
    {
      id: 'agy', displayName: 'AGY', binaryNames: ['agy'], providerId: 'agy-runtime',
      localStatus: 'found', executablePath: '/opt/bin/agy', pathSource: 'PATH',
      version: 'v2.3.4', bridgeStatus: 'unregistered', bridgeModelCount: 0, subagentRegistered: false,
    },
  ],
  integrations: {
    dida: { status: 'direct', route: 'direct', directToolsPresent: 4, directToolsRequired: 4, hasGatewayCallTool: false, hasGatewayFindTools: false, otherMcpCount: 0, otherDidaTools: false },
    appleCalendar: { status: 'ready', supportedPlatform: true, bridgeState: 'stopped' },
  },
}

const cleanup: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const run of cleanup.splice(0)) await run()
  vi.unstubAllGlobals()
})

async function mount(api: typeof fetchEnvironment) {
  let state = { value: { features: { profile: true, multiProject: true } }, writable: true, revision: 7 }
  const listeners = new Set<() => void>()
  const form: ModuleConfigForm = {
    getSnapshot: () => state,
    subscribe(callback) { listeners.add(callback); return () => { listeners.delete(callback) } },
    async mutate(ops, revision) {
      if (revision !== state.revision) return false
      state = { ...state, revision: revision + 1, value: { features: { ...state.value.features, [ops[0]!.path[1]!]: ops[0]!.value } } }
      listeners.forEach(listener => listener())
      return true
    },
  }
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  cleanup.push(async () => { await act(async () => root.unmount()); container.remove() })
  await act(async () => root.render(<PluginSettingsPage form={form} api={api} />))
  return {
    container,
    summary: () => container.querySelector('.dsh-cxp-settings-summary')!,
    refresh: () => container.querySelector<HTMLButtonElement>('.dsh-cxp-settings-refresh')!,
    toggle: (label: string) => act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="启用${label}"]`)!.click()),
  }
}

describe('路径截断', () => {
  it('保留家目录缩写与尾部两段，完整路径留给 title', () => {
    expect(shortPath('/Users/vanson/Documents/DSH/tools/codex')).toBe('~/…/tools/codex')
    expect(shortPath('/Users/vanson/bin/agy')).toBe('~/bin/agy')
    expect(shortPath('C:\\Users\\me\\AppData\\npm\\codex.cmd')).toBe('~/…/npm/codex.cmd')
    expect(shortPath('D:\\tools\\bin\\codex.exe')).toBe('D:\\…\\bin\\codex.exe')
    expect(shortPath('/opt/homebrew/bin/codex')).toBe('/…/bin/codex')
  })
})

describe('插件设置页', () => {
  it('未配置模型时明确阻断原因，分区按已定顺序排列', async () => {
    const result = { ...base, host: { ...base.host, modelsAvailable: false, modelCount: 0, nativeModelCount: 0, providers: [], providerCount: 0 } }
    const { container, summary } = await mount(async () => result)
    expect(summary().getAttribute('data-status')).toBe('blocked')
    expect(summary().textContent).toContain('尚未检测到可用模型')
    expect([...container.querySelectorAll('h3')].map(node => node.textContent)).toEqual(['运行环境', '连接与集成', '模块开关', '关于与引导'])
  })

  it('非 macOS 与滴答网关显示静态边界，安装指引用通用能力称谓', async () => {
    const { container, summary } = await mount(async () => ({
      ...base, platform: { ...base.platform, os: 'linux' }, dataPathOverridden: true,
      integrations: {
        dida: { ...base.integrations.dida, status: 'gateway-unverified', route: 'gateway', directToolsPresent: 0, hasGatewayCallTool: true },
        appleCalendar: { status: 'unsupported-os', supportedPlatform: false },
      },
    }))
    expect(summary().textContent).toContain('核心功能已就绪 · 3 项可选集成未启用')
    expect(container.textContent).toContain('当前系统不支持（仅限 macOS）')
    expect(container.textContent).toContain('dida365 连通性及授权将在实际同步时验证')
    expect(container.textContent).toContain('需在 DSH 安装并启用 CLI 桥接插件')
    expect(container.textContent).toContain('本地数据库位置由环境配置覆盖')
    expect(container.innerHTML).not.toMatch(/dsh-runtime-bridge|dsh-apple-calendar|测试连接|复制诊断摘要/)
  })

  it('macOS 未装扩展时使用通用名称说明补齐方式', async () => {
    const { container } = await mount(async () => ({
      ...base, integrations: { ...base.integrations, appleCalendar: { status: 'not-installed', supportedPlatform: true } },
    }))
    expect(container.textContent).toContain('安装并启用 macOS Apple 日历扩展插件')
    expect(container.innerHTML).not.toMatch(/dsh-runtime-bridge|dsh-apple-calendar/)
  })

  it('显示全就绪、完整路径提示，宿主开关回读即时重算且无需重新请求', async () => {
    const api = vi.fn(async () => base)
    const { container, summary, toggle } = await mount(api)
    expect(summary().getAttribute('data-status')).toBe('ready')
    expect(summary().textContent).toContain('2 个模型提供方 · 1 路外部 CLI')
    // 桥接未启动是常态：主标签不用「已就绪」，且不回显英文枚举。
    expect(container.textContent).toContain('插件已安装')
    expect(container.textContent).toContain('桥接未启动 · 首次同步或测试连接时自动启动')
    expect(container.textContent).not.toContain('stopped')
    const path = container.querySelector('.dsh-cxp-settings-path')!
    expect(path.getAttribute('title')).toBe(base.clis[0]!.executablePath)
    expect(path.textContent).toContain('…')
    await toggle('项目工作台与多目录编排')
    expect(summary().getAttribute('data-status')).toBe('partial')
    await toggle('工作区规则与角色')
    expect(summary().textContent).toContain('全部功能模块已停用')
    expect(api.mock.calls).toHaveLength(1)
  })

  it('首屏加载、失败保留上次结果，重试继续强制检测', async () => {
    let resolve!: (snapshot: EnvironmentSnapshot) => void
    const api = vi.fn<typeof fetchEnvironment>()
      .mockImplementationOnce(() => new Promise(accept => { resolve = accept }))
      .mockRejectedValueOnce(new Error('隐藏接口正文'))
      .mockResolvedValueOnce({ ...base, checkedAt: '2026-12-06T13:42:31Z' })
    const { container, refresh, summary } = await mount(api)
    expect(refresh().disabled).toBe(true)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(container.querySelector('.dsh-cxp-settings-skeleton')).not.toBeNull()
    await act(async () => resolve(base))
    const previous = summary().textContent
    await act(async () => refresh().click())
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('暂时无法读取运行环境')
    expect(summary().textContent).toBe(previous)
    expect(refresh().textContent).toBe('重试')
    await act(async () => refresh().click())
    expect(summary().textContent).not.toBe(previous)
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(api.mock.calls).toEqual([[false], [true], [true]])
  })

  it('接口不可达时仍可保存模块开关并显示内联版本', async () => {
    const { container, summary, toggle } = await mount(async () => { throw new Error('404') })
    expect(summary().getAttribute('data-status')).toBe('blocked')
    expect(container.textContent).toContain('v0.')
    await toggle('项目工作台与多目录编排')
    expect(container.querySelector('[aria-label="启用项目工作台与多目录编排"]')?.getAttribute('aria-checked')).toBe('false')
  })

  it('环境请求使用独立前缀，手动提交通知宿主绕过缓存', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(base)))
    vi.stubGlobal('fetch', fetch)
    await fetchEnvironment()
    await fetchEnvironment(true)
    expect(fetch).toHaveBeenNthCalledWith(1, '/workplace-pro/api/environment', expect.objectContaining({ method: 'GET', credentials: 'same-origin' }))
    expect(fetch).toHaveBeenNthCalledWith(2, '/workplace-pro/api/environment?refresh=1', expect.objectContaining({ method: 'GET' }))
  })
})
