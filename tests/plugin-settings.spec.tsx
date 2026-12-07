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
    overview: () => container.querySelector<HTMLElement>('.dsh-cxp-ps-banner, .dsh-cxp-ps-banner-blocked, .dsh-cxp-ps-meta-bar')!,
    refresh: () => container.querySelector<HTMLButtonElement>('.dsh-cxp-ps-refresh')!,
    toggle: (label: string) => act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="启用${label}"]`)!.click()),
  }
}

describe('路径截断', () => {
  it('保留家目录缩写与尾部两段，文件名与扩展名不被吃掉', () => {
    expect(shortPath('/Users/vanson/Documents/DSH/tools/codex')).toBe('~/…/tools/codex')
    expect(shortPath('/Users/vanson/bin/agy')).toBe('~/bin/agy')
    expect(shortPath('C:\\Users\\me\\AppData\\npm\\codex.cmd')).toBe('~/…/npm/codex.cmd')
    expect(shortPath('D:\\tools\\bin\\codex.exe')).toBe('D:\\…\\bin\\codex.exe')
    const long = shortPath('/opt/homebrew/bin/an-extremely-long-cli-binary-name-with-suffix.md')
    expect(long.endsWith('.md')).toBe(true)
    expect(long).toContain('…')
  })
})

describe('插件设置页', () => {
  it('隔离 CSS：不再复用「管理工作区」的 settings-row 类名', async () => {
    const { container } = await mount(async () => base)
    expect(container.querySelector('.dsh-cxp-settings-row')).toBeNull()
    expect(container.querySelectorAll('.dsh-cxp-ps-row').length).toBeGreaterThan(0)
    expect(container.querySelector('.dsh-cxp-plugin-settings')).not.toBeNull()
  })

  it('未配置模型时用阻断提示面，且三态各用自己的形态', async () => {
    const blocked = { ...base, host: { ...base.host, modelsAvailable: false, modelCount: 0, nativeModelCount: 0, providers: [], providerCount: 0 } }
    const first = await mount(async () => blocked)
    expect(first.overview().className).toContain('dsh-cxp-ps-banner-blocked')
    expect(first.overview().textContent).toContain('尚未检测到可用模型')
    expect([...first.container.querySelectorAll('h3')].map(node => node.textContent)).toEqual(['运行环境', '连接与集成', '模块开关', '关于与引导'])
    await act(async () => first.container.remove())

    const ready = await mount(async () => base)
    expect(ready.overview().className).toContain('dsh-cxp-ps-meta-bar')
    expect(ready.overview().textContent).toContain('2 个模型提供方 · 1 路外部 CLI')
  })

  it('非 macOS 与滴答网关显示静态边界，安装指引用通用能力称谓', async () => {
    const { container, overview } = await mount(async () => ({
      ...base, platform: { ...base.platform, os: 'linux' }, dataPathOverridden: true,
      integrations: {
        dida: { ...base.integrations.dida, status: 'gateway-unverified', route: 'gateway', directToolsPresent: 0, hasGatewayCallTool: true },
        appleCalendar: { status: 'unsupported-os', supportedPlatform: false },
      },
    }))
    expect(overview().className).toContain('dsh-cxp-ps-banner')
    expect(overview().textContent).toContain('核心功能已就绪 · 3 项可选集成未启用')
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

  it('CLI 区有可选小标题；长路径尾部可见且可键盘聚焦；就绪状态不干扰', async () => {
    const api = vi.fn(async () => base)
    const { container, overview, toggle } = await mount(api)
    expect(container.textContent).toContain('可选外部 CLI 执行器')
    // 子代理行与 CLI 列表之间的分隔线由样式承载（.dsh-cxp-ps-subtitle 有 border-top）
    const path = container.querySelector<HTMLElement>('.dsh-cxp-ps-path')!
    expect(path.getAttribute('title')).toBe(base.clis[0]!.executablePath)
    expect(path.textContent).toContain('…')
    expect(path.textContent!.trim().endsWith('codex')).toBe(true)
    expect(path.tabIndex).toBe(0)
    expect(path.getAttribute('aria-label')).toContain(base.clis[0]!.executablePath!)
    // 桥接未启动是常态：主标签不用「已就绪」，也不回显英文枚举。
    expect(container.textContent).toContain('插件已安装')
    expect(container.textContent).toContain('桥接未启动 · 首次同步或测试连接时自动启动')
    expect(container.textContent).not.toContain('stopped')
    await toggle('项目工作台与多目录编排')
    expect(overview().className).toContain('dsh-cxp-ps-banner')
    await toggle('工作区规则与角色')
    expect(overview().textContent).toContain('全部功能模块已停用')
    expect(api.mock.calls).toHaveLength(1)
  })

  it('骨架与真实内容同构：运行环境 5 行、集成 2 行、概览 2 行', async () => {
    let resolve!: (snapshot: EnvironmentSnapshot) => void
    const { container, refresh } = await mount(vi.fn<typeof fetchEnvironment>()
      .mockImplementationOnce(() => new Promise(accept => { resolve = accept })))
    expect(refresh().disabled).toBe(true)
    expect(container.querySelectorAll('[data-lines="5"] .dsh-cxp-ps-skeleton-row')).toHaveLength(5)
    expect(container.querySelectorAll('[data-lines="2"] .dsh-cxp-ps-skeleton-row')).toHaveLength(2)
    expect(container.querySelector('.dsh-cxp-ps-overview-skeleton, .dsh-cxp-ps-skeleton span')).not.toBeNull()
    await act(async () => resolve(base))
    expect(container.querySelector('.dsh-cxp-ps-skeleton')).toBeNull()
  })

  it('首次读取失败给失败态与就地重试，不显示「暂无检测结果」', async () => {
    const api = vi.fn<typeof fetchEnvironment>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(base)
    const { container, refresh } = await mount(api)
    expect(container.querySelector('.dsh-cxp-ps-fail')).not.toBeNull()
    expect(container.textContent).toContain('无法读取本机运行环境')
    expect(container.textContent).not.toContain('暂无检测结果')
    const retry = container.querySelector<HTMLButtonElement>('.dsh-cxp-ps-fail .dsh-cxp-ps-action')!
    await act(async () => retry.click())
    expect(container.querySelector('.dsh-cxp-ps-fail')).toBeNull()
    expect(container.querySelector('.dsh-cxp-ps-row')).not.toBeNull()
  })

  it('CLI 超时/失败行给线框警示与同一行重试', async () => {
    const timedOut = {
      ...base,
      clis: [{ ...base.clis[0]!, localStatus: 'timeout' as const, bridgeStatus: 'unregistered' as const, bridgeModelCount: 0 },
        base.clis[1]!],
    }
    const api = vi.fn(async () => timedOut)
    const { container } = await mount(api)
    const row = container.querySelector('.dsh-cxp-ps-cli-row')!
    expect(row.querySelector('.dsh-cxp-ps-badge[data-tone="warn"]')).not.toBeNull()
    expect(row.querySelector('svg[aria-label="注意"]')).not.toBeNull()
    const retry = row.querySelector<HTMLButtonElement>('.dsh-cxp-ps-action')!
    await act(async () => retry.click())
    expect(api.mock.calls).toEqual([[false], [true]])
  })

  it('失败保留上次结果，重试继续强制检测', async () => {
    const api = vi.fn<typeof fetchEnvironment>()
      .mockResolvedValueOnce(base)
      .mockRejectedValueOnce(new Error('隐藏接口正文'))
      .mockResolvedValueOnce({ ...base, checkedAt: '2026-12-06T13:42:31Z' })
    const { container, refresh, overview } = await mount(api)
    const previous = overview().querySelector('span')!.textContent
    await act(async () => refresh().click())
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('暂时无法读取运行环境')
    expect(overview().querySelector('span')!.textContent).toBe(previous)
    expect(refresh().textContent).toBe('重试')
    await act(async () => refresh().click())
    expect(overview().textContent).not.toBe(previous)
    expect(container.querySelector('[role="alert"]')).toBeNull()
    expect(api.mock.calls).toEqual([[false], [true], [true]])
  })

  it('接口不可达时仍可保存模块开关并显示内联版本', async () => {
    const { container, overview, toggle } = await mount(async () => { throw new Error('404') })
    expect(overview().className).toContain('dsh-cxp-ps-banner-blocked')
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
