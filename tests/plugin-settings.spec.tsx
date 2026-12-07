/** @vitest-environment jsdom */
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EnvironmentSnapshot, EnvironmentTestResult, EnvironmentTestTarget } from '../src/environment-probe.ts'
import { fetchEnvironment } from '../src/client/api.ts'
import { PluginSettingsPage, formatDiagnosticSummary, shortPath } from '../src/client/plugin-settings.tsx'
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
    dida: { status: 'direct', route: 'direct', server: 'dida365', gatewayEnabled: true, directToolsPresent: 4, directToolsRequired: 4, hasGatewayCallTool: false, hasGatewayFindTools: false, otherMcpCount: 0, otherDidaTools: false },
    appleCalendar: { status: 'ready', supportedPlatform: true, activeBackend: 'apple-calendar-plugin', icsSupported: true, bridgeState: 'stopped' },
  },
}

const cleanup: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const run of cleanup.splice(0)) await run()
  vi.unstubAllGlobals()
})

async function mount(
  api: typeof fetchEnvironment,
  testApi: (target: EnvironmentTestTarget) => Promise<EnvironmentTestResult> = async target => ({ ok: true, target, message: '连接正常' }),
) {
  let state = { value: { features: { profile: true, multiProject: true, magpieGateway: true } }, writable: true, revision: 7 }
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
  await act(async () => root.render(<PluginSettingsPage form={form} api={api} testApi={testApi} />))
  return {
    container,
    overview: () => container.querySelector<HTMLElement>('.dsh-cxp-ps-banner, .dsh-cxp-ps-banner-blocked, .dsh-cxp-ps-meta-bar')!,
    refresh: () => container.querySelector<HTMLButtonElement>('.dsh-cxp-ps-refresh')!,
    tab: (label: string) => [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(node => node.textContent === label)!,
    switchTab: (label: string) => act(async () => {
      const btn = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(node => node.textContent === label)!
      btn.click()
    }),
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
  it('隔离 CSS：采用顶部页头与三标签结构，不复用「管理工作区」的 settings-row 类名', async () => {
    const { container, tab, switchTab } = await mount(async () => base)
    expect(container.querySelector('.dsh-cxp-settings-row')).toBeNull()
    expect(container.querySelector('.dsh-cxp-plugin-settings')).not.toBeNull()
    expect(container.querySelector('.dsh-cxp-ps-header h1')?.textContent).toBe('插件设置')
    expect([...container.querySelectorAll('[role="tab"]')].map(node => node.textContent)).toEqual(['通用', '运行环境', '关于'])
    expect(tab('通用').getAttribute('aria-selected')).toBe('true')
    expect(container.querySelector<HTMLElement>('#dsh-cxp-ps-panel-general')?.hidden).toBe(false)
    expect(container.querySelector<HTMLElement>('#dsh-cxp-ps-panel-environment')?.hidden).toBe(true)
    expect(container.querySelector<HTMLElement>('#dsh-cxp-ps-panel-about')?.hidden).toBe(true)

    await switchTab('运行环境')
    expect(tab('运行环境').getAttribute('aria-selected')).toBe('true')
    expect(container.querySelector<HTMLElement>('#dsh-cxp-ps-panel-environment')?.hidden).toBe(false)
    expect(container.querySelector<HTMLElement>('#dsh-cxp-ps-panel-general')?.hidden).toBe(true)

    await switchTab('关于')
    expect(tab('关于').getAttribute('aria-selected')).toBe('true')
    expect(container.querySelector<HTMLElement>('#dsh-cxp-ps-panel-about')?.hidden).toBe(false)
    expect(container.querySelectorAll('.dsh-cxp-ps-row').length).toBeGreaterThan(0)
  })

  it('未配置模型时用阻断提示面，三态各用自己的形态，且「查看环境」可直达运行环境标签', async () => {
    const blocked = { ...base, host: { ...base.host, modelsAvailable: false, modelCount: 0, nativeModelCount: 0, providers: [], providerCount: 0 } }
    const first = await mount(async () => blocked)
    expect(first.overview().className).toContain('dsh-cxp-ps-banner-blocked')
    expect(first.overview().textContent).toContain('尚未检测到可用模型')
    expect([...first.container.querySelectorAll('#dsh-cxp-ps-panel-general h3')].map(node => node.textContent)).toEqual(['功能模块', '配置入口'])
    await act(async () => first.container.remove())

    const ready = await mount(async () => base)
    expect(ready.overview().className).toContain('dsh-cxp-ps-meta-bar')
    expect(ready.overview().textContent).toContain('2 个模型提供方 · 1 路外部 CLI')
    const inspectBtn = ready.container.querySelector<HTMLButtonElement>('.dsh-cxp-ps-link')!
    await act(async () => inspectBtn.click())
    expect(ready.tab('运行环境').getAttribute('aria-selected')).toBe('true')
  })

  it('Magpie 网关已接入且其余核心项就绪时不再误报未启用；非 macOS 与网关显示静态边界', async () => {
    const { container, overview } = await mount(async () => ({
      ...base, platform: { ...base.platform, os: 'linux' }, dataPathOverridden: true,
      integrations: {
        dida: { ...base.integrations.dida, status: 'gateway-unverified', route: 'gateway', directToolsPresent: 0, hasGatewayCallTool: true },
        appleCalendar: { status: 'unsupported-os', supportedPlatform: false },
      },
    }))
    // 网关已接入 + 非 macOS 不算缺项，base 中有 1 路 CLI 就绪，因此应处于 ready 摘要条
    expect(overview().className).toContain('dsh-cxp-ps-meta-bar')
    expect(container.textContent).toContain('当前系统不支持')
    expect(container.textContent).toContain('dida365 连通性及授权将在测试连接或实际同步时验证')
    expect(container.textContent).toContain('需在 DSH 安装并启用 CLI 桥接插件')
    expect(container.textContent).not.toContain('数据库位置')
    expect(container.textContent).not.toContain('dirs.db')
    expect(container.innerHTML).not.toMatch(/dsh-apple-calendar/)
  })

  it('macOS 未装扩展时使用通用名称说明补齐方式并进入部分就绪轻卡', async () => {
    const { container, overview } = await mount(async () => ({
      ...base, integrations: { ...base.integrations, appleCalendar: { status: 'not-installed', supportedPlatform: true } },
    }))
    expect(overview().className).toContain('dsh-cxp-ps-banner')
    expect(overview().textContent).toContain('核心功能已就绪')
    expect(container.textContent).toContain('安装并启用 macOS Apple 日历扩展插件')
    expect(container.innerHTML).not.toMatch(/dsh-apple-calendar/)
  })

  it('CLI 独立分组；长路径尾部可见且可键盘聚焦；日历未启动不回显英文枚举', async () => {
    const api = vi.fn(async () => base)
    const { container, overview, toggle } = await mount(api)
    expect([...container.querySelectorAll('#dsh-cxp-ps-panel-environment h3')].map(node => node.textContent))
      .toEqual(['宿主能力', '外部 CLI 执行器', '日程与任务集成'])
    const path = container.querySelector<HTMLElement>('.dsh-cxp-ps-path')!
    expect(path.getAttribute('title')).toBe(base.clis[0]!.executablePath)
    expect(path.textContent).toContain('…')
    expect(path.textContent!.trim().endsWith('codex')).toBe(true)
    expect(path.tabIndex).toBe(0)
    expect(path.getAttribute('aria-label')).toContain(base.clis[0]!.executablePath!)
    expect(container.textContent).toContain('插件已安装')
    expect(container.textContent).toContain('桥接未启动 · 首次同步或点击「测试连接」时自动启动')
    expect(container.textContent).not.toContain('stopped')
    await toggle('项目工作台与多目录编排')
    expect(overview().className).toContain('dsh-cxp-ps-banner')
    await toggle('工作区规则与角色')
    expect(overview().textContent).toContain('全部功能模块已停用')
    expect(api.mock.calls).toHaveLength(1)
  })

  it('骨架与真实内容同构：宿主 2 行、CLI 3 行、集成 2 行、概览 2 条', async () => {
    let resolve!: (snapshot: EnvironmentSnapshot) => void
    const { container, refresh } = await mount(vi.fn<typeof fetchEnvironment>()
      .mockImplementationOnce(() => new Promise(accept => { resolve = accept })))
    expect(refresh().disabled).toBe(true)
    expect(container.querySelectorAll('[data-lines="2"] .dsh-cxp-ps-skeleton-row')).toHaveLength(4)
    expect(container.querySelectorAll('[data-lines="3"] .dsh-cxp-ps-skeleton-row')).toHaveLength(3)
    expect(container.querySelector('.dsh-cxp-ps-skeleton span')).not.toBeNull()
    await act(async () => resolve(base))
    expect(container.querySelector('.dsh-cxp-ps-skeleton')).toBeNull()
  })

  it('首次读取失败给失败态与就地重试，不显示「暂无检测结果」', async () => {
    const api = vi.fn<typeof fetchEnvironment>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce(base)
    const { container } = await mount(api)
    expect(container.querySelector('.dsh-cxp-ps-fail')).not.toBeNull()
    expect(container.textContent).toContain('无法读取本机运行环境')
    expect(container.textContent).not.toContain('暂无检测结果')
    const retry = container.querySelector<HTMLButtonElement>('.dsh-cxp-ps-fail .dsh-cxp-ps-action')!
    await act(async () => retry.click())
    expect(container.querySelector('.dsh-cxp-ps-fail')).toBeNull()
    expect(container.querySelector('.dsh-cxp-ps-status-row')).not.toBeNull()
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
    const previous = overview().querySelector('.dsh-cxp-ps-meta-bar-main')!.textContent
    await act(async () => refresh().click())
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('暂时无法读取运行环境')
    expect(overview().querySelector('.dsh-cxp-ps-meta-bar-main')!.textContent).toBe(previous)
    expect(refresh().textContent).toBe('重试')
    await act(async () => refresh().click())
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

  it('渐进式安装引导：已就绪 CLI 无引导，未桥接 CLI 提供 dsh-runtime-bridge 引导与复制', async () => {
    const { container } = await mount(async () => base)
    const cliRows = [...container.querySelectorAll('.dsh-cxp-ps-cli-row')]
    expect(cliRows[0]!.querySelector('.dsh-cxp-ps-guide')).toBeNull()
    const guide = cliRows[1]!.querySelector('.dsh-cxp-ps-guide')
    expect(guide).not.toBeNull()
    expect(guide!.textContent).toContain('dsh-runtime-bridge')
  })

  it('Magpie MCP 网关通道开关可独立保存并触发环境刷新', async () => {
    const api = vi.fn(async () => base)
    const { container } = await mount(api)
    const toggle = container.querySelector<HTMLButtonElement>('[aria-label="启用 Magpie MCP 网关通道"]')!
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(api).toHaveBeenCalledTimes(2)
    expect(api).toHaveBeenLastCalledWith(true)
  })

  it('按需测试连接仅触发对应目标并回显只读结果', async () => {
    const testApi = vi.fn(async (target: EnvironmentTestTarget): Promise<EnvironmentTestResult> => ({
      ok: true, target, count: target === 'dida' ? 5 : 2, message: target === 'dida' ? '连接正常 · 检测到 5 个可写清单' : '连接正常 · 检测到 2 个可写日历',
    }))
    const { container } = await mount(async () => base, testApi)
    const testButtons = [...container.querySelectorAll<HTMLButtonElement>('#dsh-cxp-ps-panel-environment .dsh-cxp-ps-action')]
      .filter(btn => btn.textContent === '测试连接')
    expect(testButtons).toHaveLength(2)
    await act(async () => testButtons[0]!.click())
    await act(async () => testButtons[1]!.click())
    expect(testApi.mock.calls).toEqual([['dida'], ['calendar']])
    expect(container.textContent).toContain('检测到 5 个可写清单')
    expect(container.textContent).toContain('检测到 2 个可写日历')
  })

  it('脱敏诊断摘要不含任何本机路径或用户名', () => {
    const text = formatDiagnosticSummary(base, { profile: true, multiProject: true, magpieGateway: true })
    expect(text).toContain('dsh-workplace-pro v0.2.0-rc.2')
    expect(text).toContain('Magpie网关=开')
    expect(text).not.toContain('/opt/')
    expect(text).not.toContain('long-directory')
  })
})
