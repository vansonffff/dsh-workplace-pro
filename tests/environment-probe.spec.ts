import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { createEnvironmentProbe, createEnvironmentTester } from '../src/environment-probe.ts'
import { DIDA_DIRECT_TOOLS, DIDA_GATEWAY_TOOL, MAGPIE_FIND_TOOLS } from '../src/project-dida-sync.ts'

function host(services: Record<string, unknown> = {}) {
  return { get: vi.fn((name: string) => services[name]) } as unknown as Context
}

const noCommands = { env: {}, home: '', isExecutable: async () => false }

describe('环境探测', () => {
  it('并发检测三路命令，隔离超时和失败，保留本机路径及桥接信息', async () => {
    const catalog = vi.fn(async () => ({ groups: [
      { id: 'native', name: '原生模型', models: [{ id: 'chat' }] },
      { id: 'codex-runtime', models: [{ id: 'pro' }] },
      { id: 'workbuddy-runtime', models: [] },
    ] }))
    const listProviders = vi.fn()
    const isExecutable = vi.fn(async (path: string) =>
      ['/bin/codex', '/opt/homebrew/bin/agy', '/Applications/WorkBuddy.app/Contents/Resources/app.asar.unpacked/cli/bin/codebuddy'].includes(path))
    const runVersion = vi.fn(async (path: string) => {
      if (path.endsWith('/agy')) throw Object.assign(new Error('private output'), { code: 'ETIMEDOUT' })
      if (path.endsWith('/codebuddy')) throw new Error('private output')
      return { stdout: '\n\u0007codex-cli 1.2.3\nprivate output', stderr: '' }
    })
    const probe = createEnvironmentProbe(host({
      sessionController: { modelCatalog: catalog },
      llm: { listProviders },
      // 宿主服务只有 getProvider：桩不得提供真实对象没有的 list()。
      subagents: { getProvider: (name: string) => ['spawn', 'codex'].includes(name) ? {} : undefined },
    }), { platform: 'darwin', home: '/home/me', env: { PATH: 'relative:/bin' }, isExecutable, runVersion })
    const result = await probe()
    expect(result.host).toMatchObject({ providerCount: 2, modelCount: 2, nativeModelCount: 1, spawnProvider: true })
    expect(result.platform.timeZone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
    expect(listProviders).not.toHaveBeenCalled()
    expect(result.clis).toMatchObject([
      { id: 'codex', localStatus: 'found', version: '1.2.3', pathSource: 'PATH', bridgeStatus: 'registered', bridgeModelCount: 1, subagentRegistered: true },
      { id: 'agy', localStatus: 'timeout', executablePath: '/opt/homebrew/bin/agy', pathSource: 'fallback', bridgeStatus: 'unregistered' },
      { id: 'workbuddy', localStatus: 'error', pathSource: 'fallback', bridgeStatus: 'registered', bridgeModelCount: 0 },
    ])
    expect(isExecutable.mock.calls.every(([path]) => path.startsWith('/'))).toBe(true)
    expect(JSON.stringify(result)).not.toContain('private output')
  })

  it('Windows 按 PATHEXT 定位且保留脚本路径，Linux 读取 stderr 版本', async () => {
    const exists = vi.fn(async (path: string, executeBit: boolean) => {
      expect(executeBit).toBe(false)
      return path === 'C:\\bin\\codex.CMD' || path === 'C:\\user\\npm\\agy.EXE'
    })
    const runVersion = vi.fn(async () => ({ stdout: '', stderr: '\nagy v1.2.3\n' }))
    const result = await createEnvironmentProbe(host(), {
      platform: 'win32', env: { PATH: 'relative;C:\\bin', PATHEXT: '.EXE;.CMD', APPDATA: 'C:\\user' },
      isExecutable: exists, runVersion,
    })()
    expect(result.clis).toMatchObject([
      { id: 'codex', localStatus: 'error', pathSource: 'PATH', executablePath: 'C:\\bin\\codex.CMD' },
      { id: 'agy', localStatus: 'found', version: 'v1.2.3', pathSource: 'fallback' },
      { id: 'workbuddy', localStatus: 'missing' },
    ])
    expect(runVersion.mock.calls).toEqual([['C:\\user\\npm\\agy.EXE']])
    const linux = await createEnvironmentProbe(host(), {
      platform: 'linux', home: '/home/test', env: {},
      isExecutable: async (path, executeBit) => executeBit && path === '/home/test/.local/bin/agy', runVersion,
    })()
    expect(linux.clis[1]).toMatchObject({ version: 'v1.2.3', pathSource: 'fallback' })
  })

  it('2.5 秒后返回版本超时，其他行仍返回结果', async () => {
    vi.useFakeTimers()
    try {
      const probe = createEnvironmentProbe(host(), {
        platform: 'linux', ...noCommands,
        isExecutable: async path => path.endsWith('/codex'),
        runVersion: async () => new Promise(() => {}),
      })
      const result = probe()
      await vi.advanceTimersByTimeAsync(2500)
      expect((await result).clis).toMatchObject([
        { localStatus: 'timeout', executablePath: '/usr/local/bin/codex' }, { localStatus: 'missing' }, { localStatus: 'missing' },
      ])
    } finally { vi.useRealTimers() }
  })

  it('缺 modelCatalog 时回退 llm，保留有结果的提供方并标明部分失败', async () => {
    const result = await createEnvironmentProbe(host({
      llm: {
        listProviders: () => [{ id: 'native' }, { id: 'unavailable' }],
        listModels: async (id: string) => {
          if (id === 'unavailable') throw new Error('不返回供应商错误正文')
          return [{ id: 'test' }]
        },
      },
      subagents: { getProvider: () => { throw new Error('失败') } },
    }), noCommands)()
    expect(result.host).toMatchObject({ modelStatus: 'error', modelCount: 1, modelsAvailable: true, subagentStatus: 'error' })
    expect(result.host.providers).toEqual([{ id: 'native', name: 'native', modelCount: 1 }])
  })

  it('共享在途请求，30 秒内命中缓存，手动刷新与过期均重新探测', async () => {
    let clock = 0
    const modelCatalog = vi.fn(async () => ({ groups: [] }))
    const probe = createEnvironmentProbe(host({ sessionController: { modelCatalog } }), { ...noCommands, now: () => clock })
    const inFlight = probe()
    expect(probe(true)).toBe(inFlight)
    const first = await inFlight
    clock += 29_999
    expect(await probe()).toBe(first)
    expect(modelCatalog).toHaveBeenCalledTimes(1)
    const refreshed = await probe(true)
    expect(refreshed).not.toBe(first)
    clock += 30_000
    expect(await probe()).not.toBe(refreshed)
    expect(modelCatalog).toHaveBeenCalledTimes(3)
  })

  it.each([
    [[...DIDA_DIRECT_TOOLS, DIDA_GATEWAY_TOOL], 'direct', 'direct', 4],
    [[DIDA_DIRECT_TOOLS[0]!, DIDA_GATEWAY_TOOL, MAGPIE_FIND_TOOLS], 'gateway-unverified', 'gateway', 1],
    [['mcp__external__dida365__list_projects'], 'missing-mcp', undefined, 1],
    [[], 'none', undefined, 0],
  ] as const)('静态读取滴答注册表 %j', async (names, status, route, directToolsPresent) => {
    const list = names.map(name => ({ name }))
    const execute = vi.fn()
    const result = await createEnvironmentProbe(host({ tools: { schemas: () => list, execute } }), noCommands)()
    expect(result.integrations.dida).toMatchObject({
      status, route, directToolsPresent,
      hasGatewayFindTools: list.some(row => row.name === MAGPIE_FIND_TOOLS),
    })
    expect(execute).not.toHaveBeenCalled()
  })

  it('优先读全局 get，并对无工具运行时降级', async () => {
    const get = vi.fn((name: string) => name === DIDA_GATEWAY_TOOL ? {} : undefined)
    expect((await createEnvironmentProbe(host({ tools: { get } }), noCommands)()).integrations.dida.status).toBe('gateway-unverified')
    expect(get.mock.calls.every(args => args.length === 1)).toBe(true)
    expect((await createEnvironmentProbe(host(), noCommands)()).integrations.dida.status).toBe('no-runtime')
  })

  it.each(['win32', 'linux'] as const)('%s 不访问 Apple 日历服务', async platform => {
    const ctx = host()
    const result = await createEnvironmentProbe(ctx, { ...noCommands, platform })()
    expect(result.integrations.appleCalendar).toMatchObject({ status: 'unsupported-os', supportedPlatform: false, activeBackend: 'ics-only', icsSupported: true })
    expect(ctx.get).not.toHaveBeenCalledWith('appleCalendar')
  })

  it('macOS 日历按接口完整性区分状态，仅调用 getStatus', async () => {
    const makeProbe = (appleCalendar?: unknown) => createEnvironmentProbe(host({ appleCalendar }), { ...noCommands, platform: 'darwin' })
    expect((await makeProbe()()).integrations.appleCalendar.status).toBe('not-installed')
    const listCalendars = vi.fn()
    expect((await makeProbe({ listCalendars })()).integrations.appleCalendar.status).toBe('incomplete')
    const calendar = {
      listCalendars, getEvent: vi.fn(), queryEvents: vi.fn(), createEvent: vi.fn(), updateEvent: vi.fn(),
      getStatus: vi.fn(() => ({ bridge: { state: 'idle' }, defaultCalendarId: null })),
    }
    expect((await makeProbe(calendar)()).integrations.appleCalendar).toMatchObject({ status: 'ready', bridgeState: 'idle', defaultCalendarId: null })
    expect(calendar.getStatus).toHaveBeenCalledTimes(1)
    calendar.getStatus.mockImplementation(() => { throw new Error('状态字段不兼容') })
    expect((await makeProbe(calendar)()).integrations.appleCalendar.status).toBe('ready')
    for (const method of [listCalendars, calendar.getEvent, calendar.queryEvents, calendar.createEvent, calendar.updateEvent]) {
      expect(method).not.toHaveBeenCalled()
    }
  })

  it('按需连通测试：日历只读返回可写数与权限提示，滴答无会话时不伪造 Agent', async () => {
    const calendar = {
      listCalendars: vi.fn(async () => ({
        groups: [{ source: { title: 'iCloud' }, calendars: [{ id: 'c1', title: '工作', allowsContentModifications: true }] }],
      })),
      getEvent: vi.fn(), queryEvents: vi.fn(), createEvent: vi.fn(), updateEvent: vi.fn(),
    }
    const tester = createEnvironmentTester(host({ appleCalendar: calendar }))
    await expect(tester('calendar')).resolves.toMatchObject({ ok: true, count: 1 })
    await expect(tester('dida')).resolves.toMatchObject({ ok: false, message: expect.stringContaining('打开一个会话') })

    calendar.listCalendars.mockRejectedValueOnce(new Error('TCC permission denied'))
    await expect(tester('calendar')).resolves.toMatchObject({ ok: false, message: expect.stringContaining('隐私与安全性') })
  })
})
